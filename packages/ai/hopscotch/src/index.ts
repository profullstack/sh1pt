import { defineAi, tokenSetup } from '@profullstack/sh1pt-core';

interface Config {
  baseUrl?: string;
}

const DEFAULT_BASE = 'https://api.hopscotchlabs.ai/v1';
const DEFAULT_MODEL = 'z-ai/glm-5.3';

function chatCompletionsUrl(baseUrl?: string): string {
  return `${cleanBaseUrl(baseUrl ?? DEFAULT_BASE)}/chat/completions`;
}

function cleanBaseUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Hopscotch baseUrl must be a valid URL');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Hopscotch baseUrl must use http or https');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('Hopscotch baseUrl must be a clean API base without credentials, query, or hash');
  }
  return url.toString().replace(/\/+$/, '');
}

function redact(value: string, apiKey: string): string {
  return apiKey ? value.split(apiKey).join('[redacted]') : value;
}

export default defineAi<Config>({
  id: 'ai-hopscotch',
  label: 'Hopscotch',
  defaultModel: DEFAULT_MODEL,
  // Hopscotch model ids are pinned provider/model names; a bare id is rejected.
  models: [
    'z-ai/glm-5.3',
    'anthropic/claude-sonnet-5-5',
    'google-aistudio/gemini-4-neon',
  ],

  async generate(ctx, prompt, opts, config) {
    const apiKey = ctx.secret('HOPSCOTCH_API_KEY');
    if (!apiKey) throw new Error('HOPSCOTCH_API_KEY not in vault');
    const model = opts.model ?? DEFAULT_MODEL;
    ctx.log(`hopscotch · model=${model} · ${prompt.length} chars in`);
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
    if (!res.ok) throw new Error(`Hopscotch ${res.status}: ${redact(await res.text(), apiKey).slice(0, 200)}`);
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
    secretKey: 'HOPSCOTCH_API_KEY',
    label: 'Hopscotch',
    vendorDocUrl: 'https://docs.hopscotchlabs.ai/integrations/overview',
    steps: [
      'Sign in at https://platform.hopscotchlabs.ai/keys and create an API key',
      'Copy the key (it is usually shown once)',
      'Paste below; sh1pt encrypts it in the vault',
    ],
  }),
});
