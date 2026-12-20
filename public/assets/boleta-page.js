(function () {
  var PROJECT = 'cubic-9dfb1'
  var API_KEY = 'AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA'
  var LIMITE = 700

  function onPage() {
    return /\/ventas\/boleta/i.test(location.pathname || '')
  }

  function companyId() {
    try {
      var c = JSON.parse(localStorage.getItem('company') || 'null')
      if (!c) return ''
      return String(c.firestore_company_id || c.erp_company_id || c.iconos_company_id || c.id || c.companyId || '')
    } catch (e) { return '' }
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
      else if (v.timestampValue) out[k] = v.timestampValue.slice(0, 10)
      else if (v.mapValue && v.mapValue.fields) out[k] = unwrap(v.mapValue.fields)
      else if (v.arrayValue && v.arrayValue.values) {
        out[k] = v.arrayValue.values.map(function (item) {
          if (item.mapValue) return unwrap(item.mapValue.fields)
          if (item.stringValue != null) return item.stringValue
          return null
        })
      }
    })
    return out
  }

  function tipoNorm(v) {
    return String((v && v.tipoComprobante) || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim()
  }
  function esFactura(v) { var t = tipoNorm(v); return t.indexOf('FACTURA') !== -1 || t === 'FE' }
  function esBoleta(v) { var t = tipoNorm(v); return t.indexOf('BOLETA') !== -1 || t === 'BE' }
  function clienteVacio(v) {
    var c = String((v && (v.cliente || v.nombreCliente)) || '').trim()
    return !c || /^(clientes?\s+varios|anonimo|anónimo|cliente general|sin cliente|-)$/i.test(c)
  }
  function puedeConvertir(v) {
    if (esFactura(v) || esBoleta(v)) return false
    var t = tipoNorm(v)
    return !t || t.indexOf('NOTA') !== -1 || t === 'NV' || clienteVacio(v)
  }
  function money(n) {
    return 'S/ ' + Number(n || 0).toFixed(2)
  }

  function host() {
    var main = document.querySelector('main')
    if (main) {
      var inner = main.firstElementChild
      return inner || main
    }
    return null
  }

  async function loadVentas(force) {
    if (typeof window.__apliLoadOrders === 'function') return window.__apliLoadOrders(!!force)
    var cid = companyId()
    if (!cid) throw new Error('No hay empresa en sesión')
    var url = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/companies/' + encodeURIComponent(cid) + '/orders?pageSize=300&key=' + API_KEY
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    var timer = setTimeout(function () { if (ctrl) ctrl.abort() }, 10000)
    try {
      var res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined)
      if (!res.ok) throw new Error('No se pudieron cargar las ventas')
      var data = await res.json()
      return (data.documents || []).map(function (doc) {
        var id = String(doc.name || '').split('/').pop()
        var row = unwrap(doc.fields)
        row.id = id
        return row
      })
    } finally { clearTimeout(timer) }
  }

  async function patchBoleta(id, payload) {
    var cid = companyId()
    var mask = Object.keys(payload).join(',')
    var fields = {}
    Object.keys(payload).forEach(function (k) {
      fields[k] = { stringValue: String(payload[k] == null ? '' : payload[k]) }
    })
    var url = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/companies/' + encodeURIComponent(cid) + '/orders/' + encodeURIComponent(id) + '?updateMask.fieldPaths=' + mask.split(',').map(encodeURIComponent).join('&updateMask.fieldPaths=') + '&key=' + API_KEY
    var res = await fetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: fields })
    })
    if (!res.ok) throw new Error('No se pudo guardar la boleta')
    if (typeof window.__apliInvalidateOrders === 'function') window.__apliInvalidateOrders()
  }

  var booting = false
  var bootGen = 0
  var state = { ventas: [], vista: 'convertir', q: '', sel: null }

  function rows() {
    var q = String(state.q || '').toLowerCase()
    return state.ventas.filter(function (v) {
      if (state.vista === 'convertir') {
        if (!puedeConvertir(v) || v.estado === 'Anulada') return false
      } else if (!esBoleta(v)) return false
      if (!q) return true
      return String(v.cliente || '').toLowerCase().indexOf(q) !== -1 ||
        String(v.tipoComprobante || '').toLowerCase().indexOf(q) !== -1 ||
        String(v.vendedor || '').toLowerCase().indexOf(q) !== -1
    })
  }

  function normalizeProductos(v) {
    var raw = (v && (v.productos || v.items || v.detalle || v.productosVenta)) || []
    if (typeof raw === 'string') {
      try { raw = JSON.parse(raw) } catch (e) { raw = [] }
    }
    if (!Array.isArray(raw)) raw = []
    var list = raw.map(function (p) {
      if (!p || typeof p !== 'object') return null
      var nombre = p.nombre || p.descripcion || p.producto || p.name || ''
      var cant = Number(p.cantidad != null ? p.cantidad : p.qty) || 0
      var precio = Number(p.precioUnitario != null ? p.precioUnitario : (p.precio != null ? p.precio : p.price)) || 0
      var sub = p.subtotal != null ? Number(p.subtotal) : (precio * cant)
      return {
        nombre: nombre,
        descripcion: nombre,
        cantidad: cant,
        precioUnitario: precio,
        precio: precio,
        subtotal: sub,
        talla: (p.talla || (p.variante && p.variante.talla) || ''),
        color: (p.color || (p.variante && p.variante.color) || '')
      }
    }).filter(Boolean)
    if (!list.length && Number(v && v.total) > 0) {
      list.push({
        nombre: 'Venta / boleta',
        descripcion: 'Venta / boleta',
        cantidad: 1,
        precioUnitario: Number(v.total) || 0,
        precio: Number(v.total) || 0,
        subtotal: Number(v.total) || 0
      })
    }
    return list
  }

  function plantillaBoletaActiva() {
    try {
      var b = localStorage.getItem('apli_plantilla_boleta') || ''
      if (b) return b
      var list = window.PLANTILLAS_BOLETA_VISUAL || []
      if (list[0] && list[0].nombre) {
        localStorage.setItem('apli_plantilla_boleta', list[0].nombre)
        return list[0].nombre
      }
    } catch (e) {}
    return 'Boleta Amarilla'
  }

  function descargarBoleta(v) {
    if (!v) return
    if (typeof window.abrirImpresoraPlantilla !== 'function') {
      alert('Recarga la página e intenta de nuevo.')
      return
    }
    var productos = normalizeProductos(v)
    var plantilla = plantillaBoletaActiva()
    var ok = window.abrirImpresoraPlantilla({
      id: v.id,
      cliente: v.cliente || v.nombreCliente || 'Clientes Varios',
      nombreCliente: v.nombreCliente || v.cliente || 'Clientes Varios',
      fecha: v.fecha,
      tipoComprobante: 'BOLETA',
      docTipo: 'boleta',
      productos: productos,
      items: productos,
      subtotal: v.subtotal != null ? v.subtotal : v.baseImponible,
      baseImponible: v.baseImponible != null ? v.baseImponible : v.subtotal,
      impuesto: v.impuesto,
      total: v.total,
      vendedor: v.vendedor,
      formaPago: v.formaPago || v.pago || 'Contado',
      local: v.local || v.localNombre,
      almacen: v.almacen || v.almacenNombre,
      estiloVisual: plantilla,
      plantillaPdf: plantilla
    }, { estiloVisual: plantilla }, { docTipo: 'boleta', estilo: plantilla })
    if (!ok) alert('Aplica una plantilla de boleta en Ventas POS / Online → Presentación (pestaña Boleta).')
  }

  function render() {
    var el = document.getElementById('apli-boleta-root')
    if (!el) return
    var convertibles = state.ventas.filter(function (v) { return puedeConvertir(v) && v.estado !== 'Anulada' })
    var emitidas = state.ventas.filter(esBoleta)
    var needId = convertibles.filter(function (v) { return Number(v.total || 0) >= LIMITE }).length
    var anon = convertibles.filter(function (v) { return Number(v.total || 0) < LIMITE }).length
    var list = rows()
    var body = list.map(function (v) {
      var btn = state.vista === 'convertir'
        ? '<button data-conv="' + v.id + '" class="px-3 py-1.5 bg-indigo-600 text-white text-xs font-bold rounded">Convertir a boleta</button>'
        : '<div style="display:flex;gap:6px;justify-content:center;align-items:center">' +
          '<button data-ver="' + v.id + '" title="Ver detalle" style="padding:4px 6px;border:0;background:transparent;color:#2563eb;cursor:pointer">Ver</button>' +
          '</div>'
      return '<tr class="border-t">' +
        '<td class="px-4 py-3 text-sm">' + (v.fecha || '-') + '</td>' +
        '<td class="px-4 py-3 text-sm font-medium">' + (v.tipoComprobante || 'NOTA VENTA') + '</td>' +
        '<td class="px-4 py-3 text-sm">' + (v.cliente || 'Sin cliente') + '</td>' +
        '<td class="px-4 py-3 text-sm">' + (v.vendedor || '-') + '</td>' +
        '<td class="px-4 py-3 text-sm text-right font-semibold">' + money(v.total) + '</td>' +
        '<td class="px-4 py-3 text-sm">' + (v.estado || 'Pendiente') + '</td>' +
        '<td class="px-4 py-3 text-center">' + btn + '</td></tr>'
    }).join('')
    if (!body) {
      body = '<tr><td colspan="7" class="px-4 py-8 text-center text-sm text-gray-500">' +
        (state.vista === 'convertir' ? 'No hay notas de venta pendientes de convertir a boleta' : 'No hay boletas emitidas') +
        '</td></tr>'
    }
    var modal = ''
    if (state.sel) {
      var v = state.sel
      var req = Number(v.total || 0) >= LIMITE
      if (v.soloVer) {
        modal = '<div id="apli-boleta-modal" style="position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:90;display:flex;align-items:flex-end;justify-content:center">' +
          '<div style="background:#fff;width:100%;max-width:32rem;border-radius:16px 16px 0 0;padding:20px">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><b>Detalle de boleta</b><button id="apli-boleta-x">✕</button></div>' +
          '<p class="text-sm"><b>' + (v.tipoComprobante || 'BOLETA') + '</b> · ' + (v.fecha || '-') + '</p>' +
          '<p class="text-sm">Cliente: <b>' + (v.cliente || 'Clientes Varios') + '</b></p>' +
          '<p class="text-sm">Total: <b>' + money(v.total) + '</b></p>' +
          '<div style="display:flex;gap:8px;margin-top:16px">' +
          '<button id="apli-boleta-cancel" class="flex-1 border rounded py-2">Cerrar</button>' +
          '<button id="apli-boleta-dl" class="flex-1 bg-green-600 text-white rounded py-2 font-bold">Descargar PDF</button>' +
          '</div></div></div>'
      } else {
      modal = '<div id="apli-boleta-modal" style="position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:90;display:flex;align-items:flex-end;justify-content:center">' +
        '<div style="background:#fff;width:100%;max-width:32rem;border-radius:16px 16px 0 0;padding:20px">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><b>Convertir nota de venta a boleta</b><button id="apli-boleta-x">✕</button></div>' +
        '<p class="text-sm">Total: <b>' + money(v.total) + '</b> · ' + (req ? 'Identificación obligatoria (≥ S/ 700)' : 'Puede emitirse como Clientes Varios') + '</p>' +
        '<label class="block text-xs font-bold mt-3">Tipo de documento</label>' +
        '<select id="apli-bol-tdoc" class="w-full border rounded px-3 py-2"><option>DNI</option><option>CE</option><option>PASAPORTE</option><option>CEDULA</option></select>' +
        '<label class="block text-xs font-bold mt-3">Número</label>' +
        '<input id="apli-bol-num" class="w-full border rounded px-3 py-2" placeholder="' + (req ? 'Obligatorio' : 'Opcional') + '">' +
        '<label class="block text-xs font-bold mt-3">Apellidos y nombres</label>' +
        '<input id="apli-bol-nom" class="w-full border rounded px-3 py-2" placeholder="' + (req ? 'Obligatorio' : 'Clientes Varios') + '">' +
        '<div style="display:flex;gap:8px;margin-top:16px">' +
        '<button id="apli-boleta-cancel" class="flex-1 border rounded py-2">Cancelar</button>' +
        '<button id="apli-boleta-ok" class="flex-1 bg-indigo-600 text-white rounded py-2 font-bold">Emitir boleta</button>' +
        '</div></div></div>'
      }
    }
    el.innerHTML =
      '<div class="space-y-6 p-4 sm:p-6">' +
      '<div><h1 class="text-3xl font-bold">Boleta</h1><p class="text-sm mt-1 text-gray-500">Convierte notas de venta a boleta electrónica. No se convierte de factura a boleta ni de boleta a factura.</p></div>' +
      '<div class="grid grid-cols-2 md:grid-cols-4 gap-3">' +
      '<div class="border rounded-lg p-4"><p class="text-sm text-gray-500">Por convertir</p><p class="text-2xl font-bold">' + convertibles.length + '</p></div>' +
      '<div class="border rounded-lg p-4"><p class="text-sm text-gray-500">Boletas emitidas</p><p class="text-2xl font-bold text-blue-600">' + emitidas.length + '</p></div>' +
      '<div class="border rounded-lg p-4"><p class="text-sm text-gray-500">Requieren DNI (≥ S/ 700)</p><p class="text-2xl font-bold text-amber-600">' + needId + '</p></div>' +
      '<div class="border rounded-lg p-4"><p class="text-sm text-gray-500">Anónimas (&lt; S/ 700)</p><p class="text-2xl font-bold text-green-600">' + anon + '</p></div>' +
      '</div>' +
      '<div class="flex flex-col sm:flex-row gap-3">' +
      '<div class="flex border rounded-lg overflow-hidden">' +
      '<button data-vista="convertir" class="px-4 py-2 text-sm font-semibold ' + (state.vista === 'convertir' ? 'bg-indigo-600 text-white' : '') + '">Notas de venta</button>' +
      '<button data-vista="emitidas" class="px-4 py-2 text-sm font-semibold ' + (state.vista === 'emitidas' ? 'bg-indigo-600 text-white' : '') + '">Boletas emitidas</button>' +
      '</div>' +
      '<input id="apli-boleta-q" value="' + String(state.q || '').replace(/"/g, '&quot;') + '" class="flex-1 border rounded-lg px-3 py-2" placeholder="Buscar por cliente, comprobante o número...">' +
      '</div>' +
      '<div class="border rounded-lg overflow-x-auto"><table class="w-full"><thead><tr>' +
      '<th class="px-4 py-3 text-left text-sm">Fecha</th><th class="px-4 py-3 text-left text-sm">Comprobante</th><th class="px-4 py-3 text-left text-sm">Cliente</th><th class="px-4 py-3 text-left text-sm">Vendedor</th><th class="px-4 py-3 text-right text-sm">Total</th><th class="px-4 py-3 text-left text-sm">Estado</th><th class="px-4 py-3 text-center text-sm">Acciones</th>' +
      '</tr></thead><tbody>' + body + '</tbody></table></div></div>' + modal

    el.querySelectorAll('[data-vista]').forEach(function (b) {
      b.onclick = function () { state.vista = b.getAttribute('data-vista'); render() }
    })
    var qin = document.getElementById('apli-boleta-q')
    if (qin) qin.oninput = function () { state.q = qin.value; render() }
    el.querySelectorAll('[data-conv]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-conv')
        state.sel = state.ventas.filter(function (x) { return x.id === id })[0] || null
        render()
      }
    })
    el.querySelectorAll('[data-ver]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-ver')
        var v = state.ventas.filter(function (x) { return x.id === id })[0]
        if (!v) return
        state.sel = Object.assign({}, v, { soloVer: true })
        render()
      }
    })
    var close = function () { state.sel = null; render() }
    var x = document.getElementById('apli-boleta-x')
    var c = document.getElementById('apli-boleta-cancel')
    if (x) x.onclick = close
    if (c) c.onclick = close
    var dl = document.getElementById('apli-boleta-dl')
    if (dl) dl.onclick = function () { descargarBoleta(state.sel); close() }
    var ok = document.getElementById('apli-boleta-ok')
    if (ok) ok.onclick = function () {
      var v = state.sel
      if (!v) return
      if (esFactura(v)) { alert('No se puede convertir una factura a boleta.'); return }
      if (esBoleta(v)) { alert('Esta venta ya es una boleta.'); return }
      var total = Number(v.total || 0)
      var nom = (document.getElementById('apli-bol-nom') || {}).value || ''
      var num = (document.getElementById('apli-bol-num') || {}).value || ''
      var td = (document.getElementById('apli-bol-tdoc') || {}).value || 'DNI'
      nom = String(nom).trim()
      num = String(num).replace(/\D/g, '')
      if (total >= LIMITE) {
        if (!nom) { alert('Desde S/ 700 es obligatorio el nombre y apellidos del comprador.'); return }
        if (!num) { alert('Desde S/ 700 es obligatorio el número de documento.'); return }
        if (td === 'DNI' && num.length !== 8) { alert('El DNI debe tener 8 dígitos.'); return }
      } else if (!nom) {
        nom = 'Clientes Varios'
        td = ''
        num = ''
      }
      ok.disabled = true
      ok.textContent = 'Convirtiendo...'
      patchBoleta(v.id, {
        tipoComprobante: 'BOLETA',
        cliente: nom,
        nombreCliente: nom,
        tipoDocumento: td,
        numeroDocumento: num,
        convertidoDesde: tipoNorm(v) || 'NOTA VENTA',
        convertidoABoletaEn: new Date().toISOString()
      }).then(function () {
        state.sel = null
        state.vista = 'emitidas'
        return boot(true)
      }).catch(function (e) {
        alert(e.message || 'No se pudo convertir')
        ok.disabled = false
        ok.textContent = 'Emitir boleta'
      })
    }
  }

  function closeBoleta() {
    booting = false
    var old = document.getElementById('apli-boleta-root')
    if (old) old.remove()
    if (typeof window.__apliSetOverlayMode === 'function') window.__apliSetOverlayMode('')
  }

  function ensureRoot() {
    var main = document.querySelector('main')
    if (!main) return null
    var wrap = document.getElementById('apli-boleta-root')
    if (!wrap) {
      wrap = document.createElement('div')
      wrap.id = 'apli-boleta-root'
      main.insertBefore(wrap, main.firstChild)
    } else if (wrap.parentElement !== main) {
      main.insertBefore(wrap, main.firstChild)
    }
    if (typeof window.__apliSetOverlayMode === 'function') window.__apliSetOverlayMode('apli-overlay-boleta')
    return wrap
  }

  async function boot(keep) {
    if (!onPage()) { closeBoleta(); return }
    if (booting && !keep) return
    if (typeof window.__apliCloseFactura === 'function') window.__apliCloseFactura()
    var wrap = ensureRoot()
    if (!wrap) return
    booting = true
    var gen = ++bootGen
    if (!keep || !wrap.querySelector('table')) {
      wrap.innerHTML = '<div class="p-8 text-sm text-gray-500">Cargando boletas...</div>'
    }
    try {
      state.ventas = await loadVentas(!!keep)
      if (gen !== bootGen || !onPage()) return
      ensureRoot()
      render()
    } catch (e) {
      if (gen !== bootGen) return
      wrap = ensureRoot() || wrap
      wrap.innerHTML = '<div class="p-8 text-sm text-red-600">' + (e.name === 'AbortError' ? 'Tiempo agotado. ' : '') + (e.message || 'Error al cargar') +
        ' <button id="apli-boleta-retry" class="underline">Reintentar</button></div>'
      var r = document.getElementById('apli-boleta-retry')
      if (r) r.onclick = function () { booting = false; boot(false) }
    } finally {
      if (gen === bootGen) booting = false
    }
  }

  window.__apliOpenBoleta = function () { boot(false) }
  window.__apliCloseBoleta = closeBoleta

  function syncRoute() {
    if (!onPage()) {
      closeBoleta()
      return
    }
    var wrap = ensureRoot()
    if (!wrap) return
    if (!wrap.querySelector('table') && !booting) boot(false)
    else if (typeof window.__apliSetOverlayMode === 'function') window.__apliSetOverlayMode('apli-overlay-boleta')
  }

  function keepAlive() {
    if (!onPage()) return
    if (!document.querySelector('main')) return
    if (!document.getElementById('apli-boleta-root')) {
      booting = false
      boot(false)
      return
    }
    ensureRoot()
  }

  document.addEventListener('click', function (e) {
    if (!document.getElementById('apli-boleta-root')) return
    var a = e.target && e.target.closest && e.target.closest('a[href]')
    if (!a) return
    if (a.getAttribute('data-apli-boleta-nav') || /\/ventas\/boleta/i.test(a.getAttribute('href') || '')) return
    var href = a.getAttribute('href') || ''
    if (!href || href.charAt(0) === '#' || href.indexOf('javascript:') === 0) return
    closeBoleta()
  }, true)

  if (window.__apliOnRoute) window.__apliOnRoute(syncRoute)
  else window.addEventListener('popstate', syncRoute)
  if (window.__apliOnDom) window.__apliOnDom(keepAlive)

  ;[0, 200, 600, 1200, 2500].forEach(function (ms) {
    setTimeout(function () { if (onPage()) syncRoute() }, ms)
  })
})()
