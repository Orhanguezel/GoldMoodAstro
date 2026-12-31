import { toLocalizedPublicPath, type PublicLocale } from '@/i18n/localizedRoutes';
import type { Thing } from './jsonld';
import type { SubscriptionPlanPublicUi } from '@/integrations/rtk/public/subscriptionPlans';

type WebAppInput = {
  siteUrl: string;
  locale: string;
  path: string;
  name: string;
  description: string;
  featureList?: string[];
};

export function webApplicationSchema(input: WebAppInput): Thing {
  const locale: PublicLocale = input.locale === 'en' || input.locale === 'de' ? input.locale : 'tr';
  const url = `${input.siteUrl}/${locale}${toLocalizedPublicPath(locale, input.path)}`;

  return {
    '@type': 'WebApplication',
    '@id': `${url}#webapp`,
    name: input.name,
    url,
    description: input.description,
    applicationCategory: 'LifestyleApplication',
    operatingSystem: 'Web browser',
    browserRequirements: 'Requires JavaScript and a modern web browser.',
    inLanguage: input.locale,
    provider: { '@id': `${input.siteUrl}/#org` },
    ...(input.featureList?.length ? { featureList: input.featureList } : {}),
    offers: {
      '@type': 'Offer',
      price: 0,
      priceCurrency: 'TRY',
      availability: 'https://schema.org/InStock',
      url,
    },
  };
}

export function pricingOfferCatalogSchema(
  url: string,
  siteUrl: string,
  locale: string,
  name: string,
  plans: SubscriptionPlanPublicUi[],
): Thing {
  return {
    '@type': 'OfferCatalog',
    '@id': `${url}#offer-catalog`,
    name,
    url,
    itemListElement: plans.map((plan) => {
      const planName = (locale === 'tr' ? plan.name_tr : plan.name_en) || plan.name_tr || plan.code;
      return {
        '@type': 'Offer',
        name: planName,
        price: plan.price_minor / 100,
        priceCurrency: plan.currency,
        url,
        itemOffered: {
          '@type': 'Service',
          name: planName,
          provider: { '@id': `${siteUrl}/#org` },
        },
      };
    }),
  };
}
