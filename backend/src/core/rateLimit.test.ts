import { expect, test } from 'bun:test';
import { networkInterfaces } from 'node:os';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import { registerErrorHandlers } from './error';
import { rateLimitOptions } from './rateLimit';

async function build() {
  const app = Fastify({ trustProxy: true });
  await app.register(rateLimit, { ...rateLimitOptions, max: 2 });
  registerErrorHandlers(app);
  app.get('/x', async () => ({ ok: true }));
  return app;
}

test('sınırı aşan ziyaretçi 500 değil 429 alır', async () => {
  const app = await build();
  const hit = () => app.inject({ url: '/x', headers: { 'x-real-ip': '203.0.113.9', 'x-forwarded-for': '203.0.113.9' } });
  await hit();
  await hit();
  const res = await hit();
  expect(res.statusCode).toBe(429);
  expect(res.json().error.message).toBe('rate_limit_exceeded');
  expect(res.headers['retry-after']).toBeDefined();
});

test('sunucunun kendi istekleri sınıra takılmaz', async () => {
  const app = await build();
  const own = Object.values(networkInterfaces()).flat()[0]!.address;
  for (let i = 0; i < 5; i++) {
    expect((await app.inject({ url: '/x', headers: { 'x-real-ip': own } })).statusCode).toBe(200);
  }
});
