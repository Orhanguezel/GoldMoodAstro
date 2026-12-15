import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { requireAuth } from '@goldmood/shared-backend/middleware/auth';
import { applyRefundToLedger } from '@goldmood/shared-backend/modules/orders/refund.service';
import { reconcileShopierCheckout, settleShopierOrder, shopierSessionByProviderOrder } from '@goldmood/shared-backend/modules/orders/shopier-checkout';
import { getShopierRefund, verifyShopierSignature } from '@goldmood/shared-backend/modules/orders/shopier-client';

function eventId(body: unknown): string | null {
  const root = body && typeof body === 'object' && 'data' in body
    ? (body as { data: unknown }).data
    : body;
  if (!root || typeof root !== 'object' || !('id' in root)) return null;
  const id = String((root as { id: unknown }).id || '');
  return id || null;
}

export async function registerShopierWebhook(app: FastifyInstance) {
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'buffer', bodyLimit: 1024 * 1024 }, (_req, body, done) => {
    done(null, body);
  });

  app.post('/webhooks/shopier', async (req: FastifyRequest, reply: FastifyReply) => {
    const raw = req.body as Buffer;
    const signature = req.headers['shopier-signature'];
    if (!Buffer.isBuffer(raw) || !verifyShopierSignature(raw, typeof signature === 'string' ? signature : undefined, process.env.SHOPIER_WEBHOOK_TOKEN || '')) {
      return reply.code(401).send({ error: { message: 'invalid_signature' } });
    }
    let body: unknown;
    try {
      body = JSON.parse(raw.toString('utf8'));
    } catch {
      return reply.code(400).send({ error: { message: 'invalid_json' } });
    }
    const kind = String(req.headers['shopier-event'] || '');
    const id = eventId(body);
    if (!id) return reply.send({ received: true, ignored: 'missing_id' });
    try {
      if (kind === 'order.created') {
        const results = await settleShopierOrder(id, req.log);
        req.log.info({ providerOrderId: id, results }, 'shopier_order_checked');
      } else if (kind === 'refund.updated' || kind === 'refund.requested') {
        const refund = await getShopierRefund(id);
        if (refund.status === 'succeeded' && refund.orderId) {
          const session = await shopierSessionByProviderOrder(String(refund.orderId));
          const full = refund.currency === 'TRY'
            && refund.type === 'full'
            && Math.round(Number(refund.total) * 100) === Math.round(Number(session?.total_amount) * 100);
          if (session && full) {
            await applyRefundToLedger({ orderId: session.order_id, reason: 'shopier_refunded', providerRefund: refund, log: req.log });
            const { db } = await import('@/db/client');
            const { sql } = await import('drizzle-orm');
            await db.execute(sql`UPDATE shopier_refund_requests SET state = 'succeeded' WHERE order_id = ${session.order_id}`);
          } else {
            req.log.warn({ refundId: id, providerOrderId: refund.orderId }, 'shopier_refund_requires_review');
          }
        }
      }
      return reply.send({ received: true });
    } catch (error) {
      req.log.error({ err: error, kind, id }, 'shopier_webhook_failed');
      return reply.code(500).send({ error: { message: 'retry' } });
    }
  });
}

export async function registerShopierCustomerRoutes(app: FastifyInstance) {
  app.post<{ Params: { id: string } }>('/orders/:id/shopier/check', {
    preHandler: [requireAuth],
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
  }, async (req, reply) => {
    const user = req.user as { sub?: string; id?: string };
    const state = await reconcileShopierCheckout(req.params.id, String(user?.sub || user?.id || ''), req.log);
    if (!state) return reply.code(404).send({ error: { message: 'order_not_found' } });
    return reply.send({ state });
  });
}
