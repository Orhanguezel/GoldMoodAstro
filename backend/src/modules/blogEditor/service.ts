// Yayında olmayan blog yazısını kaydeder, onaylar, zamanlar ve günü gelince yayına alır.
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { env } from '@/core/env';
import { pool } from '@/db/client';
import {
  coverType, DEFAULT_LOCALE, draftTarget, publicationGaps, revision, safeHtml, scheduleProblem, splitTags, tagsWithCategory, unpackHtml, utcIso, utcSql,
  type BlogPage, type BlogText, type Input, type Publication,
} from './rules';

const PAGE = 200;

export class BlogError extends Error {
  constructor(code: string, readonly status: number) { super(code); }
}

type Executor = Pick<PoolConnection, 'query'>;
type Opened = { page: BlogPage; text: BlogText; publication: Publication & { approved_at: string | null } | null };

async function loadPage(db: Executor, id: string, lock: boolean): Promise<Pick<Opened, 'page' | 'publication'> | null> {
  const tail = lock ? ' FOR UPDATE' : '';
  const [[row]] = await db.query<RowDataPacket[]>(`SELECT id,is_published,featured_image,created_at FROM custom_pages WHERE id=? AND module_key='blog'${tail}`, [id]);
  if (!row) return null;
  const [texts] = await db.query<RowDataPacket[]>(`SELECT locale,title,slug,content,summary,featured_image_alt,meta_title,meta_description,tags
    FROM custom_pages_i18n WHERE custom_page_id=?${tail}`, [id]);
  const [[publication]] = await db.query<RowDataPacket[]>(`SELECT approval_hash,approved_at,publish_at FROM custom_page_publications WHERE custom_page_id=?${tail}`, [id]);
  return { page: { ...row, texts } as unknown as BlogPage, publication: (publication ?? null) as Opened['publication'] };
}

async function find(db: Executor, slug: string, lock = false): Promise<Opened | null> {
  const [[match]] = await db.query<RowDataPacket[]>(`SELECT i.custom_page_id AS id,i.locale FROM custom_pages_i18n i
    JOIN custom_pages p ON p.id=i.custom_page_id AND p.module_key='blog' WHERE i.slug=? ORDER BY i.locale=? DESC,i.locale LIMIT 1`, [slug, DEFAULT_LOCALE]);
  const loaded = match && await loadPage(db, match.id, lock);
  const text = loaded && loaded.page.texts.find((item) => item.locale === match.locale);
  return loaded && text ? { ...loaded, text } : null;
}

async function open(db: Executor, slug: string, lock = false): Promise<Opened> {
  const found = await find(db, slug, lock);
  if (!found) throw new BlogError('yazi_bulunamadi', 404);
  return found;
}

async function transaction<T>(run: (db: PoolConnection) => Promise<T>): Promise<T> {
  const db = await pool.getConnection();
  try {
    await db.beginTransaction();
    const result = await run(db);
    await db.commit();
    return result;
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    db.release();
  }
}

function stateOf({ page, text, publication }: Opened) {
  const live = page.is_published === 1;
  const time = live ? page.created_at : publication?.publish_at;
  return { id: page.id, slug: text.slug, title: text.title, publishAt: time ? utcIso(time) : null,
    status: live ? 'published' : time ? 'scheduled' : 'draft' };
}

const absolute = (address: string | null) => {
  if (!address) return null;
  const base = process.env.SOCIAL_PUBLIC_BASE || env.FRONTEND_URL;
  const url = URL.canParse(address, base) ? new URL(address, base) : null;
  return url?.protocol === 'https:' ? url.href : null;
};

export async function list({ status }: Input<'list'>) {
  const [rows] = await pool.query<RowDataPacket[]>(`SELECT i.slug,p.updated_at
    FROM custom_pages p JOIN custom_pages_i18n i ON i.custom_page_id=p.id
    LEFT JOIN custom_page_publications s ON s.custom_page_id=p.id
    WHERE p.module_key='blog' AND p.is_published=0 AND s.publish_at IS ${status === 'scheduled' ? 'NOT NULL' : 'NULL'}
    ORDER BY p.updated_at DESC,p.id,i.locale=? DESC,i.locale LIMIT ${PAGE + 1}`, [DEFAULT_LOCALE]);
  return { items: rows.slice(0, PAGE).map((row) => ({ slug: String(row.slug), updatedAt: utcIso(row.updated_at) })), more: rows.length > PAGE };
}

export const status = async ({ slug }: Input<'status'>) => stateOf(await open(pool, slug));

export async function read({ slug }: Input<'read'>) {
  const found = await open(pool, slug);
  const { page, text, publication } = found;
  const contentHash = revision(page);
  return {
    ...stateOf(found), html: unpackHtml(text.content), excerpt: text.summary, seoTitle: text.meta_title,
    seoDescription: text.meta_description, category: splitTags(text.tags)[0] ?? null, coverAlt: text.featured_image_alt,
    coverUrl: absolute(page.featured_image), contentHash, locale: text.locale, translationGroup: page.id,
    translations: page.texts.map(({ locale, slug }) => ({ locale, slug })),
    review: publication?.approval_hash && publication.approved_at
      ? { current: publication.approval_hash === contentHash, reviewedAt: utcIso(publication.approved_at) } : null,
  };
}

