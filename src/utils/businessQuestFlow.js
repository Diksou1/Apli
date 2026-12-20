import { BUSINESS_CATEGORIES } from './businessModules'

const cat = (id) => BUSINESS_CATEGORIES.find((c) => c.id === id)

/** Preguntas del quest — cada una reduce el rubro hasta uno de los 15 (+ otro) */
export const QUEST_QUESTIONS = {
  q1_sector: {
    id: 'q1_sector',
    number: 1,
    type: 'choice',
    title: '¿Qué hace tu empresa principalmente?',
    subtitle: 'No tiene que ser perfecto. En los siguientes pasos afinamos el rubro exacto.',
    options: [
      { id: 'productos', label: 'Vende productos (tienda, inventario, catálogo)' },
      { id: 'servicios', label: 'Presta servicios a clientes (citas, proyectos, consultas)' },
      { id: 'comida', label: 'Comida, bebidas o gastronomía' },
      { id: 'alojamiento', label: 'Hotel, hostal o alojamiento' },
      { id: 'salud', label: 'Salud, clínica, farmacia o bienestar médico' },
      { id: 'educacion', label: 'Educación, cursos o capacitación' },
      { id: 'eventos_arte', label: 'Eventos, arte, cultura o entretenimiento' },
      { id: 'transporte', label: 'Transporte, delivery o logística' },
      { id: 'profesional', label: 'Asesoría profesional (finanzas, legal, etc.)' },
      { id: 'ong', label: 'Organización sin fines de lucro' },
      { id: 'otro', label: 'Ninguna — mi negocio es otro tipo' }
    ]
  },

  q2_productos: {
    id: 'q2_productos',
    number: 2,
    type: 'choice',
    title: '¿Qué tipo de productos vendes?',
    subtitle: 'Elige lo más parecido a tu catálogo principal.',
    options: [
      { id: 'indumentaria', label: 'Ropa, calzado o accesorios', categoryId: 'indumentaria' },
      { id: 'comestibles', label: 'Alimentos, víveres o mercado', categoryId: 'comestibles' },
      { id: 'retail', label: 'Productos varios (retail / tienda general)', categoryId: 'retail' },
      { id: 'arte', label: 'Arte, manualidades o productos creativos', categoryId: 'arte' },
      { id: 'automotor', label: 'Repuestos, accesorios o taller automotor', categoryId: 'automotor' },
      { id: 'otro', label: 'Otro tipo de producto', next: 'q_custom' }
    ]
  },

  q2_servicios: {
    id: 'q2_servicios',
    number: 2,
    type: 'choice',
    title: '¿Qué tipo de servicio ofreces?',
    subtitle: 'Así PIX entiende cómo trabajas con tus clientes.',
    options: [
      { id: 'belleza', label: 'Belleza, barbería, spa o estética', categoryId: 'belleza' },
      { id: 'automotor', label: 'Taller, lavado o servicio automotor', categoryId: 'automotor' },
      { id: 'eventos', label: 'Organización de eventos o fiestas', categoryId: 'eventos' },
      { id: 'salud', label: 'Consultas, terapias o salud', categoryId: 'salud' },
      { id: 'educacion', label: 'Clases, tutorías o capacitación', categoryId: 'educacion' },
      { id: 'otro', label: 'Otro servicio', next: 'q_custom' }
    ]
  },

  q2_comida: {
    id: 'q2_comida',
    number: 2,
    type: 'choice',
    title: '¿Cómo opera tu negocio de comida?',
    subtitle: 'Restaurante, delivery y tienda de víveres son rubros distintos.',
    options: [
      { id: 'restaurante', label: 'Restaurante, cafetería o comida preparada', categoryId: 'restaurante' },
      { id: 'comestibles', label: 'Tienda de víveres, bodega o minimarket', categoryId: 'comestibles' },
      { id: 'otro', label: 'Otro (dark kitchen, catering, etc.)', next: 'q_custom' }
    ]
  },

  q2_eventos_arte: {
    id: 'q2_eventos_arte',
    number: 2,
    type: 'choice',
    title: '¿Qué parte te representa más?',
    subtitle: 'Eventos y arte usan herramientas distintas en el ERP.',
    options: [
      { id: 'eventos', label: 'Organización de eventos, fiestas o bodas', categoryId: 'eventos' },
      { id: 'arte', label: 'Arte, galería, música o entretenimiento', categoryId: 'arte' },
      { id: 'otro', label: 'Otro', next: 'q_custom' }
    ]
  },

  q2_profesional: {
    id: 'q2_profesional',
    number: 2,
    type: 'choice',
    title: '¿Qué tipo de asesoría profesional?',
    subtitle: 'Finanzas y legal tienen flujos propios en Apli.',
    options: [
      { id: 'legal', label: 'Abogados, notaría o despacho jurídico', categoryId: 'legal' },
      { id: 'finanzas', label: 'Contabilidad, finanzas o asesoría tributaria', categoryId: 'finanzas' },
      { id: 'otro', label: 'Otra profesión (arquitectura, consultoría, etc.)', next: 'q_custom' }
    ]
  },

  q3_canal: {
    id: 'q3_canal',
    number: 3,
    type: 'choice',
    title: '¿Cómo atiendes a tus clientes?',
    subtitle: 'Esto ayuda a PIX a recomendarte ventas, reservas o delivery.',
    options: [
      { id: 'local', label: 'Solo en local físico' },
      { id: 'online', label: 'Solo online / redes / WhatsApp' },
      { id: 'ambos', label: 'Local y online' }
    ]
  },

  q4_horarios: {
    id: 'q4_horarios',
    number: 4,
    type: 'hours',
    title: '¿Cuáles son tus horarios de atención?',
    subtitle: 'Solo para el local físico. Puedes ajustar cada día.'
  },

  q_custom: {
    id: 'q_custom',
    number: 0,
    type: 'text',
    title: 'Describe tu tipo de negocio',
    subtitle: 'Con tus palabras. Si no encaja en las 15 categorías, lo guardamos como rubro personalizado.',
    placeholder: 'Ej: Ferretería industrial, agencia de marketing, veterinaria…'
  },

  q_confirm: {
    id: 'q_confirm',
    number: 0,
    type: 'confirm',
    title: '¿Es correcto tu rubro?',
    subtitle: 'PIX y la IA usarán esto para entender tu empresa.'
  },

  q_manual_pick: {
    id: 'q_manual_pick',
    number: 0,
    type: 'category_grid',
    title: 'Elige el rubro manualmente',
    subtitle: 'Selecciona la categoría que mejor describe tu negocio.'
  }
}

