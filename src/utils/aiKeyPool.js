/**
 * Pool de claves gratuitas con rotación y failover.
 * Si una clave se acaba (429) o falla, pasa a la siguiente del mismo proveedor
 * y si hace falta cambia de proveedor para no cortar la conversación.
 */

const splitKeys = (...groups) =>
  groups
    .flat()
    .join(' ')
    .split(/[\s,]+/)
    .map((k) => k.trim())
    .filter(Boolean)

export const AI_KEYS = {
  groq: splitKeys(
    import.meta.env.VITE_GROQ_API_KEYS || '',
    import.meta.env.VITE_GROQ_API_KEY || '',
    '',
    '',
    '',
    ''
  ),
  cerebras: splitKeys(
    import.meta.env.VITE_CEREBRAS_API_KEYS || '',
    '',
    '',
    '',
    ''
  ),
  gemini: splitKeys(
    import.meta.env.VITE_GEMINI_API_KEYS || '',
    import.meta.env.VITE_GEMINI_API_KEY || '',
    '',
    '',
    ''
  ),
  nvidia: splitKeys(
    import.meta.env.VITE_NVIDIA_API_KEYS || '',
    '',
    '',
    '',
    ''
  ),
  openrouter: splitKeys(
    import.meta.env.VITE_OPENROUTER_API_KEYS || '',
    '',
    '',
    '',
    ''
  )
}

const OPENAI_PROVIDERS = [
  {
    name: 'openrouter',
    url: 'https://openrouter.ai/api/v1/chat/completions',
    keys: AI_KEYS.openrouter,
    chatModels: [
      'meta-llama/llama-3.3-70b-instruct:free',
      'google/gemma-3-27b-it:free',
      'qwen/qwen3-4b:free',
      'mistralai/mistral-small-3.1-24b-instruct:free',
      'google/gemini-2.0-flash-exp:free'
    ],
    visionModels: [
      'google/gemini-2.0-flash-exp:free',
      'meta-llama/llama-4-maverick:free'
    ]
  },
  {
    name: 'groq',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    keys: AI_KEYS.groq,
    chatModels: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'gemma2-9b-it'],
    visionModels: ['meta-llama/llama-4-scout-17b-16e-instruct', 'llama-3.2-11b-vision-preview']
  },
  {
    name: 'gemini-openai',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    keys: AI_KEYS.gemini,
    chatModels: ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest'],
    visionModels: ['gemini-2.5-flash', 'gemini-2.0-flash']
  },
  {
    name: 'cerebras',
    url: 'https://api.cerebras.ai/v1/chat/completions',
    keys: AI_KEYS.cerebras,
    chatModels: ['llama-3.3-70b', 'llama3.1-8b'],
    visionModels: []
  },
  {
    name: 'nvidia',
    url: 'https://integrate.api.nvidia.com/v1/chat/completions',
    keys: AI_KEYS.nvidia,
    chatModels: ['meta/llama-3.1-70b-instruct', 'google/gemma-2-9b-it'],
    visionModels: [],
    noBrowser: true
  }
]

let rr = 0
const isQuotaError = (status) => [401, 403, 402, 429].includes(status)

const extraHeaders = (provider, key) => {
  const headers = {
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json'
  }
  if (provider.name === 'openrouter') {
    headers['HTTP-Referer'] = typeof window !== 'undefined' ? window.location.origin : 'https://apli-app.com'
    headers['X-Title'] = 'Apli ERP'
  }
  return headers
}

const parseError = async (res) => {
  const data = await res.json().catch(() => ({}))
  return data?.error?.message || data?.message || `HTTP ${res.status}`
}

/**
 * Chat de texto. Prueba clave → modelo → proveedor hasta que una responda.
 */
