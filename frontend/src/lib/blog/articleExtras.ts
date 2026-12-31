export type ArticleQuestion = { question: string; answer: string };

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’' };

const plainText = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:#(\d+)|([a-z]+));/gi, (whole, code, name) => (code ? String.fromCodePoint(Number(code)) : ENTITIES[name.toLowerCase()] ?? whole))
    .replace(/\s+/g, ' ')
    .trim();

/** Yazının kendi soruları: soru işaretiyle biten h3 başlığı ve hemen altındaki paragraf. */
export function articleQuestions(html: string): ArticleQuestion[] {
  return [...html.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>\s*<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map(([, question, answer]) => ({ question: plainText(question), answer: plainText(answer) }))
    .filter(({ question, answer }) => question.endsWith('?') && answer);
}

/**
 * Yazıdan sonraki yazılar, listenin sonunda başa dönerek. Yalnız en yeniler
 * gösterilirse eski yazılara hiçbir yazıdan bağlantı kalmaz.
 */
export function followingPosts<T extends { slug?: string | null }>(posts: T[], slug: string, count = 5): T[] {
  const listed = posts.filter((post) => post.slug);
  const at = listed.findIndex((post) => post.slug === slug);
  return [...listed.slice(at + 1), ...listed.slice(0, Math.max(at, 0))].slice(0, count);
}
