/**
 * Bienvenida dinámica de PIX (variables: hora, usuario, empresa, tienda).
 * También limpia saludos estáticos viejos del historial local.
 */
(function () {
  if (window.__apliPixWelcome) return
  window.__apliPixWelcome = true

  function readJson(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null') } catch (e) { return null }
  }

  function buildWelcome() {
    var hour = 12
    try {
      hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Lima', hour: 'numeric', hour12: false }).format(new Date()))
    } catch (e) {}
    var hi = hour < 12 ? 'Buenos días' : (hour < 19 ? 'Buenas tardes' : 'Buenas noches')

    var user = readJson('user') || readJson('cubic_user') || {}
    var company = readJson('company') || {}
    var loc = readJson('current_location') || {}

    var nombre = String(user.name || user.displayName || user.nombre || '').trim()
    var empresa = String(company.nombre || company.name || company.companyName || '').trim()
    var tienda = ''
    if (loc && loc.id && loc.id !== 'all') {
      tienda = String(loc.name || loc.nombre || '').trim()
    }

    var parts = [hi]
    if (nombre) parts[0] = hi + ', ' + nombre.split(' ')[0]
    var who = 'Soy Apli Assistent'
    if (empresa) who += ', el asistente de **' + empresa + '**'
    else who += ', el asistente de tu ERP'
    if (tienda) who += ' · tienda **' + tienda + '**'
    return parts[0] + '. ' + who + '. Pregúntame con variables reales (stock, precios, ventas, resumen…). ¿En qué te ayudo?'
  }

  window.__apliPixBuildWelcome = buildWelcome

  function isStaleWelcome(text) {
    var t = String(text || '')
    return /Me llamo (PIX|Apli)/i.test(t)
      || /Soy PIX\b/i.test(t)
      || /PIX - Cerebro/i.test(t)
      || /pulm[oó]n de este sistema/i.test(t)
      || /compa[ñn]ero en esta aventura/i.test(t)
      || /cual es tu consulta/i.test(t)
  }

  function replaceDomBubbles() {
    var welcome = buildWelcome()
    var nodes = document.querySelectorAll('div, p, span')
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i]
      if (el.children && el.children.length) continue
      var t = String(el.textContent || '')
      if (isStaleWelcome(t) && t.length < 400) el.textContent = welcome.replace(/\*\*/g, '')
    }
  }

  function apply() {
    var welcome = buildWelcome()
    try {
      var raw = localStorage.getItem('ai_chat_history')
      var parsed = null
      try { parsed = raw ? JSON.parse(raw) : null } catch (e2) { parsed = null }
      if (!Array.isArray(parsed) || !parsed.length) {
        parsed = [{ role: 'assistant', content: welcome, id: String(Date.now()) }]
      } else if (parsed[0] && parsed[0].role === 'assistant' && isStaleWelcome(parsed[0].content)) {
        parsed[0] = Object.assign({}, parsed[0], { content: welcome })
      }
      localStorage.setItem('ai_chat_history', JSON.stringify(parsed))
    } catch (e) {}
    try { replaceDomBubbles() } catch (e3) {}
  }

  apply()
  setInterval(apply, 4000)
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply)
  else setTimeout(apply, 0)
  try {
    var mo = new MutationObserver(function () { replaceDomBubbles() })
    mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true })
  } catch (e4) {}
})()
