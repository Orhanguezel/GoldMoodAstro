import type { NatalChart, TransitChart } from '../astrology';
import type { DailyReadingRow } from './types';
import { safeFallbackReading } from './safety';
import { chat, getOpenAiApiKey, getOpenAiPrimaryModel } from '../llm/provider';

function compactRecent(readings: DailyReadingRow[]) {
  return readings.map((r) => ({
    date: String(r.reading_date),
    content: r.content.slice(0, 700),
  }));
}

export async function generateReadingText(args: {
  chart: NatalChart;
  transit: TransitChart;
  recentReadings: DailyReadingRow[];
  attempt: number;
}): Promise<{ content: string; model: string }> {
  const model = getOpenAiPrimaryModel() ?? (process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini');
  const sun = args.chart.planets.sun;

  const fallback = { content: safeFallbackReading(sun.sign_label), model: 'deterministic-local' };
  if (!getOpenAiApiKey()) return fallback;

  try {
    const result = await chat({
      provider: 'openai',
      model,
      system: 'Türkçe, umut veren ve kesin yargılardan kaçınan günlük astroloji yorumu yaz. Yalnızca kişisel farkındalık ve değerlendirme çerçevesinde kal.',
      user: JSON.stringify({
        natal_sun: sun,
        natal_moon: args.chart.planets.moon,
        transit_aspects: args.transit.aspects_to_natal.slice(0, 10),
        recent_readings: compactRecent(args.recentReadings),
        attempt: args.attempt,
        instruction: '180-260 kelime, önce kısa tema sonra ilişki/iş/özbakım önerisi. Son 30 gün cümlelerini tekrar etme.',
      }),
    });
    return result.content ? { content: result.content, model: result.model } : fallback;
  } catch {
    return fallback;
  }
}
