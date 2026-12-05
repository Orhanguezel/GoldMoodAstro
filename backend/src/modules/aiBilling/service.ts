import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { LlmUsageEvent } from '@goldmood/shared-backend/modules/llm/provider';
import { db } from '@/db/client';
import { usageCalendar, usageMonthAt, USAGE_TIME_ZONE } from './usageCalendar';

export const VAT_RATE = 0.19;

const PRICE_PER_MILLION: Array<{ match: RegExp; input: number; output: number; cachedInput?: number }> = [
  { match: /^gpt-6-luna$/i, input: 0.1, output: 0.5, cachedInput: 0.01 },
  { match: /haiku-4-5/i, input: 1, output: 5 },
  { match: /sonnet-4(?:-|$)/i, input: 3, output: 15 },
  { match: /opus-4(?:-|$)/i, input: 5, output: 25 },
  { match: /claude-3-5-haiku/i, input: 0.8, output: 4 },
  { match: /claude-3-5-sonnet/i, input: 3, output: 15 },
];

function unitPrice(model: string) {
  return PRICE_PER_MILLION.find((item) => item.match.test(model)) ?? { input: 0, output: 0, cachedInput: 0 };
}

export function calculateCost(event: LlmUsageEvent) {
  return calculateDetailedCost({ ...event, cacheWrite5mTokens: 0, cacheWrite1hTokens: 0, cacheReadTokens: 0 });
}

export function calculateDetailedCost(event: {
  model: string; inputTokens: number; outputTokens: number; cachedInputTokens?: number;
  cacheWrite5mTokens: number; cacheWrite1hTokens: number; cacheReadTokens: number;
}) {
  const price = unitPrice(event.model);
  const cachedInputTokens = Math.max(0, Math.min(event.cachedInputTokens ?? 0, event.inputTokens));
  const net = ((event.inputTokens - cachedInputTokens) * price.input
    + cachedInputTokens * (price.cachedInput ?? price.input)
    + event.outputTokens * price.output
    + event.cacheWrite5mTokens * price.input * 1.25
    + event.cacheWrite1hTokens * price.input * 2
    + event.cacheReadTokens * price.input * 0.1) / 1_000_000;
  return { net, gross: net * (1 + VAT_RATE) };
}

export async function recordLlmUsage(event: LlmUsageEvent): Promise<void> {
  const cost = calculateCost(event);
  await db.execute(sql`
    INSERT INTO llm_usage_events
      (id, provider, model, input_tokens, output_tokens, net_cost_usd, vat_rate, gross_cost_usd, source, created_at)
    VALUES
      (${randomUUID()}, ${event.provider}, ${event.model}, ${event.inputTokens}, ${event.outputTokens},
       ${cost.net}, ${VAT_RATE}, ${cost.gross}, 'goldmoodastro', UTC_TIMESTAMP(3))
  `);
}

function rowsOf<T>(result: unknown): T[] {
  const value = result as any;
  return (Array.isArray(value?.[0]) ? value[0] : value) as T[];
}

const creditPurchases = [
  { date: '2026-03-01', creditsUsd: 5, paidGrossUsd: 5.95, expiresAt: '2027-03-02' },
  { date: '2026-04-29', creditsUsd: 5, paidGrossUsd: 5.95, expiresAt: '2027-04-30' },
  { date: '2026-05-29', creditsUsd: 10, paidGrossUsd: 11.90, expiresAt: '2027-05-30' },
  { date: '2026-08-04', creditsUsd: 15, paidGrossUsd: 17.89, expiresAt: '2027-08-04' },
  { date: '2026-08-04', creditsUsd: 10, paidGrossUsd: 11.90, expiresAt: '2027-08-04' },
];
const historicalBalance = { amountUsd: 25.01, capturedAt: '2026-08-04' };

