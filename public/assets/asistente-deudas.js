(function () {
  var PROJECT = 'cubic-9dfb1'
  var API_KEY = 'AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA'
  var COLLECTION = 'deudas_asistente'
  var freqCache = null
  var freqLoadedAt = 0
  var remoteLoadedAt = 0

  function companyId() {
    try {
      var c = JSON.parse(localStorage.getItem('company') || localStorage.getItem('apli_company') || 'null')
      if (!c) return ''
      return String(c.firestore_company_id || c.erp_company_id || c.iconos_company_id || c.id || c.companyId || '')
    } catch (e) {
      return ''
    }
  }

  function lsKey() {
    return 'apli_asistente_deudas_' + (companyId() || 'local')
  }

  function freqLsKey() {
    return 'apli_frecuencia_cobros_' + (companyId() || 'local')
  }

  function money(n) {
    var v = Number(n) || 0
    return 'S/ ' + v.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  }

  function uid() {
    return 'd_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
  }

  function defaultFreq() {
    return {
      modosCobro: ['unico', 'totales'],
      parcialTipo: 'monto',
      montoParcial: 0,
      updatedAt: '',
    }
  }

  function normalizeFreq(raw) {
    var base = defaultFreq()
    if (!raw || typeof raw !== 'object') return base
    var modos = Array.isArray(raw.modosCobro) ? raw.modosCobro.slice() : base.modosCobro
    return {
      modosCobro: modos.length ? modos : base.modosCobro,
      parcialTipo: raw.parcialTipo === 'porcentaje' ? 'porcentaje' : 'monto',
      montoParcial: Number(raw.montoParcial) || 0,
      updatedAt: raw.updatedAt || '',
    }
  }

  function readFreqLocal() {
    try {
      var raw = localStorage.getItem(freqLsKey())
      if (!raw) return null
      return normalizeFreq(JSON.parse(raw))
    } catch (e) {
      return null
    }
  }

  function writeFreqLocal(fc) {
    try {
      localStorage.setItem(freqLsKey(), JSON.stringify(normalizeFreq(fc)))
    } catch (e) {}
  }

  function unwrap(fields) {
    var out = {}
    if (!fields) return out
    Object.keys(fields).forEach(function (k) {
      var v = fields[k]
      if (!v) return
      if (v.stringValue != null) out[k] = v.stringValue
      else if (v.doubleValue != null) out[k] = v.doubleValue
      else if (v.integerValue != null) out[k] = Number(v.integerValue)
      else if (v.booleanValue != null) out[k] = v.booleanValue
      else if (v.mapValue && v.mapValue.fields) out[k] = unwrap(v.mapValue.fields)
      else if (v.arrayValue && v.arrayValue.values) {
        out[k] = v.arrayValue.values.map(function (item) {
          if (item.stringValue != null) return item.stringValue
          if (item.doubleValue != null) return item.doubleValue
          if (item.mapValue) return unwrap(item.mapValue.fields)
          return null
        })
      }
    })
    return out
  }

  async function fetchFreqRemote() {
    var cid = companyId()
    if (!cid) return null
    var url =
      'https://firestore.googleapis.com/v1/projects/' +
      PROJECT +
      '/databases/(default)/documents/companies/' +
      encodeURIComponent(cid) +
      '/settings/cobros?key=' +
      API_KEY
    try {
      var res = await fetch(url)
      if (!res.ok) return null
      var data = await res.json()
      var doc = unwrap(data.fields || {})
      var fc = doc.frecuenciaCobros || {
        modosCobro: doc.modosCobro,
        parcialTipo: doc.parcialTipo,
        montoParcial: doc.montoParcial,
        updatedAt: doc.updatedAt,
      }
      if (!fc || (!Array.isArray(fc.modosCobro) && fc.montoParcial == null)) return null
      return normalizeFreq(fc)
    } catch (e) {
      return null
    }
  }

  async function getFrecuenciaCobros(force) {
    var now = Date.now()
    if (!force && freqCache && now - freqLoadedAt < 15000) return freqCache
    var local = readFreqLocal()
    if (local && local.modosCobro && local.modosCobro.length) {
      freqCache = local
      freqLoadedAt = now
    }
    var remote = await fetchFreqRemote()
    if (remote) {
      writeFreqLocal(remote)
      freqCache = remote
      freqLoadedAt = Date.now()
      return remote
    }
    return freqCache || defaultFreq()
  }

  function freqsOf(fc) {
    return (fc.modosCobro || []).filter(function (x) {
      return ['diario', 'mensual', 'anual', 'unico'].includes(x)
    })
  }

  function hasModal(fc, id) {
    return (fc.modosCobro || []).indexOf(id) >= 0
  }

  function topeParcial(fc, total) {
    var t = Math.max(0, Number(total) || 0)
    var v = Number(fc.montoParcial) || 0
    if (!(v > 0)) return 0
    if (fc.parcialTipo === 'porcentaje') return Math.round(((t * v) / 100) * 100) / 100
    return v
  }

  function freqSummary(fc) {
    var labels = {
      diario: 'Diario',
      mensual: 'Mensual',
      anual: 'Anual',
      unico: 'Pago único',
      totales: 'Totales',
      parciales: 'Parciales',
    }
    var partes = (fc.modosCobro || []).map(function (id) {
      return labels[id] || id
    })
    var extra = ''
    if (hasModal(fc, 'parciales') && Number(fc.montoParcial) > 0) {
      extra =
        fc.parcialTipo === 'porcentaje'
          ? ' · tope parcial ' + Number(fc.montoParcial) + '%'
          : ' · tope parcial ' + money(fc.montoParcial)
    }
    return (partes.join(' · ') || 'Sin configurar') + extra
  }

  function preferredPlan(fc) {
    var order = ['diario', 'mensual', 'anual', 'unico']
    for (var i = 0; i < order.length; i++) {
      if ((fc.modosCobro || []).indexOf(order[i]) >= 0) return order[i]
    }
    if (hasModal(fc, 'parciales')) return 'parcial'
    return 'unico'
  }

  function suggestedCuota(fc, total) {
    if (hasModal(fc, 'parciales')) {
      var t = topeParcial(fc, total)
      if (t > 0) return t
    }
    return Number(fc.montoParcial) || 0
  }

  function loadLocal() {
    try {
      var raw = localStorage.getItem(lsKey())
      var arr = raw ? JSON.parse(raw) : []
      return Array.isArray(arr) ? arr : []
    } catch (e) {
      return []
    }
  }

  function saveLocal(rows) {
    localStorage.setItem(lsKey(), JSON.stringify(rows || []))
  }

  function authToken() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i)
        if (!k || k.indexOf('firebase:authUser:') !== 0) continue
        var u = JSON.parse(localStorage.getItem(k) || 'null')
        var t = u && u.stsTokenManager && u.stsTokenManager.accessToken
        if (t) return t
      }
    } catch (e) {}
    return ''
  }

  function toFsFields(row) {
    function str(v) {
      return { stringValue: String(v == null ? '' : v) }
    }
    function num(v) {
      return { doubleValue: Number(v) || 0 }
    }
    function bool(v) {
      return { booleanValue: !!v }
    }
    var pagos = (row.pagos || []).map(function (p) {
      return {
        mapValue: {
          fields: {
            id: str(p.id || ''),
            monto: num(p.monto),
            fecha: str(p.fecha || ''),
            nota: str(p.nota || ''),
          },
        },
      }
    })
    return {
      fields: {
        nombre: str(row.nombre),
        apellidos: str(row.apellidos || ''),
        dni: str(row.dni || ''),
        ruc: str(row.ruc || ''),
        telefono: str(row.telefono || ''),
        canal: str(row.canal || 'whatsapp'),
        chatAccountId: str(row.chatAccountId || row.telefono || ''),
        total: num(row.total),
        pagado: num(row.pagado),
        falta: num(row.falta),
        tipo: str(row.tipo || 'venta'),
        plan: str(row.plan || 'unico'),
        cuota: num(row.cuota || row.montoCuota || 0),
        montoCuota: num(row.montoCuota || row.cuota || 0),
        numCuotas: num(row.numCuotas || 0),
        cuotasPagadas: num(row.cuotasPagadas || 0),
        proximoVencimiento: str(row.proximoVencimiento || ''),
        nota: str(row.nota || ''),
        estado: str(row.estado || 'activa'),
        source: str(row.source || 'manual'),
        pixPaidCurrentPeriod: bool(row.pixPaidCurrentPeriod),
        updatedAt: str(row.updatedAt || new Date().toISOString()),
        createdAt: str(row.createdAt || new Date().toISOString()),
        pagos: { arrayValue: { values: pagos } },
      },
    }
  }

  async function syncRemote(rows) {
    var cid = companyId()
    var token = authToken()
    if (!cid || !token) return
    var base =
      'https://firestore.googleapis.com/v1/projects/' +
      PROJECT +
      '/databases/(default)/documents/companies/' +
      encodeURIComponent(cid) +
      '/' +
      COLLECTION
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i]
      if (!row || !row.id) continue
      try {
        await fetch(base + '/' + encodeURIComponent(row.id) + '?key=' + API_KEY, {
          method: 'PATCH',
          headers: {
            Authorization: 'Bearer ' + token,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(toFsFields(row)),
        })
      } catch (e) {}
    }
  }

  async function fetchDebtsRemote() {
    var cid = companyId()
    if (!cid) return null
    var url =
      'https://firestore.googleapis.com/v1/projects/' +
      PROJECT +
      '/databases/(default)/documents/companies/' +
      encodeURIComponent(cid) +
      '/' +
      COLLECTION +
      '?pageSize=200&key=' +
      API_KEY
    try {
      var res = await fetch(url)
      if (!res.ok) return null
      var data = await res.json()
      var docs = Array.isArray(data.documents) ? data.documents : []
      return docs.map(function (doc) {
        var id = String(doc.name || '').split('/').pop()
        var raw = unwrap(doc.fields || {})
        raw.id = id
        if (raw.montoCuota && !raw.cuota) raw.cuota = raw.montoCuota
        return normalize(raw)
      })
    } catch (e) {
      return null
    }
  }

  function mergeRows(localRows, remoteRows) {
    var map = {}
    ;(localRows || []).forEach(function (r) {
      if (r && r.id) map[r.id] = r
    })
    ;(remoteRows || []).forEach(function (r) {
      if (!r || !r.id) return
      var prev = map[r.id]
      if (!prev) {
        map[r.id] = r
        return
      }
      var a = String(prev.updatedAt || '')
      var b = String(r.updatedAt || '')
      map[r.id] = b >= a ? Object.assign({}, prev, r) : Object.assign({}, r, prev)
    })
    return Object.keys(map)
      .map(function (k) {
        return map[k]
      })
      .sort(function (a, b) {
        return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
      })
  }

  function normalize(row) {
    var total = Math.max(0, Number(row.total) || 0)
    var pagado = Math.max(0, Number(row.pagado) || 0)
    if (pagado > total && row.tipo !== 'servicio') pagado = total
    var falta = Math.max(0, total - pagado)
    if (row.tipo === 'servicio' && Number(row.montoCuota || row.cuota) > 0 && falta <= 0) {
      falta = Number(row.montoCuota || row.cuota) || 0
    }
    var estado = row.estado || 'activa'
    if (estado === 'cerrada' && falta > 0.009 && row.tipo !== 'servicio') estado = 'pendiente'
    if (falta <= 0.009 && row.tipo !== 'servicio' && estado !== 'moroso') estado = 'cerrada'
    return Object.assign({}, row, {
      total: total,
      pagado: pagado,
      falta: falta,
      apellidos: row.apellidos || '',
      dni: row.dni || '',
      ruc: row.ruc || '',
      canal: row.canal || 'whatsapp',
      chatAccountId: row.chatAccountId || row.telefono || '',
      tipo: row.tipo || 'venta',
      plan: row.plan || 'unico',
      cuota: Number(row.cuota || row.montoCuota) || 0,
      montoCuota: Number(row.montoCuota || row.cuota) || 0,
      numCuotas: Number(row.numCuotas) || 0,
      cuotasPagadas: Number(row.cuotasPagadas) || 0,
      proximoVencimiento: row.proximoVencimiento || '',
      estado: estado,
      source: row.source || 'manual',
    })
  }

  function isCerebro() {
    return /\/configuraciones\/cerebro\/?$/i.test(location.pathname || '')
  }

  function findSection() {
    var h2 = Array.prototype.find.call(document.querySelectorAll('h2'), function (el) {
      return /Asistente de Deudas/i.test(el.textContent || '')
    })
    if (!h2) return null
    return h2.closest('.space-y-4') || h2.parentElement
  }

  function planLabel(p) {
    if (p === 'diario') return 'Diario'
    if (p === 'mensual') return 'Mensual'
    if (p === 'anual') return 'Anual'
    if (p === 'unico') return 'Pago único'
    if (p === 'indefinido') return 'Servicio (mensual)'
    if (p === 'parcial') return 'Parcial'
    return p || '—'
  }

  function tipoLabel(t) {
    if (t === 'servicio') return 'Servicio'
    if (t === 'prestamo') return 'Préstamo'
    return 'Venta'
  }

  function estadoLabel(e) {
    if (e === 'cerrada') return 'Cerrada'
    if (e === 'moroso') return 'Moroso'
    if (e === 'servicio_activo') return 'Servicio activo'
    if (e === 'servicio_pausado') return 'Servicio pausado'
    if (e === 'al_dia') return 'Al día'
    if (e === 'pendiente') return 'Pendiente'
    return 'Activa'
  }

  function estadoClass(e) {
    if (e === 'cerrada' || e === 'servicio_pausado') return 'text-gray-400'
    if (e === 'moroso') return 'text-red-600'
    if (e === 'al_dia' || e === 'servicio_activo') return 'text-green-600'
    return 'text-amber-600'
  }

  function canalLabel(c) {
    var x = String(c || '').toLowerCase()
    if (x === 'whatsapp' || x === 'wa') return 'WhatsApp'
    if (x === 'instagram') return 'Instagram'
    if (x === 'messenger' || x === 'facebook') return 'Messenger'
    if (x === 'telegram') return 'Telegram'
    if (x === 'sms') return 'SMS'
    return c || '—'
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }
  function escapeAttr(s) {
    return escapeHtml(s).replace(/'/g, '&#39;')
  }

  function fullName(r) {
    return [r.nombre, r.apellidos].filter(Boolean).join(' ').trim() || '—'
  }

  function idDoc(r) {
    if (r.dni) return 'DNI ' + r.dni
    if (r.ruc) return 'RUC ' + r.ruc
    return ''
  }

  async function ensureRows() {
    var local = loadLocal().map(normalize)
    var now = Date.now()
    if (now - remoteLoadedAt < 20000 && local.length) return local
    var remote = await fetchDebtsRemote()
    remoteLoadedAt = Date.now()
    if (!remote) return local
    var merged = mergeRows(local, remote).map(normalize)
    saveLocal(merged)
    return merged
  }

  async function render(host) {
    var fc = await getFrecuenciaCobros(false)
    var rows = await ensureRows()
    var activas = rows.filter(function (r) {
      return r.estado !== 'cerrada' && r.estado !== 'servicio_pausado'
    })
    var totalFalta = activas.reduce(function (a, r) {
      return a + (Number(r.falta) || 0)
    }, 0)
    var morosos = activas.filter(function (r) {
      return r.estado === 'moroso'
    }).length
    var configured = freqsOf(fc).length > 0 && (hasModal(fc, 'totales') || hasModal(fc, 'parciales'))

    var wrap = document.getElementById('apli-deudas-ledger')
    if (!wrap) {
      wrap = document.createElement('div')
      wrap.id = 'apli-deudas-ledger'
      wrap.className = 'mt-4 rounded-2xl border shadow-sm bg-white overflow-hidden'
      wrap.style.borderColor = 'var(--color-border, #e5e7eb)'
      host.appendChild(wrap)
    }

    wrap.innerHTML =
      '<div class="p-4 sm:p-5 border-b space-y-3" style="border-color:var(--color-border,#e5e7eb)">' +
      '<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">' +
      '<div>' +
      '<h3 class="text-lg font-bold text-gray-900">Libro de deudores</h3>' +
      '<p class="text-sm text-gray-500">PIX manda la venta/pago; el asistente registra identidad, monto, cuotas y mora.</p>' +
      '</div>' +
      '<div class="flex items-center gap-3">' +
      '<div class="text-right"><div class="text-[10px] uppercase text-gray-400 font-bold">Por cobrar</div><div class="text-base font-bold text-amber-600">' +
      money(totalFalta) +
      '</div>' +
      (morosos
        ? '<div class="text-[11px] font-bold text-red-600">' + morosos + ' moroso(s)</div>'
        : '') +
      '</div>' +
      '<button type="button" id="apli-deuda-add" class="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-violet-600 hover:bg-violet-700">+ Deudor</button>' +
      '</div></div>' +
      '<div id="apli-deuda-freq-banner" class="rounded-xl border px-3 py-2.5 text-sm ' +
      (configured
        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
        : 'border-amber-200 bg-amber-50 text-amber-900') +
      '">' +
      (configured
        ? '<strong>Frecuencia activa:</strong> ' +
          escapeHtml(freqSummary(fc)) +
          ' <a href="/crm/bolsa-cobros" class="underline font-semibold ml-1">Editar</a>'
        : '<strong>Falta configurar frecuencia.</strong> Ve a <a href="/crm/bolsa-cobros" class="underline font-semibold">Bolsa de Cobros → Frecuencia de Cobros</a>.') +
      '</div>' +
      '<div class="rounded-xl border border-sky-100 bg-sky-50 px-3 py-2 text-xs text-sky-900">' +
      'Recordatorios solo con cobro pendiente: desde <strong>3 días antes</strong> hasta la fecha. Si PIX no notifica pago → pendiente. Si se pasa la fecha → <strong>MOROSO</strong> en CRM.' +
      '</div></div>' +
      '<div id="apli-deuda-form" class="hidden p-4 sm:p-5 bg-violet-50/50 border-b space-y-3" style="border-color:var(--color-border,#e5e7eb)"></div>' +
      '<div class="overflow-x-auto"><table class="w-full text-sm">' +
      '<thead class="bg-gray-50 text-left text-xs uppercase text-gray-500"><tr>' +
      '<th class="px-4 py-3">Deudor</th><th class="px-4 py-3">Canal</th><th class="px-4 py-3">Tipo / Plan</th><th class="px-4 py-3">Total</th><th class="px-4 py-3">Pagado</th><th class="px-4 py-3">Falta</th><th class="px-4 py-3">Vence</th><th class="px-4 py-3">Estado</th><th class="px-4 py-3"></th>' +
      '</tr></thead><tbody id="apli-deuda-tbody"></tbody></table>' +
      (rows.length
        ? ''
        : '<div class="p-8 text-center text-gray-500 text-sm">Aún no hay deudores. PIX enviará ventas aquí, o pulsa <strong>+ Deudor</strong>.</div>') +
      '</div>'

    var tbody = document.getElementById('apli-deuda-tbody')
    rows.forEach(function (r) {
      var cuotaTxt =
        r.numCuotas > 0
          ? ' · ' + (r.cuotasPagadas || 0) + '/' + r.numCuotas + ' cuotas'
          : r.cuota > 0
            ? ' · ' + money(r.cuota)
            : ''
      var tr = document.createElement('tr')
      tr.className = 'border-t hover:bg-gray-50/80'
      tr.style.borderColor = 'var(--color-border,#e5e7eb)'
      tr.innerHTML =
        '<td class="px-4 py-3"><div class="font-semibold text-gray-900">' +
        escapeHtml(fullName(r)) +
        '</div><div class="text-xs text-gray-400">' +
        escapeHtml([r.telefono || r.chatAccountId || '', idDoc(r)].filter(Boolean).join(' · ')) +
        '</div></td>' +
        '<td class="px-4 py-3 text-xs font-semibold text-gray-600">' +
        escapeHtml(canalLabel(r.canal)) +
        '</td>' +
        '<td class="px-4 py-3"><span class="px-2 py-1 rounded-lg text-[11px] font-bold bg-violet-50 text-violet-700">' +
        escapeHtml(tipoLabel(r.tipo) + ' · ' + planLabel(r.plan)) +
        escapeHtml(cuotaTxt) +
        '</span></td>' +
        '<td class="px-4 py-3 font-medium">' +
        money(r.total) +
        '</td>' +
        '<td class="px-4 py-3 text-green-600 font-medium">' +
        money(r.pagado) +
        '</td>' +
        '<td class="px-4 py-3 text-amber-600 font-bold">' +
        money(r.falta) +
        '</td>' +
        '<td class="px-4 py-3 text-xs text-gray-500">' +
        escapeHtml(r.proximoVencimiento || '—') +
        '</td>' +
        '<td class="px-4 py-3"><span class="text-xs font-bold ' +
        estadoClass(r.estado) +
        '">' +
        escapeHtml(estadoLabel(r.estado)) +
        '</span></td>' +
        '<td class="px-4 py-3 text-right whitespace-nowrap">' +
        '<button type="button" data-pay="' +
        escapeAttr(r.id) +
        '" class="text-violet-600 hover:underline text-xs font-semibold mr-3">Abonar</button>' +
        '<button type="button" data-edit="' +
        escapeAttr(r.id) +
        '" class="text-gray-500 hover:underline text-xs font-semibold mr-3">Editar</button>' +
        '<button type="button" data-del="' +
        escapeAttr(r.id) +
        '" class="text-red-500 hover:underline text-xs font-semibold">Eliminar</button>' +
        '</td>'
      tbody.appendChild(tr)
    })

    document.getElementById('apli-deuda-add').onclick = function () {
      openForm(null, fc)
    }
    tbody.querySelectorAll('[data-pay]').forEach(function (btn) {
      btn.onclick = function () {
        abonar(btn.getAttribute('data-pay'), fc)
      }
    })
    tbody.querySelectorAll('[data-edit]').forEach(function (btn) {
      btn.onclick = function () {
        var id = btn.getAttribute('data-edit')
        var row = loadLocal().find(function (x) {
          return x.id === id
        })
        openForm(row || null, fc)
      }
    })
    tbody.querySelectorAll('[data-del]').forEach(function (btn) {
      btn.onclick = function () {
        var id = btn.getAttribute('data-del')
        if (!confirm('¿Eliminar este deudor?')) return
        var next = loadLocal().filter(function (x) {
          return x.id !== id
        })
        saveLocal(next)
        syncRemote(next)
        render(host)
      }
    })
  }

  function openForm(row, fc) {
    var box = document.getElementById('apli-deuda-form')
    if (!box) return
    box.classList.remove('hidden')
    fc = fc || defaultFreq()
    var planOpts = freqsOf(fc)
    if (!planOpts.length) planOpts = ['unico', 'diario', 'mensual', 'anual']
    if (planOpts.indexOf('indefinido') < 0) planOpts = planOpts.concat(['indefinido'])
    if (hasModal(fc, 'parciales') && planOpts.indexOf('parcial') < 0) planOpts.push('parcial')

    var r = row || {
      id: '',
      nombre: '',
      apellidos: '',
      dni: '',
      ruc: '',
      telefono: '',
      canal: 'whatsapp',
      total: '',
      pagado: 0,
      tipo: 'venta',
      plan: preferredPlan(fc),
      cuota: '',
      numCuotas: '',
      nota: '',
    }

    var planHtml = planOpts
      .map(function (p) {
        return (
          '<option value="' +
          p +
          '"' +
          (r.plan === p ? ' selected' : '') +
          '>' +
          planLabel(p) +
          '</option>'
        )
      })
      .join('')

    var cuotaDef = r.cuota || r.montoCuota || (r.total ? suggestedCuota(fc, r.total) : '')

    box.innerHTML =
      '<div class="text-xs text-violet-800 bg-white/70 border border-violet-100 rounded-lg px-3 py-2">' +
      'Usando frecuencia: <strong>' +
      escapeHtml(freqSummary(fc)) +
      '</strong>. PIX puede llenar estos campos automáticamente.</div>' +
      '<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">' +
      '<label class="text-xs font-bold text-gray-500">Nombre<input id="df-nombre" class="mt-1 w-full px-3 py-2 rounded-xl border text-sm" value="' +
      escapeAttr(r.nombre || '') +
      '"/></label>' +
      '<label class="text-xs font-bold text-gray-500">Apellidos<input id="df-apellidos" class="mt-1 w-full px-3 py-2 rounded-xl border text-sm" value="' +
      escapeAttr(r.apellidos || '') +
      '"/></label>' +
      '<label class="text-xs font-bold text-gray-500">DNI<input id="df-dni" class="mt-1 w-full px-3 py-2 rounded-xl border text-sm" value="' +
      escapeAttr(r.dni || '') +
      '"/></label>' +
      '<label class="text-xs font-bold text-gray-500">RUC<input id="df-ruc" class="mt-1 w-full px-3 py-2 rounded-xl border text-sm" value="' +
      escapeAttr(r.ruc || '') +
      '"/></label>' +
      '<label class="text-xs font-bold text-gray-500">Celular / ID chat<input id="df-tel" class="mt-1 w-full px-3 py-2 rounded-xl border text-sm" value="' +
      escapeAttr(r.telefono || r.chatAccountId || '') +
      '"/></label>' +
      '<label class="text-xs font-bold text-gray-500">Canal<select id="df-canal" class="mt-1 w-full px-3 py-2 rounded-xl border text-sm">' +
      ['whatsapp', 'instagram', 'messenger', 'telegram', 'sms']
        .map(function (c) {
          return (
            '<option value="' +
            c +
            '"' +
            ((r.canal || 'whatsapp') === c ? ' selected' : '') +
            '>' +
            canalLabel(c) +
            '</option>'
          )
        })
        .join('') +
      '</select></label>' +
      '<label class="text-xs font-bold text-gray-500">Tipo<select id="df-tipo" class="mt-1 w-full px-3 py-2 rounded-xl border text-sm">' +
      ['venta', 'servicio', 'prestamo']
        .map(function (t) {
          return (
            '<option value="' +
            t +
            '"' +
            ((r.tipo || 'venta') === t ? ' selected' : '') +
            '>' +
            tipoLabel(t) +
            '</option>'
          )
        })
        .join('') +
      '</select></label>' +
      '<label class="text-xs font-bold text-gray-500">Deuda / préstamo total (S/)<input id="df-total" type="number" min="0" step="0.01" class="mt-1 w-full px-3 py-2 rounded-xl border text-sm" value="' +
      escapeAttr(r.total === '' || r.total == null ? '' : r.total) +
      '"/></label>' +
      '<label class="text-xs font-bold text-gray-500">Plan<select id="df-plan" class="mt-1 w-full px-3 py-2 rounded-xl border text-sm">' +
      planHtml +
      '</select></label>' +
      '<label class="text-xs font-bold text-gray-500">Nº cuotas (préstamo)<input id="df-num-cuotas" type="number" min="0" step="1" class="mt-1 w-full px-3 py-2 rounded-xl border text-sm" value="' +
      escapeAttr(r.numCuotas || '') +
      '"/></label>' +
      '<label class="text-xs font-bold text-gray-500">Monto cuota (S/)<input id="df-cuota" type="number" min="0" step="0.01" class="mt-1 w-full px-3 py-2 rounded-xl border text-sm" value="' +
      escapeAttr(cuotaDef || '') +
      '"/></label>' +
      '<label class="text-xs font-bold text-gray-500">Nota<input id="df-nota" class="mt-1 w-full px-3 py-2 rounded-xl border text-sm" value="' +
      escapeAttr(r.nota || '') +
      '"/></label>' +
      '</div>' +
      '<div class="flex gap-2 pt-1">' +
      '<button type="button" id="df-save" class="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-violet-600 hover:bg-violet-700">Guardar</button>' +
      '<button type="button" id="df-cancel" class="px-4 py-2 rounded-xl text-sm font-semibold text-gray-600 bg-white border hover:bg-gray-50">Cancelar</button>' +
      '</div>'

    var totalInput = document.getElementById('df-total')
    var numCuotasInput = document.getElementById('df-num-cuotas')
    function recalcCuota() {
      var t = Number(totalInput.value) || 0
      var n = Number(numCuotasInput.value) || 0
      if (n > 0 && t > 0) {
        document.getElementById('df-cuota').value = String(Math.round((t / n) * 100) / 100)
        return
      }
      var sug = suggestedCuota(fc, t)
      if (sug > 0) document.getElementById('df-cuota').value = String(sug)
    }
    totalInput.addEventListener('change', recalcCuota)
    numCuotasInput.addEventListener('change', recalcCuota)
    document.getElementById('df-tipo').addEventListener('change', function () {
      if (document.getElementById('df-tipo').value === 'servicio') {
        document.getElementById('df-plan').value = 'indefinido'
      }
    })

    document.getElementById('df-cancel').onclick = function () {
      box.classList.add('hidden')
      box.innerHTML = ''
    }
    document.getElementById('df-save').onclick = function () {
      var nombre = (document.getElementById('df-nombre').value || '').trim()
      var total = Number(document.getElementById('df-total').value)
      if (!nombre) {
        alert('Ingresa el nombre del deudor')
        return
      }
      if (!(total > 0)) {
        alert('Ingresa el monto total')
        return
      }
      var rows = loadLocal()
      var now = new Date().toISOString()
      var tipo = document.getElementById('df-tipo').value
      var plan = document.getElementById('df-plan').value
      if (tipo === 'servicio') plan = 'indefinido'
      var numCuotas = Number(document.getElementById('df-num-cuotas').value) || 0
      var cuota =
        Number(document.getElementById('df-cuota').value) ||
        (numCuotas > 0 ? Math.round((total / numCuotas) * 100) / 100 : suggestedCuota(fc, total) || 0)
      var tel = (document.getElementById('df-tel').value || '').trim()
      var base = {
        nombre: nombre,
        apellidos: (document.getElementById('df-apellidos').value || '').trim(),
        dni: (document.getElementById('df-dni').value || '').trim(),
        ruc: (document.getElementById('df-ruc').value || '').trim(),
        telefono: tel,
        canal: document.getElementById('df-canal').value || 'whatsapp',
        chatAccountId: tel,
        total: total,
        tipo: tipo,
        plan: plan,
        cuota: cuota,
        montoCuota: cuota,
        numCuotas: numCuotas,
        nota: (document.getElementById('df-nota').value || '').trim(),
        updatedAt: now,
        source: (r && r.source) || 'manual',
      }
      var next
      if (r.id) {
        next = rows.map(function (x) {
          if (x.id !== r.id) return x
          return normalize(
            Object.assign({}, x, base, {
              id: x.id,
              pagado: Number(x.pagado) || 0,
              cuotasPagadas: Number(x.cuotasPagadas) || 0,
              pagos: x.pagos || [],
              createdAt: x.createdAt || now,
              estado: x.estado || (tipo === 'servicio' ? 'servicio_activo' : 'pendiente'),
              proximoVencimiento: x.proximoVencimiento || '',
            })
          )
        })
      } else {
        var due = new Date()
        if (plan === 'diario') due.setDate(due.getDate() + 1)
        else if (plan === 'anual') due.setFullYear(due.getFullYear() + 1)
        else if (plan === 'unico') due.setDate(due.getDate() + 7)
        else due.setMonth(due.getMonth() + 1)
        next = rows.concat([
          normalize(
            Object.assign({}, base, {
              id: uid(),
              pagado: 0,
              cuotasPagadas: 0,
              pagos: [],
              createdAt: now,
              estado: tipo === 'servicio' ? 'servicio_activo' : 'pendiente',
              proximoVencimiento: due.toISOString().slice(0, 10),
              pixPaidCurrentPeriod: false,
            })
          ),
        ])
      }
      saveLocal(next)
      syncRemote(next)
      var host = findSection()
      if (host) render(host)
    }
  }

  function abonar(id, fc) {
    var rows = loadLocal()
    var row = rows.find(function (x) {
      return x.id === id
    })
    if (!row) return
    fc = fc || defaultFreq()
    var falta = Number(row.falta) || 0
    if (!(falta > 0) && row.tipo !== 'servicio') {
      alert('Esta deuda ya está liquidada')
      return
    }
    if (row.tipo === 'servicio' && !(falta > 0)) falta = Number(row.montoCuota || row.cuota) || 0

    var allowTotal = hasModal(fc, 'totales')
    var allowPartial = hasModal(fc, 'parciales')
    var maxParcial = topeParcial(fc, row.total)
    if (allowPartial && !(maxParcial > 0) && Number(row.cuota) > 0) maxParcial = Number(row.cuota)

    var hint = 'Falta: ' + money(falta)
    if (row.numCuotas > 0) hint += ' · cuota ' + ((Number(row.cuotasPagadas) || 0) + 1) + '/' + row.numCuotas
    if (allowPartial && maxParcial > 0) {
      hint += ' · tope parcial ' + money(Math.min(maxParcial, falta))
    }
    if (allowTotal && !allowPartial) hint += ' · solo cobro total'

    var def = ''
    if (row.numCuotas > 0 && Number(row.montoCuota || row.cuota) > 0)
      def = String(Math.min(Number(row.montoCuota || row.cuota), falta || Number(row.montoCuota || row.cuota)))
    else if (allowPartial && maxParcial > 0) def = String(Math.min(maxParcial, falta))
    else if (allowTotal) def = String(falta)
    else if (row.cuota > 0) def = String(Math.min(row.cuota, falta))

    var raw = prompt('Monto del abono (S/). ' + hint, def)
    if (raw == null) return
    var monto = Number(String(raw).replace(',', '.'))
    if (!(monto > 0)) {
      alert('Monto inválido')
      return
    }
    if (row.tipo !== 'servicio' && monto > falta + 0.001) {
      alert('El abono no puede ser mayor a lo que falta (' + money(falta) + ')')
      return
    }

    var isFull = Math.abs(monto - falta) < 0.01
    if (!allowPartial && allowTotal && !isFull && row.tipo !== 'servicio') {
      alert('Con la frecuencia actual solo se admiten cobros totales: ' + money(falta))
      return
    }
    if (allowPartial && !isFull && maxParcial > 0 && monto > maxParcial + 0.001) {
      alert('El tope de cobro parcial es ' + money(maxParcial))
      return
    }
    if (!allowPartial && !allowTotal) {
      alert('Configura totales y/o parciales en Frecuencia de Cobros y guarda.')
      return
    }

    var now = new Date().toISOString()
    var next = rows.map(function (x) {
      if (x.id !== id) return x
      var pagos = (x.pagos || []).concat([
        {
          id: uid(),
          monto: monto,
          fecha: now.slice(0, 10),
          nota: isFull ? 'Cobro total' : 'Abono · ' + planLabel(x.plan),
        },
      ])
      var pagado = (Number(x.pagado) || 0) + monto
      var cuotasPagadas = Number(x.cuotasPagadas) || 0
      if (x.numCuotas > 0 || x.plan === 'diario' || x.plan === 'mensual' || x.plan === 'anual') {
        cuotasPagadas += 1
      }
      var due = x.proximoVencimiento || ''
      if (x.tipo === 'servicio' || (x.numCuotas > 0 && cuotasPagadas < x.numCuotas)) {
        var d = new Date()
        if (x.plan === 'diario') d.setDate(d.getDate() + 1)
        else if (x.plan === 'anual') d.setFullYear(d.getFullYear() + 1)
        else d.setMonth(d.getMonth() + 1)
        due = d.toISOString().slice(0, 10)
      }
      return normalize({
        id: x.id,
        nombre: x.nombre,
        apellidos: x.apellidos,
        dni: x.dni,
        ruc: x.ruc,
        telefono: x.telefono,
        canal: x.canal,
        chatAccountId: x.chatAccountId,
        total: x.total,
        pagado: pagado,
        tipo: x.tipo,
        plan: x.plan,
        cuota: x.cuota,
        montoCuota: x.montoCuota || x.cuota,
        numCuotas: x.numCuotas,
        cuotasPagadas: cuotasPagadas,
        proximoVencimiento: due,
        nota: x.nota,
        pagos: pagos,
        createdAt: x.createdAt,
        updatedAt: now,
        estado: x.tipo === 'servicio' ? 'servicio_activo' : x.estado === 'moroso' ? 'al_dia' : x.estado,
        source: x.source,
        pixPaidCurrentPeriod: true,
      })
    })
    saveLocal(next)
    syncRemote(next)
    var host = findSection()
    if (host) render(host)
  }

  async function tick() {
    if (!isCerebro()) {
      var el = document.getElementById('apli-deudas-ledger')
      if (el) el.remove()
      return
    }
    var host = findSection()
    if (!host) return
    if (!document.getElementById('apli-deudas-ledger')) await render(host)
  }

  window.__apliGetFrecuenciaCobros = getFrecuenciaCobros
  window.__apliRefreshDeudasLedger = function () {
    remoteLoadedAt = 0
    var host = findSection()
    if (host) render(host)
  }

  tick()
  setInterval(tick, 2000)
  window.addEventListener('popstate', function () {
    setTimeout(tick, 200)
  })
  var _push = history.pushState
  history.pushState = function () {
    var r = _push.apply(this, arguments)
    setTimeout(tick, 200)
    return r
  }
  var _replace = history.replaceState
  history.replaceState = function () {
    var r = _replace.apply(this, arguments)
    setTimeout(tick, 200)
    return r
  }
})()
