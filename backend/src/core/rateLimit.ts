import { networkInterfaces } from 'node:os';
import type { RateLimitPluginOptions } from '@fastify/rate-limit';
import type { FastifyRequest } from 'fastify';

const ownAddresses = new Set(
  Object.values(networkInterfaces()).flatMap((list) => (list ?? []).map((item) => item.address)),
);

/** Site sayfaları sunucuda işlenirken API'ye bu makineden gelir. X-Real-IP'yi nginx yazar, ziyaretçi değiştiremez. */
function isOwnServer(req: FastifyRequest): boolean {
  const realIp = req.headers['x-real-ip'];
  return typeof realIp === 'string' && ownAddresses.has(realIp);
}

export const rateLimitOptions = {
  global: true,
  max: 300,
  timeWindow: '1 minute',
  hook: 'onRequest',
  allowList: (req) => isOwnServer(req),
  // statusCode olmadan hata yakalayıcı bunu 500 sayar.
  errorResponseBuilder: (_req, context) => ({
    statusCode: context.statusCode,
    code: 'RATE_LIMIT_EXCEEDED',
    message: 'rate_limit_exceeded',
  }),
} satisfies RateLimitPluginOptions;