export const completeChat = async ({ messages, temperature = 0.7, max_tokens = 2048, json = false }) => {
  const errors = []
  const start = rr++
  const inBrowser = typeof window !== 'undefined'
  const providers = OPENAI_PROVIDERS.filter(
    (p) => p.keys.length && p.chatModels.length && !(p.noBrowser && inBrowser)
  )

  for (let p = 0; p < providers.length; p++) {
    const provider = providers[(start + p) % providers.length]
    let skipProvider = false
    for (const key of provider.keys) {
      if (skipProvider) break
      for (const model of provider.chatModels) {
        try {
          const body = { model, messages, temperature, max_tokens }
          if (json) body.response_format = { type: 'json_object' }
          const res = await fetch(provider.url, {
            method: 'POST',
            headers: extraHeaders(provider, key),
            body: JSON.stringify(body)
          })
          if (!res.ok) {
            const msg = await parseError(res)
            errors.push(`${provider.name}/${model}: ${msg}`)
            if (res.status === 404) continue
            if (isQuotaError(res.status)) {
              if (res.status === 401 || res.status === 402 || res.status === 403) skipProvider = true
              break
            }
            continue
          }
          const data = await res.json()
          const text = data?.choices?.[0]?.message?.content
          if (text) return { text, provider: provider.name, model }
        } catch (err) {
          errors.push(`${provider.name}/${model}: ${err.message}`)
        }
      }
    }
  }

  const geminiText = await completeGeminiText(messages, temperature)
  if (geminiText) return geminiText

  throw new Error(errors.slice(-4).join(' | ') || 'Ningún proveedor de IA respondió')
}

/**
 * Visión / OCR. Mismo pool, modelos con imagen.
 */
export const completeVision = async ({ messages, temperature = 0.1, max_tokens = 2000 }) => {
  const errors = []
  const prefer = ['openrouter', 'gemini-openai', 'groq']
  const providers = OPENAI_PROVIDERS
    .filter((p) => p.keys.length && p.visionModels.length && p.name !== 'nvidia')
    .sort((a, b) => prefer.indexOf(a.name) - prefer.indexOf(b.name))

  for (const provider of providers) {
    let skipProvider = false
    for (const key of provider.keys) {
      if (skipProvider) break
      for (const model of provider.visionModels) {
        try {
          const res = await fetch(provider.url, {
            method: 'POST',
            headers: extraHeaders(provider, key),
            body: JSON.stringify({ model, messages, temperature, max_tokens })
          })
          if (!res.ok) {
            errors.push(`${provider.name}/${model}: ${await parseError(res)}`)
            if (res.status === 404) {
              continue
            }
            continue
          }
          const data = await res.json()
          const text = data?.choices?.[0]?.message?.content
          if (text) return { text, provider: provider.name, model }
        } catch (err) {
          errors.push(`${provider.name}/${model}: ${err.message}`)
          skipProvider = true
          break
        }
      }
    }
  }

  const geminiVision = await completeGeminiVision(messages, temperature)
  if (geminiVision) return geminiVision

  throw new Error(errors.slice(-3).join(' | ') || 'Ningún proveedor de visión respondió')
}

const toGeminiContents = (messages) => {
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n')
  const contents = []
  for (const m of messages) {
    if (m.role === 'system') continue
    const role = m.role === 'assistant' ? 'model' : 'user'
    if (typeof m.content === 'string') {
      contents.push({ role, parts: [{ text: m.content }] })
    } else if (Array.isArray(m.content)) {
      const parts = m.content.map((part) => {
        if (part.type === 'text') return { text: part.text }
        const url = part.image_url?.url || ''
        const match = url.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/)
        if (match) {
          return { inline_data: { mime_type: match[1], data: match[2] } }
        }
        return { text: '' }
      }).filter((p) => p.text || p.inline_data)
      contents.push({ role, parts })
    }
  }
  return { system, contents }
}

const geminiGenerate = async (model, payload) => {
  for (const key of AI_KEYS.gemini) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }
      )
      if (!res.ok) continue
      const data = await res.json()
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).filter(Boolean).join('\n')
      if (text) return { text, provider: 'gemini', model }
    } catch {
      /* siguiente clave */
    }
  }
  return null
}

const completeGeminiText = async (messages, temperature) => {
  const { system, contents } = toGeminiContents(messages)
  const payload = {
    contents,
    generationConfig: { temperature, maxOutputTokens: 2048 }
  }
  if (system) payload.systemInstruction = { parts: [{ text: system }] }
  for (const model of ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.0-flash-lite', 'gemini-flash-latest']) {
    const hit = await geminiGenerate(model, payload)
    if (hit) return hit
  }
  return null
}

const completeGeminiVision = async (messages, temperature) => {
  const { system, contents } = toGeminiContents(messages)
  const payload = {
    contents,
    generationConfig: { temperature, maxOutputTokens: 2048 }
  }
  if (system) payload.systemInstruction = { parts: [{ text: system }] }
  for (const model of ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest']) {
    const hit = await geminiGenerate(model, payload)
    if (hit) return hit
  }
  return null
}
