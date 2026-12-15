// =============================================================
// LLM Prompt orchestrator
// 1) llm_prompts'tan template çek
// 2) {{placeholder}}'ları doldur
// 3) provider'ı çağır
// 4) safety check + (opsiyonel) embedding similarity ile reroll
// =============================================================
import { and, eq } from 'drizzle-orm';
import { db } from '../../db/client';
import { llmPrompts, type LlmPromptRow } from './schema';
import { chat, getOpenAiPrimaryModel, LlmError, type ChatResult, type LlmProvider } from './provider';
import { checkContent } from '../_shared/contentModeration';
import {
  embed,
  embedBulk,
  cosineSimilarity,
  maxCosineSimilarity,
  isEmbeddingAvailable,
  type EmbeddingVector,
} from './embedding';

export type RenderVars = Record<string, string | number | undefined | null>;

/** Mustache benzeri minimal renderer: {{key}} -> vars[key] */
export function renderTemplate(tpl: string, vars: RenderVars): string {
  return tpl.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_, k) => {
    const v = vars[k];
    if (v === null || v === undefined) return '';
    return String(v);
  });
}

export type GenerateArgs = {
  promptKey: string;
  locale?: string;
  vars: RenderVars;
  /** Anti-copy-paste için: bu yorumun cosine sim hesaplanacağı önceki metinler */
  recentTexts?: string[];
  /** Hızlı path: caller önceden embedding hesaplamışsa direkt vektörler. recentTexts'i atlar. */
  recentEmbeddings?: EmbeddingVector[];
  /** Override: belirli alanları manuel ezmek istersen */
  override?: Partial<Pick<LlmPromptRow, 'temperature' | 'max_tokens' | 'model' | 'provider'>>;
  images?: string[];
  /** OpenAI/Groq json_object response_format — JSON-only output zorlar */
  jsonMode?: boolean;
  /** Custom timeout (ms). Default 45 sn. */
  timeoutMs?: number;
  /** Embedding similarity skip — testler veya fast-path için. Default false. */
  skipSimilarity?: boolean;
  /**
   * Primary prompt provider failsa sırayla denenecek sağlayıcılar.
   * Her sağlayıcı kendi env modelini kullanır; böylece Claude model adı Groq/OpenAI'a gönderilmez.
   */
  fallbackProviders?: LlmProvider[];
};

export type GenerateResult = ChatResult & {
  promptKey: string;
  promptId: string;
  attempts: number;
  /** Safety filter sonucunu döndürür (fail = unsafe) */
  safetyFlags: string[];
  /** Cosine similarity 0..1 (recentTexts ile en yüksek) */
  maxSimilarity?: number;
};

