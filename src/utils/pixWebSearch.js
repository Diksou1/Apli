const fold = (text) =>
  String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

export function pixLocale() {
  let country = 'Perú'
  let currency = 'PEN'
  let tz = 'America/Lima'
  let city = ''
  try {
    const c = JSON.parse(localStorage.getItem('company') || '{}')
    country = c.country || c.pais || c.paisEmpresa || country
    currency = c.currency || c.moneda || currency
    tz = c.zonaHoraria || c.timezone || tz
  } catch {
    /* ignore */
  }
  try {
    const loc = JSON.parse(localStorage.getItem('current_location') || '{}')
    city = loc.name || loc.ciudad || loc.nombre || ''
  } catch {
    /* ignore */
  }
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions()
    if (resolved.timeZone && tz === 'America/Lima' && resolved.timeZone !== 'America/Lima') {
      if (!/per[uú]/i.test(country)) tz = resolved.timeZone
    }
  } catch {
    /* ignore */
  }
  return {
    country,
    currency,
    tz,
    city,
    lang: typeof navigator !== 'undefined' ? navigator.language || 'es-PE' : 'es-PE'
  }
}

export function needsWebSearch(text) {
  const n = fold(text)
  if (!n) return false
  const erpHit = /\b(stock|kardex|sku|inventario|ganancia|utilidad|cotizacion|transferencia|empleado|nomina|ventas?|productos?|facturas?|boletas?|clientes?)\b/.test(n)
  const civic = /\b(ley|leyes|decreto|norma|normativa|congreso|gobierno|presidente|inflacion|tipo de cambio|economia|politica|noticias?|reforma|eleccion)\b/.test(n)
  if (erpHit && !civic) return false
  if (/\b(convertir|transformar)\b/.test(n) && /\b(boleta|factura|nota de venta)\b/.test(n)) return false
  const explicit = /\b(busca en (internet|la web|google)|segun (internet|la web)|noticias?|actualidad|hoy en dia|actualmente|vigente|ultima hora|que se sabe de)\b/.test(n)
  const topic =
    /\b(ley|leyes|legal|norma|normativa|decreto|resolucion|reglamento|constitucion|congreso|gobierno|presidente|ministro|eleccion|politica|inflacion|tipo de cambio|dolar|euro|pbi|economia|tribut|impuesto|renta|sunat|sbs|bcrp|mef|el peruano|oficial|reforma)\b/.test(
      n
    )
  return explicit || topic
}

export function webSearchSystemPrompt(loc, today) {
  const where = loc.city ? `${loc.country} (${loc.city})` : loc.country
  return [
    `Eres Apli Assistent, el asistente del ERP Apli. Hoy es ${today}.`,
    `El usuario usa el ERP en ${where}, zona horaria ${loc.tz}, moneda ${loc.currency}.`,
    'Si la pregunta es de leyes, política o economía, interpreta el tema según ESE país (no asumas otro).',
    'Responde en español, breve y OBJETIVO. Hechos, no opinión partidaria.',
    'Si hay una ley o norma nueva, di qué cambió, desde cuándo rige y a quién aplica. Si aún es proyecto, dilo.',
    'Si las fuentes no coinciden o no está confirmado, dilo claro.',
    'Cita 2 a 4 fuentes con nombre. No inventes cifras, artículos ni fechas.'
  ].join(' ')
}
