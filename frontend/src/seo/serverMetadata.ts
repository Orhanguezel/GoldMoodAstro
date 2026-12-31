// =============================================================
// FILE: src/seo/serverMetadata.ts
// goldmoodastro – Server Metadata Builder (DB-driven locales/default)
//   - Active locales: site_settings.app_locales (DB)
//   - Default locale: getDefaultLocale() (DB)
//   - Canonical + hreflang SSR tek kaynak (alternates)
//   - GLOBAL defaults (locale='*') first-class
//   - NO hardcoded locale unions
// =============================================================
import 'server-only';

import { fillTemplate } from './fillTemplate';

import type { Metadata } from 'next';
import { headers } from 'next/headers';

import { fetchSetting, fetchActiveLocales, getDefaultLocale, type JsonLike } from '@/i18n/server';

import {
  FALLBACK_LOCALE,
  absUrlJoin,
  asBool,
  asObj,
  asStr,
  asStrArr,
  localizedPath,
  normLocaleShort,
  normPath,
  normalizeLocalhostOrigin,
  stripTrailingSlash,
  uniq,
} from '@/integrations/shared';

/**
 * ✅ Server runtime base URL (proxy-safe).
 * Priority:
 *  1) NEXT_PUBLIC_SITE_URL (varsa sabit)
 *  2) x-forwarded-proto + x-forwarded-host
 *  3) host + https (fallback)
 */
