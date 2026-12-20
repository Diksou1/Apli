/* hotel-reserva v3: hotel → Cuartos (+ Mesas); modal de estadía en portal body (sin corte) */
(function () {
  if (window.__apliHotelReservaV3) return
  window.__apliHotelReservaV3 = true

  var PROJECT = 'cubic-9dfb1'
  var MENU_FLAG = 'data-apli-hotel-reserva'
  var ROOT_ID = 'apli-hotel-cuartos-root'
  var PORTAL_ID = 'apli-hotel-modal-portal'
  var tickTimer = null
  var alerted = {}

  function readJson(key) {
    try {
      var raw = localStorage.getItem(key)
      if (!raw || raw === 'undefined') return null
      return JSON.parse(raw)
    } catch (e) {
      return null
    }
  }

  function businessType() {
    var c = readJson('company') || {}
    var v = String(
      c.businessType ||
      c.categoria ||
      c.tipo_negocio ||
      (c.ai_business_context && c.ai_business_context.businessType) ||
      (c.ai_quest && c.ai_quest.resolved && c.ai_quest.resolved.categoryId) ||
      ''
    ).toLowerCase().trim()
    if (v.indexOf('hotel') !== -1) return 'hotel'
    return v
  }

  function companyId() {
    var c = readJson('company') || {}
    return String(c.id || c.companyId || c.firestore_company_id || c.erp_company_id || '').trim()
  }

  function locationId() {
    try {
      var loc = readJson('currentLocation') || readJson('apli_current_location') || {}
      var id = loc.id || loc.locationId || ''
      if (!id || id === 'all') return 'all'
      return String(id)
    } catch (e) {
      return 'all'
    }
  }

  function storageKey() {
    return 'cubic_cuartos_' + locationId()
  }

  function isCuartosPath() {
    return (location.pathname || '').indexOf('/reservas/cuartos') !== -1
  }

  function isHotel() {
    return businessType() === 'hotel'
  }

  function findReservaSubmenu() {
    var links = document.querySelectorAll('a[href*="/reservas/"]')
    var container = null
    for (var i = 0; i < links.length; i++) {
      var a = links[i]
      var href = a.getAttribute('href') || ''
      if (href.indexOf('/reservas/calendario') !== -1 || href.indexOf('/reservas/ventas-hoy') !== -1) {
        container = a.parentElement && a.parentElement.parentElement
        if (container) break
      }
    }
    return container
  }

  function ensureMenu() {
    if (!isHotel()) return
    var box = findReservaSubmenu()
    if (!box) return

    function has(path) {
      return !!box.querySelector('a[href="' + path + '"], a[href*="' + path + '"]')
    }

    function makeLink(path, label) {
      if (has(path)) return
      var sample = box.querySelector('a[href*="/reservas/"]')
      var a = document.createElement('a')
      a.href = path
      a.setAttribute(MENU_FLAG, '1')
      a.textContent = label
      if (sample) {
        a.className = sample.className
        a.style.cssText = sample.style.cssText
      } else {
        a.className = 'flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-slate-600 hover:bg-slate-100'
      }
      a.addEventListener('click', function (e) {
        e.preventDefault()
        if (window.history && window.history.pushState) {
          window.history.pushState({}, '', path)
          window.dispatchEvent(new PopStateEvent('popstate'))
        } else {
          location.href = path
        }
        setTimeout(syncPage, 50)
      })
      box.appendChild(a)
    }

    makeLink('/reservas/cuartos', 'Gestión de Cuartos')
    makeLink('/reservas/mesas', 'Gestión de Mesas')
  }

  function loadLocal() {
    try {
      var raw = localStorage.getItem(storageKey())
      if (!raw) return []
      var list = JSON.parse(raw)
      return Array.isArray(list) ? list : []
    } catch (e) {
      return []
    }
  }

  function saveLocal(list) {
    try {
      localStorage.setItem(storageKey(), JSON.stringify(list || []))
    } catch (e) {}
  }

  function firestoreDocPath() {
    var cid = companyId()
    if (!cid) return null
    var loc = locationId()
    var docId = loc && loc !== 'all' ? 'location_' + loc : 'default'
    return 'projects/' + PROJECT + '/databases/(default)/documents/companies/' +
      encodeURIComponent(cid) + '/estado_cuartos/' + encodeURIComponent(docId)
  }

  function toFsValue(v) {
    if (v === null || v === undefined) return { nullValue: null }
    if (typeof v === 'string') return { stringValue: v }
    if (typeof v === 'boolean') return { booleanValue: v }
    if (typeof v === 'number') {
      if (Number.isInteger(v)) return { integerValue: String(v) }
      return { doubleValue: v }
    }
    if (Array.isArray(v)) {
      return { arrayValue: { values: v.map(toFsValue) } }
    }
    if (typeof v === 'object') {
      var fields = {}
      Object.keys(v).forEach(function (k) {
        fields[k] = toFsValue(v[k])
      })
      return { mapValue: { fields: fields } }
    }
    return { stringValue: String(v) }
  }

  function fromFsValue(f) {
    if (!f) return null
    if (f.stringValue != null) return f.stringValue
    if (f.integerValue != null) return Number(f.integerValue)
    if (f.doubleValue != null) return Number(f.doubleValue)
    if (f.booleanValue != null) return !!f.booleanValue
    if (f.nullValue !== undefined) return null
    if (f.arrayValue && f.arrayValue.values) {
      return f.arrayValue.values.map(fromFsValue)
    }
    if (f.mapValue && f.mapValue.fields) {
      var out = {}
      Object.keys(f.mapValue.fields).forEach(function (k) {
        out[k] = fromFsValue(f.mapValue.fields[k])
      })
      return out
    }
    return null
  }

  function loadRemote(cb) {
    var path = firestoreDocPath()
    if (!path) return cb(loadLocal())
    fetch('https://firestore.googleapis.com/v1/' + path)
      .then(function (r) {
        if (r.status === 404) return null
        if (!r.ok) throw new Error('fs ' + r.status)
        return r.json()
      })
      .then(function (doc) {
        if (!doc || !doc.fields || !doc.fields.cuartos) {
          cb(loadLocal())
          return
        }
        var list = fromFsValue(doc.fields.cuartos)
        if (!Array.isArray(list)) list = []
        saveLocal(list)
        cb(list)
      })
      .catch(function () {
        cb(loadLocal())
      })
  }

  function saveRemote(list) {
    saveLocal(list)
    var path = firestoreDocPath()
    if (!path) return
    var body = {
      fields: {
        cuartos: toFsValue(list || []),
        updatedAt: { timestampValue: new Date().toISOString() }
      }
    }
    fetch('https://firestore.googleapis.com/v1/' + path, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).catch(function () {})
  }

  var state = {
    list: [],
    search: '',
    modal: false,
    editing: null,
    form: { numero: '', capacidad: 2, zona: 'piso1', estado: 'libre' },
    stayModal: false,
    stayTargetId: null,
    stayDays: 0,
    stayHours: 1,
    stayMinutes: 0,
    stayLabel: ''
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  function colorFor(estado) {
    if (estado === 'ocupada') return { bg: '#fff1f2', border: '#fecdd3', badge: '#e11d48', label: 'Ocupada' }
    if (estado === 'reservada') return { bg: '#fffbeb', border: '#fde68a', badge: '#d97706', label: 'Reservada' }
    if (estado === 'limpieza') return { bg: '#eff6ff', border: '#bfdbfe', badge: '#2563eb', label: 'Limpieza' }
    return { bg: '#ecfdf5', border: '#a7f3d0', badge: '#059669', label: 'Libre' }
  }

  function clearStay(c) {
    c.ocupadaAt = null
    c.stayUntil = null
    c.stayMs = 0
    c.stayLabel = ''
    c.tiempo = ''
    delete alerted[String(c.id)]
  }

  function applyStay(c, days, hours, minutes, presetLabel) {
    var d = Math.max(0, Number(days) || 0)
    var h = Math.max(0, Number(hours) || 0)
    var m = Math.max(0, Number(minutes) || 0)
    var ms = ((d * 24 + h) * 60 + m) * 60 * 1000
    if (ms < 60 * 1000) ms = 60 * 60 * 1000 // mínimo 1h
    var now = Date.now()
    c.estado = 'ocupada'
    c.ocupadaAt = now
    c.stayMs = ms
    c.stayUntil = now + ms
    c.stayLabel = presetLabel || formatDurationLabel(d, h, m || Math.round(ms / 60000) % 60)
    c.tiempo = c.stayLabel
    delete alerted[String(c.id)]
  }

  function formatDurationLabel(days, hours, minutes) {
    var parts = []
    if (days > 0) parts.push(days + (days === 1 ? ' noche' : ' noches'))
    if (hours > 0) parts.push(hours + (hours === 1 ? ' h' : ' h'))
    if (minutes > 0) parts.push(minutes + ' min')
    return parts.length ? parts.join(' ') : '1 h'
  }

  function pad2(n) {
    return (n < 10 ? '0' : '') + n
  }

  function formatClock(ms) {
    var total = Math.max(0, Math.floor(ms / 1000))
    var h = Math.floor(total / 3600)
    var m = Math.floor((total % 3600) / 60)
    var s = total % 60
    if (h > 0) return h + ':' + pad2(m) + ':' + pad2(s)
    return pad2(m) + ':' + pad2(s)
  }

  function stayInfo(c) {
    if (c.estado !== 'ocupada' || !c.stayUntil) {
      return null
    }
    var now = Date.now()
    var until = Number(c.stayUntil)
    var start = Number(c.ocupadaAt) || (until - (Number(c.stayMs) || 0))
    var left = until - now
    var elapsed = now - start
    var overdue = left <= 0
    return {
      left: left,
      elapsed: elapsed,
      overdue: overdue,
      leftText: overdue ? 'Tiempo agotado' : formatClock(left),
      elapsedText: formatClock(Math.max(0, elapsed)),
      label: c.stayLabel || ''
    }
  }

  function openStayModal(item, opts) {
    opts = opts || {}
    state.stayTargetId = item.id
    state.stayDays = opts.days != null ? opts.days : 0
    state.stayHours = opts.hours != null ? opts.hours : 1
    state.stayMinutes = opts.minutes != null ? opts.minutes : 0
    state.stayLabel = ''
    state.stayModal = true
    render()
  }

  function confirmStay() {
    var item = state.list.find(function (c) { return String(c.id) === String(state.stayTargetId) })
    if (!item) {
      state.stayModal = false
      render()
      return
    }
    applyStay(item, state.stayDays, state.stayHours, state.stayMinutes, state.stayLabel || null)
    state.stayModal = false
    state.stayTargetId = null
    saveRemote(state.list)
    render()
    ensureTick()
  }

  function filtered() {
    var q = String(state.search || '').toLowerCase().trim()
    if (!q) return state.list.slice()
    return state.list.filter(function (c) {
      return String(c.numero || '').toLowerCase().indexOf(q) !== -1 ||
        String(c.zona || '').toLowerCase().indexOf(q) !== -1
    })
  }

  function stats() {
    var t = state.list.length
    var libres = state.list.filter(function (c) { return c.estado === 'libre' }).length
    var ocupadas = state.list.filter(function (c) { return c.estado === 'ocupada' }).length
    var reservadas = state.list.filter(function (c) { return c.estado === 'reservada' }).length
    return { t: t, libres: libres, ocupadas: ocupadas, reservadas: reservadas }
  }

  function cycleEstado(c) {
    var order = ['libre', 'ocupada', 'reservada', 'limpieza']
    var i = order.indexOf(c.estado)
    var next = order[(i + 1) % order.length]
    if (next === 'ocupada') {
      openStayModal(c, { days: 0, hours: 1, minutes: 0 })
      return
    }
    c.estado = next
    if (next !== 'ocupada') clearStay(c)
    saveRemote(state.list)
    render()
  }

  function openModal(item) {
    state.editing = item || null
    state.form = item
      ? { numero: item.numero || '', capacidad: item.capacidad || 2, zona: item.zona || 'piso1', estado: item.estado || 'libre' }
      : { numero: '', capacidad: 2, zona: 'piso1', estado: 'libre' }
    state.modal = true
    render()
  }

  function saveForm() {
    var f = state.form
    if (!String(f.numero || '').trim()) {
      alert('Ingresa el número del cuarto')
      return
    }
    var becomingOcupada = false
    var targetId = null
    if (state.editing) {
      var prev = state.editing
      becomingOcupada = f.estado === 'ocupada' && prev.estado !== 'ocupada'
      targetId = prev.id
      state.list = state.list.map(function (c) {
        if (c.id !== prev.id) return c
        var next = Object.assign({}, c, {
          numero: String(f.numero).trim(),
          capacidad: Number(f.capacidad) || 2,
          zona: f.zona || 'piso1',
          estado: f.estado || 'libre'
        })
        if (next.estado !== 'ocupada') clearStay(next)
        return next
      })
    } else {
      var neu = {
        id: Date.now(),
        numero: String(f.numero).trim(),
        capacidad: Number(f.capacidad) || 2,
        zona: f.zona || 'piso1',
        estado: f.estado || 'libre',
        comensales: 0,
        tiempo: '',
        pedidos: 0,
        total: 0,
        items: []
      }
      becomingOcupada = neu.estado === 'ocupada'
      targetId = neu.id
      state.list.push(neu)
    }
    state.modal = false
    state.editing = null
    saveRemote(state.list)
    render()
    if (becomingOcupada && targetId) {
      var item = state.list.find(function (c) { return String(c.id) === String(targetId) })
      if (item) openStayModal(item, { days: 0, hours: 1, minutes: 0 })
    }
  }

  function removeItem(id) {
    if (!confirm('¿Eliminar este cuarto?')) return
    state.list = state.list.filter(function (c) { return c.id !== id })
    delete alerted[String(id)]
    saveRemote(state.list)
    render()
  }

  function hideReactMain() {
    var main = document.querySelector('main') || document.querySelector('[class*="flex-1"]')
    if (main) main.setAttribute('data-apli-cuartos-hide', '1')
    var style = document.getElementById('apli-hotel-cuartos-hide-style')
    if (!style) {
      style = document.createElement('style')
      style.id = 'apli-hotel-cuartos-hide-style'
      style.textContent = '[data-apli-cuartos-hide="1"] > *:not(#' + ROOT_ID + '){display:none!important}'
      document.head.appendChild(style)
    }
  }

  function portalEl() {
    var el = document.getElementById(PORTAL_ID)
    if (el) return el
    el = document.createElement('div')
    el.id = PORTAL_ID
    el.style.cssText = 'position:fixed;inset:0;z-index:2147483000;pointer-events:none'
    document.body.appendChild(el)
    return el
  }

  function clearPortal() {
    var el = document.getElementById(PORTAL_ID)
    if (el) el.innerHTML = ''
  }

  function showReactMain() {
    var nodes = document.querySelectorAll('[data-apli-cuartos-hide="1"]')
    for (var i = 0; i < nodes.length; i++) nodes[i].removeAttribute('data-apli-cuartos-hide')
    var root = document.getElementById(ROOT_ID)
    if (root && root.parentNode) root.parentNode.removeChild(root)
    clearPortal()
    if (tickTimer) {
      clearInterval(tickTimer)
      tickTimer = null
    }
  }

  function hostEl() {
    var existing = document.getElementById(ROOT_ID)
    if (existing) return existing
    var main = document.querySelector('main')
    var host = document.createElement('div')
    host.id = ROOT_ID
    host.style.cssText = 'min-height:100vh;background:#f8fafc;padding:1.25rem;box-sizing:border-box'
    if (main) {
      hideReactMain()
      main.appendChild(host)
    } else {
      host.style.cssText += ';position:fixed;inset:0 0 0 260px;z-index:40;overflow:auto'
      if (window.matchMedia && window.matchMedia('(max-width:1023px)').matches) {
        host.style.left = '0'
        host.style.top = '56px'
      }
      document.body.appendChild(host)
    }
    return host
  }

  function timerBlock(c) {
    var info = stayInfo(c)
    if (c.estado !== 'ocupada') return ''
    if (!info) {
      return (
        '<div style="background:#fff;border:1px dashed #fda4af;border-radius:.9rem;padding:.65rem .75rem;display:flex;justify-content:space-between;align-items:center;gap:.5rem">' +
          '<div style="font-size:12px;color:#be123c;font-weight:700">Sin temporizador de estadía</div>' +
          '<button data-act="stay" data-id="' + esc(c.id) + '" style="background:#e11d48;color:#fff;border:0;border-radius:.65rem;padding:.4rem .7rem;font-size:11px;font-weight:800;cursor:pointer">Definir tiempo</button>' +
        '</div>'
      )
    }
    var tone = info.overdue ? '#9f1239' : '#be123c'
    var bg = info.overdue ? '#ffe4e6' : '#fff'
    return (
      '<div style="background:' + bg + ';border:1px solid ' + (info.overdue ? '#fb7185' : '#fecdd3') + ';border-radius:.9rem;padding:.7rem .8rem">' +
        '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:.5rem">' +
          '<div style="font-size:11px;font-weight:800;color:#94a3b8;text-transform:uppercase;letter-spacing:.04em">Restante</div>' +
          '<button data-act="stay" data-id="' + esc(c.id) + '" title="Ajustar estadía" style="border:0;background:transparent;color:#64748b;font-size:11px;font-weight:700;cursor:pointer;text-decoration:underline">Ajustar</button>' +
        '</div>' +
        '<div data-timer-left="' + esc(c.id) + '" style="font-size:1.55rem;font-weight:900;color:' + tone + ';font-variant-numeric:tabular-nums;letter-spacing:.02em">' + esc(info.leftText) + '</div>' +
        '<div style="display:flex;justify-content:space-between;gap:.5rem;margin-top:.25rem;font-size:11px;color:#64748b">' +
          '<span>Transcurrido: <b data-timer-elapsed="' + esc(c.id) + '">' + esc(info.elapsedText) + '</b></span>' +
          (info.label ? '<span>Plan: <b>' + esc(info.label) + '</b></span>' : '') +
        '</div>' +
      '</div>'
    )
  }

  function refreshTimersOnly() {
    if (!isCuartosPath() || !isHotel()) return
    var changedAlert = false
    state.list.forEach(function (c) {
      var info = stayInfo(c)
      var leftEl = document.querySelector('[data-timer-left="' + c.id + '"]')
      var elapEl = document.querySelector('[data-timer-elapsed="' + c.id + '"]')
      if (info && leftEl) leftEl.textContent = info.leftText
      if (info && elapEl) elapEl.textContent = info.elapsedText
      if (info && info.overdue && !alerted[String(c.id)]) {
        alerted[String(c.id)] = true
        changedAlert = true
        try {
          if (window.Notification && Notification.permission === 'granted') {
            new Notification('Cuarto ' + c.numero, { body: 'Se agotó el tiempo de estadía' })
          }
        } catch (e) {}
      }
    })
    if (changedAlert) {
      // re-render once to paint overdue style
      render()
    }
  }

  function ensureTick() {
    var any = state.list.some(function (c) { return c.estado === 'ocupada' && c.stayUntil })
    if (any && !tickTimer) {
      tickTimer = setInterval(refreshTimersOnly, 1000)
    }
    if (!any && tickTimer) {
      clearInterval(tickTimer)
      tickTimer = null
    }
  }

  function render() {
    if (!isCuartosPath() || !isHotel()) {
      showReactMain()
      return
    }
    var host = hostEl()
    var s = stats()
    var items = filtered()
    var cards = items.map(function (c) {
      var col = colorFor(c.estado)
      return (
        '<div style="background:' + col.bg + ';border:1px solid ' + col.border + ';border-radius:1.25rem;padding:1rem;display:flex;flex-direction:column;gap:.75rem;box-shadow:0 1px 2px rgba(0,0,0,.04)">' +
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:.5rem">' +
            '<div>' +
              '<div style="font-size:1.35rem;font-weight:800;color:#0f172a">Cuarto ' + esc(c.numero) + '</div>' +
              '<div style="font-size:12px;color:#64748b;margin-top:2px">' + esc(c.zona || 'piso1') + ' · Cap. ' + esc(c.capacidad) + '</div>' +
            '</div>' +
            '<span style="background:' + col.badge + ';color:#fff;font-size:10px;font-weight:700;padding:4px 8px;border-radius:999px;text-transform:uppercase">' + col.label + '</span>' +
          '</div>' +
          timerBlock(c) +
          '<div style="display:flex;gap:.5rem;flex-wrap:wrap">' +
            '<button data-act="cycle" data-id="' + esc(c.id) + '" style="flex:1;min-width:110px;background:#0f172a;color:#fff;border:0;border-radius:.75rem;padding:.55rem .75rem;font-size:12px;font-weight:700;cursor:pointer">Cambiar estado</button>' +
            '<button data-act="edit" data-id="' + esc(c.id) + '" style="background:#fff;border:1px solid #cbd5e1;border-radius:.75rem;padding:.55rem .75rem;font-size:12px;font-weight:700;cursor:pointer">Editar</button>' +
            '<button data-act="del" data-id="' + esc(c.id) + '" style="background:#fff;border:1px solid #fecaca;color:#e11d48;border-radius:.75rem;padding:.55rem .75rem;font-size:12px;font-weight:700;cursor:pointer">Eliminar</button>' +
          '</div>' +
        '</div>'
      )
    }).join('')

    var modal = ''
    if (state.modal) {
      modal =
        '<div data-apli-modal-backdrop="1" style="position:fixed;inset:0;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:1rem;pointer-events:auto;overflow:auto">' +
          '<div style="background:#fff;border-radius:1.5rem;width:100%;max-width:420px;max-height:min(92vh,720px);overflow:auto;box-shadow:0 20px 50px rgba(0,0,0,.25);margin:auto">' +
            '<div style="padding:1.1rem 1.25rem;border-bottom:1px solid #f1f5f9;display:flex;justify-content:space-between;align-items:center;position:sticky;top:0;background:#fff;z-index:1">' +
              '<h2 style="margin:0;font-size:1.1rem;font-weight:800">' + (state.editing ? 'Editar Cuarto' : 'Nuevo Cuarto') + '</h2>' +
              '<button data-act="close" style="border:0;background:#f1f5f9;border-radius:.75rem;padding:.4rem .7rem;cursor:pointer">✕</button>' +
            '</div>' +
            '<div style="padding:1.25rem;display:grid;gap:1rem">' +
              '<label style="display:grid;gap:.35rem;font-size:11px;font-weight:800;color:#94a3b8;text-transform:uppercase">Número' +
                '<input id="apli-cuarto-num" value="' + esc(state.form.numero) + '" style="padding:.75rem 1rem;border:1px solid #e2e8f0;border-radius:1rem;font-weight:700;font-size:1rem" placeholder="Ej: 101" />' +
              '</label>' +
              '<div style="display:grid;grid-template-columns:1fr 1fr;gap:.75rem">' +
                '<label style="display:grid;gap:.35rem;font-size:11px;font-weight:800;color:#94a3b8;text-transform:uppercase">Capacidad' +
                  '<input id="apli-cuarto-cap" type="number" min="1" value="' + esc(state.form.capacidad) + '" style="padding:.75rem 1rem;border:1px solid #e2e8f0;border-radius:1rem;font-weight:700" />' +
                '</label>' +
                '<label style="display:grid;gap:.35rem;font-size:11px;font-weight:800;color:#94a3b8;text-transform:uppercase">Zona' +
                  '<select id="apli-cuarto-zona" style="padding:.75rem 1rem;border:1px solid #e2e8f0;border-radius:1rem;font-weight:700">' +
                    ['piso1','piso2','piso3','suite'].map(function (z) {
                      return '<option value="' + z + '"' + (state.form.zona === z ? ' selected' : '') + '>' + z + '</option>'
                    }).join('') +
                  '</select>' +
                '</label>' +
              '</div>' +
              '<label style="display:grid;gap:.35rem;font-size:11px;font-weight:800;color:#94a3b8;text-transform:uppercase">Estado' +
                '<select id="apli-cuarto-estado" style="padding:.75rem 1rem;border:1px solid #e2e8f0;border-radius:1rem;font-weight:700">' +
                  ['libre','ocupada','reservada','limpieza'].map(function (z) {
                    return '<option value="' + z + '"' + (state.form.estado === z ? ' selected' : '') + '>' + z + '</option>'
                  }).join('') +
                '</select>' +
              '</label>' +
              '<button data-act="save" style="background:#4f46e5;color:#fff;border:0;border-radius:1rem;padding:.85rem 1rem;font-weight:800;cursor:pointer">Guardar</button>' +
            '</div>' +
          '</div>' +
        '</div>'
    }

    var stayModal = ''
    if (state.stayModal) {
      var presets = [
        { label: '1 h', d: 0, h: 1, m: 0 },
        { label: '3 h', d: 0, h: 3, m: 0 },
        { label: '6 h', d: 0, h: 6, m: 0 },
        { label: '12 h', d: 0, h: 12, m: 0 },
        { label: '1 noche', d: 1, h: 0, m: 0 },
        { label: '2 noches', d: 2, h: 0, m: 0 },
        { label: '3 noches', d: 3, h: 0, m: 0 },
        { label: '7 noches', d: 7, h: 0, m: 0 }
      ]
      stayModal =
        '<div data-apli-modal-backdrop="1" style="position:fixed;inset:0;background:rgba(15,23,42,.55);display:flex;align-items:flex-start;justify-content:center;padding:1rem;padding-top:max(1rem,4vh);pointer-events:auto;overflow:auto;-webkit-overflow-scrolling:touch">' +
          '<div style="background:#fff;border-radius:1.5rem;width:100%;max-width:460px;max-height:min(92vh,760px);overflow:auto;box-shadow:0 20px 50px rgba(0,0,0,.25);margin:0 auto 2rem;flex-shrink:0">' +
            '<div style="padding:1.1rem 1.25rem;border-bottom:1px solid #f1f5f9;display:flex;justify-content:space-between;align-items:flex-start;gap:.75rem;position:sticky;top:0;background:#fff;z-index:1">' +
              '<div style="min-width:0">' +
                '<h2 style="margin:0;font-size:1.1rem;font-weight:800">Tiempo de estadía</h2>' +
                '<p style="margin:.25rem 0 0;font-size:12px;color:#64748b;line-height:1.35">Define cuánto se quedará el huésped. Se activará el temporizador.</p>' +
              '</div>' +
              '<button data-act="stay-close" style="border:0;background:#f1f5f9;border-radius:.75rem;padding:.4rem .7rem;cursor:pointer;flex-shrink:0">✕</button>' +
            '</div>' +
            '<div style="padding:1.25rem;display:grid;gap:1rem">' +
              '<div style="display:flex;flex-wrap:wrap;gap:.5rem">' +
                presets.map(function (p) {
                  return '<button data-act="stay-preset" data-d="' + p.d + '" data-h="' + p.h + '" data-m="' + p.m + '" data-label="' + esc(p.label) + '" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:.75rem;padding:.45rem .7rem;font-size:12px;font-weight:800;cursor:pointer">' + esc(p.label) + '</button>'
                }).join('') +
              '</div>' +
              '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.65rem">' +
                '<label style="display:grid;gap:.3rem;font-size:11px;font-weight:800;color:#94a3b8;text-transform:uppercase;min-width:0">Noches' +
                  '<input id="apli-stay-d" type="number" min="0" value="' + esc(state.stayDays) + '" style="width:100%;box-sizing:border-box;padding:.7rem .6rem;border:1px solid #e2e8f0;border-radius:.9rem;font-weight:800" />' +
                '</label>' +
                '<label style="display:grid;gap:.3rem;font-size:11px;font-weight:800;color:#94a3b8;text-transform:uppercase;min-width:0">Horas' +
                  '<input id="apli-stay-h" type="number" min="0" value="' + esc(state.stayHours) + '" style="width:100%;box-sizing:border-box;padding:.7rem .6rem;border:1px solid #e2e8f0;border-radius:.9rem;font-weight:800" />' +
                '</label>' +
                '<label style="display:grid;gap:.3rem;font-size:11px;font-weight:800;color:#94a3b8;text-transform:uppercase;min-width:0">Minutos' +
                  '<input id="apli-stay-m" type="number" min="0" value="' + esc(state.stayMinutes) + '" style="width:100%;box-sizing:border-box;padding:.7rem .6rem;border:1px solid #e2e8f0;border-radius:.9rem;font-weight:800" />' +
                '</label>' +
              '</div>' +
              '<button data-act="stay-save" style="background:#e11d48;color:#fff;border:0;border-radius:1rem;padding:.9rem 1rem;font-weight:800;cursor:pointer;width:100%">Activar temporizador</button>' +
            '</div>' +
          '</div>' +
        '</div>'
    }

    host.innerHTML =
      '<div style="max-width:72rem;margin:0 auto">' +
        '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:1rem;align-items:center;margin-bottom:1.5rem">' +
          '<h1 style="margin:0;font-size:1.75rem;font-weight:800;color:#1e293b">Gestión de Cuartos</h1>' +
          '<div style="display:flex;gap:.75rem;align-items:center;flex-wrap:wrap">' +
            '<input id="apli-cuartos-search" value="' + esc(state.search) + '" placeholder="Buscar cuarto..." style="padding:.65rem 1rem;border:1px solid #e2e8f0;border-radius:.9rem;min-width:200px;background:#fff" />' +
            '<button data-act="new" style="background:#4f46e5;color:#fff;border:0;border-radius:.9rem;width:42px;height:42px;font-size:22px;font-weight:700;cursor:pointer;box-shadow:0 8px 16px rgba(79,70,229,.25)">+</button>' +
          '</div>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.75rem;margin-bottom:1.25rem">' +
          [['Total', s.t], ['Libres', s.libres], ['Ocupadas', s.ocupadas], ['Reservadas', s.reservadas]].map(function (row) {
            return '<div style="background:#fff;border:1px solid #e2e8f0;border-radius:1rem;padding:.85rem;text-align:center">' +
              '<div style="font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:#64748b;font-weight:700">' + row[0] + '</div>' +
              '<div style="font-size:1.4rem;font-weight:800;color:#0f172a">' + row[1] + '</div>' +
            '</div>'
          }).join('') +
        '</div>' +
        (items.length
          ? '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:1rem">' + cards + '</div>'
          : '<div style="background:#fff;border:1px dashed #cbd5e1;border-radius:1.25rem;padding:2.5rem;text-align:center;color:#64748b">Aún no hay cuartos. Pulsa + para registrar el primero.</div>') +
      '</div>'

    var portal = portalEl()
    portal.innerHTML = modal + stayModal
    portal.style.pointerEvents = (state.modal || state.stayModal) ? 'auto' : 'none'

    function onUiClick(e) {
      var t = e.target
      if (!t || !t.getAttribute) return
      var act = t.getAttribute('data-act')
      if (!act && t.closest) {
        var btn = t.closest('[data-act]')
        if (btn) {
          act = btn.getAttribute('data-act')
          t = btn
        }
      }
      if (!act) return
      e.preventDefault()
      e.stopPropagation()
      var id = t.getAttribute('data-id')
      var item = state.list.find(function (c) { return String(c.id) === String(id) })
      if (act === 'new') openModal(null)
      else if (act === 'edit' && item) openModal(item)
      else if (act === 'del' && item) removeItem(item.id)
      else if (act === 'cycle' && item) cycleEstado(item)
      else if (act === 'stay' && item) openStayModal(item, { days: 0, hours: 1, minutes: 0 })
      else if (act === 'close') { state.modal = false; render() }
      else if (act === 'stay-close') {
        state.stayModal = false
        state.stayTargetId = null
        render()
      } else if (act === 'stay-preset') {
        state.stayDays = Number(t.getAttribute('data-d')) || 0
        state.stayHours = Number(t.getAttribute('data-h')) || 0
        state.stayMinutes = Number(t.getAttribute('data-m')) || 0
        state.stayLabel = t.getAttribute('data-label') || ''
        var dEl = document.getElementById('apli-stay-d')
        var hEl = document.getElementById('apli-stay-h')
        var mEl = document.getElementById('apli-stay-m')
        if (dEl) dEl.value = String(state.stayDays)
        if (hEl) hEl.value = String(state.stayHours)
        if (mEl) mEl.value = String(state.stayMinutes)
      } else if (act === 'stay-save') {
        var dI = document.getElementById('apli-stay-d')
        var hI = document.getElementById('apli-stay-h')
        var mI = document.getElementById('apli-stay-m')
        state.stayDays = dI ? Number(dI.value) || 0 : 0
        state.stayHours = hI ? Number(hI.value) || 0 : 0
        state.stayMinutes = mI ? Number(mI.value) || 0 : 0
        confirmStay()
      } else if (act === 'save') {
        var num = document.getElementById('apli-cuarto-num')
        var cap = document.getElementById('apli-cuarto-cap')
        var zona = document.getElementById('apli-cuarto-zona')
        var est = document.getElementById('apli-cuarto-estado')
        state.form = {
          numero: num ? num.value : '',
          capacidad: cap ? Number(cap.value) : 2,
          zona: zona ? zona.value : 'piso1',
          estado: est ? est.value : 'libre'
        }
        saveForm()
      }
    }

    host.onclick = onUiClick
    portal.onclick = onUiClick

    var search = document.getElementById('apli-cuartos-search')
    if (search) {
      search.oninput = function () {
        state.search = search.value || ''
        render()
      }
    }

    ensureTick()
  }

  function syncPage() {
    ensureMenu()
    if (isCuartosPath() && isHotel()) {
      loadRemote(function (list) {
        state.list = list || []
        render()
      })
    } else {
      showReactMain()
    }
  }

  ;['pushState', 'replaceState'].forEach(function (m) {
    var orig = history[m]
    history[m] = function () {
      var r = orig.apply(this, arguments)
      setTimeout(syncPage, 30)
      return r
    }
  })
  window.addEventListener('popstate', function () { setTimeout(syncPage, 30) })

  var mo = new MutationObserver(function () {
    ensureMenu()
  })
  mo.observe(document.documentElement, { childList: true, subtree: true })

  setInterval(ensureMenu, 1500)
  setTimeout(syncPage, 400)
  setTimeout(syncPage, 1200)
})()
