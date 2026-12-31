/// <reference types="bun-types" />
// 31 Aralık 2026 arama kontrolü düzeltmeleri.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ZODIAC_SIGNS, type PublicLocale } from '../src/i18n/localizedRoutes';
import { fillTemplate } from '../src/seo/fillTemplate';
import { coreUrls, dailyZodiacUrls } from '../src/seo/indexnowUrls';
import { webApplicationSchema } from '../src/seo/toolSchemas';

const SITE = 'https://goldmoodastro.com';
const migration = readFileSync(
  join(import.meta.dir, '../../backend/src/db/sql/248_search_review_titles_and_guides.sql'),
  'utf8',
);

describe('burç başlıkları', () => {
  test('yer tutucu doldurulur, değeri olmayan ekrana çıkmaz', () => {
    expect(fillTemplate('{sign} Burcu', { sign: 'Koç' })).toBe('Koç Burcu');
    expect(fillTemplate('{x} Burcu', { sign: 'Koç' })).toBe('Burcu');
    expect(fillTemplate('{sign} Burcu')).toBe('{sign} Burcu');
  });

  test('göçteki başlık her dilde burcu taşır ve en uzun burçta 60 karakteri aşmaz', () => {
    const titles = [...migration.matchAll(/'\$\."burclar-sign"\.title', '([^']+)'/g)].map((m) => m[1]);
    const descriptions = [...migration.matchAll(/'\$\."burclar-sign"\.description', '([^']+)'/g)].map((m) => m[1]);
    expect(titles).toHaveLength(3);
    expect(descriptions).toHaveLength(3);
    for (const text of [...titles, ...descriptions]) expect(text).toContain('{sign}');
    for (const title of titles) expect(fillTemplate(title, { sign: 'Sagittarius' }).length).toBeLessThanOrEqual(60);
    for (const text of descriptions) expect(fillTemplate(text, { sign: 'Sagittarius' }).length).toBeLessThanOrEqual(165);
  });
});

describe('yayınlanan adresler', () => {
  const sitemapSign = (locale: PublicLocale) =>
    ({ tr: '/tr/burclar/koc/bugun', en: '/en/zodiac-signs/aries/today', de: '/de/sternzeichen/widder/heute' })[locale];

  test('IndexNow yalnız kanonik adres bildirir', () => {
    const daily = dailyZodiacUrls(SITE);
    expect(daily).toHaveLength(Object.keys(ZODIAC_SIGNS).length * 3);
    expect(new Set(daily).size).toBe(daily.length);
    for (const locale of ['tr', 'en', 'de'] as const) expect(daily).toContain(`${SITE}${sitemapSign(locale)}`);
    expect(coreUrls(SITE)).toContain(`${SITE}/tr/danismanlar`);
    expect(coreUrls(SITE)).toContain(`${SITE}/tr`);
    expect(coreUrls(SITE).some((url) => url.endsWith('/'))).toBe(false);
  });

  test('araç şeması sayfanın kanonik adresini verir', () => {
    const schema = webApplicationSchema({ siteUrl: SITE, locale: 'tr', path: '/birth-chart', name: 'x', description: 'y' });
    expect((schema as Record<string, unknown>).url).toBe(`${SITE}/tr/dogum-haritasi`);
  });
});
