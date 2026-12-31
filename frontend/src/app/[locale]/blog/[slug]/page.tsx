import React from 'react';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import Banner from '@/layout/banner/Breadcrum';
import { CMS_FALLBACK_CSS, downgradeH1ToH2, extractHtmlFromAny, safeStr, stripLeadingTitleHeading, titleFromSlug, excerpt } from '@/integrations/shared';
import { normPath, absUrlJoin, localizePath } from '@/integrations/shared';
import { buildMetadataFromSeo, fetchSeoObject, fetchCustomPagePublicBySlug } from '@/seo/server';
import { fetchCustomPagesPublicByModule } from '@/seo/serverPageData';
import JsonLd from '@/seo/JsonLd';
import { articleSchema, breadcrumbSchema, faqSchema, graph } from '@/seo/jsonld';
import FaqAccordion from '@/components/common/FaqAccordion';
import AuthorBio from '@goldmood/shared-ui/content/AuthorBio';
import BlogShareBar from '@/components/containers/blog/BlogShareBar';
import BlogRelatedPosts from '@/components/containers/blog/BlogRelatedPosts';
import { getServerApiBase } from '@/i18n/apiBase.server';
import Link from 'next/link';
import { fetchUiStrings } from '@/i18n/fetchUiStrings.server';
import { localizeHtmlLinks, toLocalizedPublicPath, type PublicLocale } from '@/i18n/localizedRoutes';
import { relatedToolsForBlog } from '@/lib/blog/relatedTools';
import { articleQuestions, followingPosts } from '@/lib/blog/articleExtras';

type PageProps = {
  params: Promise<{ locale: string; slug: string }>;
};

type BlogAuthor = {
  id: string;
  slug?: string | null;
  full_name?: string | null;
  avatar_url?: string | null;
  headline?: string | null;
  bio?: string | null;
  expertise?: string[] | null;
};

async function fetchBlogAuthor(id: string, locale: string): Promise<BlogAuthor | null> {
  const authorId = safeStr(id);
  if (!authorId) return null;

  try {
    const apiBase = getServerApiBase().replace(/\/+$/, '');
    const response = await fetch(
      `${apiBase}/consultants/${encodeURIComponent(authorId)}`,
      {
        headers: { 'accept-language': locale },
        next: { revalidate: 300 },
      },
    );
    if (!response.ok) return null;
    const payload = await response.json();
    return (payload?.data ?? payload) as BlogAuthor;
  } catch {
    return null;
  }
}