async function storeCover(slug: string, bytes: Buffer) {
  const ext = coverType(bytes);
  if (!ext) throw new BlogError('gecersiz_kapak_turu', 422);
  const folder = `blog/${new Date().toISOString().slice(0, 7)}`;
  const root = env.LOCAL_STORAGE_ROOT ? path.resolve(env.LOCAL_STORAGE_ROOT) : path.resolve(process.cwd(), 'uploads');
  const name = `${slug.slice(0, 80)}-${randomBytes(6).toString('hex')}.${ext}`;
  await mkdir(path.join(root, folder), { recursive: true });
  await writeFile(path.join(root, folder, name), bytes, { flag: 'wx' });
  return { url: `${env.LOCAL_STORAGE_BASE_URL.replace(/\/$/, '')}/${folder}/${name}`, file: path.join(root, folder, name) };
}

export async function draft(input: Input<'draft'>, cover: Buffer | null) {
  if (!safeHtml(input.html)) throw new BlogError('gecersiz_istek', 422);
  const stored = cover && await storeCover(input.slug, cover);
  try {
    return await transaction(async (db) => {
      const bySlug = await find(db, input.slug, true);
      const original = input.translationOf ? await find(db, input.translationOf, true) : null;
      const target = draftTarget(input, bySlug, original);
      if ('error' in target) throw new BlogError(target.error, target.status);
      const current = input.translationOf ? original : bySlug;
      if (current && current.page.is_published === 1) throw new BlogError('yazi_yayinda', 409);
      if (current?.publication?.publish_at) throw new BlogError('yazi_taslak_degil', 409);
      const id = target.pageId ?? randomUUID();
      const image = stored?.url ?? current?.page.featured_image ?? null;
      if (current) await db.query('UPDATE custom_pages SET featured_image=?,updated_at=UTC_TIMESTAMP(3) WHERE id=?', [image, id]);
      else await db.query("INSERT INTO custom_pages (id,module_key,is_published,seo_index,featured_image) VALUES (?,'blog',0,1,?)", [id, image]);
      const { old, locale } = target;
      const fields = {
        slug: input.slug, title: input.title, content: JSON.stringify({ html: input.html }),
        summary: input.excerpt ?? old?.summary ?? null, featured_image_alt: input.coverAlt ?? old?.featured_image_alt ?? null,
        meta_title: input.seoTitle ?? old?.meta_title ?? null, meta_description: input.seoDescription ?? old?.meta_description ?? null,
        tags: tagsWithCategory(old?.tags ?? null, input.category),
      };
      if (old) await db.query('UPDATE custom_pages_i18n SET ? WHERE custom_page_id=? AND locale=?', [fields, id, old.locale]);
      else await db.query('INSERT INTO custom_pages_i18n SET ?', [{ id: randomUUID(), custom_page_id: id, locale, ...fields }]);
      return { id, slug: input.slug, status: 'draft', coverMediaId: null };
    });
  } catch (error) {
    if (stored) await rm(stored.file, { force: true });
    throw error;
  }
}

const save = (db: Executor, id: string, fields: Record<string, unknown>) =>
  db.query('INSERT INTO custom_page_publications SET ? ON DUPLICATE KEY UPDATE ?', [{ custom_page_id: id, ...fields }, fields]);

export const review = (input: Input<'review'>) => transaction(async (db) => {
  const found = await open(db, input.slug, true);
  if (found.page.is_published === 1) throw new BlogError('yazi_yayinda', 409);
  if (revision(found.page) !== input.contentHash) throw new BlogError('icerik_degisti', 409);
  await save(db, found.page.id, { approval_hash: input.contentHash, approved_at: utcSql(new Date()), editor_note: input.editorNote ?? null });
  return { id: found.page.id, slug: found.text.slug, status: found.publication?.publish_at ? 'scheduled' : 'draft',
    contentHash: input.contentHash, reviewed: true, missing: publicationGaps(found.page) };
});

export const schedule = (input: Input<'schedule'>) => transaction(async (db) => {
  const { page, text, publication } = await open(db, input.slug, true);
  if (page.is_published === 1) throw new BlogError('yazi_yayinda', 409);
  const publishAt = input.publishAt ? new Date(input.publishAt) : null;
  const problem = publishAt && scheduleProblem(page, publication, publishAt, Date.now());
  if (problem) throw new BlogError(problem, 422);
  await save(db, page.id, { publish_at: publishAt && utcSql(publishAt) });
  return { id: page.id, slug: text.slug, status: publishAt ? 'scheduled' : 'draft', publishAt: publishAt?.toISOString() ?? null };
});

/** Günü gelen yazıları yayına alır. Onaydan sonra değişen ya da eksiği çıkan yazı taslağa döner. */
export async function publishDue(): Promise<{ published: string[]; returned: string[] }> {
  const [due] = await pool.query<RowDataPacket[]>(`SELECT custom_page_id AS id FROM custom_page_publications
    WHERE publish_at<=UTC_TIMESTAMP(3) ORDER BY publish_at LIMIT 20`);
  const result = { published: [] as string[], returned: [] as string[] };
  for (const { id } of due) {
    await transaction(async (db) => {
      const loaded = await loadPage(db, id, true);
      const publication = loaded?.publication;
      const time = publication?.publish_at;
      if (!loaded || !time) return;
      const { page } = loaded;
      if (page.is_published !== 1) {
        const ready = publication.approval_hash === revision(page) && !publicationGaps(page).length;
        // Site yazının tarihini created_at'ten okur, bu yüzden taslağın açıldığı gün yerine yayın saati yazılır.
        if (ready) await db.query('UPDATE custom_pages SET is_published=1,created_at=?,updated_at=? WHERE id=?', [time, time, id]);
        (ready ? result.published : result.returned).push(String(id));
      }
      await save(db, String(id), { publish_at: null });
    });
  }
  return result;
}
