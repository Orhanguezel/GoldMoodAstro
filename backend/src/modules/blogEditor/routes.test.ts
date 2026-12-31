import { afterAll, beforeAll, expect, test } from 'bun:test';
import multipart from '@fastify/multipart';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerBlogEditor } from './routes';

const token = 'deneme-jetonu-'.repeat(4);
const saved = process.env.CONTENT_SOURCE_BLOG_TOKEN;
let app: FastifyInstance;

beforeAll(async () => {
  app = Fastify();
  await app.register(multipart);
  await app.register(registerBlogEditor, { prefix: '/content-source' });
});
afterAll(async () => {
  if (saved === undefined) delete process.env.CONTENT_SOURCE_BLOG_TOKEN;
  else process.env.CONTENT_SOURCE_BLOG_TOKEN = saved;
  await app.close();
});

async function call(fields: Record<string, string>, bearer?: string) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  const request = new Request('http://x', { method: 'POST', body: form });
  // Bun, gövde okununca bu başlığı düşürür.
  const type = request.headers.get('content-type') ?? '';
  const reply = await app.inject({
    method: 'POST', url: '/content-source/blog', payload: Buffer.from(await request.arrayBuffer()),
    headers: { 'content-type': type, ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) },
  });
  return [reply.statusCode, reply.json().error];
}

test('jeton tanımlı değilse uç kapalıdır, yanlış jeton geçmez', async () => {
  delete process.env.CONTENT_SOURCE_BLOG_TOKEN;
  expect(await call({ list: '{"status":"draft"}' }, token)).toEqual([503, 'site_baglantisi_yok']);
  process.env.CONTENT_SOURCE_BLOG_TOKEN = token;
  expect(await call({ list: '{"status":"draft"}' })).toEqual([401, 'yetkisiz']);
  expect(await call({ list: '{"status":"draft"}' }, 'baska')).toEqual([401, 'yetkisiz']);
});

test('sözleşme dışı istek veritabanına gitmeden reddedilir', async () => {
  process.env.CONTENT_SOURCE_BLOG_TOKEN = token;
  const review = { slug: 'yazi-adi', contentHash: 'a'.repeat(64), checks: { topicComplete: true, whoHowWhy: true, sourceVerified: true, humanReview: false } };
  expect(await call({ review: JSON.stringify(review) }, token)).toEqual([422, 'onay_eksik']);
  expect(await call({ schedule: '{"slug":"yazi-adi","publishAt":"yarin"}' }, token)).toEqual([422, 'gecersiz_yayin_zamani']);
  expect(await call({ sil: '{"slug":"yazi-adi"}' }, token)).toEqual([422, 'gecersiz_istek']);
  expect(await call({ toString: '{}' }, token)).toEqual([422, 'gecersiz_istek']);
  expect(await call({ read: '{bozuk' }, token)).toEqual([422, 'gecersiz_istek']);
});
