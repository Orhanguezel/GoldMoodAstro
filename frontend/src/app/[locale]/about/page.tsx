import type { Metadata } from 'next';
import AboutPageContent from '@/components/containers/about/AboutPageContent';
import PageContainer from '@/components/common/PageContainer';
import Banner from '@/layout/banner/Breadcrum';
import PageFaqSection from '@/components/seo/PageFaqSection';
import { aboutFaq } from '@/components/seo/trustFaq';
import { getCompanyFacts } from '@/lib/companyFacts.server';
import { localizedPath } from '@/integrations/shared';
import { localizedPageOgUrl } from '@/lib/og/pageOgMetadata';
import { fetchUiStrings } from '@/i18n/fetchUiStrings.server';
import JsonLd from '@/seo/JsonLd';

type Props = {
  params: Promise<{ locale: string }>;
};

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://goldmoodastro.com').replace(/\/$/, '');

const META = {
  tr: {
    title: 'GoldMoodAstro Hakkında | Danışmanlar ve Yöntem',
    description:
      'GoldMoodAstro’nun kuruluşunu, astroloji hesaplarında Swiss Ephemeris kullanımını ve danışman profillerinde görebileceğiniz doğrulama ve seans bilgilerini okuyun.',
    banner: 'GoldMoodAstro Hakkında',
    exampleTitle: 'Doğum haritası örneği · Şehir değişince ne olur?',
    example: 'GoldMoodAstro ile 1 Aralık 2026 saat 12.00 için iki örnek hesap yaptık. Ankara’da yükselen 10,16° Kova, İstanbul’da 4,35° Kova çıktı. Saat ve burç aynı kalırken yükselenin derecesi şehirle değişti.',
    calculator: 'Doğum haritası hesaplayıcısı',
  },
  en: {
    title: 'About GoldMoodAstro: Mission and Trust',
    description:
      'Learn about GoldMoodAstro, our founder story, consultant verification approach and responsible spiritual guidance experience.',
    banner: 'About',
    exampleTitle: 'Birth chart example · What changes with the city?',
    example: 'We calculated two sample charts in GoldMoodAstro for December 1, 2026, at noon Türkiye time. The ascendant was 10.16° Aquarius in Ankara and 4.35° Aquarius in Istanbul. The time and sign stayed the same while the degree changed with the city.',
    calculator: 'Birth chart calculator',
  },
  de: {
    title: 'Über GoldMoodAstro: Mission und Vertrauen',
    description:
      'Erfahren Sie mehr über GoldMoodAstro, unsere Gründerstory, Beraterprüfung und verantwortungsvolle spirituelle Beratung.',
    banner: 'Über uns',
    exampleTitle: 'Horoskopbeispiel · Was ändert sich mit der Stadt?',
    example: 'Für den 1. Dezember 2026 um 12 Uhr türkischer Zeit haben wir mit GoldMoodAstro zwei Beispiele berechnet. In Ankara lag der Aszendent bei 10,16° Wassermann, in Istanbul bei 4,35° Wassermann. Uhrzeit und Zeichen blieben gleich, der Grad änderte sich mit der Stadt.',
    calculator: 'Geburtshoroskop berechnen',
  },
} as const;

function copyFor(locale: string) {
  if (locale === 'tr' || locale === 'de') return META[locale];
  return META.en;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const copy = copyFor(locale);
  const canonical = `${SITE_URL}${localizedPath(locale, '/about', 'tr')}`;
  const ogImage = localizedPageOgUrl(locale, '/about');
  return {
    title: { absolute: copy.title },
    description: copy.description,
    alternates: {
      canonical,
      languages: {
        tr: `${SITE_URL}${localizedPath('tr', '/about', 'tr')}`,
        en: `${SITE_URL}${localizedPath('en', '/about', 'tr')}`,
        de: `${SITE_URL}${localizedPath('de', '/about', 'tr')}`,
        'x-default': `${SITE_URL}${localizedPath('tr', '/about', 'tr')}`,
      },
    },
    openGraph: {
      title: copy.title,
      description: copy.description,
      url: canonical,
      siteName: 'GoldMoodAstro',
      type: 'website',
      images: [{ url: ogImage, width: 1200, height: 630, alt: copy.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: copy.title,
      description: copy.description,
      images: [ogImage],
    },
  };
}

export default async function AboutPage({ params }: Props) {
  const { locale } = await params;
  const copy = copyFor(locale);
  const canonical = `${SITE_URL}${localizedPath(locale, '/about', 'tr')}`;
  const [company, example] = await Promise.all([getCompanyFacts(), fetchUiStrings(locale, {
    ui_about_chart_example_title: copy.exampleTitle,
    ui_about_chart_example_text: copy.example,
    ui_about_chart_example_link: copy.calculator,
  })]);
  const faq = aboutFaq(locale, company);

  return (
    <>
      <JsonLd id="about-page-schema" data={{
        '@context': 'https://schema.org',
        '@type': 'AboutPage',
        '@id': `${canonical}#webpage`,
        url: canonical,
        name: copy.banner,
        inLanguage: locale,
        mainEntity: { '@id': `${SITE_URL}/#org` },
      }} />
      <Banner title={copy.banner} />
      <PageContainer pad="afterBanner">
        <AboutPageContent />
        <section className="mx-auto mt-10 max-w-4xl rounded-3xl border border-(--gm-border-soft) bg-(--gm-surface) p-7 md:p-10">
          <h2 className="font-serif text-2xl text-(--gm-text)">{example.ui_about_chart_example_title}</h2>
          <p className="mt-4 leading-relaxed text-(--gm-text-dim)">{example.ui_about_chart_example_text}</p>
          <a className="mt-4 inline-block text-(--gm-text) underline underline-offset-4" href={localizedPath(locale, '/birth-chart', 'tr')}>
            {example.ui_about_chart_example_link}
          </a>
        </section>
        <PageFaqSection id="about-faq" items={faq.items} title={faq.title} eyebrow={faq.eyebrow} />
      </PageContainer>
    </>
  );
}
