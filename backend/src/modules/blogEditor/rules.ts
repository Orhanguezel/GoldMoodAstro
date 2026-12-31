// Panelden gelen blog yazısının kuralları. Veritabanı ve ağ kullanmaz.
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { findRiskyTopics } from '@goldmood/shared-backend/modules/_shared/contentModeration';

export const MAX_DAYS = 90;
export const LOCALES = ['tr', 'en', 'de'] as const;
export const DEFAULT_LOCALE = LOCALES[0];

export type BlogText = {
  locale: string; title: string; slug: string; content: string | null; summary: string | null;
  featured_image_alt: string | null; meta_title: string | null; meta_description: string | null; tags: string | null;
};
export type BlogPage = { id: string; is_published: number; featured_image: string | null; created_at: string; texts: BlogText[] };

const slug = z.string().min(3).max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const plain = (max: number) => z.string().trim().max(max).refine((value) => !/<[^>]*>|\0/.test(value));
const yes = z.literal(true);

export const actions = {
  list: z.object({ status: z.enum(['draft', 'scheduled']) }).strict(),
  status: z.object({ slug }).strict(),
  read: z.object({ slug }).strict(),
  review: z.object({
    slug, contentHash: z.string().regex(/^[a-f0-9]{64}$/), editorNote: plain(65_535).optional(),
    checks: z.object({ topicComplete: yes, whoHowWhy: yes, sourceVerified: yes, humanReview: yes }).strict(),
  }).strict(),
  schedule: z.object({ slug, publishAt: z.string().datetime({ offset: true }).nullable() }).strict(),
  draft: z.object({
    slug, locale: z.enum(LOCALES).optional(), translationOf: slug.optional(),
    title: plain(255).pipe(z.string().min(3)), html: z.string().trim().min(10).max(100_000),
    category: plain(100).optional(), excerpt: plain(500).optional(), seoTitle: plain(255).optional(),
    seoDescription: plain(320).optional(), coverAlt: plain(255).optional(),
  }).strict(),
};
export type Action = keyof typeof actions;
export type Input<A extends Action> = z.infer<(typeof actions)[A]>;

/** Yazı tabloda `{"html":"..."}` olarak durur; eski kayıt düz metin de olabilir. */
export function unpackHtml(content: string | null): string {
  if (!content?.trimStart().startsWith('{')) return content ?? '';
  try {
    const { html } = JSON.parse(content) as { html?: unknown };
    return typeof html === 'string' ? html : content;
  } catch { return content; }
}