const SECTOR_NEXT = {
  productos: 'q2_productos',
  servicios: 'q2_servicios',
  comida: 'q2_comida',
  eventos_arte: 'q2_eventos_arte',
  profesional: 'q2_profesional',
  otro: 'q_custom'
}

const SECTOR_DIRECT = {
  alojamiento: 'hotel',
  salud: 'salud',
  educacion: 'educacion',
  transporte: 'transporte',
  ong: 'ong'
}

export function getQuestion(stepId) {
  return QUEST_QUESTIONS[stepId] || null
}

export function getFirstStepId() {
  return 'q1_sector'
}

/** Tras responder, ¿cuál es el siguiente paso? */
export function getNextStepId(currentStepId, answers, selectedOptionId) {
  const q = QUEST_QUESTIONS[currentStepId]
  if (!q) return null

  if (currentStepId === 'q1_sector') {
    if (selectedOptionId === 'otro') return 'q_custom'
    if (SECTOR_DIRECT[selectedOptionId]) return 'q3_canal'
    return SECTOR_NEXT[selectedOptionId] || 'q_custom'
  }

  if (currentStepId === 'q3_canal') {
    if (selectedOptionId === 'local' || selectedOptionId === 'ambos') return 'q4_horarios'
    return 'q_confirm'
  }

  if (q.type === 'choice') {
    const opt = q.options.find((o) => o.id === selectedOptionId)
    if (opt?.next) return opt.next
    if (opt?.categoryId) return 'q3_canal'
    return 'q_custom'
  }

  if (currentStepId === 'q_custom') return 'q3_canal'
  if (currentStepId === 'q4_horarios') return 'q_confirm'
  if (currentStepId === 'q_confirm') return null
  if (currentStepId === 'q_manual_pick') return 'q_confirm'

  return null
}

