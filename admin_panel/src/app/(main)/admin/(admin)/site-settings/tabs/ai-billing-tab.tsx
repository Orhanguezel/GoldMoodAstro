'use client';

import { useState } from 'react';
import { Activity, CalendarDays, Coins, ExternalLink, RefreshCw } from 'lucide-react';
import { AiConnection } from '@/app/(main)/admin/_components/common/AiConnection';
import { useAdminT } from '@/app/(main)/admin/_components/common/useAdminT';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  useGetAiUsageAdminQuery, useGetAiUsageArchiveAdminQuery, type AiUsageTotals,
} from '@/integrations/endpoints/admin/ai_billing_admin.endpoints';
import { usePreferencesStore } from '@/stores/preferences/preferences-provider';
import { AiBillingChart } from './ai-billing-chart';

const formatters = (locale: string) => ({
  count: new Intl.NumberFormat(locale),
  usd: new Intl.NumberFormat(locale, {
    style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 8,
  }),
  date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }),
  month: new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }),
});

function monthOptions(first: string, last: string): string[] {
  const options = [];
  const cursor = dayDate(last + '-01');
  while (cursor.toISOString().slice(0, 7) >= first) {
    options.push(cursor.toISOString().slice(0, 7));
    cursor.setUTCMonth(cursor.getUTCMonth() - 1);
  }
  return options;
}

function dayDate(value: string) {
  return new Date(value + 'T00:00:00Z');
}

function estimated(value: AiUsageTotals, key: 'netUsd' | 'grossUsd', usd: Intl.NumberFormat) {
  return value.requests > 0 && value.unpricedRequests === value.requests ? '—' : usd.format(value[key]);
}

