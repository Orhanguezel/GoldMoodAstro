import { getDaySky, MOON_PHASE_TR, SIGN_TR, type DaySky } from "@goldmood/shared-backend/modules/astrology/daySky";
import { findRiskyTopics } from "@goldmood/shared-backend/modules/_shared/contentModeration";

const site = "https://goldmoodastro.com";
const dateLabel = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", timeZone: "UTC" });
const oneDay = 86_400_000;

type Draft = {
  date: string;
  format: string;
  title: string;
  caption: string;
  linkUrl: string;
  notes: string;
  imageUrl?: string;
};

export function assertSafeTelegramText(text: string) {
  const findings = findRiskyTopics(text);
  if (findings.length) throw new Error(`İçerik kontrolü: ${findings.map((item) => item.category).join(", ")}`);
}

function skyNote(sky: DaySky) {
  return `${MOON_PHASE_TR[sky.moonPhase]}, Ay ${SIGN_TR[sky.moon.sign]}, Güneş ${SIGN_TR[sky.sun.sign]}`;
}

function link(path: string, week: string, format: string) {
  const url = new URL(path, site);
  url.search = new URLSearchParams({
    utm_source: "telegram", utm_medium: "social", utm_campaign: `telegram-${week}`, utm_content: format,
  }).toString();
  return url.href;
}

type TarotCard = { slug: string; name: string; arcana: string; keywords_resolved?: string[] };
const reflectionCards = new Set([
  "temperance", "strength", "the-empress", "the-hermit", "the-high-priestess",
  "the-star", "the-sun", "the-world",
]);

export async function fetchTarotCards(): Promise<TarotCard[]> {
  const response = await fetch(`${site}/api/tarot/cards?locale=tr`, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`Tarot kataloğu HTTP ${response.status}`);
  const result = await response.json() as { data: TarotCard[] };
  return result.data;
}

async function tarotPicks(week: string, loadCards: () => Promise<TarotCard[]>) {
  const cards = (await loadCards()).filter((card) =>
    card.arcana === "major" && reflectionCards.has(card.slug) && card.name && !findRiskyTopics(card.name).length &&
    Array.isArray(card.keywords_resolved) && card.keywords_resolved.some((word) => word && !findRiskyTopics(word).length)
  ).sort((a, b) => a.slug.localeCompare(b.slug));
  if (cards.length < 3) throw new Error("Tarot kataloğunda üç uygun kart bulunamadı.");
  const offset = ((Math.floor(Date.parse(week) / (7 * oneDay)) % cards.length) + cards.length) % cards.length;
  return Array.from({ length: 3 }, (_, index) => {
    const card = cards[(offset + index) % cards.length]!;
    const words = card.keywords_resolved!.filter((word) => word && !findRiskyTopics(word).length).slice(0, 2);
    return { slug: card.slug, name: card.name, words: words.join(", ") };
  });
}