async function getRuntimeBaseUrl(): Promise<string> {
  // 1) env (deterministic)
  const env = stripTrailingSlash(String(process.env.NEXT_PUBLIC_SITE_URL || '').trim());
  if (env) return normalizeLocalhostOrigin(env);

  // 2) DB (site_settings.public_base_url, locale='*')
  const publicBase = await fetchSetting('public_base_url', '*', { revalidate: 600 });
  const fromDb = stripTrailingSlash(String(publicBase?.value || '').trim());
  if (fromDb && /^https?:\/\//i.test(fromDb)) return normalizeLocalhostOrigin(fromDb);

  const h = await headers();

  const xfProto = String(h.get('x-forwarded-proto') || '')
    .split(',')[0]
    ?.trim();
  const xfHost = String(h.get('x-forwarded-host') || '')
    .split(',')[0]
    ?.trim();

  const host = xfHost || String(h.get('host') || '').trim();
  const proto = (xfProto || 'https').trim();

  if (host) return normalizeLocalhostOrigin(stripTrailingSlash(`${proto}://${host}`));

  return 'http://localhost:3000';
}

/**
 * Convert to OpenGraph locale format:
 * - "pt-br" -> "pt_BR"
 * - "de"    -> "tr_TR" (region yoksa LANG_LANG)
 */
function toOgLocale(l: string): string {
  const raw = String(l || '').trim();
  if (!raw) return `${FALLBACK_LOCALE}_${FALLBACK_LOCALE.toUpperCase()}`;

  const normalized = raw.replace('_', '-').toLowerCase();
  const [langRaw, regionRaw] = normalized.split('-');

  const lang = (langRaw || FALLBACK_LOCALE).toLowerCase().slice(0, 2);
  const region = (regionRaw || '').toUpperCase();

  return `${lang}_${region || lang.toUpperCase()}`;
}

/** Path normalization: starts with / and has no trailing slash outside root. */
// normPath imported from helpers

// localizedPath + absUrlJoin imported from helpers (App Router: always "/{locale}/...")

/* -------------------- SEO fetch (GLOBAL '*' aware, deterministic) -------------------- */

async function resolveActiveLocales(provided?: string[]) {
  const list = provided && provided.length ? provided : await fetchActiveLocales();
  const normalized = uniq(list.map((l) => normLocaleShort(l, FALLBACK_LOCALE))).filter(Boolean);
  if (!normalized.length) normalized.push(FALLBACK_LOCALE);
  return normalized;
}

/**
 * NEW STANDARD: fallback rule for seo/site_seo
 * Priority:
 *  1) requested locale
 *  2) global '*' before falling back to another locale
 *  3) default locale
 *  4) optional other active locales
 */
function buildSeoLocaleTryOrder(args: {
  requestedLocale: string;
  defaultLocale: string;
  activeLocales: string[];
}): string[] {
  const req = normLocaleShort(args.requestedLocale, FALLBACK_LOCALE);
  const def = normLocaleShort(args.defaultLocale, FALLBACK_LOCALE);

  const act = uniq((args.activeLocales || []).map((l) => normLocaleShort(l, def))).filter(Boolean);

  // requested -> '*' -> default -> others -> fallback
  return uniq([req, '*', def, ...act, FALLBACK_LOCALE].filter(Boolean));
}

async function fetchSeoRowWithFallback(locale: string, providedActiveLocales?: string[]) {
  const loc = normLocaleShort(locale, FALLBACK_LOCALE);

  // key priority: seo -> site_seo
  const tryKeys = ['seo', 'site_seo'] as const;

  const defaultLocale = await getDefaultLocale();
  const activeLocales = await resolveActiveLocales(providedActiveLocales);

  const tryLocales = buildSeoLocaleTryOrder({
    requestedLocale: loc,
    defaultLocale,
    activeLocales,
  });

  // Key first (seo > site_seo), then locale.
  for (const k of tryKeys) {
    for (const l of tryLocales) {
      const row = await fetchSetting(k, l, { revalidate: 600 });
      if (row?.value != null) return row;
    }
  }

  return null;
}

export async function fetchSeoObject(
  locale: string,
  providedActiveLocales?: string[],
): Promise<Record<string, any>> {
  const row = await fetchSeoRowWithFallback(locale, providedActiveLocales);
  const v = row?.value as JsonLike;
  const obj = asObj(v);
  return obj ?? {};
}

export async function fetchSeoPageObject(
  locale: string,
  pageKey: string,
): Promise<Record<string, any>> {
  const key = String(pageKey || '').trim();
  if (!key) return {};

  const defaultLocale = await getDefaultLocale();
  const activeLocales = await resolveActiveLocales();
  const tryLocales = buildSeoLocaleTryOrder({
    requestedLocale: locale,
    defaultLocale,
    activeLocales,
  });

  for (const l of tryLocales) {
    const row = await fetchSetting('seo_pages', l, { revalidate: 600 });
    const pages = asObj(row?.value);
    const page = asObj(pages?.[key]);
    if (page) return page;
  }

  return {};
}

export function mergeSeoPageIntoSeo(
  seo: Record<string, any>,
  pageSeo: Record<string, any>,
): Record<string, any> {
  const title = asStr(pageSeo.title);
  const description = asStr(pageSeo.description);
  const ogImage = asStr(pageSeo.og_image);
  const noIndex = asBool(pageSeo.no_index);

  const openGraph = asObj(seo.open_graph) || {};
  const robots = asObj(seo.robots) || {};

  return {
    ...seo,
    ...(title ? { title_default: title } : {}),
    ...(description ? { description } : {}),
    open_graph: {
      ...openGraph,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
    robots: {
      ...robots,
      ...(typeof noIndex === 'boolean' ? { noindex: noIndex } : {}),
    },
  };
}

/* -------------------- DRY one-liner helper (FAZ 27 SEO refactor) -------------------- */

/**
 * Produces full Metadata in one call: `seo_pages.{pageKey}` overlay + global `site_seo` fallback.
 *
 * Usage inside each page's `generateMetadata`:
 * ```ts
 * export async function generateMetadata({ params }): Promise<Metadata> {
 *   const { locale } = await params;
 *   return buildPageMetadata({
 *     locale,
 *     pageKey: 'pricing',
 *     pathname: '/pricing',
 *     fallback: { title: 'Pricing', description: '...' }, // used when DB is empty
 *   });
 * }
 * ```
 *
 * Replaces fetchSeoObject + fetchSeoPageObject + merge + build.
 *
 * Priority order:
 * 1. `seo_pages.{pageKey}` (admin'den DB'de doldurulan)
 * 2. `args.fallback` page baseline text
 * 3. global `site_seo` (genel default)
 * 4. siteName + default boilerplate (en son fallback)
 */
export async function buildPageMetadata(args: {
  locale: string;
  pageKey: string;
  pathname?: string;
  activeLocales?: string[];
  fallback?: { title?: string; description?: string; ogImage?: string };
  /** Panel metnindeki `{ad}` yer tutucularının değerleri, ör. `{ sign: 'Koç' }`. */
  vars?: Record<string, string>;
}): Promise<Metadata> {
  const [seo, pageSeoRaw] = await Promise.all([
    fetchSeoObject(args.locale, args.activeLocales),
    fetchSeoPageObject(args.locale, args.pageKey),
  ]);

  // Fill empty DB fields with page fallback text.
  const pageSeo: Record<string, any> = {
    ...pageSeoRaw,
    title: fillTemplate(asStr(pageSeoRaw.title) || args.fallback?.title || '', args.vars),
    description: fillTemplate(asStr(pageSeoRaw.description) || args.fallback?.description || '', args.vars),
    og_image: asStr(pageSeoRaw.og_image) || args.fallback?.ogImage || '',
  };

  return buildMetadataFromSeo(mergeSeoPageIntoSeo(seo, pageSeo), {
    locale: args.locale,
    pathname: args.pathname,
    activeLocales: args.activeLocales,
  });
}

/* -------------------- Metadata builder -------------------- */

type BuildMetadataArgs = {
  locale: string;
  pathname?: string; // locale-prefixsiz path: "/" veya "/blog"
  activeLocales?: string[];
};

const TITLE_MAX = 60;

export async function buildMetadataFromSeo(
  seo: Record<string, any>,
  args: BuildMetadataArgs,
): Promise<Metadata> {
  const baseUrl = await getRuntimeBaseUrl();

  const active = await resolveActiveLocales(args.activeLocales);
  const defaultLocale = await getDefaultLocale();
  const locale = normLocaleShort(args.locale, FALLBACK_LOCALE);

  // Defaults (DB-driven)
  const siteName = asStr(seo.site_name) || 'GoldMoodAstro';
  const titleDefault = asStr(seo.title_default) || siteName;
  // Page-level metadata must be final/absolute. Returning another template here
  // lets the root layout append the brand a second time when the DB title already
  // contains it ("GoldMoodAstro … | GoldMoodAstro"). Titles without the brand
  // still receive it exactly once.
  const normalizedTitle = titleDefault.trim().toLocaleLowerCase('en-US');
  const normalizedSiteName = siteName.trim().toLocaleLowerCase('en-US');
  // Marka eki başlığı 60 karakterin üzerine taşıyorsa eklenmez: Google uzun
  // başlığı keser ve kesilen kısım asıl anahtar kelime olur (SEO katalog
  // 2026-10-03: 66-73 karakterlik başlıklar).
  const withBrand = `${titleDefault} | ${siteName}`;
  const finalTitle = normalizedTitle.includes(normalizedSiteName) || withBrand.length > TITLE_MAX
    ? titleDefault
    : withBrand;
  const rawDescription =
    asStr(seo.description) ||
    asStr(seo.description_default) ||
    asStr(seo.site_description) ||
    '';

  const description =
    rawDescription ||
    (locale === 'de'
      ? "GoldMoodAstro — Entdecken Sie sich selbst durch Astrologie, Tarot und spirituelles Coaching. Jetzt Sitzung buchen."
      : locale === 'tr'
        ? "GoldMoodAstro - connect with expert consultants for astrology, tarot and spiritual coaching. Start your session now."
        : "GoldMoodAstro — Connect with expert consultants for astrology, tarot, and spiritual coaching. Start your session now.");

  // Open Graph
  const og = asObj(seo.open_graph) || {};
  const ogType = (asStr(og.type) || 'website') as any;

  // ✅ SINGLE SOURCE: og.images[]
  // Legacy support: og.image varsa images[0] gibi davran
  const legacyOne = asStr(og?.image);
  const ogImages = uniq([...(legacyOne ? [legacyOne] : []), ...asStrArr(og?.images)])
    .map((u) => absUrlJoin(baseUrl, u))
    .filter(Boolean);

  // Twitter
  const tw = asObj(seo.twitter) || {};
  const twitterCard = (asStr(tw.card) || 'summary_large_image') as any;
  const twitterSite = asStr(tw.site);
  const twitterCreator = asStr(tw.creator);

  // Robots
  const rb = asObj(seo.robots) || {};
  const robotsNoindex = asBool(rb.noindex) ?? false;
  const robotsIndex = asBool(rb.index) ?? true;
  const robotsFollow = asBool(rb.follow) ?? true;

  const pathname = normPath(args.pathname);

  // ✅ canonical SSR tek kaynak
  const canonical = absUrlJoin(baseUrl, localizedPath(locale, pathname, defaultLocale));

  // ✅ hreflang SSR tek kaynak
  const languages: Record<string, string> = {};
  for (const l of active) {
    languages[l] = absUrlJoin(baseUrl, localizedPath(l, pathname, defaultLocale));
  }
  languages['x-default'] = absUrlJoin(baseUrl, localizedPath(defaultLocale, pathname, defaultLocale));

  const ogLocale = toOgLocale(locale);
  const ogAltLocales = active
    .filter((l) => normLocaleShort(l, FALLBACK_LOCALE) !== normLocaleShort(locale, FALLBACK_LOCALE))
    .map((l) => toOgLocale(l));

  const metadata: Metadata = {
    metadataBase: new URL(baseUrl),

    title: { absolute: finalTitle },
    ...(description ? { description } : {}),

    alternates: {
      canonical,
      languages,
    },

    // ✅ og:url = canonical (SSR)
    openGraph: {
      type: ogType,
      siteName,
      url: canonical,
      title: titleDefault,
      ...(description ? { description } : {}),
      locale: ogLocale,
      ...(ogAltLocales.length ? { alternateLocale: ogAltLocales } : {}),
      ...(ogImages.length ? { images: ogImages.map((url) => ({ url })) } : {}),
    },

    twitter: {
      card: twitterCard,
      ...(twitterSite ? { site: twitterSite } : {}),
      ...(twitterCreator ? { creator: twitterCreator } : {}),
      ...(ogImages[0] ? { images: [ogImages[0]] } : {}),
    },

    robots: robotsNoindex
      ? { index: false, follow: false }
      : { index: robotsIndex, follow: robotsFollow },
  };

  return metadata;
}
