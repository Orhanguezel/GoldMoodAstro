import { sql } from 'drizzle-orm';
import { db } from '../../db/client';
import { completePaidOrder } from './complete.service';
import { createShopierProduct, deleteShopierProduct, findShopierOrdersForProduct, getShopierOrder, verifyShopierOrder, type ShopierOrder } from './shopier-client';

type Row = {
  order_id: string;
  product_id: string | null;
  provider_order_id: string | null;
  checkout_url: string | null;
  state: string;
  total_amount: string;
  payment_status: string;
  transaction_id: string | null;
  user_id: string;
};

function rowsOf<T>(result: unknown): T[] {
  const top = (result as any)?.[0] ?? result;
  return Array.isArray(top) ? top as T[] : [];
}

async function byOrder(orderId: string): Promise<Row | undefined> {
  return rowsOf<Row>(await db.execute(sql`
    SELECT s.*, o.total_amount, o.payment_status, o.transaction_id, o.user_id
    FROM shopier_checkout_sessions s JOIN orders o ON o.id = s.order_id
    JOIN order_checkout_routes r ON r.order_id = s.order_id AND r.provider = 'shopier'
    WHERE s.order_id = ${orderId} LIMIT 1
  `))[0];
}

export async function startShopierCheckout(input: { orderId: string; title: string; amount: number }): Promise<{ id: string; url: string }> {
  const existing = await byOrder(input.orderId);
  if (existing?.checkout_url && existing.product_id && existing.state === 'pending') {
    return { id: existing.product_id, url: existing.checkout_url };
  }
  if (existing) throw new Error('shopier_checkout_in_progress');
  const inserted = await db.execute(sql`
    INSERT IGNORE INTO shopier_checkout_sessions (order_id, state) VALUES (${input.orderId}, 'initializing')
  `);
  const affected = Number((inserted as any)?.[0]?.affectedRows ?? (inserted as any)?.affectedRows ?? 0);
  if (affected !== 1) throw new Error('shopier_checkout_in_progress');
  let product: { id: string; url: string } | undefined;
  try {
    product = await createShopierProduct({
      title: `${input.title} · ${input.orderId.slice(-8).toUpperCase()}`,
      description: `Sipariş referansı: ${input.orderId}. Ödeme sonrasında hesabınızdaki sipariş durumunu kontrol ediniz.`,
      amount: input.amount,
    });
    const created = product;
    await db.transaction(async (tx) => {
      await tx.execute(sql`
        UPDATE shopier_checkout_sessions SET product_id = ${created.id}, checkout_url = ${created.url}, state = 'pending'
        WHERE order_id = ${input.orderId} AND state = 'initializing'
      `);
      await tx.execute(sql`
        UPDATE orders SET payment_gateway_id = (SELECT id FROM payment_gateways WHERE slug = 'shopier' LIMIT 1)
        WHERE id = ${input.orderId} AND payment_status = 'unpaid'
      `);
    });
    return product;
  } catch (error) {
    if (product) await deleteShopierProduct(product.id).catch(() => undefined);
    await db.execute(sql`DELETE FROM shopier_checkout_sessions WHERE order_id = ${input.orderId} AND state = 'initializing'`);
    throw error;
  }
}

async function settle(order: ShopierOrder, session: Row, log?: { error: (obj: unknown, msg?: string) => void }) {
  if (!session.product_id || !verifyShopierOrder(order, session.product_id, Number(session.total_amount))) {
    if (order.paymentStatus === 'paid') {
      await db.execute(sql`UPDATE shopier_checkout_sessions SET state = 'review' WHERE order_id = ${session.order_id} AND state = 'pending'`);
      log?.error({ orderId: session.order_id, providerOrderId: order.id }, 'shopier_payment_requires_review');
      return 'requires_review';
    }
    return 'unpaid';
  }
  if (!['unpaid', 'paid'].includes(session.payment_status)) {
    log?.error({ orderId: session.order_id, providerOrderId: order.id, status: session.payment_status }, 'shopier_late_payment_requires_review');
    return 'requires_review';
  }
  if (session.payment_status === 'paid' && session.transaction_id !== String(order.id)) {
    log?.error({ orderId: session.order_id, providerOrderId: order.id }, 'shopier_second_payment_requires_review');
    return 'requires_review';
  }
  const result = await completePaidOrder({
    orderId: session.order_id,
    providerSlug: 'shopier',
    transactionId: String(order.id),
    amount: Number(session.total_amount).toFixed(2),
    currency: 'TRY',
    raw: order,
    log,
  });
  if (result.status === 'not_found') return 'not_found';
  if (result.status === 'requires_review') return 'requires_review';
  await db.execute(sql`
    UPDATE shopier_checkout_sessions SET state = 'completed', provider_order_id = ${String(order.id)}
    WHERE order_id = ${session.order_id} AND state <> 'completed'
  `);
  await deleteShopierProduct(session.product_id).catch(() => undefined);
  return result.status;
}

export async function settleShopierOrder(orderId: string, log?: { error: (obj: unknown, msg?: string) => void }) {
  const order = await getShopierOrder(orderId);
  const productIds = (order.lineItems || []).map((item) => String(item.productId || '')).filter(Boolean);
  const sessions = productIds.length ? rowsOf<Row>(await db.execute(sql`
    SELECT s.*, o.total_amount, o.payment_status, o.transaction_id, o.user_id
    FROM shopier_checkout_sessions s JOIN orders o ON o.id = s.order_id
    JOIN order_checkout_routes r ON r.order_id = s.order_id AND r.provider = 'shopier'
    WHERE s.product_id IN (${sql.join(productIds.map((id) => sql`${id}`), sql`, `)})
  `)) : [];
  const results: { orderId: string; result: string }[] = [];
  for (const session of sessions) results.push({ orderId: session.order_id, result: await settle(order, session, log) });
  return results;
}

export async function reconcileShopierCheckout(orderId: string, userId: string, log?: { error: (obj: unknown, msg?: string) => void }) {
  const session = await byOrder(orderId);
  if (!session || session.user_id !== userId) return null;
  if (session.payment_status === 'paid' || session.payment_status === 'refunded') return session.payment_status;
  if (session.payment_status !== 'unpaid') return session.payment_status;
  if (!session.product_id) return 'pending';
  const orders = await findShopierOrdersForProduct(session.product_id);
  for (const listed of orders) {
    const order = listed.lineItems ? listed : await getShopierOrder(String(listed.id));
    const outcome = await settle(order, session, log);
    if (outcome === 'completed' || outcome === 'already_paid') return 'paid';
    if (outcome === 'requires_review') return 'review';
  }
  return 'pending';
}

export async function shopierSessionByProviderOrder(providerOrderId: string) {
  return rowsOf<Row>(await db.execute(sql`
    SELECT s.*, o.total_amount, o.payment_status, o.transaction_id, o.user_id
    FROM shopier_checkout_sessions s JOIN orders o ON o.id = s.order_id
    JOIN order_checkout_routes r ON r.order_id = s.order_id AND r.provider = 'shopier'
    WHERE s.provider_order_id = ${providerOrderId} LIMIT 1
  `))[0];
}
