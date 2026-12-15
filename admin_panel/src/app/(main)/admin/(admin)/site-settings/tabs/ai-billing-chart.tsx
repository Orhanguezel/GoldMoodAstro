'use client';

import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { useAdminT } from '@/app/(main)/admin/_components/common/useAdminT';
import { Button } from '@/components/ui/button';
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import type { AiUsageDay } from '@/integrations/endpoints/admin/ai_billing_admin.endpoints';

const measures = {
  requests: ['requests'],
  tokens: ['inputTokens', 'outputTokens'],
  netUsd: ['netUsd'],
} as const;

const measureKeys = ['requests', 'tokens', 'netUsd'] as const;
type Measure = typeof measureKeys[number];

export function AiBillingChart({ days, locale }: { days: AiUsageDay[]; locale: string }) {
  const t = useAdminT('admin.aiUsage');
  const [measure, setMeasure] = useState<Measure>('requests');
  const config = {
    requests: { label: t('requests'), color: 'var(--brand-gold)' },
    inputTokens: { label: t('inputTokens'), color: 'var(--brand-gold)' },
    outputTokens: { label: t('outputTokens'), color: 'var(--chart-2)' },
    netUsd: { label: t('netUsd'), color: 'var(--brand-gold)' },
  };
  const decimal = measure === 'netUsd';
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
  const usd = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', maximumFractionDigits: 6 });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
  const chartDays = days.map((day) => ({
    ...day,
    netUsd: day.requests > 0 && day.unpricedRequests === day.requests ? null : day.netUsd,
  }));
  const formatTick = (value: number) => decimal ? usd.format(value) : compact.format(value);

  return (
    <div className="space-y-4">
      <div role="group" aria-label={t('chartMeasure')} className="flex flex-wrap gap-2">
        {measureKeys.map((key) => (
          <Button
            key={key}
            type="button"
            size="sm"
            variant="outline"
            className={key === measure ? 'border-gm-gold/50 bg-gm-gold/15 text-gm-text' : undefined}
            aria-pressed={key === measure}
            onClick={() => setMeasure(key)}
          >
            {t(key)}
          </Button>
        ))}
      </div>
      <ChartContainer
        config={config}
        className="aspect-auto h-[230px] min-w-0 w-full sm:h-[280px]"
        aria-label={t('chartMeasure') + ' · ' + t(measure)}
      >
        <BarChart key={measure} data={chartDays} accessibilityLayer margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="date" tickFormatter={(value: string) => value.slice(8)} minTickGap={14} tickLine={false} axisLine={false} />
          <YAxis
            width={decimal ? 77 : 40}
            tickFormatter={formatTick}
            allowDecimals={decimal}
            domain={[0, (max: number) => max > 0 ? max : decimal ? 0.01 : 1]}
            tickLine={false}
            axisLine={false}
          />
          <ChartTooltip
            content={<ChartTooltipContent labelFormatter={(value) => date.format(new Date(value + 'T00:00:00Z'))} />}
          />
          {measure === 'tokens' && <ChartLegend content={<ChartLegendContent />} />}
          {measures[measure].map((key) => (
            <Bar key={key} dataKey={key} fill={config[key].color} maxBarSize={52} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          ))}
        </BarChart>
      </ChartContainer>
    </div>
  );
}
