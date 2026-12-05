import { baseApi } from '@/integrations/baseApi';

export type AiUsageTotals = {
  requests: number;
  inputTokens: number;
  outputTokens: number;
  netUsd: number;
  grossUsd: number;
  unpricedRequests: number;
};

export type AiUsageDay = AiUsageTotals & { date: string };

type UsageReport = {
  month: string;
  currentMonth: string;
  firstMonth: string;
  today: string;
  timeZone: string;
  totals: AiUsageTotals;
  days: AiUsageDay[];
  recent: Array<{
    id: string;
    timestamp: string;
    provider: string;
    model: string;
    inputTokens: number;
    outputTokens: number;
    netUsd: number | null;
  }>;
};

type UsageArchive = {
  months: Array<{ month: string; inputTokens: number; outputTokens: number; netUsd: number; grossUsd: number }>;
  purchases: Array<{ date: string; creditsUsd: number; paidGrossUsd: number; expiresAt: string }>;
  balance: { amountUsd: number; capturedAt: string };
};

type Connection = { data: { model: string | null } };

const aiBillingAdminApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getAiUsageAdmin: build.query<{ data: UsageReport }, string | undefined>({
      query: (month) => ({ url: '/admin/ai-billing/usage', params: month ? { month } : undefined }),
    }),
    getAiUsageArchiveAdmin: build.query<{ data: UsageArchive }, void>({
      query: () => '/admin/ai-billing/archive',
    }),
    getAiConnectionAdmin: build.query<Connection, void>({
      query: () => '/admin/ai-billing/connection',
    }),
    testAiConnectionAdmin: build.mutation<Connection, void>({
      query: () => ({ url: '/admin/ai-billing/connection', method: 'POST' }),
    }),
  }),
});

export const {
  useGetAiUsageAdminQuery,
  useGetAiUsageArchiveAdminQuery,
  useGetAiConnectionAdminQuery,
  useTestAiConnectionAdminMutation,
} = aiBillingAdminApi;