const EXPERTISE_LABELS: Record<string, string> = {
  astrology: 'Astroloji',
  birth_chart: 'Doğum Haritası',
  energy_healing: 'Enerji Çalışmaları',
  reiki: 'Reiki',
  bilincalti_donusum: 'Bilinçaltı Dönüşüm',
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const p = (await params) as { locale: string; slug: string };
  const locale = safeStr(p?.locale) || 'de';
  const slug = safeStr(p?.slug);

  const pathname = normPath(`/blog/${slug || ''}`);

  const [seo, page] = await Promise.all([
    fetchSeoObject(locale),
    slug ? fetchCustomPagePublicBySlug({ slug, locale }) : Promise.resolve(null),
  ]);

  // 2026-07-20: kontrol generateMetadata'da YAPILMALI.
  // [locale]/layout.tsx children'i <Suspense> icine sariyor; Next once kabugu
  // gonderiyor ve HTTP 200 o anda kesinlesiyor. Sayfa govdesinde cagrilan
  // notFound() bu yuzden 404 URETEMIYOR (yalnizca dogru ekrani render ediyor).
  // generateMetadata streaming BASLAMADAN once calistigi icin buradaki
  // notFound() gercek 404 dondurur.
  if (!page) notFound();
  // Yazı başka dildeki kısa adıyla istenirse kendi adresine gider. Aksi halde aynı metin iki adreste açılır.
  if (page.slug && page.slug !== slug) permanentRedirect(`/${locale}/blog/${encodeURIComponent(page.slug)}`);

  const base = await buildMetadataFromSeo(seo, { locale, pathname });

  const pageTitle =
    safeStr(page?.meta_title) || safeStr(page?.title) || titleFromSlug(slug, 'Blog Detail');

  const rawDesc =
    safeStr(page?.meta_description) ||
    safeStr(page?.summary) ||
    safeStr(page?.content_html) ||
    safeStr((page as any)?.content) ||
    '';
  const pageDescription = rawDesc ? excerpt(rawDesc, 180) : '';

  const imageRaw =
    safeStr(page?.featured_image) ||
    (Array.isArray((page as any)?.images) ? safeStr((page as any).images[0]) : '');

  const baseUrl = base.metadataBase?.toString() || '';
  // Her dilin kısa adı farklıdır. Çevirisi olmayan dil için bağlantı verilmez.
  const languages: Record<string, string> = Object.fromEntries(Object.entries(page.translations ?? { [locale]: slug })
    .map(([lang, name]) => [lang, absUrlJoin(baseUrl, `/${lang}/blog/${encodeURIComponent(name)}`)]));
  if (languages.tr) languages['x-default'] = languages.tr;
  const imageAbs = imageRaw ? absUrlJoin(baseUrl, imageRaw) : '';

  return {
    ...base,
    // Çevirisi olmayan yazı bu dilde de açılır, ama aramada yalnız yazıldığı dildeki adresiyle yer alır.
    alternates: { canonical: languages[locale] ?? languages[page.locale_resolved ?? ''] ?? base.alternates?.canonical, languages },
    title: pageTitle,
    ...(pageDescription ? { description: pageDescription } : {}),
    openGraph: {
      ...(base.openGraph || {}),
      title: pageTitle,
      ...(pageDescription ? { description: pageDescription } : {}),
      ...(imageAbs ? { images: [{ url: imageAbs }] } : {}),
    },
    twitter: {
      ...(base.twitter || {}),
      title: pageTitle,
      ...(pageDescription ? { description: pageDescription } : {}),
      ...(imageAbs ? { images: [imageAbs] } : {}),
    },
  };
}

import PageContainer from '@/components/common/PageContainer';

