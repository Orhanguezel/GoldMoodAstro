// =============================================================
// FILE: src/integrations/rtk/public/subscriptions.endpoints.ts
// Public subscription plan endpoints
// =============================================================

import { baseApi } from '../baseApi';

import { parsePublicSubscriptionPlans, type SubscriptionPlanPublicUi } from './subscriptionPlans';
export type { SubscriptionPeriod, SubscriptionPlanPublic, SubscriptionPlanPublicUi } from './subscriptionPlans';

const subscriptionsPublicApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    listSubscriptionPlansPublic: build.query<SubscriptionPlanPublicUi[], void>({
      query: () => '/subscriptions/plans',
      transformResponse: parsePublicSubscriptionPlans,
    }),
  }),
  overrideExisting: true,
});

export const { useListSubscriptionPlansPublicQuery } = subscriptionsPublicApi;
export const useListSubscriptionPlansQuery = useListSubscriptionPlansPublicQuery;
