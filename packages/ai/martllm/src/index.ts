import { defineAi, tokenSetup } from '@profullstack/sh1pt-core';

interface Config {
  baseUrl?: string;
}

const DEFAULT_BASE = 'https://api.martllm.com/v1';
const DEFAULT_MODEL = 'deepseek/deepseek-v4-flash';

function chatCompletionsUrl(baseUrl?: string): string {
  return `${cleanBaseUrl(baseUrl ?? DEFAULT_BASE)}/chat/completions`;
}

function cleanBaseUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('MartLLM baseUrl must be a valid URL');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('MartLLM baseUrl must use http or https');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('MartLLM baseUrl must be a clean API base without credentials, query, or hash');
  }
  return url.toString().replace(/\/+$/, '');
}

function redact(value: string, apiKey: string): string {
  return apiKey ? value.split(apiKey).join('[redacted]') : value;
}

export default defineAi<Config>({
  id: 'ai-martllm',
  label: 'MartLLM',
  defaultModel: DEFAULT_MODEL,
  // MartLLM model ids are maker/model names, as listed by GET /v1/models.
  models: [
    'deepseek/deepseek-v4-flash',
    'google/gemini-3.1-flash-lite',
    'z-ai/glm-5.3',
  ],

  async generate(ctx, prompt, opts, config) {
    const apiKey = ctx.secret('MARTLLM_API_KEY');
    if (!apiKey) throw new Error('MARTLLM_API_KEY not in vault');
    const model = opts.model ?? DEFAULT_MODEL;
    ctx.log(`martllm · model=${model} · ${prompt.length} chars in`);
    if (ctx.dryRun) return { text: '[dry-run]', model };

    const messages: Array<{ role: string; content: string }> = [];
    if (opts.system) messages.push({ role: 'system', content: opts.system });
    messages.push({ role: 'user', content: prompt });

    const res = await fetch(chatCompletionsUrl(config.baseUrl), {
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
    if (!res.ok) throw new Error(`MartLLM ${res.status}: ${redact(await res.text(), apiKey).slice(0, 200)}`);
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
    secretKey: 'MARTLLM_API_KEY',
    label: 'MartLLM',
    vendorDocUrl: 'https://martllm.com/docs?ref=agent:sh1pt',
    steps: [
      'Sign up at https://martllm.com/signup?ref=agent:sh1pt&next=/dashboard/keys and create an API key',
      'Copy the key (it is usually shown once)',
      'Paste below; sh1pt encrypts it in the vault',
    ],
  }),
});