const TAGS: Record<string, string[]> = {
  p: [], h2: ['id'], h3: ['id'], h4: [], ul: [], ol: ['start'], li: [], strong: [], em: [], b: [], i: [], br: [], hr: [],
  blockquote: [], table: [], caption: [], thead: [], tbody: [], tr: [], th: ['scope', 'colspan', 'rowspan'], td: ['colspan', 'rowspan'],
  figure: [], figcaption: [], a: ['href', 'title', 'rel', 'target'], img: ['src', 'alt', 'width', 'height', 'loading'],
};
const ADDRESS = { href: /^(?:https:\/\/|\/(?!\/)|#|mailto:)/i, src: /^(?:https:\/\/|\/(?!\/))/i };

/** Yalnız yazı biçimleri geçer. Betik, stil, çerçeve ve olay özniteliği taşıyan metin kaydedilmez. */
export function safeHtml(html: string): boolean {
  if (/<!|<\?|\0/.test(html)) return false;
  const markup = /<(\/?)([a-z][a-z0-9]*)((?:\s+[a-z-]+(?:\s*=\s*"[^"<>]*")?)*)\s*\/?>/gi;
  if (html.replace(markup, '').includes('<')) return false;
  for (const [, closing, name, attributes] of html.matchAll(markup)) {
    const allowed = Object.hasOwn(TAGS, name.toLowerCase()) ? TAGS[name.toLowerCase()] : null;
    if (!allowed || (closing && attributes.trim())) return false;
    for (const [, key, value = ''] of attributes.matchAll(/([a-z-]+)(?:\s*=\s*"([^"]*)")?/gi)) {
      const attribute = key.toLowerCase();
      if (!allowed.includes(attribute)) return false;
      if ((attribute === 'href' || attribute === 'src') && !ADDRESS[attribute].test(value.trim())) return false;
    }
  }
  return true;
}

export const splitTags = (tags: string | null) => (tags ?? '').split(/[;,]/).map((tag) => tag.trim()).filter(Boolean);
/** Kategori ayrı kolonda durmaz: yazının ilk etiketidir. */
export const tagsWithCategory = (tags: string | null, category?: string) => category
  ? [category, ...splitTags(tags).filter((tag) => tag !== category)].join(',').slice(0, 500) : tags;

type Found = { page: Pick<BlogPage, 'id' | 'texts'>; text: BlogText } | null;
export type DraftTarget = { error: string; status: number } | { pageId: string | null; locale: string; old: BlogText | null };

/** Taslağın yazılacağı yazıyı ve dili seçer. Çeviri, aynı yazının başka dildeki metnidir. */
export function draftTarget(input: { locale?: string; translationOf?: string }, bySlug: Found, original: Found): DraftTarget {
  if (!input.translationOf) {
    if (bySlug && input.locale && bySlug.text.locale !== input.locale) return { error: 'kisa_ad_kullaniliyor', status: 409 };
    return { pageId: bySlug?.page.id ?? null, locale: bySlug?.text.locale ?? input.locale ?? DEFAULT_LOCALE, old: bySlug?.text ?? null };
  }
  if (!original) return { error: 'yazi_bulunamadi', status: 404 };
  const { locale } = input;
  if (!locale || locale === original.text.locale) return { error: 'gecersiz_istek', status: 422 };
  if (bySlug && (bySlug.page.id !== original.page.id || bySlug.text.locale !== locale)) return { error: 'kisa_ad_kullaniliyor', status: 409 };
  return { pageId: original.page.id, locale, old: original.page.texts.find((text) => text.locale === locale) ?? null };
}

const byLocale = (texts: BlogText[]) => [...texts].sort((a, b) => a.locale.localeCompare(b.locale, 'en'));

/** Onayın bağlandığı sürüm. Kapak ya da herhangi bir dildeki metin değişirse onay düşer. */
export function revision(page: Pick<BlogPage, 'featured_image' | 'texts'>): string {
  return createHash('sha256').update(JSON.stringify([page.featured_image, ...byLocale(page.texts).map((text) => [
    text.locale, text.title, text.slug, unpackHtml(text.content), text.summary, text.featured_image_alt,
    text.meta_title, text.meta_description, text.tags,
  ])])).digest('hex');
}

/** Yayını engelleyen eksikler. */
export function publicationGaps(page: Pick<BlogPage, 'featured_image' | 'texts'>): string[] {
  const gaps = new Set<string>();
  if (!page.featured_image) gaps.add('kapak_eksik');
  if (!page.texts.length) gaps.add('metin_eksik');
  for (const text of page.texts) {
    const html = unpackHtml(text.content);
    const words = html.replace(/<[^>]*>/g, ' ');
    if (!words.trim()) gaps.add('metin_eksik');
    if (!text.meta_description?.trim()) gaps.add('meta_aciklama');
    if (/lorem ipsum|\bTODO\b/i.test(`${text.title} ${html}`)) gaps.add('yer_tutucu');
    if (findRiskyTopics(`${text.title} ${text.summary ?? ''} ${words}`).some((topic) => topic.level === 'fail')) gaps.add('yasakli_konu');
  }
  return [...gaps];
}

export type Publication = { approval_hash: string | null; publish_at: string | null };

/** Zamanlama yalnız okunmuş ve eksiksiz yazı için açılır. */
export function scheduleProblem(page: BlogPage, publication: Publication | null, publishAt: Date, now: number): string | null {
  const delay = publishAt.getTime() - now;
  if (!(delay > 0 && delay <= MAX_DAYS * 86_400_000)) return 'gecersiz_yayin_zamani';
  if (publication?.approval_hash !== revision(page)) return 'onay_gerekli';
  return publicationGaps(page).length ? 'kalite_kapisi' : null;
}

/** Veritabanı saati UTC'dir ve kolonlar metin olarak okunur. */
export const utcIso = (value: string | Date) =>
  (value instanceof Date ? value : new Date(`${value.trim().replace(' ', 'T')}Z`)).toISOString();
export const utcSql = (value: Date) => value.toISOString().slice(0, 23).replace('T', ' ');

const COVER_TYPES = [
  { ext: 'webp', match: (b: Buffer) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' },
  { ext: 'png', match: (b: Buffer) => b.readUInt32BE(0) === 0x89504e47 },
  { ext: 'jpg', match: (b: Buffer) => b.readUInt16BE(0) === 0xffd8 },
];
export const coverType = (bytes: Buffer) => bytes.length > 32 ? COVER_TYPES.find((type) => type.match(bytes))?.ext ?? null : null;
