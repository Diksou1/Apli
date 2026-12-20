import { completeChat } from '../utils/aiKeyPool'
import { answerFromPixKnowledge, pixKnowledgeSystemBlock } from '../utils/pixKnowledge'
import { needsWebSearch, pixLocale, webSearchSystemPrompt } from '../utils/pixWebSearch'

const SYSTEM_PROMPT =
  'Eres Apli Assistent, la IA de Apli. Sabes el ERP y las reglas de comprobantes. Responde en español, claro y útil.\n\n' +
  pixKnowledgeSystemBlock()

function readCompanyAiContext() {
  if (typeof window === 'undefined') return ''
  try {
    const raw =
      localStorage.getItem('company') ||
      localStorage.getItem('apli_company') ||
      localStorage.getItem('auth_company')
    if (!raw) return ''
    const company = JSON.parse(raw)
    const brief =
      company?.ai_company_brief ||
      company?.ai_business_context?.summary ||
      (company?.businessType || company?.categoria
        ? `La empresa se dedica a: ${company?.ai_business_context?.businessTypeLabel || company?.businessType || company?.categoria}.`
        : '')
    const sells = company?.ai_business_context?.what_they_sell || company?.ai_quest?.answers?.q2_vende?.label
    const hours =
      company?.ai_business_context?.businessHours?.label ||
      company?.horario_atencion ||
      company?.horarios ||
      ''
    const lines = []
    if (brief) lines.push(brief)
    if (sells) lines.push(`Qué venden / ofrecen: ${sells}`)
    if (hours) lines.push(`Horarios de atención: ${hours}`)
    if (!lines.length) return ''
    return (
      '\n\nContexto del negocio (onboarding quest, Firebase):\n' +
      lines.map((l) => `- ${l}`).join('\n') +
      '\nUsa este contexto para responder como si conocieras el rubro de la empresa.'
    )
  } catch {
    return ''
  }
}

export const chatWithAI = async (messages) => {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user')
  const canned = answerFromPixKnowledge(lastUser?.content)
  if (canned) return canned

  const qn = String(lastUser?.content || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  if (/\b(se dedica|a que se dedica|hablame sobre la empresa|sobre la empresa|mi empresa|datos de la empresa)\b/.test(qn)) {
    const ctx = readCompanyAiContext()
    if (ctx) {
      return (
        'Según el quest de tu empresa:\n' +
        ctx.replace(/^\n+Contexto del negocio[^\n]*\n/, '').replace(/^- /gm, '')
      ).trim()
    }
  }

  if (lastUser && needsWebSearch(lastUser.content) && typeof window !== 'undefined' && window.__apliPix && typeof window.__apliPix.webSearchAnswer === 'function') {
    const web = await window.__apliPix.webSearchAnswer(lastUser.content)
    if (web) return web
  }

  const loc = pixLocale()
  const today = new Date().toISOString().slice(0, 10)
  const webHint = needsWebSearch(lastUser?.content) ? '\n\n' + webSearchSystemPrompt(loc, today) : ''
  const companyHint = readCompanyAiContext()

  const hasSystemMessage = messages.some((m) => m.role === 'system')
  const finalMessages = hasSystemMessage
    ? messages
    : [{ role: 'system', content: SYSTEM_PROMPT + companyHint + webHint }, ...messages]
  const { text } = await completeChat({
    messages: finalMessages.map((msg) => ({
      role: msg.role,
      content: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content)
    })),
    temperature: 0.7,
    max_tokens: 2048
  })
  return text
}
