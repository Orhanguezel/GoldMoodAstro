import { toLocalizedPublicPath, ZODIAC_SIGNS, type PublicLocale } from '../i18n/localizedRoutes';

const LOCALES: PublicLocale[] = ['tr', 'en', 'de'];
const CORE_PATHS = ['/', '/consultants', '/blog', '/burclar', '/sinastri', '/tarot', '/numeroloji', '/yildizname', '/birth-chart'];

/** Yalnız kanonik adres bildirilir; yönlenen adres arama motorunda işe yaramaz. */
function publicUrl(siteUrl: string, locale: PublicLocale, path: string): string {
  const localized = toLocalizedPublicPath(locale, path);
  return `${siteUrl}/${locale}${localized === '/' ? '' : localized}`;
}

export function dailyZodiacUrls(siteUrl: string): string[] {
  return LOCALES.flatMap((locale) =>
    Object.keys(ZODIAC_SIGNS).map((sign) => publicUrl(siteUrl, locale, `/burclar/${sign}/bugun`)),
  );
}

export function coreUrls(siteUrl: string): string[] {
  return LOCALES.flatMap((locale) => CORE_PATHS.map((path) => publicUrl(siteUrl, locale, path)));
}