export async function getAiBillingSummary() {
  const totals = rowsOf<any>(await db.execute(sql`
    SELECT
      COALESCE(SUM(input_tokens), 0) AS input_tokens,
      COALESCE(SUM(output_tokens), 0) AS output_tokens,
      COALESCE(SUM(net_cost_usd), 0) AS net_cost_usd,
      COALESCE(SUM(gross_cost_usd), 0) AS gross_cost_usd,
      COUNT(*) AS request_count
    FROM llm_usage_events
    WHERE source = 'goldmoodastro'
  `))[0] ?? {};
  const daily = rowsOf<any>(await db.execute(sql`
    SELECT DATE(created_at) AS date, provider, model,
      SUM(input_tokens) AS input_tokens, SUM(output_tokens) AS output_tokens,
      SUM(net_cost_usd) AS net_cost_usd, SUM(gross_cost_usd) AS gross_cost_usd,
      COUNT(*) AS request_count
    FROM llm_usage_events
    WHERE source = 'goldmoodastro'
    GROUP BY DATE(created_at), provider, model
    ORDER BY date DESC
    LIMIT 90
  `));
  const imported = rowsOf<any>(await db.execute(sql`
    SELECT COALESCE(SUM(input_tokens), 0) AS input_tokens,
      COALESCE(SUM(cache_write_5m_tokens), 0) AS cache_write_5m_tokens,
      COALESCE(SUM(cache_write_1h_tokens), 0) AS cache_write_1h_tokens,
      COALESCE(SUM(cache_read_tokens), 0) AS cache_read_tokens,
      COALESCE(SUM(output_tokens), 0) AS output_tokens,
      COALESCE(SUM(net_cost_usd), 0) AS net_cost_usd,
      COALESCE(SUM(gross_cost_usd), 0) AS gross_cost_usd,
      COUNT(*) AS row_count, MIN(usage_date_utc) AS first_date, MAX(usage_date_utc) AS last_date
    FROM llm_usage_imports
  `))[0] ?? {};
  const importedDaily = rowsOf<any>(await db.execute(sql`
    SELECT usage_date_utc AS date, provider, model, SUM(input_tokens + cache_write_5m_tokens +
      cache_write_1h_tokens + cache_read_tokens) AS input_tokens, SUM(output_tokens) AS output_tokens,
      SUM(net_cost_usd) AS net_cost_usd, SUM(gross_cost_usd) AS gross_cost_usd, COUNT(*) AS request_count
    FROM llm_usage_imports GROUP BY usage_date_utc, provider, model ORDER BY date DESC LIMIT 180
  `));

  const historicalNet = Number(imported.net_cost_usd || 0);
  const historicalGross = Number(imported.gross_cost_usd || 0);
  return {
    vatRate: VAT_RATE,
    trackingStartedAt: '2026-08-04',
    historical: {
      inputTokens: Number(imported.input_tokens || 0), outputTokens: Number(imported.output_tokens || 0),
      cacheWrite5mTokens: Number(imported.cache_write_5m_tokens || 0),
      cacheWrite1hTokens: Number(imported.cache_write_1h_tokens || 0), cacheReadTokens: Number(imported.cache_read_tokens || 0),
      rowCount: Number(imported.row_count || 0), firstDate: imported.first_date, lastDate: imported.last_date,
      netCostUsd: historicalNet, grossCostUsd: historicalGross, source: 'Anthropic Console CSV dışa aktarımları',
    },
    tracked: {
      inputTokens: Number(totals.input_tokens || 0), outputTokens: Number(totals.output_tokens || 0),
      requestCount: Number(totals.request_count || 0), netCostUsd: Number(totals.net_cost_usd || 0),
      grossCostUsd: Number(totals.gross_cost_usd || 0),
    },
    grandTotal: {
      netCostUsd: historicalNet + Number(totals.net_cost_usd || 0),
      grossCostUsd: historicalGross + Number(totals.gross_cost_usd || 0),
    },
    purchases: creditPurchases,
    currentBalanceSnapshot: historicalBalance,
    daily: [...daily, ...importedDaily].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 180),
  };
}

type UsageDayRow = {
  day: string;
  requests: number | string;
  inputTokens: string;
  outputTokens: string;
  netUsd: string;
  grossUsd: string;
  unpricedRequests: string;
};

type UsageEventRow = {
  id: string;
  timestamp: string;
  provider: string;
  model: string;
  inputTokens: string;
  outputTokens: string;
  netUsd: string;
};