/** Rubro inferido antes de confirmar */
export function resolveBusinessCategory(answers) {
  const a1 = answers.q1_sector
  if (!a1) return null

  if (a1.id === 'otro' || answers.q_custom?.text) {
    const text = (answers.q_custom?.text || '').trim()
    return {
      categoryId: 'total',
      label: text || 'Otra categoría',
      custom: true
    }
  }

  if (SECTOR_DIRECT[a1.id]) {
    const c = cat(SECTOR_DIRECT[a1.id])
    return { categoryId: SECTOR_DIRECT[a1.id], label: c?.name || SECTOR_DIRECT[a1.id], custom: false }
  }

  const branchIds = ['q2_productos', 'q2_servicios', 'q2_comida', 'q2_eventos_arte', 'q2_profesional']
  for (const bid of branchIds) {
    const ans = answers[bid]
    if (!ans) continue
    if (ans.categoryId) {
      const c = cat(ans.categoryId)
      return { categoryId: ans.categoryId, label: c?.name || ans.label, custom: false }
    }
  }

  if (answers.q_manual_pick?.categoryId) {
    const c = cat(answers.q_manual_pick.categoryId)
    return {
      categoryId: answers.q_manual_pick.categoryId,
      label: c?.name || answers.q_manual_pick.label,
      custom: answers.q_manual_pick.categoryId === 'total'
    }
  }

  return null
}

export function countAnsweredSteps(answers) {
  return Object.keys(answers).filter((k) => answers[k] && k !== 'q_confirm').length
}

export function estimateTotalSteps(answers) {
  const a1 = answers.q1_sector?.id
  if (!a1) return 4
  if (a1 === 'otro') return 3
  if (SECTOR_DIRECT[a1]) return answers.q3_canal?.id === 'online' ? 3 : 4
  return answers.q3_canal?.id === 'online' ? 4 : 5
}

export function buildQuestAiPayload(answers, resolved) {
  const answeredAt = new Date().toISOString()
  const answerEntries = {}
  for (const [key, val] of Object.entries(answers)) {
    if (!val || key === 'q_confirm') continue
    const q = QUEST_QUESTIONS[key]
    answerEntries[key] = {
      ...val,
      question: q?.title || key,
      answeredAt: val.answeredAt || answeredAt
    }
  }

  const label = resolved?.label || 'Sin definir'
  const businessId = resolved?.categoryId || 'total'
  const canal = answers.q3_canal?.label || answers.q3_canal?.id || ''
  const customDetail = answers.q_custom?.text || ''

  const hoursTxt = answers.q4_horarios?.label || ''
  let summary = `Rubro: ${label}.`
  if (canal) summary += ` Canal: ${canal}.`
  if (hoursTxt) summary += ` Horarios: ${hoursTxt}.`
  if (customDetail) summary += ` Detalle: ${customDetail}.`

  const ai_quest = {
    version: 2,
    currentStep: Object.keys(answerEntries).length,
    completed: true,
    answers: answerEntries,
    resolved: { categoryId: businessId, label, custom: !!resolved?.custom },
    updatedAt: answeredAt
  }

  const ai_business_context = {
    businessType: businessId,
    businessTypeLabel: label,
    dedicacion: label,
    salesChannel: answers.q3_canal?.id || null,
    businessHours: answers.q4_horarios || null,
    customDescription: customDetail || null,
    summary,
    updatedAt: answeredAt
  }

  return {
    ai_quest,
    ai_business_context,
    ai_company_brief: summary
  }
}