export function parseTelegramWeek(week: string) {
  const start = new Date(`${week}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week) || start.getUTCDay() !== 1 || start.toISOString().slice(0, 10) !== week) {
    throw new Error("Hafta başlangıcı için geçerli bir pazartesi tarihi seçin.");
  }
  return start;
}

export async function generateTelegramDrafts(week: string, loadCards: () => Promise<TarotCard[]>, moonImage?: string) {
  const start = parseTelegramWeek(week);
  if (moonImage) {
    const url = new URL(moonImage);
    if (url.origin !== site || !/^\/uploads\/telegram\/[\w.-]+\.(png|jpe?g)$/i.test(url.pathname)) {
      throw new Error("Ay görseli GoldMoodAstro’nun /uploads/telegram/ dizininde olmalı.");
    }
  }

  const dates = Array.from({ length: 7 }, (_, index) => new Date(+start + index * oneDay).toISOString().slice(0, 10));
  const [sky, cards] = await Promise.all([Promise.all(dates.map(getDaySky)), tarotPicks(week, loadCards)]);
  const [monday, , wednesday, , friday, , sunday] = sky;
  const phase = sky.find((day) => day.moonPhaseExact && (day.moonPhase === "new" || day.moonPhase === "full"));
  if (moonImage && !phase) throw new Error("Bu hafta yeniay veya dolunay taslağı bulunmuyor.");

  const posts: Draft[] = [
    {
      date: monday!.date,
      format: "haftaya-baslarken",
      title: "Haftaya başlarken",
      caption: `🌙 Haftaya başlarken\n\n${dateLabel.format(new Date(monday!.date))} • ${skyNote(monday!)}.\n\nBu hafta kendine biraz daha çok zaman ayırabileceğin bir konu var mı? Dinlenmek, yarım kalan bir işi toparlamak ya da birine zaman ayırmak. Sen hangisini seçerdin?`,
      linkUrl: link("/tr/burclar", week, "haftaya-baslarken"),
      notes: `Swiss Ephemeris / getDaySky (${monday!.date}). Kapanış sorusu editoryeldir.`,
    },
    {
      date: wednesday!.date,
      format: "tarot-sec",
      title: "Bir tarot kartı seç",
      caption: `🃏 Bir tarot kartı seç\n\n${cards.map((card, index) => `${index + 1}. ${card.name} · ${card.words}`).join("\n")}\n\nBugünkü ruh hâline en yakın olanı seç. İstersen numarasını gruba yaz.`,
      linkUrl: link("/tr/tarot", week, "tarot-sec"),
      notes: `GoldMoodAstro tarot kataloğu /api/tarot/cards?locale=tr. Kartlar: ${cards.map((card) => card.slug).join(", ")}.`,
    },
    {
      date: friday!.date,
      format: "soru-cevap",
      title: "Cuma soru kutusu",
      caption: "💬 Cuma soru kutusu\n\nDoğum haritasında en çok hangi başlığı merak ediyorsun? Güneş burcu, Ay burcu ya da yükselen. Buraya tek bir soru bırakabilirsin.",
      linkUrl: link("/tr/buyuk-uclu", week, "soru-cevap"),
      notes: "Editoryel topluluk sorusu.",
    },
    {
      date: sunday!.date,
      format: "hafta-ozeti",
      title: "Haftanın gökyüzü özeti",
      caption: `✨ Haftanın gökyüzü özeti\n\nPazartesi: ${MOON_PHASE_TR[monday!.moonPhase]}, Ay ${SIGN_TR[monday!.moon.sign]}.\n${phase ? `${dateLabel.format(new Date(phase.date))}: ${MOON_PHASE_TR[phase.moonPhase]}, Ay ${SIGN_TR[phase.moon.sign]}.\n` : ""}Pazar: ${MOON_PHASE_TR[sunday!.moonPhase]}, Ay ${SIGN_TR[sunday!.moon.sign]}.\n\nHaftanın kapanışında aklında kalan bir anı tek cümleyle yaz.`,
      linkUrl: link("/tr/burclar", week, "hafta-ozeti"),
      notes: `Swiss Ephemeris / getDaySky (${monday!.date}–${sunday!.date}).`,
    },
  ];

  if (phase) {
    const phaseName = MOON_PHASE_TR[phase.moonPhase];
    const heading = `${SIGN_TR[phase.moon.sign]} burcunda ${phaseName.toLocaleLowerCase("tr")}`;
    posts.push({
      date: phase.date,
      format: "ay-fazi",
      title: heading,
      caption: `🌙 ${heading}\n\n${dateLabel.format(new Date(phase.date))} gökyüzü kaydı • ${skyNote(phase)}.\n\nBugün kendine şunu sorabilirsin: Önümüzdeki günlerde neye biraz daha fazla alan açmak istiyorum?`,
      linkUrl: link("/tr/burclar", week, "ay-fazi"),
      notes: `Swiss Ephemeris / getDaySky (${phase.date}, günlük örnek). Soru editoryeldir.`,
      imageUrl: moonImage,
    });
  }

  return posts.sort((a, b) => a.date.localeCompare(b.date)).map(({ date, format, ...post }) => {
    assertSafeTelegramText(`${post.title}\n${post.caption}`);
    if (post.imageUrl && `${post.caption}\n\n${post.linkUrl}`.length > 1024) throw new Error("Görsel açıklaması 1024 karakteri aşıyor.");
    return {
      ...post,
      sourceRef: `goldmood-telegram:${date}:${format}`,
      notes: `İçerik günü ${date}. ${post.notes}`,
    };
  });
}
