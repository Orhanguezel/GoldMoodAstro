// =============================================================
// FILE: src/app/[locale]/pricing/PricingPageClient.tsx
// goldmoodastro – Pricing Page Client (DESIGN SYSTEM SYNC)
// =============================================================

'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Star, Video, Mic, CreditCard, ShieldCheck, ArrowRight } from 'lucide-react';
import { localizePath } from '@/integrations/shared';
import { useListSubscriptionPlansQuery } from '@/integrations/rtk/public/subscriptions.endpoints';
import { useRedeemCampaignMutation, type Campaign } from '@/integrations/rtk/public/campaigns.endpoints';
import type { SubscriptionPlanPublicUi } from '@/integrations/rtk/public/subscriptions.endpoints';
import PageContainer from '@/components/common/PageContainer';

type Locale = 'tr' | 'en' | string;

const featureCopy = {
  tr: {
    daily: 'Günlük Yorum',
    daily_desc: 'Her gün planlanmış astroloji yorumu',
    transit: 'Günlük Transit',
    transit_desc: 'Kişisel gezegen hareketi takibi',
    synastry: 'Sinastri',
    synastry_desc: 'İlişki uyumu analizi',
    chart: 'Temel Doğum Haritası',
    chart_desc: 'Temel astroloji seans kurulumu',
    support: 'Öncelikli Destek',
    support_desc: 'Öncelikli destek ve yanıtlar',
    video: 'Görüntülü Seans',
    video_desc: 'Canlı kameralı danışmanlık',
    ad: 'Reklamsız',
    ad_desc: 'Tanıtım öğeleri olmadan temiz deneyim',
    audio_quality: 'Gürültü filtreli ses kalitesi',
    audio_nocam: 'Kamera kullanımı yok',
    video_face: 'Yüz ifadesi ve göz teması',
    video_rich: 'Derinlikli yorum için daha zengin iletişim',
  },
  de: {
    daily: 'Tägliche Deutung',
    daily_desc: 'Geplante tägliche Astrologie-Deutung',
    transit: 'Täglicher Transit',
    transit_desc: 'Persönliche Verfolgung der Planetenbewegung',
    synastry: 'Synastrie',
    synastry_desc: 'Einblicke in die Beziehungskompatibilität',
    chart: 'Basis-Geburtshoroskop',
    chart_desc: 'Grundlegende Astrologie-Sitzung',
    support: 'Priorisierter Support',
    support_desc: 'Bevorzugter Support und Antworten',
    video: 'Video-Sitzung',
    video_desc: 'Live-Beratung mit Kamera',
    ad: 'Werbefrei',
    ad_desc: 'Sauberes Erlebnis ohne Werbeelemente',
    audio_quality: 'Rauschgefilterte Tonqualität',
    audio_nocam: 'Keine Kameranutzung',
    video_face: 'Mimik und Blickkontakt',
    video_rich: 'Reichere Kommunikation für tiefere Deutung',
  },
  en: {
    daily: 'Daily Reading',
    daily_desc: 'Scheduled daily astrology reading',
    transit: 'Daily Transit',
    transit_desc: 'Personal planetary motion tracking',
    synastry: 'Synastry',
    synastry_desc: 'Relationship compatibility insights',
    chart: 'Basic Birth Chart',
    chart_desc: 'Core astrology session setup',
    support: 'Priority Support',
    support_desc: 'Priority support and responses',
    video: 'Video Session',
    video_desc: 'Live camera-based consultation',
    ad: 'Ad-free',
    ad_desc: 'Cleaner experience without promotional clutter',
    audio_quality: 'Noise-filtered audio quality',
    audio_nocam: 'No camera usage',
    video_face: 'Facial expression and eye contact',
    video_rich: 'Richer communication for in-depth reading',
  },
};

const CHECK_LABELS: Record<string, string> = {
  yes: '✔',
  no: '—',
};

function featureHas(plan: SubscriptionPlanPublicUi | null, key: string): boolean {
  const features = Array.isArray(plan?.features) ? plan.features : [];
  return features.includes(key);
}

