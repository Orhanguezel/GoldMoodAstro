import type { Metadata } from 'next';
import { Suspense } from 'react';

import PricingPageClient from './PricingPageClient';
import PageContainer from '@/components/common/PageContainer';
import SeoLandingArticle from '@/components/seo/SeoLandingArticle';
import JsonLd from '@/seo/JsonLd';
import { graph } from '@/seo/jsonld';
import { pricingOfferCatalogSchema } from '@/seo/toolSchemas';

type Props = {
  params: Promise<{ locale: string }>;
};

import { buildPageMetadata } from '@/seo/server';
import { localizedPath } from '@/integrations/shared';
import { getServerApiBase } from '@/i18n/apiBase.server';
import { parsePublicSubscriptionPlans } from '@/integrations/rtk/public/subscriptionPlans';
import { localizedPageOgUrl, withLocalizedPageOg } from '@/lib/og/pageOgMetadata';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const metadata = await buildPageMetadata({ locale, pageKey: 'pricing', pathname: '/pricing' });
  return withLocalizedPageOg(metadata, localizedPageOgUrl(locale, '/pricing'), 'GoldMoodAstro Services and Pricing');
}

async function getPublicPlans() {
  try {
    const response = await fetch(`${getServerApiBase().replace(/\/+$/, '')}/subscriptions/plans`, {
      next: { revalidate: 300 },
    });
    return response.ok ? parsePublicSubscriptionPlans(await response.json()) : null;
  } catch {
    return null;
  }
}

export default async function PricingPage({ params }: Props) {
  const { locale } = await params;
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://goldmoodastro.com').replace(/\/$/, '');

  const plans = await getPublicPlans();
  const url = `${siteUrl}${localizedPath(locale, '/pricing', 'tr')}`;
  const name = locale === 'tr' ? 'Abonelik ve Seans Fiyatları' : locale === 'de' ? 'Abo- und Sitzungspreise' : 'Subscription and Session Pricing';
  const page = {
    '@type': 'WebPage',
    '@id': `${url}#webpage`,
    url,
    name,
    inLanguage: locale,
    ...(plans?.length ? { mainEntity: { '@id': `${url}#offer-catalog` } } : {}),
  };

  return (
    <Suspense fallback={null}>
      <PageContainer verticalPadding="large">
        <JsonLd id="pricing-page-schema" data={graph(plans?.length ? [page, pricingOfferCatalogSchema(url, siteUrl, locale, name, plans)] : [page])} />
        {/* Araç önce, uzun editoryal içerik sonra (2026-07-20 müşteri talebi):
            önceki sırada kullanıcı aracı görmek için ~4000px metin geçmek zorundaydı. */}
        <PricingPageClient locale={locale} initialPlans={plans} />
        <SeoLandingArticle type="pricing" locale={locale} includeArticleSchema={false} />
      </PageContainer>
    </Suspense>
  );
}
