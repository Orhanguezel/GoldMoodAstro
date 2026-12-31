'use client';

import { useEffect, useMemo, useState } from 'react';
import BirthChartForm from '@/components/containers/birth-chart/BirthChartForm';
import type { BirthChart, NatalChart, PlanetKey, PlanetPlacement } from '@/types/common';
import { Compass, Sparkles, ChevronLeft, Calendar, MapPin, Clock, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import {
  useListMyBirthChartsQuery,
  useDeleteBirthChartMutation,
} from '@/integrations/rtk/public/birth_charts.endpoints';
import { useAuthStore } from '@/features/auth/auth.store';
import ShareCard from '@/components/common/ShareCard';
import { useUiSection } from '@/i18n';
import { localizePath } from '@/integrations/shared';
import { SIGN_LABELS } from '@/lib/zodiac/pair';
import { PLANET_LABELS } from '@/lib/zodiac/planets';

const PLANET_ORDER: PlanetKey[] = [
  'sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto',
];

const SIGN_SYMBOLS = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'];

const CHART_TEXT = {
  tr: { dateLocale: 'tr-TR', house: 'ev', retrograde: 'Retro', share: 'Doğum haritamı GoldMoodAstro’da çıkardım ✨', rising: 'Yükselen', discover: 'Siz de kendi haritanızı çıkarın:' },
  en: { dateLocale: 'en-US', house: 'house', retrograde: 'Retro', share: 'I created my birth chart on GoldMoodAstro ✨', rising: 'Rising', discover: 'Discover yours too:' },
  de: { dateLocale: 'de-DE', house: 'Haus', retrograde: 'Retro', share: 'Ich habe mein Geburtshoroskop auf GoldMoodAstro erstellt ✨', rising: 'Aszendent', discover: 'Entdecke auch deins:' },
} as const;

function chartLocale(locale: string): keyof typeof CHART_TEXT {
  return locale === 'en' || locale === 'de' ? locale : 'tr';
}

function point(longitude: number, radius: number, center = 180) {
  const angle = ((longitude - 90) * Math.PI) / 180;
  return {
    x: center + radius * Math.cos(angle),
    y: center + radius * Math.sin(angle),
  };
}

function formatDegree(p: PlanetPlacement) {
  const degree = Math.floor(p.degree_in_sign);
  const minutes = Math.round((p.degree_in_sign - degree) * 60);
  return `${degree}°${String(minutes).padStart(2, '0')}`;
}

function aspectVisual(type: string) {
  const isHarmonic = type === 'trine' || type === 'sextile';
  const isHarsh = type === 'square' || type === 'opposition';
  const isMajor = type === 'conjunction' || isHarsh || type === 'trine';
  return {
    stroke: isHarmonic ? 'var(--gm-primary)' : isHarsh ? 'var(--gm-error)' : 'var(--gm-primary-light)',
    strokeOpacity: isMajor ? '0.7' : '0.4',
    strokeWidth: isMajor ? '1.8' : '0.9',
  };
}

function ChartWheel({ chart, locale }: { chart: NatalChart; locale: string }) {
  const lang = chartLocale(locale);
  const planets = useMemo(() => PLANET_ORDER.map((key) => chart.planets[key]).filter(Boolean), [chart]);

  return (
    <div className="mx-auto aspect-square w-full max-w-[560px] relative">
      <svg viewBox="0 0 360 360" className="h-full w-full">
        <defs>
          <radialGradient id="wheelGrad" cx="50%" cy="50%" r="50%" fx="50%" fy="50%">
            <stop offset="0%" stopColor="color-mix(in srgb, var(--gm-primary) 14%, var(--gm-bg-deep))" />
            <stop offset="100%" stopColor="var(--gm-surface)" />
          </radialGradient>
        </defs>
        <circle cx="180" cy="180" r="164" fill="url(#wheelGrad)" stroke="var(--gm-primary)" strokeWidth="0.5" />
        <circle cx="180" cy="180" r="132" fill="none" stroke="var(--gm-border-soft)" strokeWidth="0.5" />
        <circle cx="180" cy="180" r="84" fill="none" stroke="var(--gm-border-soft)" strokeWidth="0.5" />

        {/* Sign sectors and symbols */}
        {Array.from({ length: 12 }).map((_, i) => {
          const longitude = i * 30;
          const a = point(longitude, 84);
          const b = point(longitude, 164);
          const label = point(longitude + 15, 148);
          return (
            <g key={i}>
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--gm-border)" strokeWidth="0.8" strokeOpacity="0.35" />
              <text x={label.x} y={label.y + 7} textAnchor="middle" className="fill-[var(--gm-primary)] text-[20px] font-serif">
                {SIGN_SYMBOLS[i]}
              </text>
            </g>
          );
        })}

        {/* House cusps */}
        {chart.houses?.map((cusp) => {
          const a = point(cusp.longitude, 84);
          const b = point(cusp.longitude, 164);
          return (
            <line
              key={`cusp-${cusp.house}`}
              x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke="var(--gm-primary-dark)"
              strokeOpacity="0.45"
              strokeWidth="1"
            />
          );
        })}

        {/* ASC / MC axes */}
        {chart.ascendant && (() => {
          const a = point(chart.ascendant.longitude, 78);
          const b = point(chart.ascendant.longitude, 170);
          return (
            <line
              x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke="var(--gm-primary)"
              strokeOpacity="0.8"
              strokeWidth="2"
            />
          );
        })()}
        {chart.midheaven && (() => {
          const a = point(chart.midheaven.longitude, 78);
          const b = point(chart.midheaven.longitude, 170);
          return (
            <line
              x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke="var(--gm-primary-light)"
              strokeOpacity="0.6"
              strokeWidth="1.5"
              strokeDasharray="4,2"
            />
          );
        })()}

        {/* Aspect lines */}
        {chart.aspects.slice(0, 30).map((aspect, i) => {
          const a = chart.planets[aspect.planet_a];
          const b = chart.planets[aspect.planet_b];
          if (!a || !b) return null;
          const p1 = point(a.longitude, 80);
          const p2 = point(b.longitude, 80);
          const visual = aspectVisual(aspect.type);
          return (
            <line
              key={`${aspect.planet_a}-${aspect.planet_b}-${i}`}
              x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y}
              stroke={visual.stroke}
              strokeOpacity={visual.strokeOpacity}
              strokeWidth={visual.strokeWidth}
            />
          );
        })}

        {/* Planets symbols */}
        {planets.map((planet, i) => {
          const p = point(planet.longitude, 105 + (i % 2) * 15);
          return (
            <text
              key={planet.key}
              x={p.x} y={p.y + 8}
              textAnchor="middle"
              className="fill-[var(--gm-text)] text-[24px] font-serif opacity-90 cursor-help"
            >
              <title>{`${PLANET_LABELS[lang][planet.key]}: ${SIGN_LABELS[lang][planet.sign]}, ${planet.house}. ${CHART_TEXT[lang].house}`}</title>
              {planet.symbol}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

export default function BirthChartPageClient() {
  const params = useParams<{ locale?: string }>();
  const locale = params?.locale || 'tr';
  const lang = chartLocale(locale);
  const text = CHART_TEXT[lang];
  const signLabel = (sign?: string) => (sign ? SIGN_LABELS[lang][sign] ?? sign : '');
  const { ui } = useUiSection('ui_extra' as any);
  const { isAuthenticated } = useAuthStore();
  const [chart, setChart] = useState<BirthChart | null>(null);
  const [showForm, setShowForm] = useState(false);

  const { data: savedCharts } = useListMyBirthChartsQuery(undefined, {
    skip: !isAuthenticated,
  });
  const [deleteChart] = useDeleteBirthChartMutation();

  useEffect(() => {
    if (!chart && !showForm && savedCharts && savedCharts.length > 0) {
      setChart(savedCharts[0]);
    }
  }, [savedCharts, chart, showForm]);

  async function handleDelete() {
    if (!chart) return;
    if (!confirm(ui('ui_extra_b0_bc_delete_confirm', 'Are you sure you want to delete this chart?'))) return;
    try {
      await deleteChart(chart.id).unwrap();
      toast.success(ui('ui_extra_b0_bc_deleted', 'Chart deleted'));
      setChart(null);
      setShowForm(true);
    } catch {
      toast.error(ui('ui_extra_b0_bc_delete_failed', 'Could not delete.'));
    }
  }

  return (
    <main className="min-h-screen bg-[var(--gm-bg)] px-4 pb-24 pt-12 text-[var(--gm-text)]">
      <div className="mx-auto max-w-[var(--gm-w-wide)]">
        {!chart ? (
          <>
            <div className="mx-auto mb-16 max-w-[var(--gm-w-narrow)] text-center">
              <div className="flex items-center justify-center gap-3 mb-6">
                <span className="w-8 h-px bg-[var(--gm-primary)]" />
                <span className="text-[var(--gm-primary)] font-bold text-xs uppercase tracking-[0.2em]">{ui('ui_extra_b0_bc_cosmic_guide', 'Cosmic Guide')}</span>
                <span className="w-8 h-px bg-[var(--gm-primary)]" />
              </div>
              <h2 className="mb-8 font-serif text-[clamp(2.5rem,5vw,4.5rem)] font-light leading-tight text-[var(--gm-text)]">
                {ui('ui_extra_b0_bc_signature_heading', 'Your Signature in the Sky')}
              </h2>
              <p className="text-xl font-serif italic text-[var(--gm-text-dim)] leading-relaxed">
                {ui('ui_extra_b0_bc_signature_desc', 'Analyze your spiritual DNA by exploring the planetary positions, house placements and core aspects of your birth moment.')}
              </p>
            </div>
            <div className="max-w-[var(--gm-w-narrow)] mx-auto">
              <BirthChartForm onSuccess={(c) => { setChart(c); setShowForm(false); }} />
            </div>
          </>
        ) : (
          <div className="grid gap-12 lg:grid-cols-[400px_1fr] lg:items-start">
            <aside className="space-y-8">
              <div className="rounded-3xl border border-[var(--gm-primary)]/20 bg-[var(--gm-surface)] p-10 relative overflow-hidden shadow-[var(--gm-shadow-soft)]">
                <div className="absolute top-0 right-0 p-4">
                  <Compass className="w-12 h-12 text-[var(--gm-primary)] opacity-10" />
                </div>
                
                <h2 className="mb-6 font-serif text-4xl text-[var(--gm-text)] leading-tight">{chart.name}</h2>
                
                <div className="space-y-4">
                  <div className="flex items-center gap-4 text-[var(--gm-text-dim)]">
                    <MapPin className="w-4 h-4 text-[var(--gm-primary)]" />
                    <span className="text-sm font-medium">{chart.pob_label}</span>
                  </div>
                  <div className="flex items-center gap-4 text-[var(--gm-text-dim)]">
                    <Calendar className="w-4 h-4 text-[var(--gm-primary)]" />
                    <span className="text-sm font-medium">{new Date(chart.dob).toLocaleDateString(text.dateLocale, { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                  </div>
                  <div className="flex items-center gap-4 text-[var(--gm-text-dim)]">
                    <Clock className="w-4 h-4 text-[var(--gm-primary)]" />
                    <span className="text-sm font-medium">{String(chart.tob).slice(0, 5)}</span>
                  </div>
                </div>

                <div className="mt-12 pt-8 border-t border-[var(--gm-border-soft)] space-y-4">
                  <ShareCard
                    title={ui('ui_extra_b0_bc_share_title', 'Share My Birth Chart')}
                    shareText={`${text.share}\n☀️ ${PLANET_LABELS[lang].sun}: ${signLabel(chart.chart_data.planets.sun?.sign)}  •  🌙 ${PLANET_LABELS[lang].moon}: ${signLabel(chart.chart_data.planets.moon?.sign)}  •  ↑ ${text.rising}: ${signLabel(chart.chart_data.ascendant?.sign)}\n${text.discover}`}
                    variant="birth-chart"
                    data={{
                      sun: signLabel(chart.chart_data.planets.sun?.sign),
                      moon: signLabel(chart.chart_data.planets.moon?.sign),
                      rising: signLabel(chart.chart_data.ascendant?.sign)
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => { setChart(null); setShowForm(true); }}
                    className="flex items-center gap-3 text-[var(--gm-primary)] font-bold text-xs uppercase tracking-widest hover:translate-x-2 transition-transform"
                  >
                    <ChevronLeft className="w-4 h-4" /> {ui('ui_extra_b0_bc_new_chart', 'Create New Chart')}
                  </button>
                  {isAuthenticated && (savedCharts?.some((c) => c.id === chart.id) ?? false) && (
                    <button
                      type="button"
                      onClick={handleDelete}
                      className="flex items-center gap-3 text-[var(--gm-text-dim)] hover:text-[var(--gm-error)] text-[10px] uppercase tracking-widest transition-colors"
                    >
                      <Trash2 className="w-3 h-3" /> {ui('ui_extra_b0_bc_delete_this', 'Delete this chart')}
                    </button>
                  )}
                </div>

                {isAuthenticated && savedCharts && savedCharts.length > 1 && (
                  <div className="mt-6 pt-6 border-t border-[var(--gm-border-soft)]">
                    <p className="font-display text-[9px] tracking-[0.3em] uppercase text-[var(--gm-primary-dark)] mb-3">
                      {ui('ui_extra_b0_bc_other_charts', 'My other charts')}
                    </p>
                    <div className="space-y-1.5">
                      {savedCharts.filter((c) => c.id !== chart.id).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setChart(c)}
                          className="block w-full text-left text-sm text-[var(--gm-text-dim)] hover:text-[var(--gm-primary)] transition-colors"
                        >
                          → {c.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="p-10 rounded-3xl bg-[var(--gm-surface-high)] border border-[var(--gm-primary)]/20 shadow-[var(--gm-shadow-soft)]">
                <h4 className="font-serif text-2xl text-[var(--gm-text)] mb-4">{ui('ui_extra_b0_bc_deep_analysis', 'Deep Analysis')}</h4>
                <p className="text-[var(--gm-text-dim)] text-sm leading-relaxed mb-8">
                  {ui('ui_extra_b0_bc_deep_analysis_desc', 'This chart is your fingerprint in the sky. Planetary house placements and their aspects reveal the core potentials in your life.')}
                </p>
                <Link href={localizePath(locale, '/consultants')} className="flex w-full items-center justify-center gap-3 rounded-full bg-[var(--gm-primary)] px-8 py-4 text-xs font-bold uppercase tracking-[0.2em] text-white shadow-[var(--gm-shadow-card)] transition-all hover:-translate-y-0.5 hover:bg-[var(--gm-primary-dark)]">
                  {ui('ui_extra_b0_bc_expert_analysis', 'Get Expert Analysis')} <Sparkles className="w-4 h-4" />
                </Link>
              </div>
            </aside>

            <section className="rounded-3xl border border-[var(--gm-primary)]/20 bg-[var(--gm-surface)] p-8 md:p-12 relative overflow-hidden shadow-[var(--gm-shadow-soft)]">
              
              <ChartWheel chart={chart.chart_data} locale={locale} />
              
              <div className="mt-16 grid gap-6 sm:grid-cols-2">
                {PLANET_ORDER.map((key) => {
                  const planet = chart.chart_data.planets[key];
                  if (!planet) return null;
                  return (
                    <div key={key} className="flex items-center gap-6 p-6 rounded-2xl border border-[var(--gm-border-soft)] bg-[var(--gm-bg-deep)]/40 hover:bg-[var(--gm-surface-high)] transition-colors group">
                      <span className="w-12 h-12 rounded-full bg-[var(--gm-surface)] flex items-center justify-center font-serif text-3xl text-[var(--gm-primary)] border border-[var(--gm-border-soft)] group-hover:scale-110 transition-transform">
                        {planet.symbol}
                      </span>
                      <div className="flex-1">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-bold text-[var(--gm-text)] uppercase tracking-wider">{PLANET_LABELS[lang][key]}</span>
                          <span className="text-[10px] text-[var(--gm-primary)] font-bold">{planet.house}. {ui('ui_extra_b0_bc_house_label', 'EV')}</span>
                        </div>
                        <div className="text-xs text-[var(--gm-text-dim)] flex items-center gap-2">
                          <span className="text-[var(--gm-primary)]">{signLabel(planet.sign)}</span>
                          <span className="opacity-30">·</span>
                          <span>{formatDegree(planet)}</span>
                          {planet.retrograde && (
                            <>
                              <span className="opacity-30">·</span>
                              <span className="text-[var(--gm-error)] font-bold">{text.retrograde}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
