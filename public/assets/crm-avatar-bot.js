/* crm-avatar-bot v7: replica la ficha en empresa + tienda para WhatsApp */
(function () {
  if (window.__apliCrmAvatarBotV7) return
  window.__apliCrmAvatarBotV7 = true

  var PROJECT = 'cubic-9dfb1'
  var API_KEY = 'AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA'
  var RENDER = 'https://cerebro-brain.onrender.com'
  var ROOT_ID = 'apli-avatar-bot-root'
  var ROLES = ['Anfitrión/a', 'Asesor/a de ventas', 'Atención al cliente', 'Mesero/a', 'Host de reservas', 'Community']
  var TONES = [
    { id: 'cercano', label: 'Cercano' },
    { id: 'formal', label: 'Formal' },
    { id: 'calido', label: 'Cálido' },
    { id: 'directo', label: 'Directo' },
    { id: 'elegante', label: 'Elegante' },
    { id: 'entusiasta', label: 'Entusiasta' },
    { id: 'serio', label: 'Serio' },
  ]
  var LENGTHS = [
    { id: 'breve', label: 'Breve' },
    { id: 'equilibrado', label: 'Equilibrado' },
    { id: 'detallado', label: 'Detallado' },
  ]

  function onPage() {
    return /\/crm\/avatar-bot\/?$/i.test(location.pathname || '')
  }

  function companyObj() {
    try {
      return JSON.parse(localStorage.getItem('company') || 'null') || {}
    } catch (e) {
      return {}
    }
  }

  function companyId() {
    var c = companyObj()
    return String(c.firestore_company_id || c.erp_company_id || c.iconos_company_id || c.id || c.companyId || '')
  }

  function allCompanyIds() {
    var c = companyObj()
    var raw = [companyId(), c.firestore_company_id, c.erp_company_id, c.iconos_company_id, c.id, c.companyId]
    var out = []
    for (var i = 0; i < raw.length; i++) {
      var id = raw[i] != null ? String(raw[i]).trim() : ''
      if (id && id !== 'undefined' && out.indexOf(id) === -1) out.push(id)
    }
    return out
  }

  function companyName() {
    var c = companyObj()
    return String(c.nombre || c.name || c.razonSocial || 'Empresa')
  }

  function currentLocation() {
    try {
      return JSON.parse(localStorage.getItem('current_location') || 'null') || {}
    } catch (e) {
      return {}
    }
  }

  function isCompanyView(loc) {
    var l = loc || currentLocation()
    var id = String(l.id || '')
    var type = String(l.type || '').toLowerCase()
    return !id || id === 'all' || type === 'all' || type === 'company'
  }

  function locKey() {
    var l = currentLocation()
    return String(l.id || 'all') + '|' + String(l.type || '') + '|' + String(l.name || '')
  }

  function activeScope() {
    var loc = currentLocation()
    var cid = companyId()
    if (isCompanyView(loc)) {
      return {
        scopeId: cid,
        scopeType: 'company',
        label: companyName(),
        hint: 'Vista empresa. Esta identidad es la del bot general.',
      }
    }
    return {
      scopeId: String(loc.id),
      scopeType: 'store',
      label: String(loc.name || loc.nombre || 'Tienda'),
      hint: 'Vista tienda. Esta identidad queda atada solo a este local.',
    }
  }

  function emptyForm() {
    return {
      name: '',
      role: 'Anfitrión/a',
      treatment: 'usted',
      tones: ['cercano', 'calido'],
      length: 'equilibrado',
      speakingStyle: '',
      avoid: '',
    }
  }

  function unwrapVal(v) {
    if (v == null) return null
    if (typeof v !== 'object') return v
    if (v.stringValue != null) return v.stringValue
    if (v.doubleValue != null) return v.doubleValue
    if (v.integerValue != null) return Number(v.integerValue)
    if (v.booleanValue != null) return v.booleanValue
    if (v.mapValue && v.mapValue.fields) return unwrap(v.mapValue.fields)
    if (v.arrayValue && v.arrayValue.values) return v.arrayValue.values.map(unwrapVal)
    return null
  }

  function unwrap(fields) {
    var out = {}
    if (!fields) return out
    Object.keys(fields).forEach(function (k) {
      var v = unwrapVal(fields[k])
      if (v != null) out[k] = v
    })
    return out
  }

  function parseForm(f) {
    var base = emptyForm()
    if (!f) return base
    var tones = f.tones
    if (typeof tones === 'string') tones = tones.split(',').map(function (x) { return x.trim() }).filter(Boolean)
    if (!Array.isArray(tones) || !tones.length) tones = base.tones
    return {
      name: String(f.name || ''),
      role: String(f.role || base.role),
      treatment: f.treatment === 'tu' ? 'tu' : 'usted',
      tones: tones,
      length: f.length === 'breve' || f.length === 'detallado' ? f.length : 'equilibrado',
      speakingStyle: String(f.speakingStyle || f.personality || ''),
      avoid: String(f.avoid || ''),
    }
  }

  function compilePersonality(form, scope) {
    var name = String(form.name || '').trim() || 'el asistente'
    var role = String(form.role || '').trim() || 'atención al cliente'
    var tones = (form.tones || []).join(', ') || 'profesional'
    var lengthLabel = form.length === 'breve' ? 'respuestas cortas' : form.length === 'detallado' ? 'respuestas completas' : 'respuestas claras y equilibradas'
    var treat = form.treatment === 'tu' ? 'tutea al cliente' : 'habla de usted'
    var lines = [
      'Eres ' + name + ', ' + role + ' de ' + (scope.label || 'la empresa') + '.',
      'Tratamiento: ' + treat + '. Tono: ' + tones + '. Extensión: ' + lengthLabel + '.',
    ]
    if (String(form.speakingStyle || '').trim()) lines.push('Estilo de habla: ' + String(form.speakingStyle).trim())
    if (String(form.avoid || '').trim()) lines.push('Nunca hagas esto: ' + String(form.avoid).trim())
    lines.push('Si preguntan tu nombre o quién eres, responde que te llamas ' + name + '.')
    return lines.join('\n')
  }

  function previewText(form, scope) {
    var name = String(form.name || '').trim() || '—'
    var role = String(form.role || '').trim() || 'atención'
    var treat = form.treatment === 'tu' ? 'Hola' : 'Buenas tardes'
    return (
      treat +
      ', soy ' +
      name +
      ', ' +
      role.toLowerCase() +
      ' de ' +
      (scope.label || 'aquí') +
      '. ¿En qué le puedo ayudar?'
    )
  }

  function fsUrl(path) {
    return (
      'https://firestore.googleapis.com/v1/projects/' +
      PROJECT +
      '/databases/(default)/documents/' +
      path +
      '?key=' +
      API_KEY
    )
  }

  function authHeaders() {
    var h = { 'Content-Type': 'application/json' }
    try {
      var t = localStorage.getItem('token')
      if (t) h.Authorization = 'Bearer ' + t
    } catch (e) {}
    return h
  }

  function pickText() {
    for (var i = 0; i < arguments.length; i++) {
      var s = String(arguments[i] == null ? '' : arguments[i]).trim()
      if (s && s !== 'total' && !/^tienda principal creada al registrar/i.test(s)) return s
    }
    return ''
  }

  function hourBlockLine(h) {
    if (!h) return ''
    if (typeof h === 'string') return h.trim()
    if (h.enabled === false) return ''
    var label = h.label || h.days || h.dias || ''
    var open = h.open || h.inicio || h.start || h.from
    var close = h.close || h.fin || h.end || h.to
    if (open && close) return (label ? label + ': ' : '') + open + ' - ' + close
    if (h.label) return String(h.label).trim()
    return ''
  }

  function hoursBlob(v) {
    if (!v) return ''
    if (typeof v === 'string') return v.trim()
    if (Array.isArray(v)) return v.map(hourBlockLine).filter(Boolean).join('\n')
    if (typeof v !== 'object') return String(v).trim()
    if (v.texto) {
      var txt = String(v.texto).trim()
      if (txt) return txt
    }
    var rows = v.rows || v.blocks || v.horarios || v.hours
    if (Array.isArray(rows)) {
      var fromRows = hoursBlob(rows)
      if (fromRows) return fromRows
    }
    if (v.label) return String(v.label).trim()
    var start = v.start || v.inicio || v.from || v.open
    var end = v.end || v.fin || v.to || v.close
    if (start && end) return start + '-' + end
    return ''
  }

  function readFicha() {
    try {
      return JSON.parse(localStorage.getItem('apli_negocio_ficha') || sessionStorage.getItem('apli_quest_extra') || 'null') || {}
    } catch (e) {
      return {}
    }
  }

  async function fetchFsDoc(path) {
    try {
      var res = await fetch(fsUrl(path))
      if (!res.ok) return null
      var data = await res.json()
      return unwrap(data.fields || {})
    } catch (e) {
      return null
    }
  }

  async function negocioDesdeApli(scope) {
    var c = companyObj()
    var loc = currentLocation()
    var bx = c.ai_business_context || {}
    var quest = (c.ai_quest && c.ai_quest.answers) || {}
    var resolved = (c.ai_quest && c.ai_quest.resolved) || {}
    var store = {}
    if (scope.scopeType === 'store' && scope.scopeId) {
      store = (await fetchFsDoc('tiendas/' + encodeURIComponent(scope.scopeId))) || {}
      if (!store.nombre && !store.direccion) {
        store = (await fetchFsDoc('almacenes/' + encodeURIComponent(scope.scopeId))) || store
      }
      if (store.pix_profile && typeof store.pix_profile === 'object') {
        var pp = store.pix_profile
        store = {
          nombre: store.nombre || pp.nombre,
          direccion: store.direccion || pp.direccion,
          horario_atencion: store.horario_atencion || pp.horario_atencion,
          informacion_tienda: store.informacion_tienda || pp.informacion_tienda,
          tipo_negocio: store.tipo_negocio || pp.tipo_negocio,
          telefono: store.telefono || pp.telefono,
          categoria: store.categoria || pp.categoria,
        }
      }
    }
    var ficha = readFicha()
    var q2 = quest.q2_vende || quest.q2_productos || quest.q2_servicios || quest.q2_comida || {}
    var carta = ''
    var cids = [companyId(), c.iconos_company_id, c.erp_company_id, c.firestore_company_id, c.id].filter(Boolean)
    try {
      var prodRes = null
      var prodData = { documents: [] }
      for (var pi = 0; pi < cids.length; pi++) {
        prodRes = await fetch(fsUrl('companies/' + encodeURIComponent(String(cids[pi])) + '/products') + '&pageSize=20')
        if (prodRes.ok) {
          prodData = await prodRes.json()
          if (prodData.documents && prodData.documents.length) break
        }
      }
      if (prodRes && prodRes.ok) {
        var platos = (prodData.documents || [])
          .map(function (d) {
            var f = unwrap((d && d.fields) || {})
            return String(f.nombre || f.name || '').trim()
          })
          .filter(Boolean)
        var cats = []
        ;(prodData.documents || []).forEach(function (d) {
          var f = unwrap((d && d.fields) || {})
          var cat = String(f.categoria || f.category || '').trim()
          if (cat && cats.indexOf(cat) === -1) cats.push(cat)
        })
        if (platos.length) carta = (cats.length ? cats.join(', ') + ': ' : '') + platos.slice(0, 8).join(', ')
      }
    } catch (e) {}
    var rubro = pickText(
      bx.businessTypeLabel,
      bx.dedicacion,
      resolved.label,
      store.tipo_negocio,
      store.categoria,
      loc.tipo_negocio,
      loc.categoria,
      c.businessType,
      c.categoria
    )
    return {
      nombre: pickText(store.nombre, scope.label, loc.name, loc.nombre, companyName()),
      rubro: rubro,
      queVende: pickText(bx.what_they_sell, q2.label || q2.text || q2, carta, store.informacion_tienda, loc.informacion_tienda),
      atencion: pickText(
        bx.salesChannelLabel,
        bx.salesChannel,
        ficha.canalLabel,
        ficha.canal,
        loc.tipo === 'store' || scope.scopeType === 'store' ? 'en local' : '',
        store.informacion_tienda
      ),
      horarios: pickText(
        hoursBlob(store.horario_atencion || store.horarios),
        hoursBlob(loc.horario_atencion || loc.horarios),
        hoursBlob(bx.businessHours),
        hoursBlob(quest.hours || quest.q4_horarios),
        hoursBlob(ficha.hours),
        ficha.hoursLabel,
        hoursBlob(c.horario_atencion),
        hoursBlob(c.horarios)
      ),
      direccion: pickText(store.direccion, loc.direccion, c.direccion, c.address),
    }
  }

  async function renderBody(scope, form) {
    var cid = companyId()
    return {
      negocioId: scope.scopeId,
      companyId: cid,
      scopeId: scope.scopeId,
      scopeType: scope.scopeType,
      tiendaId: scope.scopeType === 'store' ? scope.scopeId : '',
      erpCompanyId: cid,
      guardar: true,
      negocio: await negocioDesdeApli(scope),
      avatar: {
        nombre: form.name,
        rol: form.role,
        tratamiento: form.treatment,
        tonos: form.tones,
        extension: form.length,
        comoHabla: form.speakingStyle,
        limites: form.avoid,
      },
    }
  }

  function formFromRender(data) {
    var avatar = (data && data.avatar) || data || {}
    if (!avatar.nombre && !avatar.name) return null
    return parseForm({
      name: avatar.nombre || avatar.name,
      role: avatar.rol || avatar.role,
      treatment: avatar.tratamiento || avatar.treatment,
      tones: avatar.tonos || avatar.tones,
      length: avatar.extension || avatar.length,
      speakingStyle: avatar.comoHabla || avatar.speakingStyle,
      avoid: avatar.limites || avatar.avoid,
    })
  }

  async function loadAvatar(scopeId) {
    try {
      var res = await fetch(RENDER + '/logica/razon?negocioId=' + encodeURIComponent(scopeId))
      if (res.ok) {
        var fromRender = formFromRender(await res.json())
        if (fromRender && fromRender.name) return fromRender
      }
    } catch (e) {}
    try {
      var fsRes = await fetch(fsUrl('bot_avatars/' + encodeURIComponent(scopeId)))
      if (!fsRes.ok) return emptyForm()
      var data = await fsRes.json()
      return parseForm(unwrap(data.fields || {}))
    } catch (e) {
      return emptyForm()
    }
  }

  async function postLogica(body) {
    var payload = JSON.stringify(body)
    var urls = [RENDER + '/logica', RENDER + '/logica/razon']
    var last = 'render'
    var accepted = null
    for (var i = 0; i < urls.length; i++) {
      try {
        var res = await fetch(urls[i], {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
        })
        if (res.ok) {
          accepted = await res.json()
          if (accepted && accepted.guardado) return accepted
          if (accepted && accepted.avatar && accepted.avatar.nombre) return accepted
        } else {
          last = 'HTTP ' + res.status
        }
      } catch (e) {
        last = (e && e.message) || 'red'
      }
    }
    throw new Error(last)
  }

  async function saveToRender(scope, form) {
    var body = await renderBody(scope, form)
    var accepted = await postLogica(body)
    var extras = allCompanyIds()
    for (var i = 0; i < extras.length; i++) {
      if (extras[i] === body.negocioId) continue
      var copy = JSON.parse(JSON.stringify(body))
      copy.negocioId = extras[i]
      copy.companyId = extras[i]
      copy.scopeId = extras[i]
      copy.scopeType = 'company'
      copy.tiendaId = ''
      try {
        await postLogica(copy)
      } catch (e) {}
    }
    return accepted
  }

  async function saveAvatar(scope, form) {
    await saveToRender(scope, form)
    var cid = companyId()
    var personality = compilePersonality(form, scope)
    var payload = {
      fields: {
        name: { stringValue: form.name },
        role: { stringValue: form.role || '' },
        treatment: { stringValue: form.treatment || 'usted' },
        tones: { stringValue: (form.tones || []).join(',') },
        length: { stringValue: form.length || 'equilibrado' },
        speakingStyle: { stringValue: form.speakingStyle || '' },
        avoid: { stringValue: form.avoid || '' },
        personality: { stringValue: personality },
        scopeType: { stringValue: scope.scopeType },
        scopeId: { stringValue: scope.scopeId },
        scopeLabel: { stringValue: scope.label || '' },
        erpCompanyId: { stringValue: cid },
        updatedAt: { stringValue: new Date().toISOString() },
      },
    }
    var urls = [fsUrl('bot_avatars/' + encodeURIComponent(scope.scopeId))]
    if (cid) {
      urls.push(
        fsUrl('companies/' + encodeURIComponent(cid) + '/bot_avatars/' + encodeURIComponent(scope.scopeId))
      )
    }
    for (var i = 0; i < urls.length; i++) {
      try {
        await fetch(urls[i], { method: 'PATCH', headers: authHeaders(), body: JSON.stringify(payload) })
      } catch (e) {}
    }
  }

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  function initials(name) {
    var p = String(name || '').trim().split(/\s+/).filter(Boolean)
    if (!p.length) return 'A'
    if (p.length === 1) return p[0].slice(0, 2).toUpperCase()
    return (p[0][0] + p[1][0]).toUpperCase()
  }

  function host() {
    return document.getElementById(ROOT_ID)
  }

  function ensureRoot() {
    var el = host()
    if (el) return el
    var main = document.querySelector('main')
    if (!main) return null
    el = document.createElement('div')
    el.id = ROOT_ID
    el.className = 'min-h-[70vh]'
    main.innerHTML = ''
    main.appendChild(el)
    return el
  }

  var state = { scopes: [], forms: {}, saving: '', saved: '', error: '', loading: true }

  function fieldBox() {
    return 'display:block;width:100%;margin-top:6px;border:1px solid #e2e8f0;border-radius:12px;padding:11px 13px;font-size:14px;box-sizing:border-box;background:#fff;color:#0f172a;outline:none'
  }
  function labelCss() {
    return 'display:block;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#64748b'
  }
  function chip(on) {
    return (
      'border:1px solid ' +
      (on ? '#7c3aed' : '#e2e8f0') +
      ';background:' +
      (on ? '#f5f3ff' : '#fff') +
      ';color:' +
      (on ? '#5b21b6' : '#475569') +
      ';border-radius:999px;padding:7px 12px;font-size:12px;font-weight:700;cursor:pointer'
    )
  }

  function render() {
    var el = ensureRoot()
    if (!el) return
    if (state.loading) {
      el.innerHTML =
        '<div style="display:flex;justify-content:center;padding:80px 0"><div style="width:32px;height:32px;border:4px solid #7c3aed;border-top-color:transparent;border-radius:50%;animation:apli-spin .8s linear infinite"></div></div>'
      return
    }
    var scope = state.scopes[0]
    if (!scope) {
      el.innerHTML = ''
      return
    }
    var form = state.forms[scope.scopeId] || emptyForm()
    var html =
      '<div style="max-width:760px;margin:0 auto;padding:20px 16px 48px;font-family:Inter,system-ui,sans-serif;color:#0f172a">' +
      '<div style="display:flex;gap:14px;align-items:center;margin-bottom:22px">' +
      '<div style="width:52px;height:52px;border-radius:18px;background:linear-gradient(135deg,#7c3aed,#4f46e5);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:18px;letter-spacing:.04em">' +
      esc(initials(form.name)) +
      '</div>' +
      '<div><div style="font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#7c3aed">Identidad del canal</div>' +
      '<h1 style="margin:2px 0 0;font-size:1.55rem;letter-spacing:-.02em">Avatar / bot</h1>' +
      '<p style="margin:4px 0 0;color:#64748b;font-size:13px">' +
      esc(scope.hint) +
      '</p></div></div>'

    if (state.error) {
      html +=
        '<div style="margin-bottom:14px;padding:12px 14px;border-radius:12px;background:#fff1f2;color:#9f1239;font-size:13px">' +
        esc(state.error) +
        '</div>'
    }

    html +=
      '<div style="background:#fff;border:1px solid #e2e8f0;border-radius:22px;box-shadow:0 10px 30px rgba(15,23,42,.04);overflow:hidden">' +
      '<div style="padding:18px 22px;border-bottom:1px solid #f1f5f9;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center;background:#fafafa">' +
      '<div><div style="font-weight:800">' +
      esc(scope.label) +
      '</div><div style="font-size:12px;color:#64748b;margin-top:2px">' +
      (scope.scopeType === 'company' ? 'Empresa' : 'Tienda') +
      ' · ID ' +
      esc(scope.scopeId) +
      '</div></div>' +
      '<button type="button" data-copy="' +
      esc(scope.scopeId) +
      '" style="border:1px solid #e2e8f0;background:#fff;border-radius:10px;padding:7px 11px;font-size:11px;font-weight:700;color:#64748b;cursor:pointer">Copiar ID</button></div>' +
      '<style>@media(max-width:640px){.apli-av-grid{grid-template-columns:1fr!important}}</style>' +
      '<div style="padding:22px;display:grid;gap:18px">' +
      '<div class="apli-av-grid" style="display:grid;grid-template-columns:1.2fr .8fr;gap:14px">' +
      '<label style="' +
      labelCss() +
      '">Nombre' +
      '<input data-field="name" data-scope="' +
      esc(scope.scopeId) +
      '" value="' +
      esc(form.name) +
      '" placeholder="Ana, Raúl, Lucía…" style="' +
      fieldBox() +
      '"></label>' +
      '<label style="' +
      labelCss() +
      '">Rol' +
      '<select data-field="role" data-scope="' +
      esc(scope.scopeId) +
      '" style="' +
      fieldBox() +
      '">'

    ROLES.forEach(function (r) {
      html +=
        '<option value="' +
        esc(r) +
        '"' +
        (form.role === r ? ' selected' : '') +
        '>' +
        esc(r) +
        '</option>'
    })
    html += '</select></label></div>'

    html +=
      '<div><div style="' +
      labelCss() +
      ';margin-bottom:8px">Tratamiento</div><div style="display:flex;gap:8px">' +
      '<button type="button" data-treatment="usted" style="' +
      chip(form.treatment !== 'tu') +
      '">De usted</button>' +
      '<button type="button" data-treatment="tu" style="' +
      chip(form.treatment === 'tu') +
      '">De tú</button></div></div>'

    html += '<div><div style="' + labelCss() + ';margin-bottom:8px">Tono</div><div style="display:flex;flex-wrap:wrap;gap:8px">'
    TONES.forEach(function (t) {
      var on = (form.tones || []).indexOf(t.id) !== -1
      html +=
        '<button type="button" data-tone="' +
        t.id +
        '" style="' +
        chip(on) +
        '">' +
        t.label +
        '</button>'
    })
    html += '</div></div>'

    html += '<div><div style="' + labelCss() + ';margin-bottom:8px">Extensión de las respuestas</div><div style="display:flex;flex-wrap:wrap;gap:8px">'
    LENGTHS.forEach(function (t) {
      html +=
        '<button type="button" data-length="' +
        t.id +
        '" style="' +
        chip(form.length === t.id) +
        '">' +
        t.label +
        '</button>'
    })
    html += '</div></div>'

    html +=
      '<label style="' +
      labelCss() +
      '">Cómo habla' +
      '<textarea data-field="speakingStyle" data-scope="' +
      esc(scope.scopeId) +
      '" rows="4" placeholder="Ej: Saluda con calidez, confirma el pedido y cierra con una pregunta útil. Evita frases robóticas." style="' +
      fieldBox() +
      ';min-height:110px;resize:vertical;line-height:1.5">' +
      esc(form.speakingStyle) +
      '</textarea></label>' +
      '<label style="' +
      labelCss() +
      '">Límites — qué no debe hacer' +
      '<textarea data-field="avoid" data-scope="' +
      esc(scope.scopeId) +
      '" rows="3" placeholder="Ej: No inventar precios, no prometer descuentos, no hablar de la competencia, no usar slang." style="' +
      fieldBox() +
      ';min-height:88px;resize:vertical;line-height:1.5">' +
      esc(form.avoid) +
      '</textarea></label>' +
      '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:16px;padding:14px 16px">' +
      '<div style="font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#64748b;margin-bottom:8px">Vista previa</div>' +
      '<div id="apli-avatar-preview" style="font-size:14px;line-height:1.55;color:#334155">' +
      esc(previewText(form, scope)) +
      '</div></div>' +
      '<div style="display:flex;justify-content:flex-end;padding-top:4px">' +
      '<button type="button" data-save="' +
      esc(scope.scopeId) +
      '" style="background:#4f46e5;color:#fff;border:0;border-radius:12px;padding:11px 18px;font-weight:700;cursor:pointer;min-width:160px">' +
      (state.saving === scope.scopeId ? 'Guardando…' : state.saved === scope.scopeId ? 'Guardado' : 'Guardar identidad') +
      '</button></div></div></div></div>'

    el.innerHTML = html
    bind(el)
  }

  function formOf(id) {
    if (!state.forms[id]) state.forms[id] = emptyForm()
    return state.forms[id]
  }

  function refreshPreview() {
    var scope = state.scopes[0]
    if (!scope) return
    var node = document.getElementById('apli-avatar-preview')
    if (node) node.textContent = previewText(formOf(scope.scopeId), scope)
  }

  function bind(el) {
    el.querySelectorAll('[data-field]').forEach(function (input) {
      input.addEventListener('input', function () {
        var id = input.getAttribute('data-scope')
        var field = input.getAttribute('data-field')
        formOf(id)[field] = input.value
        state.error = ''
        refreshPreview()
      })
      input.addEventListener('change', function () {
        var id = input.getAttribute('data-scope')
        var field = input.getAttribute('data-field')
        formOf(id)[field] = input.value
        refreshPreview()
      })
    })
    el.querySelectorAll('[data-copy]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var v = btn.getAttribute('data-copy') || ''
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v)
        btn.textContent = 'Copiado'
        setTimeout(function () {
          btn.textContent = 'Copiar ID'
        }, 1500)
      })
    })
    el.querySelectorAll('[data-tone]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = state.scopes[0] && state.scopes[0].scopeId
        if (!id) return
        var tone = btn.getAttribute('data-tone')
        var form = formOf(id)
        var next = (form.tones || []).slice()
        var i = next.indexOf(tone)
        if (i === -1) next.push(tone)
        else next.splice(i, 1)
        if (!next.length) next = [tone]
        form.tones = next
        render()
      })
    })
    el.querySelectorAll('[data-treatment]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = state.scopes[0] && state.scopes[0].scopeId
        if (!id) return
        formOf(id).treatment = btn.getAttribute('data-treatment')
        render()
      })
    })
    el.querySelectorAll('[data-length]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = state.scopes[0] && state.scopes[0].scopeId
        if (!id) return
        formOf(id).length = btn.getAttribute('data-length')
        render()
      })
    })
    el.querySelectorAll('[data-save]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-save')
        var scope = state.scopes[0]
        if (!scope || scope.scopeId !== id) return
        var form = formOf(id)
        if (!String(form.name || '').trim()) {
          state.error = 'El nombre del bot es obligatorio.'
          render()
          return
        }
        state.saving = id
        state.error = ''
        render()
        saveAvatar(scope, form)
          .then(function () {
            state.saving = ''
            state.saved = id
            render()
            setTimeout(function () {
              if (state.saved === id) {
                state.saved = ''
                if (onPage()) render()
              }
            }, 2200)
          })
          .catch(function () {
            state.saving = ''
            state.error = 'No se pudo guardar la identidad.'
            render()
          })
      })
    })
  }

  async function boot() {
    if (!onPage()) return
    var cid = companyId()
    if (!cid) {
      state.loading = false
      state.error = 'No hay empresa en sesión.'
      render()
      return
    }
    state.loading = true
    render()
    var scope = activeScope()
    if (!scope.scopeId) {
      state.loading = false
      state.error = 'No hay un ID de empresa o tienda en esta vista.'
      state.scopes = []
      render()
      return
    }
    var forms = {}
    forms[scope.scopeId] = await loadAvatar(scope.scopeId)
    state.scopes = [scope]
    state.forms = forms
    state.loading = false
    state.error = ''
    render()
  }

  var lastKey = ''
  function tick() {
    if (!onPage()) {
      lastKey = ''
      return
    }
    var key = (location.pathname || '') + '|' + locKey()
    if (key !== lastKey || !host() || !host().children.length) {
      lastKey = key
      boot()
    }
  }

  setInterval(tick, 400)
  window.addEventListener('popstate', tick)
  if (document.readyState === 'complete') tick()
  else window.addEventListener('load', tick)
})()