export default async function BlogDetailsPage({ params }: PageProps) {
  const p = (await params) as { locale: string; slug: string };
  const locale = safeStr(p?.locale) || 'tr';
  const slug = safeStr(p?.slug);
  const [page, allPosts] = await Promise.all([
    slug ? fetchCustomPagePublicBySlug({ slug, locale }) : Promise.resolve(null),
    fetchCustomPagesPublicByModule({ moduleKey: 'blog', locale, limit: 50, orderDir: 'desc' }).catch(() => []),
  ]);
  // 2026-07-20 (GSC): yazi yoksa slug'dan SAHTE bir yazi sayfasi uretiliyordu
  // ("Olmayan Yazi" basligi + SSS + yazar kutusu). Google bunu gercek icerik
  // sanip tarayip indekslemiyordu. Artik 404.
  if (!page) notFound();

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://goldmoodastro.com').replace(/\/$/, '');
  const authorConsultantId = safeStr(page?.author_consultant_id);
  const publicLocale = (locale === 'en' || locale === 'de' ? locale : 'tr') as PublicLocale;
  const title = safeStr(page?.title) || titleFromSlug(slug, 'Blog Detail');
  const relatedTools = relatedToolsForBlog(`${slug} ${title} ${safeStr(page?.summary)}`);
  const relatedUiFallbacks: Record<string, string> = {
    ui_blog_related_tools_title: publicLocale === 'tr' ? 'İlgili araçlar' : publicLocale === 'de' ? 'Passende Werkzeuge' : 'Related tools',
    ui_blog_related_tools_intro: publicLocale === 'tr' ? 'Yazıdaki temayı bir sonraki adımda keşfetmek için ilgili rehber ve hesaplayıcıları açın.' : publicLocale === 'de' ? 'Öffne passende Leitfäden und Rechner, um das Thema des Artikels weiter zu erkunden.' : 'Open the relevant guides and calculators to explore the article topic further.',
    ui_blog_author_label: publicLocale === 'tr' ? 'Yazan' : publicLocale === 'de' ? 'Geschrieben von' : 'Written by',
  };
  for (const tool of relatedTools) relatedUiFallbacks[tool.labelKey] = tool.fallback[publicLocale];
  const [author, relatedUi] = await Promise.all([
    authorConsultantId ? fetchBlogAuthor(authorConsultantId, locale) : Promise.resolve(null),
    fetchUiStrings(publicLocale, relatedUiFallbacks),
  ]);
  const authorName = safeStr(author?.full_name) || 'GoldMoodAstro Editoryal Ekibi';
  const authorSlug = safeStr(author?.slug) || safeStr(author?.id);
  const authorUrl = authorSlug
    ? `${siteUrl}${localizePath(locale, `/consultants/${encodeURIComponent(authorSlug)}`)}`
    : `${siteUrl}${localizePath(locale, '/about')}`;

  const relatedPosts = followingPosts(Array.isArray(allPosts) ? allPosts : [], slug);
  const html = page
    ? localizeHtmlLinks(stripLeadingTitleHeading(downgradeH1ToH2(extractHtmlFromAny(page)), title), siteUrl)
    : '';
  const description = excerpt(
    safeStr(page?.summary) || html || title,
    180,
  );
  const pageUrl = `${siteUrl}/${locale}/blog/${encodeURIComponent(slug)}`;
  const image = safeStr(page?.featured_image) || (Array.isArray(page?.images) ? safeStr(page.images[0]) : '');
  // Güvence + somut bilgi bloğu (SEO katalog 2026-10-03: blog yazılarında
  // "güvenli ödeme/güvence" ve "somut ölçü" sinyalleri yoktu). Yalnız
  // sitede doğrulanabilir olgular.
  const trust = {
    tr: {
      title: 'Bu konuyu bir danışmanla konuşmak isterseniz',
      points: [
        'Danışman profilleri yayına alınmadan önce ekibimiz tarafından incelenir.',
        'Seans süresi (dakika) ve ücreti her profilde açıkça yazar; gizli ücret yoktur.',
        'Kart ödemeleri Stripe Checkout ile alınır, kart bilgileriniz sunucularımızda saklanmaz.',
      ],
      consultants: 'Onaylı danışmanları gör',
      pricing: 'Fiyatlandırma',
    },
    en: {
      title: 'Want to discuss this topic with a consultant?',
      points: [
        'Consultant profiles are reviewed by our team before they are published.',
        'Session length (minutes) and price are shown openly on every profile; no hidden fees.',
        'Card payments are processed by Stripe Checkout; your card details are not stored on our servers.',
      ],
      consultants: 'See approved consultants',
      pricing: 'Pricing',
    },
    de: {
      title: 'Möchten Sie das Thema mit einem Berater besprechen?',
      points: [
        'Beraterprofile werden vor der Veröffentlichung von unserem Team geprüft.',
        'Sitzungsdauer (Minuten) und Preis stehen offen in jedem Profil; keine versteckten Kosten.',
        'Kartenzahlungen laufen über Stripe Checkout; Ihre Kartendaten werden nicht auf unseren Servern gespeichert.',
      ],
      consultants: 'Geprüfte Berater ansehen',
      pricing: 'Preise',
    },
  }[publicLocale];
  // Yazının kendi soruları varsa her yazıda aynı olan genel sorular gösterilmez.
  const ownQuestions = articleQuestions(html);
  const generalQuestions = locale === 'tr'
    ? [
        {
          question: 'Bu içerik nasıl hazırlanır?',
          answer: 'GoldMoodAstro blog içerikleri editoryal inceleme, konu araştırması ve sorumlu ruhsal rehberlik ilkeleriyle hazırlanır.',
        },
        {
          question: 'Bu yazı kişisel danışmanlığın yerine geçer mi?',
          answer: 'Hayır. Blog yazıları genel bilgi sağlar; kişisel harita, ilişki veya yaşam soruları için uzman danışmanlık daha uygundur.',
        },
      ]
    : locale === 'de'
    ? [
        {
          question: 'Wie werden diese Inhalte erstellt?',
          answer: 'Die Blogbeiträge entstehen mit redaktioneller Prüfung, Themenrecherche und nach Grundsätzen verantwortungsvoller spiritueller Begleitung.',
        },
        {
          question: 'Ersetzt dieser Artikel eine persönliche Beratung?',
          answer: 'Nein. Blogbeiträge bieten allgemeine Informationen; für persönliche Horoskop-, Beziehungs- oder Lebensfragen ist eine Beratung besser geeignet.',
        },
      ]
    : [
        {
          question: 'How is this content prepared?',
          answer: 'GoldMoodAstro blog content is prepared with editorial review, topic research and spiritual guidance principles.',
        },
        {
          question: 'Does this article replace a personal consultation?',
          answer: 'No. Blog articles provide general information; expert consultation is better for personal chart, relationship or life questions.',
        },
      ];

  return (
    <>
      <JsonLd
        id="blog-article"
        data={graph([
          breadcrumbSchema([
            { name: 'GoldMoodAstro', item: `${siteUrl}/${locale}` },
            { name: 'Blog', item: `${siteUrl}/${locale}/blog` },
            { name: title, item: pageUrl },
          ]),
          articleSchema({
            headline: title,
            description,
            image: image ? absUrlJoin(siteUrl, image) : undefined,
            datePublished: page?.created_at ?? undefined,
            dateModified: page?.updated_at ?? page?.created_at ?? undefined,
            author: { type: author ? 'Person' : 'Organization', name: authorName, url: authorUrl },
            publisherId: `${siteUrl}/#org`,
            url: pageUrl,
            speakableSelectors: ['h1', '[data-speakable]'],
            inLanguage: locale,
          }),
          faqSchema(ownQuestions.length ? ownQuestions : generalQuestions),
        ])}
      />
      <Banner title={title} compact />

      <PageContainer className="bg-(--gm-bg) pb-8 pt-4 text-(--gm-text) md:pb-12 md:pt-6" pad="none">
        {image ? (
          <div className="max-w-6xl mx-auto mb-8 md:mb-10">
            <div className="aspect-video w-full overflow-hidden rounded-[2rem] border border-(--gm-border-soft) shadow-(--gm-shadow-card) bg-(--gm-bg-deep)">
              {/* Server component: plain <img> — next/image optimizer + SVG/cache
                  sorunlarını bypass eder; admin'de çalışan yöntemle aynı. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={absUrlJoin(siteUrl, image)}
                alt={safeStr(page?.featured_image_alt) || title}
                className="w-full h-full object-cover"
                width={1600}
                height={900}
                loading="eager"
                fetchPriority="high"
              />
            </div>
          </div>
        ) : null}

        {/* İçerik solda, sağda sabit (sticky) sidebar: paylaş + diğer yazılar */}
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-10">
          <div className="min-w-0 space-y-12">
            <div>
              <style>{CMS_FALLBACK_CSS}</style>
              {html ? (
                <article
                  data-speakable
                  className="prose prose-lg max-w-none bg-(--gm-surface) p-8 md:p-14 rounded-[2rem] shadow-(--gm-shadow-card) border border-(--gm-border-soft) cms-html prose-headings:font-serif prose-headings:font-light prose-headings:text-(--gm-text) prose-a:text-(--gm-primary) prose-p:text-(--gm-text-dim) prose-p:font-light prose-p:text-base prose-p:leading-[1.8] prose-li:text-(--gm-text-dim) prose-li:font-light prose-li:text-base prose-li:leading-[1.8] prose-p:mb-6 prose-strong:text-(--gm-text)"
                  dangerouslySetInnerHTML={{ __html: html }}
                />
              ) : (
                <div className="rounded-2xl border border-(--gm-border-soft) bg-(--gm-surface) p-8 text-center text-(--gm-text-dim)">
                  Blog yazısı bulunamadı.
                </div>
              )}
            </div>

            <section className="rounded-[2rem] border border-(--gm-border-soft) bg-(--gm-surface) p-7 md:p-9">
              <h2 className="font-serif text-2xl text-(--gm-text)">{relatedUi.ui_blog_related_tools_title}</h2>
              <p className="mt-2 text-sm leading-6 text-(--gm-text-dim)">{relatedUi.ui_blog_related_tools_intro}</p>
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {relatedTools.map((tool) => (
                  <li key={tool.logicalPath}>
                    <Link
                      href={`/${publicLocale}${toLocalizedPublicPath(publicLocale, tool.logicalPath)}`}
                      className="block rounded-xl border border-(--gm-border-soft) px-4 py-3 font-semibold text-(--gm-gold) transition hover:border-(--gm-gold)/50 hover:bg-(--gm-gold)/5"
                    >
                      {relatedUi[tool.labelKey]} →
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-[2rem] border border-(--gm-border-soft) bg-(--gm-surface) p-7 md:p-9">
              <h2 className="font-serif text-2xl text-(--gm-text)">{trust.title}</h2>
              <ul className="mt-4 space-y-2 text-sm leading-6 text-(--gm-text-dim)">
                {trust.points.map((point) => (
                  <li key={point} className="flex gap-2"><span aria-hidden className="text-(--gm-gold)">✓</span><span>{point}</span></li>
                ))}
              </ul>
              <div className="mt-5 flex flex-wrap gap-3 text-sm font-semibold">
                <Link href={`/${publicLocale}${toLocalizedPublicPath(publicLocale, '/consultants')}`} className="text-(--gm-gold)">{trust.consultants} →</Link>
                <Link href={`/${publicLocale}${toLocalizedPublicPath(publicLocale, '/pricing')}`} className="text-(--gm-gold)">{trust.pricing} →</Link>
              </div>
            </section>

            {ownQuestions.length ? null : (
              <FaqAccordion
                items={generalQuestions}
                title={locale === 'tr' ? 'Bu Yazı Hakkında Sorular' : locale === 'de' ? 'Fragen zu diesem Artikel' : 'Questions About This Article'}
                eyebrow={locale === 'tr' ? 'SSS' : 'FAQ'}
              />
            )}

          </div>

          {/* Sağ sidebar — masaüstünde sabit kalır (sticky) */}
          <aside className="lg:sticky lg:top-24 h-fit space-y-6">
            <BlogShareBar url={pageUrl} title={title} locale={locale} />
            <AuthorBio
              variant="compact"
              name={authorName}
              eyebrow={relatedUi.ui_blog_author_label}
              avatar={author?.avatar_url ? absUrlJoin(siteUrl, author.avatar_url) : null}
              title={safeStr(author?.headline) || (author ? (locale === 'tr' ? 'Astrolog ve GoldMoodAstro Danışmanı' : 'Astrologer and GoldMoodAstro Consultant') : (locale === 'tr' ? 'Astroloji ve ruhsal rehberlik editörleri' : 'Spiritual guidance and astrology editors'))}
              bio={safeStr(author?.bio) || (locale === 'tr'
                ? 'GoldMoodAstro editörleri astroloji, tarot, numeroloji ve ruhsal farkındalık konularını açık, sorumlu ve pratik bir dille hazırlar.'
                : 'GoldMoodAstro editors prepare astrology, tarot, numerology and spiritual awareness topics in clear, responsible and practical language.')}
              expertise={Array.isArray(author?.expertise) && author.expertise.length > 0
                ? author.expertise.map((item) => EXPERTISE_LABELS[item] || item.replaceAll('_', ' '))
                : (locale === 'tr' ? ['Astroloji', 'Tarot', 'Numeroloji', 'Ruhsal Farkındalık'] : ['Astrology', 'Tarot', 'Numerology', 'Spiritual Awareness'])}
              socials={authorSlug
                ? [{ label: locale === 'tr' ? 'Danışman Profilini Gör' : 'View Consultant Profile', href: authorUrl }]
                : []}
            />
            <BlogRelatedPosts posts={relatedPosts} locale={locale} />
          </aside>
        </div>
      </PageContainer>
    </>
  );
}
