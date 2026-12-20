(function () {
  if (window.__apliQuestNegocioV2) return
  window.__apliQuestNegocioV2 = true
  window.__apliQuestNegocio = true

  var CATS = [
    { id: 'automotor', name: 'Servicio automotor' },
    { id: 'indumentaria', name: 'Indumentaria y accesorios' },
    { id: 'arte', name: 'Arte y entretenimiento' },
    { id: 'belleza', name: 'Belleza, cosmética y cuidado personal' },
    { id: 'educacion', name: 'Educación' },
    { id: 'eventos', name: 'Organización de eventos' },
    { id: 'finanzas', name: 'Finanzas' },
    { id: 'comestibles', name: 'Tienda de comestibles' },
    { id: 'hotel', name: 'Hotel' },
    { id: 'salud', name: 'Medicina y salud' },
    { id: 'ong', name: 'Organización sin fines de lucro' },
    { id: 'restaurante', name: 'Restaurante' },
    { id: 'retail', name: 'Compras y ventas minoristas' },
    { id: 'transporte', name: 'Viajes y transporte' },
    { id: 'legal', name: 'Abogados / Despacho Jurídico' },
    { id: 'total', name: 'Otra categoría (Modo Total)' }
  ]

  var Q = {
    q1: {
      id: 'q1',
      n: 1,
      type: 'choice',
      title: '¿Qué hace tu empresa principalmente?',
      subtitle: 'No tiene que ser perfecto. En el siguiente paso afinamos el rubro.',
      options: [
        { id: 'productos', label: 'Vende productos (tienda, inventario, catálogo)' },
        { id: 'servicios', label: 'Presta servicios a clientes (citas, proyectos, consultas)' },
        { id: 'comida', label: 'Comida, bebidas o gastronomía' },
        { id: 'alojamiento', label: 'Hotel, hostal o alojamiento', categoryId: 'hotel' },
        { id: 'salud', label: 'Salud, clínica, farmacia o bienestar médico', categoryId: 'salud' },
        { id: 'educacion', label: 'Educación, cursos o capacitación', categoryId: 'educacion' },
        { id: 'eventos_arte', label: 'Eventos, arte, cultura o entretenimiento' },
        { id: 'transporte', label: 'Transporte, delivery o logística', categoryId: 'transporte' },
        { id: 'profesional', label: 'Asesoría profesional (finanzas, legal, etc.)' },
        { id: 'ong', label: 'Organización sin fines de lucro', categoryId: 'ong' },
        { id: 'otro', label: 'Ninguna — mi negocio es otro tipo', next: 'custom' }
      ]
    },
    q2_productos: {
      id: 'q2_productos',
      n: 2,
      type: 'choice',
      title: '¿Qué tipo de productos vendes?',
      subtitle: 'Elige lo más parecido a tu catálogo principal.',
      options: [
        { id: 'indumentaria', label: 'Ropa, calzado o accesorios', categoryId: 'indumentaria' },
        { id: 'comestibles', label: 'Alimentos, víveres o mercado', categoryId: 'comestibles' },
        { id: 'retail', label: 'Productos varios (retail / tienda general)', categoryId: 'retail' },
        { id: 'arte', label: 'Arte, manualidades o productos creativos', categoryId: 'arte' },
        { id: 'automotor', label: 'Repuestos, accesorios o taller automotor', categoryId: 'automotor' },
        { id: 'otro', label: 'Otro tipo de producto', next: 'custom' }
      ]
    },
    q2_servicios: {
      id: 'q2_servicios',
      n: 2,
      type: 'choice',
      title: '¿Qué tipo de servicio ofreces?',
      subtitle: 'Así PIX entiende cómo trabajas con tus clientes.',
      options: [
        { id: 'belleza', label: 'Belleza, barbería, spa o estética', categoryId: 'belleza' },
        { id: 'automotor', label: 'Taller, lavado o servicio automotor', categoryId: 'automotor' },
        { id: 'eventos', label: 'Organización de eventos o fiestas', categoryId: 'eventos' },
        { id: 'salud', label: 'Consultas, terapias o salud', categoryId: 'salud' },
        { id: 'educacion', label: 'Clases, tutorías o capacitación', categoryId: 'educacion' },
        { id: 'otro', label: 'Otro servicio', next: 'custom' }
      ]
    },
    q2_comida: {
      id: 'q2_comida',
      n: 2,
      type: 'choice',
      title: '¿Cómo opera tu negocio de comida?',
      subtitle: 'Restaurante y tienda de víveres son rubros distintos.',
      options: [
        { id: 'restaurante', label: 'Restaurante, cafetería o comida preparada', categoryId: 'restaurante' },
        { id: 'comestibles', label: 'Tienda de víveres, bodega o minimarket', categoryId: 'comestibles' },
        { id: 'otro', label: 'Otro (dark kitchen, catering, etc.)', next: 'custom' }
      ]
    },
    q2_eventos_arte: {
      id: 'q2_eventos_arte',
      n: 2,
      type: 'choice',
      title: '¿Qué parte te representa más?',
      subtitle: 'Eventos y arte usan herramientas distintas.',
      options: [
        { id: 'eventos', label: 'Organización de eventos, fiestas o bodas', categoryId: 'eventos' },
        { id: 'arte', label: 'Arte, galería, música o entretenimiento', categoryId: 'arte' },
        { id: 'otro', label: 'Otro', next: 'custom' }
      ]
    },
    q2_profesional: {
      id: 'q2_profesional',
      n: 2,
      type: 'choice',
      title: '¿Qué tipo de asesoría profesional?',
      subtitle: 'Finanzas y legal tienen flujos propios en Apli.',
      options: [
        { id: 'legal', label: 'Abogados, notaría o despacho jurídico', categoryId: 'legal' },
        { id: 'finanzas', label: 'Contabilidad, finanzas o asesoría tributaria', categoryId: 'finanzas' },
        { id: 'otro', label: 'Otra profesión (arquitectura, consultoría, etc.)', next: 'custom' }
      ]
    },
    canal: {
      id: 'canal',
      n: 3,
      type: 'choice',
      title: '¿Cómo atiendes a tus clientes?',
      subtitle: 'Local, online o ambos. PIX usa esto para ventas, reservas o delivery.',
      options: [
        { id: 'local', label: 'Solo en local físico' },
        { id: 'online', label: 'Solo online / redes / WhatsApp' },
        { id: 'ambos', label: 'Local y online' }
      ]
    },
    hours: {
      id: 'hours',
      n: 4,
      type: 'hours',
      title: '¿Cuáles son tus horarios de atención?',
      subtitle: 'Solo para el local físico. Puedes ajustar cada día o usar un preset.'
    },
    custom: {
      id: 'custom',
      n: 0,
      type: 'text',
      title: 'Describe tu tipo de negocio',
      subtitle: 'Con tus palabras. Si no encaja en las categorías, lo guardamos como rubro personalizado.',
      placeholder: 'Ej: Ferretería industrial, agencia de marketing, veterinaria…'
    },
    confirm: {
      id: 'confirm',
      n: 5,
      type: 'confirm',
      title: '¿Es correcto tu rubro?',
      subtitle: 'PIX y la IA usarán esto para entender tu empresa. Puedes corregirlo.'
    },
    manual: {
      id: 'manual',
      n: 0,
      type: 'grid',
      title: 'Elige el rubro',
      subtitle: 'Selecciona la categoría que mejor describe tu negocio.'
    }
  }

  var Q2 = {
    productos: 'q2_productos',
    servicios: 'q2_servicios',
    comida: 'q2_comida',
    eventos_arte: 'q2_eventos_arte',
    profesional: 'q2_profesional'
  }

  var state = {
    step: 'q1',
    history: [],
    selected: null,
    customText: '',
    answers: {},
    submitting: false,
    createLock: false,
    hours: [
      { key: 'weekdays', label: 'Lun – Vie', enabled: true, open: '09:00', close: '18:00' },
      { key: 'saturday', label: 'Sábado', enabled: true, open: '09:00', close: '13:00' },
      { key: 'sunday', label: 'Domingo', enabled: false, open: '09:00', close: '14:00' }
    ]
  }

  var CREATE_LOCK_KEY = 'apli_quest_creating'

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    })
  }

  function catName(id) {
    var c = CATS.filter(function (x) { return x.id === id })[0]
    return c ? c.name : id
  }

  function hoursLabel(rows) {
    var list = (rows || state.hours || []).filter(function (h) { return h.enabled })
    if (!list.length) return ''
    return list.map(function (h) { return h.label + ' ' + h.open + '–' + h.close }).join(', ')
  }

  function applyHoursPreset(name) {
    if (name === 'oficina') {
      state.hours = [
        { key: 'weekdays', label: 'Lun – Vie', enabled: true, open: '09:00', close: '18:00' },
        { key: 'saturday', label: 'Sábado', enabled: false, open: '09:00', close: '13:00' },
        { key: 'sunday', label: 'Domingo', enabled: false, open: '09:00', close: '14:00' }
      ]
    } else if (name === 'comercio') {
      state.hours = [
        { key: 'weekdays', label: 'Lun – Vie', enabled: true, open: '10:00', close: '20:00' },
        { key: 'saturday', label: 'Sábado', enabled: true, open: '10:00', close: '21:00' },
        { key: 'sunday', label: 'Domingo', enabled: false, open: '10:00', close: '14:00' }
      ]
    } else if (name === 'rest') {
      state.hours = [
        { key: 'weekdays', label: 'Lun – Vie', enabled: true, open: '12:00', close: '23:00' },
        { key: 'saturday', label: 'Sábado', enabled: true, open: '12:00', close: '23:00' },
        { key: 'sunday', label: 'Domingo', enabled: true, open: '12:00', close: '22:00' }
      ]
    }
    render()
  }

  function resolve() {
    var a = state.answers
    if (a.manual && a.manual.categoryId) {
      return { categoryId: a.manual.categoryId, label: catName(a.manual.categoryId), custom: a.manual.categoryId === 'total' }
    }
    if (a.custom && a.custom.text) {
      return { categoryId: 'total', label: a.custom.text, custom: true }
    }
    var keys = Object.keys(a)
    for (var i = 0; i < keys.length; i++) {
      var v = a[keys[i]]
      if (v && v.categoryId) return { categoryId: v.categoryId, label: catName(v.categoryId), custom: false }
    }
    return null
  }

  function nextAfterChoice(qid, opt) {
    if (opt.next) return opt.next
    if (qid === 'q1') {
      if (Q2[opt.id]) return Q2[opt.id]
      if (opt.categoryId) return 'canal'
      return 'custom'
    }
    if (qid === 'canal') return (opt.id === 'local' || opt.id === 'ambos') ? 'hours' : 'confirm'
    if (qid === 'hours') return 'confirm'
    if (opt.categoryId) return 'canal'
    return 'custom'
  }

  function onSetup() {
    return /\/setup-business/i.test(location.pathname || '')
  }

  function host() {
    return document.getElementById('apli-quest-overlay')
  }

  function render() {
    var el = host()
    if (!el) return
    var q = Q[state.step]
    if (!q) q = Q.q1
    var resolved = resolve()
    var answered = Object.keys(state.answers).length
    var needsHours = state.answers.canal && (state.answers.canal.id === 'local' || state.answers.canal.id === 'ambos')
    var total = (state.answers.q1 && Q2[state.answers.q1.id] ? 4 : 3) + (needsHours ? 1 : 0)
    var progress = Math.min(95, ((answered + (q.type === 'confirm' ? 1 : 0.4)) / total) * 100)
    var html = ''
    html += '<div style="position:relative;z-index:2;max-width:42rem;margin:0 auto;padding:2.5rem 1.5rem 3rem;min-height:100%;display:flex;flex-direction:column;font-family:Inter,system-ui,sans-serif;color:#18181b">'
    html += '<div style="margin-bottom:2rem">'
    html += '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#4f46e5">'
    html += '<span>✨ Misión 1 · Quest de negocio · Pregunta ' + (q.n || answered + 1) + '</span>'
    html += '</div>'
    html += '<div style="height:8px;border-radius:999px;background:#e4e4e7;overflow:hidden"><div style="height:100%;width:' + progress + '%;border-radius:999px;background:linear-gradient(90deg,#4f46e5,#818cf8);transition:width .4s"></div></div>'
    html += '</div>'
    html += '<div style="text-align:center;margin-bottom:1.75rem">'
    html += '<h1 style="font-size:clamp(1.5rem,4vw,2.25rem);font-weight:900;letter-spacing:-.03em;margin:0 0 .75rem;color:#09090b">' + esc(q.title) + '</h1>'
    html += '<p style="color:#71717a;font-size:1.05rem;line-height:1.5;margin:0 auto;max-width:36rem">' + esc(q.subtitle) + '</p>'
    html += '</div>'

    if (q.type === 'choice') {
      html += '<div style="display:flex;flex-direction:column;gap:10px">'
      q.options.forEach(function (opt) {
        var sel = state.selected === opt.id
        html += '<button type="button" data-opt="' + esc(opt.id) + '" style="text-align:left;padding:1rem 1.25rem;border-radius:1rem;border:1px solid ' + (sel ? '#4f46e5' : '#e4e4e7') + ';background:' + (sel ? '#4f46e5' : '#fff') + ';color:' + (sel ? '#fff' : '#18181b') + ';font-weight:600;font-size:.95rem;cursor:pointer;box-shadow:0 1px 2px rgba(0,0,0,.04)">'
        html += esc(opt.label)
        html += '</button>'
      })
      html += '</div>'
    }

    if (q.type === 'text') {
      html += '<textarea id="apli-quest-custom" rows="4" placeholder="' + esc(q.placeholder) + '" style="width:100%;padding:1rem 1.25rem;border-radius:1rem;background:#fff;border:1px solid #d4d4d8;color:#18181b;font-size:1rem;resize:none;box-sizing:border-box">' + esc(state.customText) + '</textarea>'
    }

    if (q.type === 'hours') {
      html += '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;justify-content:center">'
      html += '<button type="button" data-preset="oficina" style="padding:.45rem .8rem;border-radius:999px;border:1px solid #e4e4e7;background:#fff;color:#3f3f46;font-size:.75rem;font-weight:700;cursor:pointer">Oficina Lun–Vie</button>'
      html += '<button type="button" data-preset="comercio" style="padding:.45rem .8rem;border-radius:999px;border:1px solid #e4e4e7;background:#fff;color:#3f3f46;font-size:.75rem;font-weight:700;cursor:pointer">Comercio Lun–Sáb</button>'
      html += '<button type="button" data-preset="rest" style="padding:.45rem .8rem;border-radius:999px;border:1px solid #e4e4e7;background:#fff;color:#3f3f46;font-size:.75rem;font-weight:700;cursor:pointer">Restaurante</button>'
      html += '</div>'
      html += '<div style="display:flex;flex-direction:column;gap:10px">'
      state.hours.forEach(function (h, idx) {
        html += '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:.85rem 1rem;border:1px solid #e4e4e7;border-radius:1rem;background:#fff">'
        html += '<label style="display:flex;align-items:center;gap:8px;min-width:7.5rem;font-weight:700;font-size:.9rem;cursor:pointer"><input type="checkbox" data-h-en="' + idx + '"' + (h.enabled ? ' checked' : '') + '>' + esc(h.label) + '</label>'
        html += '<input type="time" data-h-open="' + idx + '" value="' + esc(h.open) + '" ' + (h.enabled ? '' : 'disabled') + ' style="padding:.45rem .6rem;border:1px solid #d4d4d8;border-radius:.6rem;font-size:.9rem">'
        html += '<span style="color:#a1a1aa">a</span>'
        html += '<input type="time" data-h-close="' + idx + '" value="' + esc(h.close) + '" ' + (h.enabled ? '' : 'disabled') + ' style="padding:.45rem .6rem;border:1px solid #d4d4d8;border-radius:.6rem;font-size:.9rem">'
        html += '</div>'
      })
      html += '</div>'
    }

    if (q.type === 'confirm' && resolved) {
      html += '<div style="text-align:center">'
      html += '<p style="font-size:1.75rem;font-weight:900;margin:0 0 .5rem;color:#09090b">' + esc(resolved.label) + '</p>'
      if (resolved.custom) html += '<p style="color:#4f46e5;font-size:.9rem;margin:0 0 .5rem">Rubro personalizado</p>'
      if (state.answers.canal) html += '<p style="color:#71717a;font-size:.9rem;margin:0">Canal: ' + esc(state.answers.canal.label) + '</p>'
      if (state.answers.hours && state.answers.hours.label) html += '<p style="color:#71717a;font-size:.9rem;margin:.35rem 0 0">Horario: ' + esc(state.answers.hours.label) + '</p>'
      html += '<button type="button" data-act="manual" style="margin-top:1.5rem;background:none;border:0;color:#71717a;cursor:pointer;font-size:.9rem">No es correcto — elegir otro rubro</button>'
      html += '</div>'
    }

    if (q.type === 'grid') {
      html += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;max-height:50vh;overflow:auto">'
      CATS.forEach(function (c) {
        var sel = state.selected === c.id
        html += '<button type="button" data-cat="' + esc(c.id) + '" style="text-align:left;padding:.9rem 1rem;border-radius:1rem;border:1px solid ' + (sel ? '#4f46e5' : '#e4e4e7') + ';background:' + (sel ? '#4f46e5' : '#fff') + ';color:' + (sel ? '#fff' : '#18181b') + ';font-weight:600;font-size:.85rem;cursor:pointer">' + esc(c.name) + '</button>'
      })
      html += '</div>'
    }

    html += '<div style="margin-top:auto;padding-top:2.5rem;display:flex;gap:12px;justify-content:center">'
    if (state.history.length && !state.submitting) {
      html += '<button type="button" data-act="back" style="padding:1rem 1.25rem;border-radius:1rem;border:1px solid #d4d4d8;background:#fff;color:#3f3f46;font-weight:700;cursor:pointer">Atrás</button>'
    }
    var busy = state.submitting || isCreateLocked()
    var nextLabel = busy
      ? (q.type === 'confirm' ? 'Creando empresa…' : 'Espera…')
      : (q.type === 'confirm' ? 'Crear empresa y entrar' : 'Siguiente')
    html += '<button type="button" data-act="next"' + (busy ? ' disabled' : '') + ' style="flex:1;max-width:24rem;padding:1rem 1.25rem;border-radius:1rem;border:0;background:' + (busy ? '#818cf8' : '#4f46e5') + ';color:#fff;font-weight:900;font-size:1rem;cursor:' + (busy ? 'wait' : 'pointer') + ';opacity:' + (busy ? '.85' : '1') + '">' + nextLabel + '</button>'
    html += '</div></div>'
    el.innerHTML = html
    bind(el)
  }

  function isCreateLocked() {
    try {
      var raw = sessionStorage.getItem(CREATE_LOCK_KEY)
      if (!raw) return false
      var data = JSON.parse(raw)
      if (!data || !data.at) return false
      // Caduca a los 3 min por si falló la red
      if (Date.now() - Number(data.at) > 3 * 60 * 1000) {
        sessionStorage.removeItem(CREATE_LOCK_KEY)
        return false
      }
      return true
    } catch (e) {
      return false
    }
  }

  function setCreateLock(on, label) {
    try {
      if (on) {
        sessionStorage.setItem(CREATE_LOCK_KEY, JSON.stringify({ at: Date.now(), label: label || '' }))
      } else {
        sessionStorage.removeItem(CREATE_LOCK_KEY)
      }
    } catch (e) {}
    state.createLock = !!on
  }

  function showCreatingScreen(resolved) {
    var el = host()
    if (!el) return
    var rubro = (resolved && resolved.label) || 'tu empresa'
    el.style.pointerEvents = 'auto'
    el.style.overflow = 'hidden'
    el.innerHTML =
      '<div style="position:relative;z-index:3;min-height:100%;display:flex;align-items:center;justify-content:center;padding:2rem;font-family:Inter,system-ui,sans-serif;background:radial-gradient(ellipse at top,rgba(79,70,229,.12),#ffffff 65%)">' +
      '<div style="text-align:center;max-width:22rem">' +
      '<div style="width:3.25rem;height:3.25rem;margin:0 auto 1.25rem;border-radius:999px;border:3px solid #e4e4e7;border-top-color:#4f46e5;animation:apli-quest-spin .8s linear infinite"></div>' +
      '<h2 style="margin:0 0 .5rem;font-size:1.35rem;font-weight:900;color:#09090b;letter-spacing:-.02em">Creando tu empresa</h2>' +
      '<p style="margin:0 0 .75rem;color:#52525b;font-size:.95rem;line-height:1.45">Estamos armando <strong style="color:#18181b">' + esc(rubro) + '</strong>, tu tienda y el acceso de PIX. No cierres ni pulses atrás.</p>' +
      '<p style="margin:0;color:#a1a1aa;font-size:.8rem">Esto puede tomar unos segundos…</p>' +
      '</div></div>' +
      '<style>@keyframes apli-quest-spin{to{transform:rotate(360deg)}}</style>'
  }

  function watchCreateDone() {
    var tries = 0
    var timer = setInterval(function () {
      tries++
      try {
        var tok = localStorage.getItem('token')
        if (tok && tok !== 'undefined' && tok !== 'null') {
          clearInterval(timer)
          setCreateLock(false)
          return
        }
      } catch (e) {}
      if (tries > 90) {
        clearInterval(timer)
        setCreateLock(false)
        state.submitting = false
        var el = host()
        if (el) {
          el.style.pointerEvents = ''
          el.style.overflow = 'auto'
        }
        render()
        try {
          alert('La creación está tardando más de lo normal. Si ya entraste, ignora esto. Si no, vuelve a intentar una sola vez.')
        } catch (e2) {}
      }
    }, 2000)
  }

  function go(next) {
    state.history.push(state.step)
    state.step = next
    state.selected = null
    render()
  }

  function persistExtra(resolved) {
    var canal = state.answers.canal || {}
    var custom = (state.answers.custom && state.answers.custom.text) || ''
    var summary = 'Rubro: ' + resolved.label + '.'
    if (canal.label) summary += ' Canal: ' + canal.label + '.'
    var hoursTxt = (state.answers.hours && state.answers.hours.label) || ''
    if (hoursTxt) summary += ' Horarios: ' + hoursTxt + '.'
    if (custom) summary += ' Detalle: ' + custom + '.'
    var payload = {
      version: 2,
      categoryId: resolved.categoryId,
      label: resolved.label,
      custom: !!resolved.custom,
      canal: canal.id || null,
      canalLabel: canal.label || null,
      hours: state.answers.hours || null,
      hoursLabel: hoursTxt || null,
      customText: custom,
      summary: summary,
      answers: state.answers
    }
    try { sessionStorage.setItem('apli_quest_extra', JSON.stringify(payload)) } catch (e) {}
    try { localStorage.setItem('apli_negocio_ficha', JSON.stringify(payload)) } catch (e) {}
    try {
      var company = JSON.parse(localStorage.getItem('company') || 'null')
      if (company && typeof company === 'object') {
        company.ai_business_context = Object.assign({}, company.ai_business_context || {}, {
          salesChannel: payload.canal || null,
          salesChannelLabel: payload.canalLabel || null,
          businessHours: payload.hours || payload.hoursLabel || null,
          summary: payload.summary || null,
        })
        if (payload.hoursLabel) company.horario_atencion = payload.hoursLabel
        if (payload.answers) {
          company.ai_quest = company.ai_quest || {}
          company.ai_quest.answers = Object.assign({}, company.ai_quest.answers || {}, payload.answers)
        }
        localStorage.setItem('company', JSON.stringify(company))
      }
    } catch (e) {}
    return payload
  }

  function textOf(el) {
    return String((el && el.textContent) || '').replace(/\s+/g, ' ').trim()
  }

  function findRootButton(pred) {
    var buttons = document.querySelectorAll('#root button')
    for (var i = 0; i < buttons.length; i++) {
      if (pred(buttons[i], textOf(buttons[i]))) return buttons[i]
    }
    return null
  }

  function submitToOriginal(resolved) {
    if (state.submitting || isCreateLocked()) return
    persistExtra(resolved)
    state.submitting = true
    setCreateLock(true, resolved && resolved.label)
    showCreatingScreen(resolved)
    watchCreateDone()

    var label = catName(resolved.categoryId)
    var card = findRootButton(function (btn, t) {
      if (!t) return false
      if (resolved.categoryId === 'total') return /otra categor/i.test(t)
      return t.indexOf(label) !== -1 || label.indexOf(t) !== -1
    })
    if (card) {
      try { card.click() } catch (e) {}
    }

    setTimeout(function () {
      var confirm = findRootButton(function (btn, t) {
        return /crear empresa|confirmar y continuar|confirmar selecci/i.test(t)
      })
      if (confirm && !confirm.disabled) {
        try { confirm.click() } catch (e) {}
      } else if (confirm) {
        // Ya está creando (loading en React): no forzar otro click
      }
      // No reactivar clics: la pantalla de carga se queda hasta token o timeout
    }, 80)
  }

  function bind(el) {
    el.querySelectorAll('[data-opt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.selected = btn.getAttribute('data-opt')
        render()
      })
    })
    el.querySelectorAll('[data-cat]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.selected = btn.getAttribute('data-cat')
        render()
      })
    })
    var ta = el.querySelector('#apli-quest-custom')
    if (ta) {
      ta.addEventListener('input', function () { state.customText = ta.value })
    }
    el.querySelectorAll('[data-preset]').forEach(function (btn) {
      btn.addEventListener('click', function () { applyHoursPreset(btn.getAttribute('data-preset')) })
    })
    el.querySelectorAll('[data-h-en]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var i = +inp.getAttribute('data-h-en')
        state.hours[i].enabled = !!inp.checked
        render()
      })
    })
    el.querySelectorAll('[data-h-open]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        state.hours[+inp.getAttribute('data-h-open')].open = inp.value
      })
    })
    el.querySelectorAll('[data-h-close]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        state.hours[+inp.getAttribute('data-h-close')].close = inp.value
      })
    })
    el.querySelectorAll('[data-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (state.submitting || isCreateLocked()) return
        if (btn.disabled) return
        var act = btn.getAttribute('data-act')
        if (act === 'back') {
          if (!state.history.length) return
          state.step = state.history.pop()
          state.selected = null
          render()
          return
        }
        if (act === 'manual') {
          go('manual')
          return
        }
        if (act === 'next') handleNext()
      })
    })
  }

  function handleNext() {
    if (state.submitting || isCreateLocked()) return
    var q = Q[state.step]
    if (!q) return
    if (q.type === 'choice') {
      if (!state.selected) return
      var opt = q.options.filter(function (o) { return o.id === state.selected })[0]
      if (!opt) return
      state.answers[q.id] = { id: opt.id, label: opt.label, categoryId: opt.categoryId || null }
      if (q.id === 'canal' && opt.id === 'online') delete state.answers.hours
      go(nextAfterChoice(q.id, opt))
      return
    }
    if (q.type === 'hours') {
      var on = state.hours.filter(function (h) { return h.enabled })
      if (!on.length) return
      var label = hoursLabel(state.hours)
      state.answers.hours = { id: 'hours', label: label, rows: state.hours.map(function (h) { return { key: h.key, label: h.label, enabled: h.enabled, open: h.open, close: h.close } }) }
      go('confirm')
      return
    }
    if (q.type === 'text') {
      var ta = host() && host().querySelector('#apli-quest-custom')
      var text = String((ta && ta.value) || state.customText || '').trim()
      if (text.length < 3) return
      state.customText = text
      state.answers.custom = { text: text, label: text }
      go('canal')
      return
    }
    if (q.type === 'grid') {
      if (!state.selected) return
      state.answers.manual = { categoryId: state.selected, id: state.selected, label: catName(state.selected) }
      delete state.answers.custom
      go('confirm')
      return
    }
    if (q.type === 'confirm') {
      if (state.submitting || isCreateLocked()) return
      var resolved = resolve()
      if (!resolved) {
        go('manual')
        return
      }
      submitToOriginal(resolved)
    }
  }

  function mount() {
    if (host()) return
    var wrap = document.createElement('div')
    wrap.id = 'apli-quest-overlay'
    wrap.setAttribute('data-apli-quest', '1')
    wrap.style.cssText = 'position:fixed;inset:0;z-index:99990;overflow:auto;background:#ffffff;'
    wrap.innerHTML = '<div style="position:absolute;inset:0;background:radial-gradient(ellipse at top,rgba(79,70,229,.08),#ffffff 70%)"></div>'
    document.body.appendChild(wrap)
    try {
      document.documentElement.classList.add('apli-quest-active')
      document.body.classList.add('apli-quest-active')
    } catch (e) {}
    render()
  }

  function unmount() {
    var el = host()
    if (el && el.parentNode) el.parentNode.removeChild(el)
    try {
      document.documentElement.classList.remove('apli-quest-active')
      document.body.classList.remove('apli-quest-active')
    } catch (e) {}
    state.step = 'q1'
    state.history = []
    state.selected = null
    state.answers = {}
    state.submitting = false
    state.createLock = false
  }

  function hasPending() {
    try {
      if (localStorage.getItem('token') && localStorage.getItem('token') !== 'undefined') return false
      return !!sessionStorage.getItem('apli_pending_onboarding')
    } catch (e) {
      return false
    }
  }

  function tick() {
    // Cuenta logueada: jamás Business / quest
    try {
      var tok = localStorage.getItem('token')
      if (tok && tok !== 'undefined') {
        sessionStorage.removeItem('apli_pending_onboarding')
        setCreateLock(false)
        if (host()) unmount()
        if (onSetup()) {
          var boot = '/'
          history.replaceState({}, '', boot)
          window.dispatchEvent(new PopStateEvent('popstate'))
        }
        return
      }
    } catch (e) {}

    if (onSetup() && hasPending()) {
      if (isCreateLocked() && host()) {
        state.submitting = true
        showCreatingScreen({ label: 'tu empresa' })
        return
      }
      mount()
      if (isCreateLocked()) {
        state.submitting = true
        showCreatingScreen({ label: 'tu empresa' })
        watchCreateDone()
      }
      return
    }
    if (host()) unmount()
    if (onSetup() && !hasPending()) {
      try {
        history.replaceState({}, '', '/register')
        window.dispatchEvent(new PopStateEvent('popstate'))
      } catch (e2) {}
    }
  }

  var _push = history.pushState
  var _replace = history.replaceState
  history.pushState = function () {
    var r = _push.apply(this, arguments)
    tick()
    return r
  }
  history.replaceState = function () {
    var r = _replace.apply(this, arguments)
    tick()
    return r
  }
  window.addEventListener('popstate', tick)

  setInterval(tick, 200)
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tick)
  else tick()
})()
