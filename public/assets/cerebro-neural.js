/* cerebro-neural v5: ramas reales del intérprete (lista≠PIX, estados VEOPAGO, vars texto) + luz EN VIVO */
(function () {
  if (window.__apliCerebroNeuralV5) return
  window.__apliCerebroNeuralV5 = true

  var ROOT_ID = 'apli-cerebro-neural-root'
  var PROJECT = 'cubic-9dfb1'
  var CX = 1000
  var CY = 720
  var W = 2000
  var H = 1440
  var API_CLOUD = 'https://iconos-crm-backend-678007643078.southamerica-east1.run.app/api'

  function polar(cx, cy, angleDeg, radius) {
    var a = (angleDeg * Math.PI) / 180
    return { x: cx + Math.cos(a) * radius, y: cy + Math.sin(a) * radius }
  }

  function mk(id, label, role, r, x, y, tone, desc, cluster) {
    return { id: id, label: label, role: role, r: r, x: x, y: y, tone: tone, desc: desc, cluster: cluster || '' }
  }

  function fan(clusterId, hub, items, startAng, spread, radius, tone, role) {
    var out = []
    var n = items.length
    for (var i = 0; i < n; i++) {
      var ang = startAng + (n === 1 ? 0 : (spread * (i / (n - 1) - 0.5)))
      var p = polar(hub.x, hub.y, ang, radius)
      var it = items[i]
      out.push(mk(it.id, it.label, role || 'var', it.r || 16, p.x, p.y, it.tone || tone, it.desc, clusterId))
    }
    return out
  }

  // —— hubs de cluster ——
  var hubOrq = mk('orquestador', 'ORQUESTADOR', 'hub', 78, CX, CY, '#38bdf8', 'Núcleo: enruta texto, lista, VEOPAGO, facturación, encargado y deudas.', 'core')
  var hubIn = mk('entrada', 'Entrada WA/CRM', 'in', 36, CX - 420, CY, '#a78bfa', 'Todo mensaje llega aquí.', 'core')
  var hubRouter = mk('router', 'Router', 'aux', 28, CX + 160, CY, '#67e8f9', '¿Quién responde?', 'core')
  var hubTexto = mk('bot_texto', 'BOT TEXTO · PIX', 'branch', 40, CX - 80, CY - 340, '#34d399', 'Texto lineal: variables de hecho. La IA solo maquilla.', 'texto')
  var hubLogica = mk('logica', 'LÓGICA', 'branch', 30, CX + 80, CY - 280, '#2dd4bf', 'Rubro / horario / dirección / quién eres (hechos).', 'texto')
  var hubLista = mk('bot_lista', 'BOT LISTA', 'branch', 40, CX - 360, CY - 280, '#c4b5fd', 'Pedido por lista. NO pasa por PIX.', 'lista')
  var hubVeo = mk('veopago', 'VEOPAGO', 'branch', 42, CX + 380, CY - 120, '#4ade80', 'Captura vs ARP → cobro / vuelto / bloqueo.', 'veopago')
  var hubVend = mk('vendedor', 'VENDEDOR', 'branch', 34, CX + 420, CY + 160, '#60a5fa', 'Handoff post-match: registra venta y stock.', 'venta')
  var hubFact = mk('facturador', 'FACTURADOR', 'branch', 36, CX + 280, CY + 320, '#fb923c', 'Boleta / factura / cotización.', 'fact')
  var hubEnc = mk('encargado', 'ENCARGADO', 'branch', 36, CX - 40, CY + 360, '#ec4899', 'Humano: reclamo, KB empresa, pausa PIX.', 'enc')
  var hubDeuda = mk('deudas', 'DEUDAS', 'branch', 34, CX - 380, CY + 240, '#fb7185', 'Asistente de cobros.', 'deuda')
  var hubOut = mk('salida', 'Salida WhatsApp', 'out', 40, CX - 280, CY + 120, '#818cf8', 'Respuesta al cliente.', 'core')

  var NODES = [hubOrq, hubIn, hubRouter, hubTexto, hubLogica, hubLista, hubVeo, hubVend, hubFact, hubEnc, hubDeuda, hubOut]

  NODES = NODES.concat([
    mk('det_texto', 'Detección TEXTO', 'aux', 20, CX - 420, CY - 110, '#ddd6fe', 'Lenguaje natural → PIX texto.', 'core'),
    mk('det_lista', 'Detección LISTA', 'aux', 20, CX - 420, CY + 110, '#c4b5fd', 'Pedido — / Total: → lista (sin PIX).', 'core'),
    mk('memoria', 'Memoria 24h', 'aux', 22, CX - 200, CY - 160, '#fbbf24', 'RAW + PIX_STATE del hilo.', 'core')
  ])

  // —— BOT TEXTO: variables + pendiente + intents ——
  NODES = NODES.concat(fan('texto', hubTexto, [
    { id: 'v_categoria', label: 'categoría', desc: 'Variable: rubro/categoría en el hilo.' },
    { id: 'v_plato', label: 'plato', desc: 'Variable: plato(s) mencionados.' },
    { id: 'v_pendiente', label: 'pendiente', desc: 'pending: greeting / offer_categories / asked_which / gave_price / offer_catalog.' },
    { id: 'v_precio', label: 'precio', desc: 'Solo con referente real en catálogo.' },
    { id: 'v_stock', label: 'stock', desc: 'Disponibilidad real.' },
    { id: 'v_empresa', label: 'empresa', desc: 'Hechos empresa (vía lógica).' },
    { id: 'v_act', label: 'intent', desc: 'affirm · ask_price · ask_list · ask_catalog · name_dish · greet.' },
    { id: 'v_mode', label: 'mode', desc: 'greet · categories · list · price · which · catalog · help.' },
    { id: 'v_maquillaje', label: 'maquillaje', desc: 'Groq→OpenRouter→Gemini (tono). Si fallan → borrador variables.', tone: '#a7f3d0' }
  ], -90, 210, 155, '#6ee7b7', 'var'))

  NODES = NODES.concat(fan('texto', hubLogica, [
    { id: 'lg_rubro', label: 'rubro', desc: 'A qué se dedica.' },
    { id: 'lg_horario', label: 'horario', desc: 'Horario de atención real.' },
    { id: 'lg_dir', label: 'dirección', desc: 'Local físico.' },
    { id: 'lg_quien', label: 'quién eres', desc: 'Identidad del bot / empresa.' }
  ], -40, 100, 110, '#5eead4', 'var'))

  // —— LISTA (sin PIX) ——
  NODES = NODES.concat(fan('lista', hubLista, [
    { id: 'l_detect', label: 'isCatalogList', desc: 'Detecta Pedido — + Total: S/.' },
    { id: 'l_pedido', label: 'Pedido —', desc: 'Cabecera del pedido.' },
    { id: 'l_items', label: 'ítems xN', desc: 'Líneas • producto xN — S/.' },
    { id: 'l_total', label: 'Total: S/', desc: 'Total parseado.' },
    { id: 'l_skip_pix', label: 'SKIP PIX', desc: 'Regla: lista no entra a PIX.', tone: '#a78bfa' },
    { id: 'l_catalog', label: 'svc catálogo', desc: 'Atiende servicio de catálogo (fuera de PIX).' },
    { id: 'l_deuda', label: 'deuda único', desc: 'Alta deuda plan unico post-pedido (si aplica).' }
  ], -140, 170, 150, '#c4b5fd', 'var'))

  // —— VEOPAGO estados reales ——
  NODES = NODES.concat(fan('veopago', hubVeo, [
    { id: 'vp_captura', label: 'captura', desc: 'Imagen / comprobante.' },
    { id: 'vp_bolsa', label: 'bolsa', desc: 'wallet_ok · wallet_mismatch.' },
    { id: 'vp_arp', label: 'ARP', desc: 'Notif Android arp-android.' },
    { id: 'vp_pair', label: 'pair', desc: 'Monto + fecha/hora (+ código).' },
    { id: 'vp_await_n', label: 'awaiting_notice', desc: 'Esperando notificación.' },
    { id: 'vp_await_d', label: 'awaiting_dni', desc: 'Pide DNI 8 → API Perú.' },
    { id: 'vp_await_c', label: 'awaiting_code', desc: 'Pide código 3 dígitos.' },
    { id: 'vp_matched', label: 'matched', desc: 'Captura ≡ ARP.' },
    { id: 'vp_freq', label: 'frecuencia', desc: 'exact · partial · vuelto · block.' },
    { id: 'vp_vuelto', label: 'vuelto', desc: 'Pagó de más → alerta ERP+PIX.' },
    { id: 'vp_block', label: 'cobro_bloqueado', desc: 'solo_total / sin_modalidad / tope_parcial.', tone: '#fca5a5' },
    { id: 'vp_hand', label: '→ vendedor', desc: 'Luz verde: handoff a VENDEDOR.' }
  ], 5, 220, 180, '#86efac', 'var'))

  NODES = NODES.concat(fan('venta', hubVend, [
    { id: 'vn_reg', label: 'registrarVenta', desc: 'Crea la venta.' },
    { id: 'vn_nota', label: 'nota', desc: 'Nota / Completada.' },
    { id: 'vn_stock', label: '− stock', desc: 'stock_almacen empresa.' },
    { id: 'vn_emp', label: 'empresa', desc: 'Dueña del inventario.' }
  ], 50, 120, 120, '#93c5fd', 'var'))

  NODES = NODES.concat(fan('fact', hubFact, [
    { id: 'fc_boleta', label: 'boleta', desc: 'Sobre nota de venta.' },
    { id: 'fc_lt700', label: '< S/700', desc: 'Clientes Varios.' },
    { id: 'fc_ge700', label: '≥ S/700', desc: 'Doc + nombres.' },
    { id: 'fc_factura', label: 'factura', desc: 'RUC 11 + razón social.' },
    { id: 'fc_cotiz', label: 'cotización', desc: 'Sin descontar stock.' },
    { id: 'fc_block', label: 'bloqueos', desc: 'No boleta↔factura; ya emitida.' }
  ], 100, 140, 130, '#fdba74', 'var'))

  NODES = NODES.concat(fan('enc', hubEnc, [
    { id: 'en_rude', label: 'rude', desc: 'Insultos → rude_language.' },
    { id: 'en_human', label: 'humano', desc: 'Pide asesor → human_urgent.' },
    { id: 'en_kb', label: 'KB empresa', desc: 'Garantía / horario / dirección / reclamo.' },
    { id: 'en_pausa', label: 'pausa PIX', desc: 'is_bot_enabled = false.' },
    { id: 'en_kanban', label: 'kanban', desc: 'Urgente / crítico.' }
  ], 140, 140, 125, '#f9a8d4', 'var'))

  NODES = NODES.concat(fan('deuda', hubDeuda, [
    { id: 'd_trig', label: 'trigger', desc: 'Deuda/cuota o COBROS_PAY.' },
    { id: 'd_reg', label: 'alta', desc: 'Deudor + monto.' },
    { id: 'd_plan', label: 'plan', desc: 'diario · parcial/unico · mensual · anual.' },
    { id: 'd_pago', label: 'pago', desc: 'Completo / parcial / cuota / no pagó.' },
    { id: 'd_estado', label: 'estado', desc: 'pendiente · al_dia · moroso · cerrada.' },
    { id: 'd_alerta', label: 'alerta WA', desc: 'Recordatorio WhatsApp.' }
  ], 200, 150, 130, '#fda4af', 'var'))

  var LINKS = [
    ['entrada', 'det_texto'], ['entrada', 'det_lista'], ['entrada', 'orquestador'],
    ['det_texto', 'orquestador'], ['det_lista', 'orquestador'],
    ['memoria', 'orquestador'], ['orquestador', 'router'],
    ['router', 'bot_texto'], ['router', 'bot_lista'], ['router', 'logica'],
    ['router', 'veopago'], ['router', 'facturador'], ['router', 'encargado'], ['router', 'deudas'],
    ['det_texto', 'bot_texto'], ['det_lista', 'bot_lista'],
    // lista NUNCA → bot_texto / PIX
    ['bot_lista', 'l_skip_pix'], ['bot_lista', 'l_detect'], ['l_detect', 'l_pedido'],
    ['l_pedido', 'l_items'], ['l_items', 'l_total'], ['l_total', 'l_catalog'],
    ['l_catalog', 'l_deuda'], ['bot_lista', 'salida'],

    ['bot_texto', 'v_categoria'], ['bot_texto', 'v_plato'], ['bot_texto', 'v_pendiente'],
    ['bot_texto', 'v_precio'], ['bot_texto', 'v_stock'], ['bot_texto', 'v_empresa'],
    ['bot_texto', 'v_act'], ['bot_texto', 'v_mode'], ['bot_texto', 'v_maquillaje'],
    ['memoria', 'bot_texto'], ['orquestador', 'logica'],
    ['logica', 'lg_rubro'], ['logica', 'lg_horario'], ['logica', 'lg_dir'], ['logica', 'lg_quien'],
    ['v_maquillaje', 'salida'], ['bot_texto', 'salida'], ['logica', 'salida'],

    ['veopago', 'vp_captura'], ['vp_captura', 'vp_bolsa'], ['veopago', 'vp_arp'],
    ['vp_bolsa', 'vp_pair'], ['vp_arp', 'vp_pair'],
    ['vp_pair', 'vp_await_n'], ['vp_await_n', 'vp_await_d'], ['vp_await_n', 'vp_await_c'],
    ['vp_await_d', 'vp_matched'], ['vp_await_c', 'vp_matched'], ['vp_pair', 'vp_matched'],
    ['vp_matched', 'vp_freq'], ['vp_freq', 'vp_vuelto'], ['vp_freq', 'vp_block'],
    ['vp_matched', 'vp_hand'], ['vp_hand', 'vendedor'], ['vp_vuelto', 'vp_hand'],

    ['vendedor', 'vn_reg'], ['vendedor', 'vn_nota'], ['vendedor', 'vn_stock'], ['vendedor', 'vn_emp'],
    ['vendedor', 'salida'], ['router', 'vendedor'],
    ['facturador', 'fc_boleta'], ['fc_boleta', 'fc_lt700'], ['fc_boleta', 'fc_ge700'],
    ['facturador', 'fc_factura'], ['facturador', 'fc_cotiz'], ['facturador', 'fc_block'],
    ['facturador', 'salida'],
    ['encargado', 'en_rude'], ['encargado', 'en_human'], ['encargado', 'en_kb'],
    ['encargado', 'en_pausa'], ['encargado', 'en_kanban'], ['encargado', 'salida'],
    ['deudas', 'd_trig'], ['d_trig', 'd_reg'], ['d_reg', 'd_plan'], ['d_plan', 'd_pago'],
    ['d_pago', 'd_estado'], ['d_estado', 'd_alerta'], ['d_alerta', 'salida'],
    ['orquestador', 'salida']
  ]

  var PATHS = {
    idle: { label: 'Escuchando…', steps: ['orquestador'] },
    consulta: {
      label: 'Texto · variables PIX',
      steps: ['entrada', 'det_texto', 'orquestador', 'memoria', 'bot_texto', 'v_categoria', 'v_plato', 'v_pendiente', 'v_act', 'v_mode', 'v_precio', 'v_stock', 'v_maquillaje', 'salida']
    },
    lista: {
      label: 'Lista · sin PIX',
      steps: ['entrada', 'det_lista', 'orquestador', 'router', 'bot_lista', 'l_skip_pix', 'l_detect', 'l_pedido', 'l_items', 'l_total', 'l_catalog', 'salida']
    },
    pago: {
      label: 'VEOPAGO · estados',
      steps: ['entrada', 'orquestador', 'router', 'veopago', 'vp_captura', 'vp_bolsa', 'vp_arp', 'vp_pair', 'vp_await_c', 'vp_matched', 'vp_freq', 'vp_hand', 'vendedor', 'vn_reg', 'vn_stock', 'salida']
    },
    factura: {
      label: 'FACTURADOR',
      steps: ['entrada', 'orquestador', 'router', 'facturador', 'fc_boleta', 'fc_ge700', 'salida']
    },
    encargado: {
      label: 'Encargado',
      steps: ['entrada', 'orquestador', 'router', 'encargado', 'en_kb', 'en_pausa', 'en_kanban', 'salida']
    },
    deuda: {
      label: 'Deudas',
      steps: ['entrada', 'orquestador', 'router', 'deudas', 'd_trig', 'd_reg', 'd_plan', 'd_pago', 'd_estado', 'd_alerta', 'salida']
    },
    venta: {
      label: 'Cierre venta',
      steps: ['entrada', 'orquestador', 'veopago', 'vp_matched', 'vp_hand', 'vendedor', 'vn_reg', 'vn_nota', 'vn_stock', 'salida']
    },
    logica: {
      label: 'Lógica / hechos',
      steps: ['entrada', 'orquestador', 'router', 'logica', 'lg_rubro', 'lg_horario', 'lg_dir', 'salida']
    }
  }

  var state = {
    pathKey: 'idle',
    stepIdx: 0,
    live: true,
    activeId: 'orquestador',
    zoom: window.innerWidth < 768 ? 0.32 : 0.52,
    x: window.innerWidth < 768 ? -40 : 10,
    y: window.innerWidth < 768 ? 10 : 0,
    drag: false,
    dx: 0,
    dy: 0,
    tick: 0,
    lastSig: '',
    lastEvent: null,
    lastEventAt: null,
    status: 'Escuchando señales en vivo…',
    animating: false,
    filterCluster: 'all'
  }

  function isCerebro() {
    return (location.pathname || '').indexOf('/configuraciones/cerebro') !== -1
  }
  function apiBase() {
    var h = location.hostname || ''
    if (h === 'localhost' || h === '127.0.0.1') return '/api'
    return API_CLOUD
  }
  function readJson(key) {
    try {
      var raw = localStorage.getItem(key)
      if (!raw || raw === 'undefined') return null
      return JSON.parse(raw)
    } catch (e) { return null }
  }
  function companyId() {
    var c = readJson('company') || {}
    return String(c.id || c.companyId || c.firestore_company_id || c.erp_company_id || '').trim()
  }
  function authHeaders() {
    var t = localStorage.getItem('token')
    var h = { Accept: 'application/json' }
    if (t && t !== 'undefined') h.Authorization = 'Bearer ' + t
    return h
  }
  function node(id) {
    for (var i = 0; i < NODES.length; i++) if (NODES[i].id === id) return NODES[i]
    return null
  }
  function curve(a, b) {
    var mx = (a.x + b.x) / 2
    var my = (a.y + b.y) / 2
    var dx = b.x - a.x
    var dy = b.y - a.y
    return 'M ' + a.x + ' ' + a.y + ' Q ' + (mx - dy * 0.08) + ' ' + (my + dx * 0.08) + ' ' + b.x + ' ' + b.y
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  }

  function classifyEvent(ev) {
    if (!ev) return null
    var blob = ''
    try { blob = JSON.stringify(ev).toLowerCase() } catch (e) { blob = String(ev).toLowerCase() }
    var text = String(
      (ev.data && (ev.data.text || ev.data.message || ev.data.query || ev.data.body)) ||
      ev.text || ev.message || ev.query || ev.signal || ev.response || ''
    ).toLowerCase()
    var all = blob + ' ' + text
    if (/veopago|yape|plin|arp|vuelto|codigo_seguridad|captura|awaiting_/.test(all)) return 'pago'
    if (/boleta|factura|cotiz|\bruc\b|sunat/.test(all)) return 'factura'
    if (/deuda|cobro|cuota|falta pagar|recordatorio|cobros_pay/.test(all)) return 'deuda'
    if (/encargado|reclamo|insult|rude_language|human_urgent|paus/.test(all)) return 'encargado'
    if (/horario|direcci[oó]n|a qu[eé] se dedic|qui[eé]n eres|rubro/.test(all)) return 'logica'
    if (/pedido\s*—|total:\s*s\/|iscataloglist|•\s*.+\s*x\s*\d/.test(all)) return 'lista'
    if (/venta|stock|vendedor|registrarventa/.test(all)) return 'venta'
    return 'consulta'
  }

  function eventSnippet(ev) {
    if (!ev) return ''
    var t = (ev.data && (ev.data.text || ev.data.message)) || ev.text || ev.message || ev.response || ev.signal || ev._status || ''
    t = String(t)
    if (t.length > 160) t = t.slice(0, 160) + '…'
    return t
  }

  function startPath(key, meta) {
    if (!PATHS[key]) key = 'consulta'
    state.pathKey = key
    state.stepIdx = 0
    state.animating = true
    state.activeId = PATHS[key].steps[0]
    state.status = (meta && meta.status) || ('EN VIVO · ' + PATHS[key].label)
    // auto-focus cluster
    if (key === 'consulta' || key === 'logica') state.filterCluster = 'texto'
    else if (key === 'lista') state.filterCluster = 'lista'
    else if (key === 'pago') state.filterCluster = 'veopago'
    else if (key === 'factura') state.filterCluster = 'fact'
    else if (key === 'encargado') state.filterCluster = 'enc'
    else if (key === 'deuda') state.filterCluster = 'deuda'
    else if (key === 'venta') state.filterCluster = 'venta'
    else state.filterCluster = 'all'
    state.tick += 1
    render()
  }

  function advanceAnim() {
    if (!state.animating || !state.live) return
    var path = PATHS[state.pathKey] || PATHS.idle
    if (state.stepIdx >= path.steps.length - 1) {
      state.animating = false
      state.status = 'Señal procesada · escuchando…'
      render()
      return
    }
    state.stepIdx += 1
    state.activeId = path.steps[state.stepIdx]
    state.tick += 1
    render()
  }

  function sigOf(ev) {
    try {
      return JSON.stringify({
        at: ev && (ev._received_at || ev.createdAt || ev.timestamp),
        st: ev && ev._status,
        t: eventSnippet(ev),
        id: ev && (ev.id || (ev.data && ev.data.id))
      })
    } catch (e) { return String(Date.now()) }
  }

  function onLiveEvent(ev, source) {
    if (!ev) return
    var sig = sigOf(ev) + '|' + source
    if (sig === state.lastSig) return
    if (ev.message && !ev._received_at && !ev.data && !ev.response && !ev.tipo) return
    state.lastSig = sig
    state.lastEvent = ev
    state.lastEventAt = new Date().toISOString()
    var key = classifyEvent(ev)
    startPath(key, { status: 'EN VIVO · ' + PATHS[key].label + ' · ' + source })
  }

  function pollLastEvent() {
    if (!isCerebro() || !state.live) return
    fetch(apiBase() + '/webhooks/last-event', { headers: authHeaders() })
      .then(function (r) { return r.ok ? r.json() : null })
      .then(function (ev) { if (ev) onLiveEvent(ev, 'webhook') })
      .catch(function () {})
  }

  function pollArp() {
    if (!isCerebro() || !state.live) return
    var cid = companyId()
    if (!cid) return
    var url = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents:runQuery'
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'transfer_notifications' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'companyId' },
              op: 'EQUAL',
              value: { stringValue: cid }
            }
          },
          orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }],
          limit: 1
        }
      })
    }).then(function (r) { return r.ok ? r.json() : null })
      .then(function (rows) {
        if (!Array.isArray(rows) || !rows[0] || !rows[0].document) return
        var fields = rows[0].document.fields || {}
        onLiveEvent({
          _received_at: (fields.createdAt && fields.createdAt.timestampValue) || new Date().toISOString(),
          _status: 'ARP_NOTIFICATION',
          tipo: (fields.tipo && fields.tipo.stringValue) || 'veopago',
          data: { text: (fields.title && fields.title.stringValue) || 'ARP', message: 'veopago captura arp' }
        }, 'ARP')
      })
      .catch(function () {})
  }

  function findMain() {
    return document.querySelector('main') || document.querySelector('[class*="flex-1"]')
  }

  function ensureHost() {
    var existing = document.getElementById(ROOT_ID)
    if (existing) return existing
    var main = findMain()
    var host = document.createElement('div')
    host.id = ROOT_ID
    host.style.cssText = 'min-height:100vh;box-sizing:border-box;padding:6px 8px 64px;background:#020617'
    if (main) {
      main.setAttribute('data-apli-cerebro-hide', '1')
      if (!document.getElementById('apli-cerebro-hide-style')) {
        var st = document.createElement('style')
        st.id = 'apli-cerebro-hide-style'
        st.textContent = '[data-apli-cerebro-hide="1"]>*:not(#' + ROOT_ID + '){display:none!important}'
        document.head.appendChild(st)
      }
      main.appendChild(host)
    } else {
      host.style.cssText += ';position:fixed;inset:52px 0 0 0;z-index:35;overflow:auto'
      document.body.appendChild(host)
    }
    return host
  }

  function clearHost() {
    var host = document.getElementById(ROOT_ID)
    if (host && host.parentNode) host.parentNode.removeChild(host)
    var nodes = document.querySelectorAll('[data-apli-cerebro-hide="1"]')
    for (var i = 0; i < nodes.length; i++) nodes[i].removeAttribute('data-apli-cerebro-hide')
  }

  function clusterVisible(n) {
    if (state.filterCluster === 'all') return true
    if (!n.cluster || n.cluster === 'core') return true
    return n.cluster === state.filterCluster
  }

  function render() {
    if (!isCerebro()) { clearHost(); return }
    var host = ensureHost()
    var path = PATHS[state.pathKey] || PATHS.idle
    var lit = {}
    for (var i = 0; i <= state.stepIdx; i++) lit[path.steps[i]] = true
    var edgeFrom = state.stepIdx > 0 ? path.steps[state.stepIdx - 1] : null
    var edgeTo = path.steps[state.stepIdx]
    var active = node(state.activeId) || NODES[0]

    var linksSvg = LINKS.map(function (pair) {
      var a = node(pair[0]); var b = node(pair[1])
      if (!a || !b) return ''
      if (!clusterVisible(a) && !clusterVisible(b) && !lit[a.id] && !lit[b.id]) return ''
      var d = curve(a, b)
      var hot = edgeFrom === pair[0] && edgeTo === pair[1]
      var dim = lit[pair[0]] && lit[pair[1]]
      var op = (clusterVisible(a) || clusterVisible(b) || dim || hot) ? 1 : 0.15
      return '<g opacity="' + op + '">' +
        '<path d="' + d + '" fill="none" stroke="rgba(148,163,184,0.16)" stroke-width="1.2"/>' +
        ((hot || dim) ? '<path d="' + d + '" fill="none" stroke="' + (hot ? '#67e8f9' : 'rgba(103,232,249,0.45)') + '" stroke-width="' + (hot ? 4.5 : 2) + '" stroke-linecap="round"' + (hot ? ' filter="url(#nnPulse)"' : '') + '/>' : '') +
        (hot ? '<circle r="8" fill="#ecfeff" filter="url(#nnPulse)"><animateMotion path="' + d + '" dur="0.7s" repeatCount="1" key="' + state.tick + '"/></circle>' : '') +
        '</g>'
    }).join('')

    var nodesSvg = NODES.map(function (n) {
      var on = state.activeId === n.id
      var isLit = !!lit[n.id]
      var hub = n.role === 'hub' || n.role === 'branch'
      var vis = clusterVisible(n) || isLit || on || n.cluster === 'core'
      var short = n.role === 'hub' ? 'ORQ' : (n.label.length > 11 ? n.label.slice(0, 10) + '…' : n.label)
      return '<g data-nid="' + esc(n.id) + '" style="cursor:pointer" opacity="' + (vis ? 1 : 0.18) + '">' +
        (n.role === 'hub' ? '<circle cx="' + n.x + '" cy="' + n.y + '" r="' + (n.r + 24) + '" fill="none" stroke="rgba(56,189,248,0.4)" stroke-width="2"><animate attributeName="r" values="' + (n.r + 18) + ';' + (n.r + 30) + ';' + (n.r + 18) + '" dur="2.2s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.8;0.2;0.8" dur="2.2s" repeatCount="indefinite"/></circle>' : '') +
        '<circle cx="' + n.x + '" cy="' + n.y + '" r="' + n.r + '" fill="' + (on || isLit ? n.tone : '#0f172a') + '" stroke="' + n.tone + '" stroke-width="' + (on ? 3.2 : isLit ? 2.2 : (hub ? 2 : 1.3)) + '"' + ((on || isLit || n.role === 'hub') ? ' filter="url(#nnSoft)"' : '') + '/>' +
        '<text x="' + n.x + '" y="' + (n.y + 3) + '" text-anchor="middle" fill="' + (on || isLit ? '#0f172a' : '#e2e8f0') + '" font-size="' + (n.role === 'hub' ? 14 : n.role === 'var' ? 8 : 9) + '" font-weight="800">' + esc(short) + '</text>' +
        '<text x="' + n.x + '" y="' + (n.y + n.r + 13) + '" text-anchor="middle" fill="#94a3b8" font-size="' + (n.role === 'var' ? 9 : 10) + '" font-weight="650">' + esc(n.label) + '</text>' +
        '</g>'
    }).join('')

    var chips = path.steps.map(function (id, idx) {
      var n = node(id)
      var bg = idx === state.stepIdx ? '#22d3ee' : (idx < state.stepIdx ? '#cbd5e1' : '#1e293b')
      var fg = idx <= state.stepIdx ? '#0f172a' : '#94a3b8'
      if (idx > state.stepIdx) fg = '#94a3b8'
      if (idx === state.stepIdx) fg = '#0f172a'
      if (idx < state.stepIdx) fg = '#0f172a'
      return '<span style="padding:4px 8px;border-radius:8px;font-size:9px;font-weight:800;background:' + bg + ';color:' + fg + '">' + esc(n ? n.label : id) + '</span>'
    }).join('')

    var demos = Object.keys(PATHS).filter(function (k) { return k !== 'idle' }).map(function (k) {
      var on = state.pathKey === k && state.animating
      return '<button data-demo="' + k + '" style="padding:6px 10px;border-radius:999px;font-size:10px;font-weight:800;border:1px solid ' + (on ? '#67e8f9' : '#334155') + ';background:' + (on ? 'rgba(34,211,238,.22)' : 'rgba(15,23,42,.8)') + ';color:#e2e8f0;cursor:pointer">' + esc(PATHS[k].label) + '</button>'
    }).join('')

    var filters = [
      ['all', 'Todo'], ['texto', 'Texto'], ['lista', 'Lista'], ['veopago', 'VEOPAGO'],
      ['venta', 'Vendedor'], ['fact', 'Factura'], ['enc', 'Encargado'], ['deuda', 'Deudas']
    ].map(function (f) {
      var on = state.filterCluster === f[0]
      return '<button data-filter="' + f[0] + '" style="padding:5px 9px;border-radius:8px;font-size:10px;font-weight:800;border:1px solid ' + (on ? '#38bdf8' : '#334155') + ';background:' + (on ? 'rgba(56,189,248,.2)' : 'transparent') + ';color:#e2e8f0;cursor:pointer">' + f[1] + '</button>'
    }).join('')

    var varsList = NODES.filter(function (n) { return n.role === 'var' && (state.filterCluster === 'all' || n.cluster === state.filterCluster) })
      .map(function (n) {
        return '<div data-nid="' + esc(n.id) + '" style="display:flex;gap:8px;align-items:flex-start;padding:6px 0;border-bottom:1px solid #1e293b;cursor:pointer">' +
          '<span style="width:8px;height:8px;border-radius:99px;background:' + n.tone + ';margin-top:4px;flex-shrink:0"></span>' +
          '<div><div style="font-size:11px;font-weight:800;color:#e2e8f0">' + esc(n.label) + '</div>' +
          '<div style="font-size:10px;color:#64748b;line-height:1.3">' + esc(n.desc) + '</div></div></div>'
      }).join('')

    host.innerHTML =
      '<div style="max-width:100%;margin:0 auto">' +
        '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:center;margin-bottom:8px">' +
          '<div>' +
            '<h1 style="margin:0;font-size:clamp(1.25rem,2.2vw,1.75rem);font-weight:900;color:#e2e8f0">◎ Cerebro PIX</h1>' +
            '<p style="margin:3px 0 0;font-size:11px;color:#94a3b8">Ramas internas + variables · luz en vivo</p>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
            '<div style="padding:7px 11px;border-radius:14px;background:rgba(16,185,129,.15);border:1px solid rgba(16,185,129,.35);color:#34d399;font-size:10px;font-weight:800">' + esc(state.status) + '</div>' +
            '<button data-act="toggle" style="padding:7px 11px;border-radius:14px;border:1px solid #334155;background:#0f172a;color:#e2e8f0;font-size:10px;font-weight:800;cursor:pointer">' + (state.live ? 'Pausar live' : 'Reanudar live') + '</button>' +
          '</div>' +
        '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px">' + filters + '</div>' +
        '<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(300px,360px);gap:10px">' +
          '<div data-canvas="1" style="position:relative;height:min(82vh,900px);min-height:620px;border-radius:22px;overflow:hidden;border:1px solid rgba(56,189,248,.28);background:radial-gradient(ellipse at 50% 48%,#0b1224 0%,#020617 70%);touch-action:none;user-select:none">' +
            '<div style="position:absolute;top:10px;right:10px;z-index:5;display:flex;flex-direction:column;gap:7px">' +
              '<button data-act="zoom-in" style="width:42px;height:42px;border-radius:12px;border:1px solid rgba(34,211,238,.35);background:rgba(15,23,42,.92);color:#a5f3fc;font-weight:900;cursor:pointer">+</button>' +
              '<button data-act="zoom-reset" style="width:42px;height:42px;border-radius:12px;border:1px solid rgba(34,211,238,.35);background:rgba(15,23,42,.92);color:#a5f3fc;font-weight:800;font-size:10px;cursor:pointer">1:1</button>' +
              '<button data-act="zoom-out" style="width:42px;height:42px;border-radius:12px;border:1px solid rgba(34,211,238,.35);background:rgba(15,23,42,.92);color:#a5f3fc;font-weight:900;cursor:pointer">−</button>' +
            '</div>' +
            '<div style="position:absolute;inset:0;overflow:hidden;cursor:grab">' +
              '<div data-layer="1" style="transform:translate(' + state.x + 'px,' + state.y + 'px) scale(' + state.zoom + ');transform-origin:0 0">' +
                '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">' +
                  '<defs>' +
                    '<radialGradient id="nnHub" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.55"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/></radialGradient>' +
                    '<filter id="nnSoft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
                    '<filter id="nnPulse" x="-90%" y="-90%" width="280%" height="280%"><feGaussianBlur stdDeviation="7" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
                  '</defs>' +
                  [180, 320, 480, 640].map(function (rr) {
                    return '<circle cx="' + CX + '" cy="' + CY + '" r="' + rr + '" fill="none" stroke="rgba(56,189,248,0.06)" stroke-dasharray="6 14"/>'
                  }).join('') +
                  '<circle cx="' + CX + '" cy="' + CY + '" r="120" fill="url(#nnHub)"/>' +
                  // cluster rings around hubs
                  [['bot_texto', '#34d399'], ['logica', '#2dd4bf'], ['bot_lista', '#a78bfa'], ['veopago', '#4ade80'], ['facturador', '#fb923c'], ['encargado', '#ec4899'], ['deudas', '#fb7185'], ['vendedor', '#60a5fa']].map(function (h) {
                    var hn = node(h[0]); if (!hn) return ''
                    return '<circle cx="' + hn.x + '" cy="' + hn.y + '" r="155" fill="none" stroke="' + h[1] + '" stroke-opacity="0.18" stroke-dasharray="4 8"/>'
                  }).join('') +
                  linksSvg + nodesSvg +
                '</svg>' +
              '</div>' +
            '</div>' +
            '<div style="position:absolute;left:8px;right:8px;bottom:8px;display:flex;flex-wrap:wrap;gap:6px;z-index:4">' + demos + '</div>' +
          '</div>' +
          '<div style="display:grid;gap:8px;align-content:start;max-height:min(82vh,900px);overflow:auto">' +
            '<div style="background:#0f172a;border:1px solid #1e293b;border-radius:18px;padding:14px;color:#e2e8f0">' +
              '<h3 style="margin:0 0 8px;font-size:14px;font-weight:800">⚡ ' + esc(active.label) + '</h3>' +
              '<div style="font-size:10px;text-transform:uppercase;letter-spacing:.05em;color:#64748b;margin-bottom:6px">' + esc(active.role) + (active.cluster ? ' · ' + active.cluster : '') + '</div>' +
              '<p style="margin:0;font-size:12px;line-height:1.45;color:#cbd5e1">' + esc(active.desc) + '</p>' +
              '<div style="margin-top:10px;font-size:9px;font-weight:800;text-transform:uppercase;color:#64748b;margin-bottom:6px">Recorrido</div>' +
              '<div style="display:flex;flex-wrap:wrap;gap:4px">' + chips + '</div>' +
            '</div>' +
            '<div style="background:#0f172a;border:1px solid #1e293b;border-radius:18px;padding:12px">' +
              '<div style="font-size:10px;font-weight:800;text-transform:uppercase;color:#34d399;margin-bottom:6px">Última señal en vivo</div>' +
              '<pre style="margin:0;white-space:pre-wrap;word-break:break-word;font-size:11px;line-height:1.35;color:#86efac;font-family:ui-monospace,monospace">' +
                esc(eventSnippet(state.lastEvent) || '// Esperando mensaje real…') +
              '</pre>' +
            '</div>' +
            '<div style="background:#0f172a;border:1px solid #1e293b;border-radius:18px;padding:12px">' +
              '<div style="font-size:10px;font-weight:800;text-transform:uppercase;color:#94a3b8;margin-bottom:6px">Variables del cluster</div>' +
              varsList +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<style>@media(max-width:980px){#' + ROOT_ID + ' > div > div[style*="grid-template-columns:minmax(0,1fr)"]{grid-template-columns:1fr!important}}</style>'

    bind(host)
  }

  function bind(host) {
    host.onclick = function (e) {
      var t = e.target
      var el = t.closest ? (t.closest('[data-act],[data-demo],[data-filter],[data-nid]') || t.closest('g[data-nid]')) : t
      if (!el || !el.getAttribute) return
      var act = el.getAttribute('data-act')
      var demo = el.getAttribute('data-demo')
      var filter = el.getAttribute('data-filter')
      var nid = el.getAttribute('data-nid')
      if (nid) { state.activeId = nid; render(); return }
      if (filter) { state.filterCluster = filter; render(); return }
      if (demo) { startPath(demo, { status: 'Replay · ' + PATHS[demo].label }); return }
      if (act === 'toggle') { state.live = !state.live; state.status = state.live ? 'Escuchando…' : 'Live pausado'; render() }
      if (act === 'zoom-in') { state.zoom = Math.min(state.zoom + 0.07, 1.6); render() }
      if (act === 'zoom-out') { state.zoom = Math.max(state.zoom - 0.07, 0.22); render() }
      if (act === 'zoom-reset') {
        state.zoom = window.innerWidth < 768 ? 0.32 : 0.52
        state.x = window.innerWidth < 768 ? -40 : 10
        state.y = window.innerWidth < 768 ? 10 : 0
        render()
      }
    }
    var canvas = host.querySelector('[data-canvas="1"]')
    if (!canvas) return
    canvas.onmousedown = function (e) {
      if (e.button !== 0) return
      if (e.target.closest && e.target.closest('[data-act],[data-demo],[data-filter]')) return
      state.drag = true
      state.dx = e.clientX - state.x
      state.dy = e.clientY - state.y
    }
    window.onmousemove = function (e) {
      if (!state.drag) return
      state.x = e.clientX - state.dx
      state.y = e.clientY - state.dy
      var layer = host.querySelector('[data-layer="1"]')
      if (layer) layer.style.transform = 'translate(' + state.x + 'px,' + state.y + 'px) scale(' + state.zoom + ')'
    }
    window.onmouseup = function () { state.drag = false }
  }

  setInterval(advanceAnim, 650)
  setInterval(pollLastEvent, 2000)
  setInterval(pollArp, 5000)
  setTimeout(pollLastEvent, 500)
  setTimeout(pollArp, 1100)

  function sync() {
    if (isCerebro()) render()
    else clearHost()
  }
  ;['pushState', 'replaceState'].forEach(function (m) {
    var orig = history[m]
    history[m] = function () {
      var r = orig.apply(this, arguments)
      setTimeout(sync, 40)
      return r
    }
  })
  window.addEventListener('popstate', function () { setTimeout(sync, 40) })
  setTimeout(sync, 400)
  setTimeout(sync, 1400)
  setInterval(function () {
    if (isCerebro() && !document.getElementById(ROOT_ID)) render()
  }, 2000)
})()
