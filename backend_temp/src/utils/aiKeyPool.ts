const splitKeys = (...groups: Array<string | undefined>) =>
  groups
    .flat()
    .join(' ')
    .split(/[\s,]+/)
    .map((k) => k.trim())
    .filter(Boolean);

const envKeys = (name: string) => splitKeys(process.env[name], process.env[`${name}S`]);

export const AI_KEYS = {
  groq: splitKeys(process.env.GROQ_API_KEYS, process.env.GROQ_API_KEY),
  cerebras: splitKeys(process.env.CEREBRAS_API_KEYS),
  gemini: splitKeys(process.env.GEMINI_API_KEYS, process.env.GEMINI_API_KEY),
  nvidia: splitKeys(process.env.NVIDIA_API_KEYS),
  openrouter: splitKeys(process.env.OPENROUTER_API_KEYS),
};

type ChatMessage = { role: string; content: unknown };

type Provider = {
  name: string;
  url: string;
  keys: string[];
  chatModels: string[];
};

const PROVIDERS: Provider[] = [
  {
    name: 'groq',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    keys: AI_KEYS.groq,
    chatModels: ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
  },
  {
    name: 'cerebras',
    url: 'https://api.cerebras.ai/v1/chat/completions',
    keys: AI_KEYS.cerebras,
    chatModels: ['gpt-oss-120b', 'llama-3.3-70b'],
  },
  {
    name: 'nvidia',
    url: 'https://integrate.api.nvidia.com/v1/chat/completions',
    keys: AI_KEYS.nvidia,
    chatModels: ['openai/gpt-oss-120b', 'meta/llama-3.1-70b-instruct'],
  },
  {
    name: 'openrouter',
    url: 'https://openrouter.ai/api/v1/chat/completions',
    keys: AI_KEYS.openrouter,
    chatModels: ['openai/gpt-oss-120b', 'meta-llama/llama-3.3-70b-instruct:free', 'google/gemini-2.0-flash-exp:free'],
  },
  {
    name: 'gemini-openai',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    keys: AI_KEYS.gemini,
    chatModels: ['gemini-2.0-flash', 'gemini-2.0-flash-lite'],
  },
];

void envKeys;

let rr = 0;

export async function completeChat(opts: {
  messages: ChatMessage[];
  temperature?: number;
  max_tokens?: number;
  json?: boolean;
}): Promise<{ text: string; provider: string; model: string }> {
  const errors: string[] = [];
  const start = rr++;
  const providers = PROVIDERS.filter((p) => p.keys.length);

  for (let i = 0; i < providers.length; i++) {
    const provider = providers[(start + i) % providers.length];
    for (const key of provider.keys) {
      for (const model of provider.chatModels) {
        try {
          const body: Record<string, unknown> = {
            model,
            messages: opts.messages,
            temperature: opts.temperature ?? 0.7,
            max_tokens: opts.max_tokens ?? 800,
          };
          if (opts.json) body.response_format = { type: 'json_object' };
          const headers: Record<string, string> = {
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
          };
          if (provider.name === 'openrouter') {
            headers['HTTP-Referer'] = 'https://apli-app.com';
            headers['X-Title'] = 'Apli PIX';
          }
          const res = await fetch(provider.url, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
          });
          if (!res.ok) {
            const err = await res.text();
            errors.push(`${provider.name}/${model}:${res.status}`);
            if ([400, 401, 402, 403, 404, 429].includes(res.status)) continue;
            continue;
          }
          const data: any = await res.json();
          const text = data?.choices?.[0]?.message?.content;
          if (text) return { text, provider: provider.name, model };
        } catch (e: any) {
          errors.push(`${provider.name}/${model}:${e?.message || 'fail'}`);
        }
      }
    }
  }

  throw new Error(errors.slice(-3).join(' | ') || 'Ningún proveedor de IA respondió');
}

const VISION_PROVIDERS: Array<Provider & { visionModels: string[] }> = [
  {
    name: 'gemini-openai',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    keys: AI_KEYS.gemini,
    chatModels: [],
    visionModels: ['gemini-2.0-flash', 'gemini-2.5-flash', 'gemini-flash-latest'],
  },
  {
    name: 'groq',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    keys: AI_KEYS.groq,
    chatModels: [],
    visionModels: ['meta-llama/llama-4-scout-17b-16e-instruct'],
  },
];

/** Visión / OCR (imagen → texto). */
export async function completeVision(opts: {
  messages: ChatMessage[];
  temperature?: number;
  max_tokens?: number;
}): Promise<{ text: string; provider: string; model: string }> {
  const errors: string[] = [];
  const providers = VISION_PROVIDERS.filter((p) => p.keys.length && p.visionModels.length);

  for (const provider of providers) {
    for (const key of provider.keys) {
      for (const model of provider.visionModels) {
        try {
          const headers: Record<string, string> = {
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
          };
          if (provider.name === 'openrouter') {
            headers['HTTP-Referer'] = 'https://apli-app.com';
            headers['X-Title'] = 'Apli ARP Vision';
          }
          const ctrl = new AbortController();
          const kill = setTimeout(() => ctrl.abort(), 8000);
          let res: Response;
          try {
            res = await fetch(provider.url, {
              method: 'POST',
              headers,
              body: JSON.stringify({
                model,
                messages: opts.messages,
                temperature: opts.temperature ?? 0,
                max_tokens: opts.max_tokens ?? 400,
              }),
              signal: ctrl.signal,
            });
          } finally {
            clearTimeout(kill);
          }
          if (!res.ok) {
            errors.push(`${provider.name}/${model}:${res.status}`);
            continue;
          }
          const data: any = await res.json();
          const text = data?.choices?.[0]?.message?.content;
          if (text) return { text, provider: provider.name, model };
        } catch (e: any) {
          errors.push(`${provider.name}/${model}:${e?.message || 'fail'}`);
        }
      }
    }
  }

  throw new Error(errors.slice(-3).join(' | ') || 'Ningún proveedor de visión respondió');
}
