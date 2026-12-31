// Tanitio site yazısı sözleşmesi. Tek adrese, tek JSON alanlı multipart istek gelir:
// list, status, read, draft, review, schedule. İnsan onayını panel kendi oturumunda alır.
// Kimlik: `Authorization: Bearer` = CONTENT_SOURCE_BLOG_TOKEN. Salt okunur uçtaki EXT_API_KEY burada geçmez.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { safeEqual } from '../ext/service-auth';
import { actions, type Action, type Input } from './rules';
import { BlogError, draft, list, read, review, schedule, status } from './service';

const COVER_LIMIT = 600_000;

async function readRequest(req: FastifyRequest) {
  if (!req.isMultipart()) throw new BlogError('gecersiz_istek', 422);
  const fields: [string, unknown][] = [];
  let cover: Buffer | null = null;
  try {
    for await (const part of req.parts({ limits: { fields: 1, files: 1, fileSize: COVER_LIMIT, fieldSize: 1_000_000 } })) {
      if (part.type === 'file') {
        if (part.fieldname !== 'cover') throw new BlogError('gecersiz_istek', 422);
        cover = await part.toBuffer();
      } else fields.push([part.fieldname, part.value]);
    }
  } catch (error) {
    if (error instanceof BlogError) throw error;
    throw new BlogError((error as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE' ? 'kapak_cok_buyuk' : 'gecersiz_istek', 422);
  }
  const [name, value] = fields[0] ?? [];
  if (fields.length !== 1 || !name || !Object.hasOwn(actions, name) || (cover && name !== 'draft')) throw new BlogError('gecersiz_istek', 422);
  let data: unknown;
  try { data = JSON.parse(String(value)); } catch { throw new BlogError('gecersiz_istek', 422); }
  const action = name as Action;
  const parsed = actions[action].safeParse(data);
  if (!parsed.success) {
    const about = (key: string) => parsed.error.issues.some((issue) => issue.path[0] === key);
    throw new BlogError(about('checks') ? 'onay_eksik' : about('publishAt') ? 'gecersiz_yayin_zamani' : 'gecersiz_istek', 422);
  }
  return { action, input: parsed.data, cover };
}

const blogToken = () => (process.env.CONTENT_SOURCE_BLOG_TOKEN ?? '').trim();
const authorized = (req: FastifyRequest) => {
  const given = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7).trim() : '';
  return Boolean(blogToken()) && Boolean(given) && safeEqual(given, blogToken());
};

// Panel, listeyi açarken her yazıyı ayrı okur. Bu yüzden jetonu geçerli istemcinin sınırı ziyaretçi sınırından ayrıdır.
const rateLimit = { max: (req: FastifyRequest) => (authorized(req) ? 3000 : 30), timeWindow: '1 minute' };

export async function registerBlogEditor(app: FastifyInstance) {
  app.setErrorHandler((error, req, reply) => {
    if (error instanceof BlogError) return reply.code(error.status).send({ error: error.message });
    const code = (error as { statusCode?: number }).statusCode ?? 500;
    if (code === 429) return reply.code(429).send({ error: 'cok_fazla_istek' });
    if (code < 500) return reply.code(code).send({ error: 'gecersiz_istek' });
    req.log.error({ event: 'blog_editor_failed', err: error }, 'blog_editor_failed');
    return reply.code(500).send({ error: 'site_hatasi' });
  });
  // Kimlik, gövde okunmadan önce denetlenir.
  app.addHook('preParsing', async (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (!blogToken()) throw new BlogError('site_baglantisi_yok', 503);
    if (!authorized(req)) throw new BlogError('yetkisiz', 401);
  });

  app.post('/blog', { config: { rateLimit } }, async (req) => {
    const { action, input, cover } = await readRequest(req);
    switch (action) {
      case 'list': return list(input as Input<'list'>);
      case 'status': return status(input as Input<'status'>);
      case 'read': return read(input as Input<'read'>);
      case 'draft': return draft(input as Input<'draft'>, cover);
      case 'review': return review(input as Input<'review'>);
      case 'schedule': return schedule(input as Input<'schedule'>);
    }
  });
}
