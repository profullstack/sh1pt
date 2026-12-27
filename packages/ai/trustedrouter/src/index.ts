import { defineAi, tokenSetup } from '@profullstack/sh1pt-core';

interface Config {
  baseUrl?: string;
}

const DEFAULT_BASE = 'https://api.trustedrouter.com/v1';
const DEFAULT_MODEL = 'deepseek/deepseek-v4-flash';

function chatCompletionsUrl(baseUrl?: string): string {
  return `${cleanBaseUrl(baseUrl ?? DEFAULT_BASE)}/chat/completions`;
}

function cleanBaseUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('TrustedRouter baseUrl must be a valid URL');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('TrustedRouter baseUrl must use http or https');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('TrustedRouter baseUrl must be a clean API base without credentials, query, or hash');
  }
  return url.toString().replace(/\/+$/, '');
}

function redact(value: string, apiKey: string): string {
  return apiKey ? value.split(apiKey).join('[redacted]') : value;
}

export default defineAi<Config>({
  id: 'ai-trustedrouter',
  label: 'TrustedRouter',
  defaultModel: DEFAULT_MODEL,
  // A selection only: generate() accepts any chat model id from https://api.trustedrouter.com/v1/models
  models: [
    DEFAULT_MODEL,
    'anthropic/claude-opus-5.6',
    'anthropic/claude-sonnet-5.6',
    'anthropic/claude-haiku-5.5',
    'openai/gpt-6.2-sol',
    'openai/gpt-6.3-astra',
    'google/gemini-4-neon',
    'google/gemini-3.8-flash',
    'x-ai/grok-4.7',
    'deepseek/deepseek-v4-pro',
    'qwen/qwen3.8-max',
    'moonshotai/kimi-k3.1-pro',
    'z-ai/glm-5.4',
    'mistralai/mistral-large-4',
    'meta/muse-spark-1.3',
    'minimax/minimax-m4',
  ],

  async generate(ctx, prompt, opts, config) {
    const apiKey = ctx.secret('TRUSTEDROUTER_API_KEY');
    if (!apiKey) throw new Error('TRUSTEDROUTER_API_KEY not in vault');
    const model = opts.model ?? DEFAULT_MODEL;
    ctx.log(`trustedrouter · model=${model} · ${prompt.length} chars in`);
    if (ctx.dryRun) return { text: '[dry-run]', model };

    const messages: Array<{ role: string; content: string }> = [];
    if (opts.system) messages.push({ role: 'system', content: opts.system });
    messages.push({ role: 'user', content: prompt });

    const res = await fetch(chatCompletionsUrl(config.baseUrl), {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
        'x-title': 'sh1pt',
      },
      body: JSON.stringify({
        model,
        messages,
        ...(opts.maxTokens !== undefined ? { max_tokens: opts.maxTokens } : {}),
        ...(opts.temperature !== undefined ? { temperature: opts.temperature } : {}),
        ...opts.extra,
      }),
    });
    if (!res.ok) throw new Error(`TrustedRouter ${res.status}: ${redact(await res.text(), apiKey).slice(0, 200)}`);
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
    secretKey: 'TRUSTEDROUTER_API_KEY',
    label: 'TrustedRouter',
    vendorDocUrl: 'https://trustedrouter.com/docs?utm_source=sh1pt',
    steps: [
      'Sign in at https://trustedrouter.com/console/api-keys?utm_source=sh1pt and create an API key',
      'Copy the key (it is usually shown once)',
      'Paste below; sh1pt encrypts it in the vault',
    ],
  }),
});