function fallbackModel(provider: LlmProvider, primaryProvider: LlmProvider, primaryModel: string): string {
  if (provider === primaryProvider) return primaryModel;
  if (provider === 'groq') return process.env.GROQ_MODEL?.trim() || 'llama-3.3-70b-versatile';
  if (provider === 'openai' || provider === 'azure') {
    return getOpenAiPrimaryModel() ?? (process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini');
  }
  if (provider === 'anthropic') return process.env.ANTHROPIC_MODEL?.trim() || 'claude-haiku-4-5';
  return primaryModel;
}

function providerAttempts(primary: LlmProvider, fallbacks: LlmProvider[] | undefined): LlmProvider[] {
  return [...new Set([primary, ...(fallbacks ?? [])])];
}

async function loadPrompt(key: string, locale: string): Promise<LlmPromptRow> {
  const [row] = await db
    .select()
    .from(llmPrompts)
    .where(and(eq(llmPrompts.key, key), eq(llmPrompts.locale, locale), eq(llmPrompts.is_active, 1)))
    .limit(1);
  if (!row) {
    // locale fallback → tr
    if (locale !== 'tr') return loadPrompt(key, 'tr');
    throw new LlmError(`prompt_not_found: ${key}`);
  }
  return row;
}

/**
 * V1 fallback — embedding API yoksa kullanılan basit n-gram benzerlik.
 * V1.1 (FAZ 19-T19-5): cosine similarity ile embedding-based check (embedding.ts).
 */
function jaccardNgrams(a: string, b: string, n = 3): number {
  const ngrams = (s: string) => {
    const tokens = s.toLowerCase().replace(/\s+/g, ' ').split('');
    const set = new Set<string>();
    for (let i = 0; i + n <= tokens.length; i++) set.add(tokens.slice(i, i + n).join(''));
    return set;
  };
  const A = ngrams(a);
  const B = ngrams(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

/**
 * En yüksek benzerliği hesapla.
 * - Embedding API varsa (env'de OPENAI/EMBEDDING key) → cosine similarity
 * - Yoksa → jaccard n-gram fallback (V1)
 *
 * Optimizasyon: caller önceden embedding hesaplamışsa (`recentEmbeddings`) tekrar
 * compute edilmez; yeni metnin embedding'i 1 kez hesaplanır.
 */
async function computeMaxSimilarity(args: {
  newText: string;
  recentTexts?: string[];
  recentEmbeddings?: EmbeddingVector[];
}): Promise<number> {
  // Hızlı path: caller embedding cache'i sağlamış
  if (args.recentEmbeddings?.length && isEmbeddingAvailable()) {
    try {
      const newVec = await embed(args.newText);
      return maxCosineSimilarity(newVec, args.recentEmbeddings);
    } catch (err) {
      console.warn('[similarity] embed_failed_using_jaccard', err);
      // fallthrough to jaccard
    }
  }

  if (!args.recentTexts?.length) return 0;

  // Cosine similarity (embedding) yolu
  if (isEmbeddingAvailable()) {
    try {
      const allTexts = [args.newText, ...args.recentTexts];
      const vectors = await embedBulk(allTexts);
      const newVec = vectors[0];
      const recentVecs = vectors.slice(1);
      return maxCosineSimilarity(newVec, recentVecs);
    } catch (err) {
      console.warn('[similarity] embed_bulk_failed_using_jaccard', err);
      // fallthrough to jaccard
    }
  }

  // V1 fallback
  return Math.max(...args.recentTexts.map((t) => jaccardNgrams(args.newText, t)));
}

/**
 * Ana fonksiyon — prompt template'i yükler, render eder, LLM çağırır,
 * safety + similarity kontrolü yapar, gerekirse reroll.
 */
export async function generate(args: GenerateArgs): Promise<GenerateResult> {
  const locale = args.locale || 'tr';
  const prompt = await loadPrompt(args.promptKey, locale);

  const openAiModel = args.override?.provider || args.override?.model ? undefined : getOpenAiPrimaryModel();
  const provider = openAiModel ? 'openai' : args.override?.provider ?? prompt.provider;
  const model = openAiModel ?? args.override?.model ?? prompt.model;
  const temperature = Number(args.override?.temperature ?? prompt.temperature);
  const maxTokens = Number(args.override?.max_tokens ?? prompt.max_tokens);
  const maxAttempts = Math.max(1, prompt.max_attempts);
  const simThreshold = Number(prompt.similarity_threshold);

  let attempt = 0;
  let lastResult: ChatResult | null = null;
  let lastFlags: string[] = [];
  let lastSim: number | undefined;

  while (attempt < maxAttempts) {
    attempt++;
    const userText = renderTemplate(prompt.user_template, {
      ...args.vars,
      attempt,
    });

    let res: ChatResult | null = null;
    let lastProviderError: unknown;
    const providers = providerAttempts(provider, args.fallbackProviders);

    for (const candidate of providers) {
      try {
        res = await chat({
          provider: candidate,
          model: fallbackModel(candidate, provider, model),
          system: prompt.system_prompt,
          user: userText,
          temperature: temperature + (attempt - 1) * 0.05, // her tekrarda biraz arttır
          maxTokens,
          images: args.images,
          jsonMode: args.jsonMode,
          timeoutMs: args.timeoutMs,
        });
        break;
      } catch (error) {
        lastProviderError = error;
        console.warn(
          `[llm] provider_failed prompt=${args.promptKey} provider=${candidate}`,
          error instanceof Error ? error.message : String(error),
        );
      }
    }

    if (!res) {
      if (lastProviderError instanceof Error) throw lastProviderError;
      throw new LlmError(`no_provider_available: ${args.promptKey}`);
    }
    lastResult = res;

    // Güvenlik kontrolü
    if (prompt.safety_check) {
      const moderation = checkContent(res.content, 'reading');
      lastFlags = moderation.flags;
      if (!moderation.safe) continue; // unsafe → tekrar dene
    }

    // Anti-copy-paste similarity (V1.1: embedding cosine; fallback jaccard)
    if (!args.skipSimilarity && (args.recentTexts?.length || args.recentEmbeddings?.length)) {
      lastSim = await computeMaxSimilarity({
        newText: res.content,
        recentTexts: args.recentTexts,
        recentEmbeddings: args.recentEmbeddings,
      });
      if (lastSim >= simThreshold) continue; // çok benzer → tekrar dene
    }

    // OK
    return {
      ...res,
      promptKey: prompt.key,
      promptId: prompt.id,
      attempts: attempt,
      safetyFlags: [],
      maxSimilarity: lastSim,
    };
  }

  if (!lastResult) throw new LlmError('llm_no_result');
  if (lastFlags.length) throw new LlmError('llm_content_filtered');
  return {
    ...lastResult,
    promptKey: prompt.key,
    promptId: prompt.id,
    attempts: attempt,
    safetyFlags: lastFlags,
    maxSimilarity: lastSim,
  };
}