function toMoney(valueMinor: number, currency: string, locale: Locale) {
  const value = valueMinor / 100;
  if (!Number.isFinite(value)) return `${valueMinor} ${currency}`;
  const fallbackLocale = locale === 'tr' ? 'tr-TR' : locale === 'de' ? 'de-DE' : 'en-US';
  return new Intl.NumberFormat(fallbackLocale, {
    style: 'currency',
    currency: String(currency || 'TRY'),
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
}


type Props = {
  locale: Locale;
  initialPlans: SubscriptionPlanPublicUi[] | null;
};

export default function PricingPageClient({ locale = 'tr', initialPlans }: Props) {
  const { data: plans, isLoading, isError, isFetching } = useListSubscriptionPlansQuery(undefined, {
    pollingInterval: 0,
  });
  const [redeemCampaign, { isLoading: couponLoading }] = useRedeemCampaignMutation();
  const [couponCode, setCouponCode] = useState('');
  const [couponError, setCouponError] = useState('');
  const [appliedCampaign, setAppliedCampaign] = useState<Partial<Campaign> | null>(null);

  const sortedPlans = useMemo(
    () => [...(plans ?? initialPlans ?? [])].sort((a, b) => a.display_order - b.display_order),
    [plans, initialPlans],
  );

  const copy = locale === 'tr'
    ? {
        title: 'Abonelik ve Seans Fiyatları',
        subtitle: 'Sesli ve görüntülü danışmanlık için net karşılaştırma',
        lead:
          'Abonelik planlarını aşağıda karşılaştırabilirsiniz. Sesli ve görüntülü danışmanlık ayrı ücretlendirilir. Seansın güncel ücreti ve süresi danışmanın hizmet sayfasında görünür.',
        footerInfo:
          'İstediğiniz zaman iptal edebilirsiniz. İptal süreci bilinçli olarak basit ve nettir.',
        transparencyTitle: 'Şeffaf Fiyatlandırma',
        transparencySubtitle: 'Fiyatlar ve iptal koşulları açıkça yayınlanır.',
        policyTitle: 'Şeffaflık',
        policyBody:
          'Net fiyatlandırma. Gizli koşul yok. İptal kolaydır ve iade koşulları açıkça anlatılır.',
        cancel: 'İptal Etmek Katılmaktan Daha Kolay',
        cancellationPolicy: 'İptal Politikası',
        kvkk: 'Gizlilik',
        returnPolicy: 'İade Politikası',
        voiceTitle: 'Sesli seans',
        videoTitle: 'Görüntülü seans',
        modeHeadline: 'Sesli ve Görüntülü Danışmanlık',
        modeLead: 'Seans türü ve seçenekler danışmanın sunduğu hizmete bağlıdır. Ücreti danışman profilinde, toplamı ödeme adımında görebilirsiniz.',
        freeLabel: 'Ücretsiz',
        noCard: 'Başlamak için kart gerekmez',
        premiumLabel: 'Premium',
        cta: 'Hemen Başla',
        cta2: 'Danışman Bul',
        couponTitle: 'Kupon kodunuz mu var?',
        couponLead: 'İndirimi görmek için abonelik kampanya kodunuzu girin.',
        couponPlaceholder: 'HOSGELDIN20',
        couponApply: 'Uygula',
        couponSuccess: 'Kupon geçerli. İndirim ödeme sırasında uygulanır.',
        couponError: 'Kupon uygulanamadı. Giriş yapmanız veya başka bir kod denemeniz gerekebilir.',
        featureHeader: 'Özellik',
        seePolicy: 'Politika detaylarını gör',
        loadingPlans: 'Fiyat planları güncelleniyor...',
        unavailablePlans: 'Güncel abonelik fiyatları şu anda alınamadı. Daha sonra tekrar kontrol edin.',
        emptyPlans: 'Şu anda listelenen abonelik planı yok.',
      }
    : locale === 'de'
    ? {
        title: 'Abo- und Sitzungspreise',
        subtitle: 'Klarer Vergleich für Sprach- und Videoberatung',
        lead:
          'Hier können Sie Abos vergleichen. Sprach- und Videositzungen werden separat berechnet. Preis und Dauer stehen beim jeweiligen Angebot.',
        footerInfo:
          'Sie können jederzeit kündigen. Die Kündigung ist bewusst einfach und klar gestaltet.',
        transparencyTitle: 'Transparente Preise',
        transparencySubtitle: 'Preise und Kündigungsbedingungen werden klar veröffentlicht.',
        policyTitle: 'Transparenz',
        policyBody:
          'Klare Preise. Keine versteckten Bedingungen. Die Kündigung ist einfach und die Erstattungsbedingungen sind erklärt.',
        cancel: 'Kündigen ist einfacher als Beitreten',
        cancellationPolicy: 'Kündigungsrichtlinie',
        kvkk: 'Datenschutz',
        returnPolicy: 'Erstattungsrichtlinie',
        voiceTitle: 'Sprachsitzung',
        videoTitle: 'Videositzung',
        modeHeadline: 'Sprach- vs. Videoberatung',
        modeLead: 'Das Angebot der beratenden Person bestimmt die verfügbaren Sitzungsarten. Der Preis steht im Profil und der Gesamtbetrag an der Kasse.',
        freeLabel: 'Kostenlos',
        noCard: 'Zum Start ist keine Karte nötig',
        premiumLabel: 'Premium',
        cta: 'Jetzt starten',
        cta2: 'Berater finden',
        couponTitle: 'Haben Sie einen Gutscheincode?',
        couponLead: 'Geben Sie einen Kampagnencode ein, um den Rabatt zu prüfen.',
        couponPlaceholder: 'WILLKOMMEN20',
        couponApply: 'Anwenden',
        couponSuccess: 'Gutschein ist gültig. Der Rabatt wird beim Bezahlen angewendet.',
        couponError: 'Gutschein konnte nicht angewendet werden. Melden Sie sich an oder versuchen Sie einen anderen Code.',
        featureHeader: 'Funktion',
        seePolicy: 'Richtliniendetails ansehen',
        loadingPlans: 'Preispläne werden aktualisiert...',
        unavailablePlans: 'Die aktuellen Abopreise konnten nicht geladen werden. Bitte versuchen Sie es später erneut.',
        emptyPlans: 'Zurzeit sind keine Abos verfügbar.',
      }
    : {
        title: 'Subscription and Session Pricing',
        subtitle: 'Clear comparison for voice vs video consultations',
        lead: 'Compare subscriptions below. Voice and video consultations are billed separately. The service listing shows the current session price and duration.',
        footerInfo:
          'You can cancel anytime — cancellation is intentionally simple and clear.',
        transparencyTitle: 'Transparent Pricing',
        transparencySubtitle: 'Pricing and cancellation terms are clearly published.',
        policyTitle: 'Transparency',
        policyBody:
          'Clear pricing. No hidden conditions. Cancellation is easy and refund conditions are explained.',
        cancel: 'Cancel Is Easier Than Joining',
        cancellationPolicy: 'Cancellation Policy',
        kvkk: 'Privacy',
        returnPolicy: 'Refund Policy',
        voiceTitle: 'Voice session',
        videoTitle: 'Video session',
        modeHeadline: 'Voice vs Video Consultation',
        modeLead: 'Available session types depend on the consultant’s services. The profile shows the session price, and checkout shows the total.',
        freeLabel: 'Free',
        noCard: 'No card required to start',
        premiumLabel: 'Premium',
        cta: 'Start Now',
        cta2: 'Find a Consultant',
        couponTitle: 'Have a coupon code?',
        couponLead: 'Enter a subscription campaign code to check the discount.',
        couponPlaceholder: 'WELCOME20',
        couponApply: 'Apply',
        couponSuccess: 'Coupon is eligible. The discount is applied during checkout.',
        couponError: 'Coupon could not be applied. You may need to sign in or try another code.',
        featureHeader: 'Feature',
        seePolicy: 'See policy details',
        loadingPlans: 'Pricing plans are being updated...',
        unavailablePlans: 'Current subscription prices could not be loaded. Please try again later.',
        emptyPlans: 'No subscriptions are currently listed.',
      };

  const applyCoupon = async () => {
    const code = couponCode.trim();
    if (!code) return;
    setCouponError('');
    try {
      const res = await redeemCampaign({ code, applies_to: 'subscription' }).unwrap();
      setAppliedCampaign(res.campaign);
    } catch {
      setAppliedCampaign(null);
      setCouponError(copy.couponError);
    }
  };

  const fc = featureCopy[locale as keyof typeof featureCopy] ?? featureCopy.en;

  const voiceFeatures = [
    {
      text: fc.audio_quality,
      included: true,
    },
    {
      text: fc.audio_nocam,
      included: true,
    },
  ];

  const videoFeatures = [
    {
      text: fc.video_face,
      included: true,
    },
    {
      text: fc.video_rich,
      included: true,
    },
  ];

  const featureMatrix = [
    { feature: fc.daily, desc: fc.daily_desc, keys: ['daily_reading_basic', 'daily_reading_premium'] },
    { feature: fc.chart, desc: fc.chart_desc, keys: ['birth_chart_basic'] },
    { feature: fc.synastry, desc: fc.synastry_desc, keys: ['synastry'] },
    { feature: fc.transit, desc: fc.transit_desc, keys: ['transit_calendar'] },
    { feature: fc.support, desc: fc.support_desc, keys: ['priority_support'] },
    { feature: fc.ad, desc: fc.ad_desc, keys: ['ad_free'] },
  ];
  const planLabel = (plan: SubscriptionPlanPublicUi) =>
    (locale === 'tr' ? plan.name_tr : plan.name_en) || plan.name_tr || plan.code;

  return (
    <PageContainer className="bg-(--gm-bg) text-(--gm-text)" verticalPadding="large">
      <div className="pb-14">
        <p className="text-sm font-normal uppercase tracking-[0.2em] text-(--gm-primary) mb-3">{copy.subtitle}</p>
        <div className="mt-2 mb-8">
          <h1 className="font-serif text-[clamp(2rem,4.8vw,3.2rem)] text-(--gm-gold) leading-tight">
            {copy.title}
          </h1>
          <p className="mt-4 text-(--gm-text-dim) max-w-[var(--gm-w-narrow)]">
            {copy.lead}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href={localizePath(locale, '/register')} className="inline-flex items-center gap-2 rounded-full bg-(--gm-primary) px-8 py-4 text-xs font-bold uppercase tracking-[0.24em] text-(--gm-bg) shadow-(--gm-shadow-card) hover:bg-(--gm-primary-dark) transition-all">
              {copy.cta}
            </Link>
            <Link href={localizePath(locale, '/consultants')} className="inline-flex items-center gap-2 rounded-full border border-(--gm-border) px-8 py-4 text-xs font-bold uppercase tracking-[0.24em] text-(--gm-text) hover:bg-(--gm-surface) transition-all">
              {copy.cta2}
            </Link>
          </div>
        </div>

        <section className="grid md:grid-cols-3 gap-6">
          {sortedPlans.map((plan) => {
            const name = planLabel(plan);
            const description = locale === 'tr' ? plan.description_tr : plan.description_en;
            const price = toMoney(plan.price_minor, plan.currency, locale);
            const periodLabel = locale === 'tr'
              ? { monthly: 'ay', yearly: 'yıl', lifetime: 'tek sefer' }[plan.period]
              : locale === 'de'
              ? { monthly: 'Monat', yearly: 'Jahr', lifetime: 'einmalig' }[plan.period]
              : { monthly: 'month', yearly: 'year', lifetime: 'one time' }[plan.period];

            const isHighlighted = plan.code === 'monthly' || plan.code === 'yearly';
            const badgeLabel = plan.code === 'free' ? copy.freeLabel : copy.premiumLabel;
            const trialText = plan.trial_days > 0
              ? locale === 'tr' ? `${plan.trial_days} gün deneme`
                : locale === 'de' ? `${plan.trial_days} Tage Testphase` : `${plan.trial_days}-day trial`
              : null;

            return (
              <article
                key={plan.id}
                className={`rounded-2xl border border-(--gm-border) bg-(--gm-surface) overflow-hidden ${
                  isHighlighted ? 'ring-2 ring-(--gm-gold) shadow-(--gm-shadow-card)' : 'shadow-(--gm-shadow-soft)'
                }`}
              >
                <div className="px-6 py-6 border-b border-(--gm-border-soft) bg-(--gm-bg-deep)">
                  <div className="inline-flex items-center gap-2 text-[11px] tracking-[0.2em] uppercase text-(--gm-gold)">
                    <Star size={13} />
                    <span>{badgeLabel}</span>
                  </div>
                  <h2 className="mt-4 font-serif text-2xl text-(--gm-text)">{name}</h2>
                  <p className="mt-2 text-sm text-(--gm-text-dim) min-h-[44px]">{description || ''}</p>
                  <div className="mt-5">
                    <p className="text-[1.85rem] font-semibold text-(--gm-gold) leading-none">
                      {plan.price_minor === 0 ? copy.freeLabel : price}
                    </p>
                    <p className="mt-1 text-xs text-(--gm-text-muted)">
                      {plan.code === 'free' ? copy.noCard : [plan.price_minor > 0 && periodLabel ? `/ ${periodLabel}` : '', trialText].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                </div>
                <ul className="divide-y divide-(--gm-border-soft)">
                  {[
                    { key: 'daily', label: fc.daily },
                    {
                      key: 'chart',
                      label: fc.chart,
                    },
                    {
                      key: 'support',
                      label: fc.support,
                    },
                  ].map((item) => {
                    const isIncluded =
                      (item.key === 'daily' && (featureHas(plan, 'daily_reading_basic') || featureHas(plan, 'daily_reading_premium'))) ||
                      (item.key === 'chart' && featureHas(plan, 'birth_chart_basic')) ||
                      (item.key === 'support' && featureHas(plan, 'priority_support'));
                    return (
                      <li key={item.key} className="px-6 py-3 text-sm flex items-center justify-between">
                        <span className="text-(--gm-text-dim)">{item.label}</span>
                        <span
                          className={`text-sm ${isIncluded ? 'text-(--gm-success)' : 'text-(--gm-text-muted)'}`}
                        >
                          {CHECK_LABELS[isIncluded ? 'yes' : 'no']}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </article>
            );
          })}
        </section>

        <section className="mt-8 rounded-2xl border border-(--gm-border) bg-(--gm-surface) p-5 shadow-(--gm-shadow-soft)">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="max-w-[var(--gm-w-form)]">
              <h2 className="font-serif text-xl text-(--gm-gold)">{copy.couponTitle}</h2>
              <p className="mt-2 text-sm text-(--gm-text-dim)">{copy.couponLead}</p>
            </div>
            <div className="flex w-full gap-2 md:w-auto">
              <input
                value={couponCode}
                onChange={(event) => setCouponCode(event.target.value.toUpperCase())}
                placeholder={copy.couponPlaceholder}
                disabled={!!appliedCampaign || couponLoading}
                className="min-w-0 flex-1 rounded-full border border-(--gm-border) bg-(--gm-bg) px-4 py-3 text-sm font-semibold tracking-[0.12em] text-(--gm-text) outline-none placeholder:text-(--gm-text-muted) focus:border-(--gm-gold) md:w-56"
              />
              <button
                type="button"
                onClick={applyCoupon}
                disabled={!couponCode.trim() || !!appliedCampaign || couponLoading}
                className="rounded-full bg-(--gm-gold) px-5 py-3 text-xs font-bold uppercase tracking-[0.16em] text-(--gm-bg-deep) disabled:cursor-not-allowed disabled:opacity-50"
              >
                {couponLoading ? '...' : copy.couponApply}
              </button>
            </div>
          </div>
          {appliedCampaign && (
            <p className="mt-3 text-sm text-(--gm-success)">
              {copy.couponSuccess} ({appliedCampaign.code}
              {appliedCampaign.value ? ` · ${appliedCampaign.type === 'discount_percentage' ? `%${Number(appliedCampaign.value)}` : appliedCampaign.value}` : ''})
            </p>
          )}
          {couponError && <p className="mt-3 text-sm text-(--gm-error)">{couponError}</p>}
        </section>

        <section className="mt-16">
          <div className="text-center max-w-[var(--gm-w-narrow)] mx-auto">
            <h3 className="mt-2 text-2xl md:text-3xl text-(--gm-gold) font-serif">
              {copy.modeHeadline}
            </h3>
            <p className="mt-3 text-sm text-(--gm-text-dim)">{copy.modeLead}</p>
          </div>

          <div className="mt-8 grid md:grid-cols-2 gap-6">
            <article className="rounded-2xl bg-(--gm-surface) border border-(--gm-border) p-6 shadow-(--gm-shadow-soft)">
              <div className="flex items-center gap-3 mb-4">
                <Mic className="text-(--gm-gold)" size={20} />
                <h4 className="font-serif text-xl text-(--gm-text)">
                  {copy.voiceTitle}
                </h4>
              </div>
              <ul className="space-y-2 text-sm text-(--gm-text)">
                {voiceFeatures.map((item) => (
                  <li key={item.text} className="flex gap-2">
                    <Check size={16} className="text-(--gm-success) mt-[2px] flex-shrink-0" />
                    <span>{item.text}</span>
                  </li>
                ))}
              </ul>
            </article>

            <article className="rounded-2xl border border-(--gm-gold) bg-(--gm-bg-deep) p-6 shadow-(--gm-shadow-card) relative">
              <div className="flex items-center gap-3 mb-4">
                <Video className="text-(--gm-gold)" size={20} />
                <h4 className="font-serif text-xl text-(--gm-text)">
                  {copy.videoTitle}
                </h4>
              </div>
              <ul className="space-y-2 text-sm text-(--gm-text)">
                {videoFeatures.map((item) => (
                  <li key={item.text} className="flex gap-2">
                    <Check size={16} className="text-(--gm-success) mt-[2px] flex-shrink-0" />
                    <span>{item.text}</span>
                  </li>
                ))}
              </ul>
            </article>
          </div>

          {sortedPlans.length > 0 && (
            <div className="mt-8 overflow-x-auto">
              <table className="w-full min-w-[680px] text-sm">
                <thead>
                  <tr className="text-(--gm-text-muted) border-b border-(--gm-border)">
                    <th scope="col" className="py-3 text-left font-medium pr-4">{copy.featureHeader}</th>
                    {sortedPlans.map((plan) => (
                      <th key={plan.id} scope="col" className="py-3 text-center font-medium px-3">{planLabel(plan)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {featureMatrix.map((row) => (
                    <tr key={row.feature} className="border-b border-(--gm-border-soft)">
                      <th scope="row" className="py-3 pr-4 text-left font-normal">
                        <p className="text-(--gm-text)">{row.feature}</p>
                        <p className="text-xs text-(--gm-text-muted) mt-1">{row.desc}</p>
                      </th>
                      {sortedPlans.map((plan) => (
                        <td key={plan.id} className="py-3 px-3 text-center text-(--gm-text)">
                          {row.keys.some((key) => featureHas(plan, key)) ? (
                            <span className="text-(--gm-success)">{CHECK_LABELS.yes}</span>
                          ) : (
                            <span className="text-(--gm-text-muted)">{CHECK_LABELS.no}</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="mt-14 rounded-2xl border border-(--gm-border-soft) bg-(--gm-surface)/20 p-6">
          <div className="flex items-start justify-between gap-6 flex-wrap">
            <div>
              <h4 className="font-serif text-xl text-(--gm-gold)">
                {copy.transparencyTitle}
              </h4>
              <p className="mt-2 text-sm text-(--gm-text-dim) max-w-[var(--gm-w-narrow)]">
                {copy.policyBody || copy.transparencySubtitle}
              </p>
            </div>
            <Link href={localizePath(locale, '/terms')} className="inline-flex items-center gap-2 rounded-full border border-(--gm-border) px-6 py-3 text-xs font-bold uppercase tracking-[0.16em] text-(--gm-text) hover:bg-(--gm-surface) transition-all">
              <CreditCard size={16} />
              <span>{copy.seePolicy}</span>
            </Link>
          </div>
          <div className="mt-6 grid sm:grid-cols-3 gap-4 text-sm text-(--gm-text-muted)">
            <a href={localizePath(locale, '/terms')} className="hover:text-(--gm-gold) transition-colors">
              {copy.cancellationPolicy}
            </a>
            <a href={localizePath(locale, '/kvkk')} className="hover:text-(--gm-gold) transition-colors">
              {copy.kvkk}
            </a>
            <a href={localizePath(locale, '/legal-notice')} className="hover:text-(--gm-gold) transition-colors">
              {copy.returnPolicy}
            </a>
          </div>
          <p className="mt-4 text-sm text-(--gm-text-dim)">{copy.footerInfo}</p>
          <p className="mt-5 text-xs text-(--gm-text-muted) flex items-center gap-2">
            <ShieldCheck size={14} />
            {copy.cancel}
            <ArrowRight size={14} />
          </p>
        </section>

        {(isLoading || isFetching) && (
          <div className="mt-8 text-sm text-(--gm-text-muted)">
            {copy.loadingPlans}
          </div>
        )}
        {!sortedPlans.length && !isLoading && !isFetching && (
          <p role="status" className="mt-8 text-sm text-(--gm-text-muted)">
            {isError ? copy.unavailablePlans : copy.emptyPlans}
          </p>
        )}
      </div>
    </PageContainer>
  );
}
