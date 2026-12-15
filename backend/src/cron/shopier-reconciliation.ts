import { sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { isShopierReady } from '@goldmood/shared-backend/modules/orders/payment-routing';
import { reconcileShopierCheckout } from '@goldmood/shared-backend/modules/orders/shopier-checkout';
import { deleteShopierProduct } from '@goldmood/shared-backend/modules/orders/shopier-client';

type Pending = { order_id: string; user_id: string; product_id: string; created_at: Date };

export async function runShopierReconciliationSweep() {
  if (!isShopierReady()) return;
  const result = await db.execute(sql`
    SELECT s.order_id, o.user_id, s.product_id, s.created_at
    FROM shopier_checkout_sessions s JOIN orders o ON o.id = s.order_id
    WHERE s.state = 'pending' AND o.payment_status = 'unpaid'
      AND s.created_at < NOW() - INTERVAL 1 MINUTE
    ORDER BY s.created_at ASC LIMIT 20
  `);
  const pending = (((result as any)?.[0] ?? result ?? []) as Pending[]);
  for (const item of pending) {
    try {
      const status = await reconcileShopierCheckout(item.order_id, item.user_id, { error: console.error });
      if (status !== 'pending' || new Date(item.created_at).getTime() > Date.now() - 24 * 60 * 60 * 1000) continue;
      const expired = await db.transaction(async (tx) => {
        const updated = await tx.execute(sql`
          UPDATE orders SET status = 'cancelled', payment_status = 'failed'
          WHERE id = ${item.order_id} AND payment_status = 'unpaid'
        `);
        const affected = Number((updated as any)?.[0]?.affectedRows ?? (updated as any)?.affectedRows ?? 0);
        if (affected !== 1) return false;
        await tx.execute(sql`UPDATE shopier_checkout_sessions SET state = 'expired' WHERE order_id = ${item.order_id} AND state = 'pending'`);
        return true;
      });
      if (expired) await deleteShopierProduct(item.product_id);
    } catch (error) {
      console.error('[shopier-reconciliation] order_failed', { orderId: item.order_id, error });
    }
  }
}

export function registerShopierReconciliationCron() {
  const run = () => void runShopierReconciliationSweep().catch((error) =>
    console.error('[shopier-reconciliation] sweep_failed', error));
  setTimeout(run, 60_000);
  setInterval(run, 10 * 60_000);
}
