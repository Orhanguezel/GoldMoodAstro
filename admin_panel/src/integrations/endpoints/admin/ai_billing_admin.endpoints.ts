import { baseApi } from '@/integrations/baseApi';

type Connection = { data: { model: string | null } };

const aiBillingAdminApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getAiConnectionAdmin: build.query<Connection, void>({
      query: () => '/admin/ai-billing/connection',
    }),
    testAiConnectionAdmin: build.mutation<Connection, void>({
      query: () => ({ url: '/admin/ai-billing/connection', method: 'POST' }),
    }),
  }),
});

export const { useGetAiConnectionAdminQuery, useTestAiConnectionAdminMutation } = aiBillingAdminApi;
