import { afterEach, expect, spyOn, test } from 'bun:test';
import { chat } from './provider';

const fetchOriginal = globalThis.fetch;
const originalKey = process.env.OPENAI_API_KEY;

afterEach(() => {
  globalThis.fetch = fetchOriginal;
  if (originalKey === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = originalKey;
});

test('Luna uses its completion options and preserves the image MIME type in JSON requests', async () => {
  process.env.OPENAI_API_KEY = 'test-key';
  const image = 'data:image/png;base64,abc';
  const fetchMock = spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json({
    choices: [{ finish_reason: 'stop', message: { content: '{"ok":true}' } }],
    model: 'gpt-6-luna',
    usage: { prompt_tokens: 30, completion_tokens: 4, prompt_tokens_details: { cached_tokens: 12 } },
  }));
  try {
    const result = await chat({
      provider: 'openai', model: 'gpt-6-luna', system: 'Return JSON', user: 'Test',
      images: [image], jsonMode: true, maxTokens: 48, temperature: 0.4,
    });
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.max_completion_tokens).toBe(48);
    expect(body.reasoning_effort).toBe('none');
    expect(body.store).toBe(false);
    expect(body.service_tier).toBe('default');
    expect(body.response_format).toEqual({ type: 'json_object' });
    expect(body).not.toHaveProperty('max_tokens');
    expect(body).not.toHaveProperty('temperature');
    expect(body.messages[1].content[1].image_url.url).toBe(image);
    expect(result.usage).toEqual({ input: 30, output: 4, cachedInput: 12 });
  } finally {
    fetchMock.mockRestore();
  }
});

test('the existing OpenAI option retains its token limit and temperature', async () => {
  process.env.OPENAI_API_KEY = 'test-key';
  const fetchMock = spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json({
    choices: [{ finish_reason: 'stop', message: { content: 'ok' } }],
    model: 'gpt-4o-mini',
  }));
  try {
    await chat({
      provider: 'openai', model: 'gpt-4o-mini', system: 'Test', user: 'Test',
      maxTokens: 48, temperature: 0.4,
    });
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.max_tokens).toBe(48);
    expect(body.temperature).toBe(0.4);
    expect(body).not.toHaveProperty('max_completion_tokens');
  } finally {
    fetchMock.mockRestore();
  }
});
