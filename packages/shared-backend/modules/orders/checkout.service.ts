import { sql } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { db } from '../../db/client';
import { convertFromBase, resolveCheckoutCurrency } from '../_shared/currency';
import { createCheckoutSession } from './stripe.service';
import { selectCheckoutProvider, type CheckoutProvider } from './payment-routing';
import { startShopierCheckout } from './shopier-checkout';

type RouteRow = {
  provider: CheckoutProvider;
  checkout_id: string | null;
  checkout_url: string | null;
  currency: string | null;
  amount: string | null;
};

export type PaymentCheckout = {
  provider: CheckoutProvider;
  id: string;
  url: string;
  amount: number;
  currency: string;
};

function rowsOf<T>(result: unknown): T[] {
  const top = (result as any)?.[0] ?? result;
  return Array.isArray(top) ? top as T[] : [];
}

export async function startPaymentCheckout(req: FastifyRequest, args: {
  orderId: string;
  orderNumber: string;
  baseAmount: number;
  title: string;
  customerEmail?: string | null;
  locale: string;
  successUrl: string;
  cancelUrl: string;
  metadata?: Record<string, string>;
}): Promise<PaymentCheckout> {
  const existing = rowsOf<RouteRow>(await db.execute(sql`
    SELECT provider, checkout_id, checkout_url, currency, amount
    FROM order_checkout_routes WHERE order_id = ${args.orderId} LIMIT 1
  `))[0];
  if (existing?.checkout_id && existing.checkout_url && existing.currency && existing.amount) {
    return {
      provider: existing.provider,
      id: existing.checkout_id,
      url: existing.checkout_url,
      amount: Number(existing.amount),
      currency: existing.currency,
    };
  }
  if (existing) throw new Error('checkout_in_progress');

  const provider = selectCheckoutProvider(req);
  const presented = provider === 'shopier'
    ? { amount: Number(args.baseAmount.toFixed(2)), currency: 'TRY' }
    : await convertFromBase(args.baseAmount, await resolveCheckoutCurrency(args.locale));
  const inserted = await db.execute(sql`
    INSERT IGNORE INTO order_checkout_routes (order_id, provider, currency, amount)
    SELECT id, ${provider}, ${presented.currency}, ${presented.amount.toFixed(2)}
    FROM orders WHERE id = ${args.orderId} AND payment_status = 'unpaid'
  `);
  const affected = Number((inserted as any)?.[0]?.affectedRows ?? (inserted as any)?.affectedRows ?? 0);
  if (affected !== 1) throw new Error('checkout_in_progress');

  let providerCheckoutCreated = false;
  try {
    const checkout = provider === 'shopier'
      ? await startShopierCheckout({ orderId: args.orderId, title: args.title, amount: presented.amount })
      : await createCheckoutSession({
        orderId: args.orderId,
        orderNumber: args.orderNumber,
        amount: presented.amount,
        currency: presented.currency,
        productName: args.title,
        customerEmail: args.customerEmail,
        successUrl: args.successUrl,
        cancelUrl: args.cancelUrl,
        locale: args.locale,
        metadata: args.metadata,
      });
    providerCheckoutCreated = true;
    await db.transaction(async (tx) => {
      await tx.execute(sql`
        UPDATE order_checkout_routes SET checkout_id = ${checkout.id}, checkout_url = ${checkout.url}
        WHERE order_id = ${args.orderId} AND checkout_id IS NULL
      `);
      await tx.execute(sql`
        UPDATE orders SET payment_gateway_id = (SELECT id FROM payment_gateways WHERE slug = ${provider} LIMIT 1)
        WHERE id = ${args.orderId} AND payment_status = 'unpaid'
      `);
    });
    return { provider, id: checkout.id, url: checkout.url, amount: presented.amount, currency: presented.currency };
  } catch (error) {
    // Once a provider checkout exists, retain its route pin. A webhook can
    // still arrive even if persisting the checkout URL failed.
    if (!providerCheckoutCreated) {
      await db.execute(sql`
        DELETE FROM order_checkout_routes WHERE order_id = ${args.orderId} AND checkout_id IS NULL
      `);
    }
    throw error;
  }
}
