import { defineAi, tokenSetup } from '@profullstack/sh1pt-core';

interface Config {
  baseUrl?: string;
}

const DEFAULT_BASE = 'https://api.gmi-serving.com';
const trimTrailingSlash = (value: string) => value.replace(/\/+$/, '');

export default defineAi<Config>({
  id: 'ai-gmicloud',
  label: 'GMICloud',
  defaultModel: 'deepseek-ai/DeepSeek-V3.2',
  models: ['deepseek-ai/DeepSeek-V3.2'],

  async generate(ctx, prompt, opts, config) {
    const apiKey = ctx.secret('GMI_API_KEY');
    if (!apiKey) throw new Error('GMI_API_KEY not in vault');
    const model = opts.model ?? 'deepseek-ai/DeepSeek-V3.2';
    ctx.log(`gmicloud · model=${model} · ${prompt.length} chars in`);
    if (ctx.dryRun) return { text: '[dry-run]', model };

    const messages: Array<{ role: string; content: string }> = [];
    if (opts.system) messages.push({ role: 'system', content: opts.system });
    messages.push({ role: 'user', content: prompt });

    const baseUrl = trimTrailingSlash(config.baseUrl ?? DEFAULT_BASE);
    const res = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages,
        ...(opts.maxTokens !== undefined ? { max_tokens: opts.maxTokens } : {}),
        ...(opts.temperature !== undefined ? { temperature: opts.temperature } : {}),
        ...opts.extra,
      }),
    });
    if (!res.ok) throw new Error(`GMICloud ${res.status}: ${redact((await res.text()).slice(0, 200), apiKey)}`);
    const data = (await res.json()) as {
      choices: Array<{ message?: { content?: string } }>;
      model: string;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    return {
      text: data.choices[0]?.message?.content ?? '',
      model: data.model,
      inputTokens: data.usage?.prompt_tokens,
      outputTokens: data.usage?.completion_tokens,
    };
  },

  setup: tokenSetup<Config>({
    secretKey: 'GMI_API_KEY',
    label: 'GMICloud',
    vendorDocUrl: 'https://docs.gmicloud.ai/inference-engine/api-reference',
    steps: [
      'Sign in at https://www.gmicloud.ai and create an API key',
      'Copy the key — usually shown once',
      'Paste below; sh1pt encrypts it in the vault',
    ],
  }),
});

function redact(value: string, apiKey: string): string {
  return value.replaceAll(apiKey, '[redacted]');
}
