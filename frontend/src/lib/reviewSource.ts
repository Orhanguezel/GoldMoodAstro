/** Başka platformdan taşınan yorumun kaynak alan adı; yorum burada yazıldıysa null. */
export function reviewSource(profileHref: string | null | undefined): string | null {
  const href = String(profileHref ?? '').trim();
  if (!/^https?:\/\//i.test(href)) return null;
  try {
    const host = new URL(href).hostname.replace(/^www\./, '');
    return host === 'goldmoodastro.com' || host.endsWith('.goldmoodastro.com') ? null : host;
  } catch {
    return null;
  }
}

const SOURCE_LABEL: Record<string, string> = { tr: 'Kaynak', en: 'Source', de: 'Quelle' };

export function reviewSourceText(profileHref: string | null | undefined, locale: string): string | null {
  const source = reviewSource(profileHref);
  return source ? `${SOURCE_LABEL[locale] ?? SOURCE_LABEL.en}: ${source}` : null;
}
