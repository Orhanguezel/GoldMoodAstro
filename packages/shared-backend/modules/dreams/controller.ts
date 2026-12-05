// packages/shared-backend/modules/dreams/controller.ts
import type { FastifyReply, FastifyRequest } from 'fastify';
import { randomUUID } from 'crypto';
import * as repo from './repository';
import * as llm from '../llm';
import { interpretDreamSchema } from './validation';
import { apiMessage } from '../_shared/api-i18n';

export async function handleInterpret(req: FastifyRequest, reply: FastifyReply) {
  const user = (req as any).user;
  const { dream_text, locale } = interpretDreamSchema.parse(req.body);

  const interpretationId = randomUUID();

  try {
    // 1) Symbol Detection
    const detection = await llm.generate({
      promptKey: 'dream_symbol_detection',
      locale,
      vars: { dream_text },
      jsonMode: true,
    });

    let symbols: Array<{ name?: string; confidence?: number }> = [];
    const jsonMatch = detection.content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]);
        symbols = Array.isArray(parsed.symbols) ? parsed.symbols : [];
      } catch (e) {
        console.error('Failed to parse dream symbols JSON:', e);
      }
    }

    // 2) KB Context
    const allKbSymbols = await repo.getSymbols(locale);
    const lookup = new Map<string, string>();
    for (const s of allKbSymbols as any[]) {
      const localizedName = String(s.name || s.nameTr || '').toLowerCase().trim();
      const trName = String(s.nameTr || '').toLowerCase().trim();
      const meaning = String(s.meaning || '');
      if (localizedName) lookup.set(localizedName, meaning);
      if (trName) lookup.set(trName, meaning);
    }

    const kbLines: string[] = [];
    for (const s of symbols) {
      const meaning = lookup.get(String(s.name || '').toLowerCase());
      if (meaning) {
        kbLines.push(`- **${s.name}**: ${meaning}`);
      }
    }
    const symbolsKb = kbLines.length > 0 ? kbLines.join('\n') : '(KB eşleşmesi yok)';

    // 3) Final Interpretation
    const result = await llm.generate({
      promptKey: 'dream_interpretation',
      locale,
      vars: {
        dream_text,
        symbols_context: symbols.map((s: any) => `- ${s.name} (%${Math.round(s.confidence * 100)} güven)`).join('\n'),
        symbols_kb: symbolsKb,
      },
    });

    // 4) Save
    await repo.createInterpretation({
      id: interpretationId,
      userId: user?.id || null,
      dreamText: dream_text,
      detectedSymbols: symbols,
      interpretation: result.content,
      locale,
    });

    return reply.send({
      data: {
        id: interpretationId,
        symbols,
        interpretation: result.content,
      }
    });

  } catch (err) {
    console.error('Dream Interpretation Error:', err);
    return reply.status(500).send({ error: apiMessage(req, 'dream_failed') });
  }
}

export async function handleGetMyInterpretations(req: FastifyRequest, reply: FastifyReply) {
  const user = (req as any).user;
  if (!user) return reply.status(401).send({ error: apiMessage(req, 'unauthorized') });
  const rows = await repo.getInterpretationsByUser(user.id);
  return reply.send({ data: rows });
}

export async function handleGetInterpretation(req: FastifyRequest, reply: FastifyReply) {
  const { id } = req.params as { id: string };
  const row = await repo.getInterpretationById(id);
  if (!row) return reply.status(404).send({ error: apiMessage(req, 'dream_not_found') });
  // Sahiplik: bir kullanıcıya bağlı okuma yalnız sahibine görünür (KVKK). Anonim okuma açık kalır.
  const caller = (req as any).user;
  if ((row as any).userId && (row as any).userId !== caller?.id) {
    return reply.status(404).send({ error: apiMessage(req, 'dream_not_found') });
  }
  return reply.send({ data: row });
}

/**
 * Tum sembolleri listeler — PUBLIC, auth yok.
 *
 * Sosyal medya otomasyonu (ekosistem-sosyal-medya) gunluk seri icerikleri bu listeden
 * uretir; ayrica her sembol icin ayri SEO sayfasi acmayi mumkun kilar. Sadece POST
 * (cekme) uclari vardi, listeleme yoktu.
 */
export async function handleListSymbols(req: FastifyRequest, reply: FastifyReply) {
  const locale = ((req.query as any)?.locale as string) || 'tr';
  const items = await repo.getSymbols(locale);
  return reply.send({ data: items, count: items.length });
}
