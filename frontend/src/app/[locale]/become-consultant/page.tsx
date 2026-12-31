import React from 'react';
import BecomeConsultantPage from '@/components/containers/become-consultant/BecomeConsultantPage';
import type { Metadata } from 'next';
import { buildPageMetadata } from '@/seo/server';
import PageContainer from '@/components/common/PageContainer';
import BecomeConsultantHero from '@/components/common/public/BecomeConsultantHero';

type Props = {
  params: Promise<{ locale: string }>;
};

const META: Record<string, { title: string; description: string }> = {
  tr: { title: 'Danışman Başvurusu', description: 'Astroloji, tarot ve numeroloji danışmanları için başvuru sayfası. Uzmanlığınızı yazın, başvurunuzu çevrim içi gönderin.' },
  en: { title: 'Become a Consultant', description: 'Application page for astrology, tarot and numerology consultants. Describe your expertise and apply online.' },
  de: { title: 'Als Berater bewerben', description: 'Bewerbungsseite für Beratende in Astrologie, Tarot und Numerologie. Fachgebiet beschreiben und online bewerben.' },
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return buildPageMetadata({
    locale,
    pageKey: 'become-consultant',
    pathname: '/become-consultant',
    fallback: META[locale] ?? META.tr,
  });
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  return (
    <>
      <BecomeConsultantHero locale={locale} />
      <PageContainer width="wide" pad="none">
        <BecomeConsultantPage />
      </PageContainer>
    </>
  );
}
