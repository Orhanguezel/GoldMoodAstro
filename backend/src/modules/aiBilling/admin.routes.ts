import type { FastifyInstance } from 'fastify';
import { getAiBillingSummary } from './service';
import { chat, getOpenAiPrimaryModel } from '@goldmood/shared-backend/modules/llm/provider';

export async function registerAiBillingAdmin(app: FastifyInstance) {
  app.get('/ai-billing/connection', async () => ({ data: { model: getOpenAiPrimaryModel() ?? null } }));

  app.post('/ai-billing/connection', { config: { rateLimit: { max: 6, timeWindow: '1 minute' } } }, async (request, reply) => {
    const model = getOpenAiPrimaryModel();
    if (!model) return reply.code(503).send({ error: { message: 'ai_not_configured' } });

    try {
      const result = await chat({
        provider: 'openai', model,
        system: 'Return a JSON object with the single boolean field ok set to true.',
        user: 'GoldMoodAstro connection test.',
        jsonMode: true, maxTokens: 48, timeoutMs: 15_000,
      });
      if (JSON.parse(result.content).ok !== true) throw new Error('invalid_connection_response');
      return reply.send({ data: { model: result.model } });
    } catch (error) {
      request.log.warn({ model, reason: error instanceof Error ? error.name : 'unknown' }, 'ai_connection_test_failed');
      return reply.code(502).send({ error: { message: 'ai_connection_test_failed' } });
    }
  });

  app.get('/ai-billing/summary', async (_request, reply) => {
    try {
      return reply.send({ data: await getAiBillingSummary() });
    } catch (error) {
      return reply.status(500).send({ error: { message: error instanceof Error ? error.message : 'ai_billing_failed' } });
    }
  });
}

