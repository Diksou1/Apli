/** Convierte "09:00" / "9:00 a.m." → "09:00" (24h para inputs type=time). */
export function parseTimeTo24h(raw) {
  const v = String(raw || '').trim().toLowerCase()
  if (!v) return ''
  const m24 = v.match(/^(\d{1,2}):(\d{2})$/)
  if (m24) return `${m24[1].padStart(2, '0')}:${m24[2]}`
  const m12 = v.match(/^(\d{1,2}):(\d{2})\s*(a\.?\s*m\.?|p\.?\s*m\.?)$/i)
  if (m12) {
    let h = parseInt(m12[1], 10)
    const min = m12[2]
    const isPm = m12[3].replace(/\s/g, '').startsWith('p')
    if (isPm && h < 12) h += 12
    if (!isPm && h === 12) h = 0
    return `${String(h).padStart(2, '0')}:${min}`
  }
  return ''
}

export function formatTime12h(hhmm) {
  const v = parseTimeTo24h(hhmm)
  if (!v) return ''
  const [hStr, mStr] = v.split(':')
  let h = parseInt(hStr, 10)
  const ampm = h >= 12 ? 'p.m.' : 'a.m.'
  h = h % 12 || 12
  return `${h}:${mStr} ${ampm}`
}

export const DEFAULT_SCHEDULE_BLOCKS = () => [
  { key: 'weekdays', label: 'Lun - Vie', enabled: true, open: '09:00', close: '22:00' },
  { key: 'saturday', label: 'Sábado', enabled: true, open: '10:00', close: '23:00' },
  { key: 'sunday', label: 'Domingo', enabled: true, open: '10:00', close: '23:00' },
]

function parseBlockLine(line) {
  const m = String(line || '').trim().match(/^(.+?):\s*(.+?)\s*-\s*(.+)$/i)
  if (!m) return null
  const days = m[1].trim()
  const open = parseTimeTo24h(m[2].trim())
  const close = parseTimeTo24h(m[3].trim())
  if (!open || !close) return null
  return { days, open, close }
}

/** Parsea texto guardado → bloques editables. */
export function parseBusinessHoursText(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  if (!lines.length) return DEFAULT_SCHEDULE_BLOCKS()

  const blocks = DEFAULT_SCHEDULE_BLOCKS().map((b) => ({ ...b, enabled: false }))
  let matched = 0

  for (const line of lines) {
    const parsed = parseBlockLine(line)
    if (!parsed) continue
    const d = parsed.days.toLowerCase()
    if (/lun.*vie|lunes.*viernes/.test(d)) {
      const b = blocks.find((x) => x.key === 'weekdays')
      if (b) Object.assign(b, { enabled: true, open: parsed.open, close: parsed.close })
      matched++
    } else if (/s[aá]b.*dom|fin de semana/.test(d)) {
      const sat = blocks.find((x) => x.key === 'saturday')
      const sun = blocks.find((x) => x.key === 'sunday')
      if (sat) Object.assign(sat, { enabled: true, open: parsed.open, close: parsed.close })
      if (sun) Object.assign(sun, { enabled: true, open: parsed.open, close: parsed.close })
      matched++
    } else if (/^s[aá]b/.test(d)) {
      const b = blocks.find((x) => x.key === 'saturday')
      if (b) Object.assign(b, { enabled: true, open: parsed.open, close: parsed.close })
      matched++
    } else if (/^dom/.test(d)) {
      const b = blocks.find((x) => x.key === 'sunday')
      if (b) Object.assign(b, { enabled: true, open: parsed.open, close: parsed.close })
      matched++
    }
  }

  if (!matched) return DEFAULT_SCHEDULE_BLOCKS()
  return blocks
}

/** Serializa bloques → texto para Firestore / PIX. */
export function formatBusinessHoursText(blocks) {
  const active = (blocks || []).filter((b) => b.enabled && b.open && b.close)
  if (!active.length) return ''

  const lines = []
  const weekdays = active.find((b) => b.key === 'weekdays')
  const saturday = active.find((b) => b.key === 'saturday')
  const sunday = active.find((b) => b.key === 'sunday')

  if (weekdays) {
    lines.push(`Lun - Vie: ${formatTime12h(weekdays.open)} - ${formatTime12h(weekdays.close)}`)
  }

  const satOn = saturday?.enabled
  const sunOn = sunday?.enabled
  if (satOn && sunOn && saturday.open === sunday.open && saturday.close === sunday.close) {
    lines.push(`Sáb - Dom: ${formatTime12h(saturday.open)} - ${formatTime12h(saturday.close)}`)
  } else {
    if (satOn) lines.push(`Sáb: ${formatTime12h(saturday.open)} - ${formatTime12h(saturday.close)}`)
    if (sunOn) lines.push(`Dom: ${formatTime12h(sunday.open)} - ${formatTime12h(sunday.close)}`)
  }

  return lines.join('\n')
}