export function AiBillingTab() {
  const t = useAdminT('admin.aiUsage');
  const locale = usePreferencesStore((state) => state.adminLocale) || 'tr';
  const [selectedMonth, setSelectedMonth] = useState<string>();
  const query = useGetAiUsageAdminQuery(selectedMonth);
  const report = query.currentData?.data;
  const { count, usd, date, month } = formatters(locale);
  const summaryUsd = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', maximumFractionDigits: 6 });
  const currentMonth = query.data?.data.currentMonth;
  const firstMonth = query.data?.data.firstMonth;
  const months = firstMonth && currentMonth ? monthOptions(firstMonth, currentMonth) : [];
  const visibleMonth = selectedMonth ?? currentMonth ?? '';

  if (!report && !query.data) return (
    <div className="space-y-4">
      <AiConnection />
      <p role={query.isError ? 'alert' : 'status'} className="text-sm text-gm-muted">
        {t(query.isError ? 'loadError' : 'loading')}
      </p>
      {query.isError && <Button variant="outline" onClick={() => void query.refetch()}>{t('refresh')}</Button>}
    </div>
  );

  const stats = report?.totals;
  const today = report?.days.find((day) => day.date === report.today);
  const timestamp = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium', timeStyle: 'short', timeZone: report?.timeZone,
  });

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="font-serif text-2xl text-gm-text">{t('overview')}</h3>
          <p className="mt-1 text-sm text-gm-muted">{t('scope')}</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <label htmlFor="ai-usage-month" className="block text-xs font-medium text-gm-muted">{t('month')}</label>
            <Select value={visibleMonth} onValueChange={(value) => setSelectedMonth(value === currentMonth ? undefined : value)}>
              <SelectTrigger id="ai-usage-month" className="min-w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {months.map((value) => (
                  <SelectItem key={value} value={value}>{month.format(dayDate(value + '-01'))}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>
            <RefreshCw className="size-4" aria-hidden="true" />
            {t('refresh')}
          </Button>
        </div>
      </div>

      {report && stats ? <>
        <div className="grid gap-3 min-[375px]:grid-cols-2 min-[1360px]:grid-cols-4">
          {today ? <>
            <Metric icon={CalendarDays} label={t('todayRequests')} value={count.format(today.requests)} />
            <Metric icon={Coins} label={t('todayCost')} value={estimated(today, 'netUsd', summaryUsd)} />
          </> : <>
            <Metric icon={CalendarDays} label={t('inputTokens')} value={count.format(stats.inputTokens)} />
            <Metric icon={Activity} label={t('outputTokens')} value={count.format(stats.outputTokens)} />
          </>}
          <Metric icon={Activity} label={t(today ? 'currentRequests' : 'monthRequests')} value={count.format(stats.requests)}
            detail={today ? t('tokenDetail', { input: count.format(stats.inputTokens), output: count.format(stats.outputTokens) }) : undefined} />
          <Metric icon={Coins} label={t(today ? 'currentCost' : 'monthCost')} value={estimated(stats, 'netUsd', summaryUsd)}
            detail={t('grossDetail', { value: estimated(stats, 'grossUsd', summaryUsd) })} />
        </div>

        <Card className="min-w-0 border-gm-border-soft bg-gm-surface/25">
          <CardHeader>
            <CardTitle className="font-serif text-xl">{t('chart')}</CardTitle>
            <CardDescription>{month.format(dayDate(report.month + '-01'))} · {t('berlinTime')}</CardDescription>
          </CardHeader>
          <CardContent>
            {stats.requests ? <AiBillingChart days={report.days} locale={locale} /> : <p className="text-sm text-gm-muted">{t('emptyMonth')}</p>}
          </CardContent>
        </Card>

        <Card className="min-w-0 border-gm-border-soft bg-gm-surface/25">
          <CardHeader><CardTitle className="font-serif text-xl">{t('dailyTable')}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <Table aria-label={t('dailyTable')} className="min-w-[620px] tabular-nums">
              <TableHeader><TableRow>{['date', 'requests', 'inputTokens', 'outputTokens', 'netUsd'].map((key) => (
                <TableHead key={key} className={key === 'date' ? '' : 'text-right'}>{t(key)}</TableHead>
              ))}</TableRow></TableHeader>
              <TableBody>{report.days.filter((day) => day.requests || day.date === report.today).reverse().map((day) => (
                <TableRow key={day.date}>
                  <TableCell>{date.format(dayDate(day.date))}{day.date === report.today && ` · ${t('today')}`}</TableCell>
                  <TableCell className="text-right">{count.format(day.requests)}</TableCell>
                  <TableCell className="text-right">{count.format(day.inputTokens)}</TableCell>
                  <TableCell className="text-right">{count.format(day.outputTokens)}</TableCell>
                  <TableCell className="text-right font-medium">{estimated(day, 'netUsd', usd)}{day.unpricedRequests > 0 && ' *'}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
            {stats.unpricedRequests > 0 && <p className="text-sm text-gm-muted" role="note">* {t('unpriced', { count: count.format(stats.unpricedRequests) })}</p>}
            {stats.requests === 0 && !today && <p className="text-sm text-gm-muted">{t('emptyMonth')}</p>}
          </CardContent>
        </Card>

        <Card className="min-w-0 border-gm-border-soft bg-gm-surface/25">
          <CardHeader>
            <CardTitle className="font-serif text-xl">{t('recent')}</CardTitle>
            <CardDescription>{t('recentDescription')} · {t('berlinTime')}</CardDescription>
          </CardHeader>
          <CardContent>
            {report.recent.length ? (
              <Table aria-label={t('recent')} className="min-w-[700px] tabular-nums">
                <TableHeader><TableRow>{['date', 'provider', 'model', 'inputTokens', 'outputTokens', 'netUsd'].map((key) => (
                  <TableHead key={key} className={['date', 'provider', 'model'].includes(key) ? '' : 'text-right'}>{t(key)}</TableHead>
                ))}</TableRow></TableHeader>
                <TableBody>{report.recent.map((call) => (
                  <TableRow key={call.id}>
                    <TableCell>{timestamp.format(new Date(call.timestamp))}</TableCell>
                    <TableCell>{call.provider === 'openai' ? 'OpenAI' : call.provider === 'anthropic' ? 'Anthropic' : call.provider}</TableCell>
                    <TableCell className="font-mono text-xs">{call.model}</TableCell>
                    <TableCell className="text-right">{count.format(call.inputTokens)}</TableCell>
                    <TableCell className="text-right">{count.format(call.outputTokens)}</TableCell>
                    <TableCell className="text-right font-medium">{call.netUsd === null ? '—' : usd.format(call.netUsd)}</TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>
            ) : <p className="text-sm text-gm-muted">{t('emptyMonth')}</p>}
          </CardContent>
        </Card>
      </> : <p role={query.isError ? 'alert' : 'status'} className="text-sm text-gm-muted">{t(query.isError ? 'loadError' : 'loading')}</p>}

      <Card className="min-w-0 border-gm-border-soft bg-gm-surface/25">
        <CardHeader><CardTitle className="font-serif text-xl">{t('billing')}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="max-w-3xl text-sm text-gm-muted">{t('billingDescription')}</p>
          <div className="flex flex-wrap gap-2">
            {[
              ['openaiUsage', 'https://platform.openai.com/usage'],
              ['openaiBilling', 'https://platform.openai.com/settings/organization/billing/overview'],
            ].map(([label, href]) => (
              <Button key={label} asChild variant="outline" size="sm">
                <a href={href} target="_blank" rel="noreferrer">{t(label)} <ExternalLink className="size-3.5" aria-hidden="true" /></a>
              </Button>
            ))}
          </div>
          <AiConnection />
        </CardContent>
      </Card>

      <AnthropicArchive locale={locale} />
    </div>
  );
}

function Metric({ icon: Icon, label, value, detail }: {
  icon: typeof Activity; label: string; value: string; detail?: string;
}) {
  return (
    <Card className="min-w-0 gap-0 border-gm-border-soft bg-gm-surface/30 py-0">
      <CardContent className="space-y-2 p-4">
        <div className="flex items-start gap-2 text-sm text-gm-muted">
          <Icon className="mt-0.5 size-4 shrink-0 text-gm-gold" aria-hidden="true" />
          <span>{label}</span>
        </div>
        <p className="break-words text-lg font-semibold tabular-nums text-gm-text sm:text-xl">{value}</p>
        {detail && <p className="text-xs text-gm-muted">{detail}</p>}
      </CardContent>
    </Card>
  );
}

function AnthropicArchive({ locale }: { locale: string }) {
  const t = useAdminT('admin.aiUsage');
  const [open, setOpen] = useState(false);
  const query = useGetAiUsageArchiveAdminQuery(undefined, { skip: !open });
  const archive = query.currentData?.data;
  const { count, usd, date, month } = formatters(locale);

  return (
    <details className="min-w-0 rounded-2xl border border-gm-border-soft bg-gm-surface/25"
      onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer rounded-2xl p-4 font-medium text-gm-text">{t('anthropicHistory')}</summary>
      <div className="space-y-5 px-4 pb-4">
        {archive ? <>
          <p className="text-sm text-gm-muted">
            {t('archivedBalance', { date: date.format(dayDate(archive.balance.capturedAt)), value: usd.format(archive.balance.amountUsd) })}
          </p>
          <Table aria-label={t('archiveUsage')} className="min-w-[620px] tabular-nums">
            <TableHeader><TableRow>{['month', 'inputTokens', 'outputTokens', 'netUsd', 'grossUsd'].map((key) => (
              <TableHead key={key}>{t(key)}</TableHead>
            ))}</TableRow></TableHeader>
            <TableBody>{archive.months.map((row) => (
              <TableRow key={row.month}>
                <TableCell>{month.format(dayDate(row.month + '-01'))}</TableCell>
                <TableCell>{count.format(row.inputTokens)}</TableCell>
                <TableCell>{count.format(row.outputTokens)}</TableCell>
                <TableCell>{usd.format(row.netUsd)}</TableCell>
                <TableCell>{usd.format(row.grossUsd)}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
          <h4 className="font-medium text-gm-text">{t('creditPurchases')}</h4>
          <Table aria-label={t('creditPurchases')} className="min-w-[460px] tabular-nums">
            <TableHeader><TableRow>{['date', 'creditUsd', 'paidUsd', 'expires'].map((key) => (
              <TableHead key={key}>{t(key)}</TableHead>
            ))}</TableRow></TableHeader>
            <TableBody>{archive.purchases.map((row) => (
              <TableRow key={row.date + ':' + row.creditsUsd}>
                <TableCell>{date.format(dayDate(row.date))}</TableCell>
                <TableCell>{usd.format(row.creditsUsd)}</TableCell>
                <TableCell>{usd.format(row.paidGrossUsd)}</TableCell>
                <TableCell>{date.format(dayDate(row.expiresAt))}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        </> : open && <p className="text-sm text-gm-muted" role={query.isError ? 'alert' : 'status'}>{t(query.isError ? 'loadError' : 'loading')}</p>}
      </div>
    </details>
  );
}
