import type { Metadata } from 'next';

import ConsultantList from '@/components/containers/consultant/ConsultantList';
import { FUNNEL_CONFIG, type FunnelFeature } from '@/components/common/funnel.config';
import type { ConsultantPublic } from '@/integrations/rtk/public/consultants.public.endpoints';
import JsonLd from '@/seo/JsonLd';
import { breadcrumbSchema, graph, itemList } from '@/seo/jsonld';

type Props = {
  params: Promise<{ locale: string }>;
  searchParams?: Promise<{ expertise?: string; topic?: string }>;
};
import { buildPageMetadata } from '@/seo/server';
import { fetchSetting } from '@/i18n/server';
import { localizedPath } from '@/integrations/shared';
import { localizedPageOgUrl, withLocalizedPageOg } from '@/lib/og/pageOgMetadata';
import PageContainer from '@/components/common/PageContainer';
import Banner from '@/layout/banner/Breadcrum';
import SeoLandingArticle from '@/components/seo/SeoLandingArticle';

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8094/api').replace(/\/$/, '');
const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://goldmoodastro.com').replace(/\/$/, '');

function absoluteUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  if (/^https?:\/\//i.test(url)) return url;
  return `${SITE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
}

async function getConsultants(params: { expertise?: string; limit?: number; locale?: string }): Promise<ConsultantPublic[]> {
  const qs = new URLSearchParams();
  qs.set('light', '1');
  qs.set('limit', String(params.limit ?? 12));
  if (params.locale) qs.set('locale', params.locale);
  if (params.expertise) qs.set('expertise', params.expertise);

  try {
    const res = await fetch(`${API_BASE}/consultants?${qs.toString()}`, {
      next: { revalidate: 300 },
      headers: params.locale
        ? { 'Accept-Language': params.locale, 'x-locale': params.locale }
        : undefined,
    });
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json) ? json : (json?.data ?? []);
  } catch {
    return [];
  }
}

// Kart rozetleri ilk boyamada ham slug ("birth_chart") görünüyordu: etiketler
// yalnız istemci sorgusundan geliyordu. SSR'da da çöz — SEO ve ilk paint doğru olsun.
async function getExpertiseLabels(locale: string): Promise<Record<string, string>> {
  try {
    const res = await fetch(`${API_BASE}/service-categories?locale=${encodeURIComponent(locale)}`, {
      next: { revalidate: 3600 },
    });
    if (!res.ok) return {};
    const json = await res.json();
    const data = json?.data ?? json;
    if (!Array.isArray(data)) return {};
    return Object.fromEntries(
      data.filter((c: any) => c?.slug && c?.name).map((c: any) => [String(c.slug), String(c.name)]),
    );
  } catch {
    return {};
  }
}

function localeFallbackTitle(locale: string) {
  if (locale === 'tr') return 'Astroloji ve Tarot Danışmanları';
  if (locale === 'de') return 'Geprüfte Astrologen und Berater';
  return 'Verified Astrologers and Consultants';
}

function readSettingLabel(value: unknown, locale: string): string {
  const parsed = (() => {
    if (typeof value !== 'string') return value;
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  })();

  if (typeof parsed === 'string') return parsed.trim();
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return '';

  const label = (parsed as any).label;
  if (label && typeof label === 'object' && !Array.isArray(label)) {
    return (
      String(label[locale] || label.en || (locale === 'tr' ? label.tr : '') || '')
        .trim()
    );
  }

  return String((parsed as any)[locale] || (parsed as any).en || (locale === 'tr' ? (parsed as any).tr : '') || '').trim();
}

async function getConsultantsPageTitle(locale: string) {
  const fallback = localeFallbackTitle(locale);
  const row = await fetchSetting('ui_consultantbrowse_page_title', locale, { revalidate: 600 });
  return readSettingLabel(row?.value, locale) || fallback;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const metadata = await buildPageMetadata({
    locale, pageKey: 'consultants', pathname: '/consultants', fallback: { title: localeFallbackTitle(locale) },
  });
  return withLocalizedPageOg(metadata, localizedPageOgUrl(locale, '/consultants'), localeFallbackTitle(locale));
}

export default async function ConsultantsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const sp = searchParams ? await searchParams : {};
  // T28-4 — topic -> expertise mapping for funnel redirects.
  const topic = (sp.topic || '').trim() as FunnelFeature;
  const topicCfg = topic && topic in FUNNEL_CONFIG ? FUNNEL_CONFIG[topic] : null;
  const initialExpertise = (sp.expertise || topicCfg?.expertise || '').trim();

  const headlineRequest = topicCfg
    ? (locale === 'tr' ? topicCfg.headlineTr : topicCfg.headlineEn)
    : getConsultantsPageTitle(locale);
  const [headline, consultants, expertiseLabels] = await Promise.all([
    headlineRequest,
    getConsultants({ expertise: initialExpertise, limit: 12, locale }),
    getExpertiseLabels(locale),
  ]);
  const listUrl = `${SITE_URL}${localizedPath(locale, '/consultants', 'tr')}`;
  const graphItems = [
    {
      '@type': 'CollectionPage',
      '@id': `${listUrl}#webpage`,
      url: listUrl,
      name: headline,
      inLanguage: locale,
    },
    breadcrumbSchema([
      { name: 'GoldMoodAstro', item: `${SITE_URL}/${locale}` },
      { name: headline, item: listUrl },
    ]),
  ];
  const itemListSchema = consultants.length
    ? itemList({
        url: listUrl,
        name: 'GoldMoodAstro Consultants',
        items: consultants.map((consultant, index) => ({
          name: consultant.full_name || 'GoldMoodAstro Consultant',
          url: `${listUrl}/${encodeURIComponent(consultant.slug || consultant.id)}`,
          image: absoluteUrl(consultant.avatar_url),
          position: index + 1,
          rating: {
            value: Number(consultant.rating_avg || 0),
            count: Number(consultant.rating_count || 0),
          },
        })),
      })
    : null;
  if (itemListSchema) graphItems.push(itemListSchema);

  return (
    <>
      <Banner title={headline} />
      <PageContainer width="default" pad="afterBanner">
        <JsonLd id="consultants-schema" data={graph(graphItems)} />
        <ConsultantList
          locale={locale}
          initialExpertise={initialExpertise}
          initialData={consultants}
          initialExpertiseLabels={expertiseLabels}
        />
        {/* 2026-07-20: liste sayfasi 316 kelimeydi; danisman secme rehberi eklendi.
            Liste once, editoryal icerik altinda (diger landing sayfalariyla ayni kalip). */}
        <SeoLandingArticle type="consultants" locale={locale} includeArticleSchema={false} />
      </PageContainer>
    </>
  );
}