const emptyUsage = {
  requests: 0, inputTokens: 0, outputTokens: 0, netUsd: 0, grossUsd: 0, unpricedRequests: 0,
};

export async function getAiUsage(month?: string) {
  const calendar = usageCalendar(month);
  if (!calendar) return null;

  const dayCases = sql.join(calendar.days.map(({ date, endsAt }) => sql`WHEN created_at < ${endsAt} THEN ${date}`), sql` `);
  const range = sql`source = 'goldmoodastro' AND created_at >= ${calendar.startsAt} AND created_at < ${calendar.endsAt}`;
  const [dailyResult, recentResult, firstEventResult] = await Promise.all([
    db.execute(sql`
      SELECT CASE ${dayCases} END AS day, COUNT(*) AS requests,
        SUM(input_tokens) AS inputTokens, SUM(output_tokens) AS outputTokens,
        SUM(net_cost_usd) AS netUsd, SUM(gross_cost_usd) AS grossUsd,
        SUM(net_cost_usd = 0) AS unpricedRequests
      FROM llm_usage_events WHERE ${range} GROUP BY day ORDER BY day
    `),
    db.execute(sql`
      SELECT id, DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS timestamp, provider, model,
        input_tokens AS inputTokens, output_tokens AS outputTokens, net_cost_usd AS netUsd
      FROM llm_usage_events WHERE ${range} ORDER BY created_at DESC, id DESC LIMIT 25
    `),
    db.execute(sql`
      SELECT DATE_FORMAT(MIN(created_at), '%Y-%m-%dT%H:%i:%sZ') AS timestamp
      FROM llm_usage_events WHERE source = 'goldmoodastro'
    `),
  ]);

  const firstEvent = rowsOf<{ timestamp: string | null }>(firstEventResult)[0]?.timestamp;

  const records = new Map(rowsOf<UsageDayRow>(dailyResult).map((row) => [row.day, row]));
  const totals = { ...emptyUsage };
  const days = calendar.days.map(({ date }) => {
    const row = records.get(date);
    const summary = row ? {
      requests: Number(row.requests), inputTokens: Number(row.inputTokens), outputTokens: Number(row.outputTokens),
      netUsd: Number(row.netUsd), grossUsd: Number(row.grossUsd), unpricedRequests: Number(row.unpricedRequests),
    } : emptyUsage;

    totals.requests += summary.requests;
    totals.inputTokens += summary.inputTokens;
    totals.outputTokens += summary.outputTokens;
    totals.netUsd += summary.netUsd;
    totals.grossUsd += summary.grossUsd;
    totals.unpricedRequests += summary.unpricedRequests;
    return { date, ...summary };
  });

  return {
    month: calendar.month,
    currentMonth: calendar.currentMonth,
    firstMonth: firstEvent ? usageMonthAt(new Date(firstEvent)) : calendar.currentMonth,
    today: calendar.today,
    timeZone: USAGE_TIME_ZONE,
    totals,
    days,
    recent: rowsOf<UsageEventRow>(recentResult).map((row) => ({
      ...row,
      inputTokens: Number(row.inputTokens),
      outputTokens: Number(row.outputTokens),
      netUsd: Number(row.netUsd) || null,
    })),
  };
}

export async function getAiUsageArchive() {
  const months = rowsOf<{ month: string; inputTokens: string; outputTokens: string; netUsd: string; grossUsd: string }>(await db.execute(sql`
    SELECT DATE_FORMAT(usage_date_utc, '%Y-%m') AS month,
      SUM(input_tokens + cache_write_5m_tokens + cache_write_1h_tokens + cache_read_tokens) AS inputTokens,
      SUM(output_tokens) AS outputTokens, SUM(net_cost_usd) AS netUsd, SUM(gross_cost_usd) AS grossUsd
    FROM llm_usage_imports WHERE provider = 'anthropic'
    GROUP BY month ORDER BY month DESC
  `));

  return {
    months: months.map((row) => ({
      month: row.month, inputTokens: Number(row.inputTokens), outputTokens: Number(row.outputTokens),
      netUsd: Number(row.netUsd), grossUsd: Number(row.grossUsd),
    })),
    purchases: creditPurchases,
    balance: historicalBalance,
  };
}
