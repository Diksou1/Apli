(function () {
  function fiberOf(el) {
    if (!el) return null
    var keys = Object.keys(el)
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].indexOf('__reactFiber$') === 0 || keys[i].indexOf('__reactInternalInstance$') === 0) {
        return el[keys[i]]
      }
    }
    return null
  }

  function hooksOf(fiber) {
    var out = []
    var s = fiber && fiber.memoizedState
    while (s) {
      out.push(s)
      s = s.next
    }
    return out
  }

  function dispatch(hook, value) {
    if (!hook || !hook.queue || typeof hook.queue.dispatch !== 'function') return false
    hook.queue.dispatch(value)
    return true
  }

  function isFormData(v) {
    return !!(v && typeof v === 'object' && !Array.isArray(v) && 'tipoComprobante' in v && 'formaPago' in v)
  }

  function findVentaFiber() {
    var input = null
    var labels = document.querySelectorAll('label')
    for (var i = 0; i < labels.length; i++) {
      if (/Cliente frecuente/i.test(labels[i].textContent || '')) {
        var wrap = labels[i].closest('div')
        input = wrap && wrap.querySelector('input[type="text"], input:not([type])')
        if (input) break
      }
    }
    if (!input) {
      input = document.querySelector('input[placeholder*="cliente" i], input[placeholder*="Buscar cliente" i]')
    }
    var f = fiberOf(input)
    while (f) {
      var hooks = hooksOf(f)
      if (hooks.length > 10 && hooks.some(function (h) { return isFormData(h.memoizedState) })) {
        return f
      }
      f = f.return
    }
    return null
  }

  function parseFecha(raw) {
    if (!raw) return ''
    var t = String(raw).trim()
    var m = t.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/)
    if (m) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0')
    m = t.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})/)
    if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0')
    return ''
  }

  function normTxt(v) {
    return String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim()
  }

  function aliasColor(color) {
    var c = normTxt(color)
    if (!c) return []
    var grupos = {
      blanco: ['blanco', 'blanca', 'bla', 'white', 'wht'],
      negro: ['negro', 'negra', 'neg', 'black'],
      rojo: ['rojo', 'roja', 'red'],
      azul: ['azul', 'blue'],
      verde: ['verde', 'green'],
      gris: ['gris', 'gray', 'grey'],
      beige: ['beige'],
      rosa: ['rosa', 'pink'],
      celeste: ['celeste'],
      marron: ['marron', 'brown'],
      morado: ['morado', 'lila', 'purple'],
      plata: ['plata', 'silver'],
      oro: ['oro', 'gold']
    }
    for (var k in grupos) {
      if (grupos[k].indexOf(c) >= 0 || c.indexOf(k) === 0) return grupos[k]
    }
    return [c, c.slice(0, 3)]
  }

  function parseDesc(desc) {
    var crudo = String(desc || '').trim()
    var nombre = crudo
    var talla = ''
    var color = ''
    var paren = crudo.match(/\(([^)]+)\)\s*$/)
    var extra = paren ? paren[1] : crudo
    var tm = extra.match(/\bt(?:alla)?\s*[.:]?\s*(\d+(?:\.\d+)?)/i)
    if (tm) talla = tm[1]
    var partes = extra.split(/[-–|]/).map(function (p) { return p.trim() }).filter(Boolean)
    if (partes.length >= 2) color = partes[partes.length - 1].replace(/^(?:color|c)\s*[.:]?\s*/i, '')
    if (!color) {
      var cm = extra.match(/\b(blanc[oa]|negr[oa]|rojo|roja|azul|verde|gris|beige|rosa|celeste|marron|morado|plata|oro)\b/i)
      if (cm) color = cm[1]
    }
    if (paren) nombre = crudo.replace(/\s*\([^)]*\)\s*$/, '').trim()
    return { nombre: nombre, talla: talla, color: color }
  }

  function precioCat(prod) {
    var n = Number((prod && (prod.precio != null ? prod.precio : prod.precioVenta != null ? prod.precioVenta : prod.presentaciones && prod.presentaciones[0] && prod.presentaciones[0].precioVenta)) || 0)
    return isFinite(n) ? n : 0
  }

  function varianteCat(prod, talla, color) {
    var vars = (prod && (prod.variantesStock || prod.variantes)) || []
    if (!vars.length) return null
    var aliases = aliasColor(color)
    var t = String(talla || '')
    var okT = function (v) { return !t || String(v.talla || '') === t || String(v.talla || '').replace(/^t\s*/i, '') === t }
    var okC = function (v) {
      if (!aliases.length) return true
      var vc = normTxt(v.color)
      return aliases.some(function (a) { return vc === a || vc.indexOf(a) >= 0 || a.indexOf(vc) >= 0 })
    }
    return vars.filter(function (v) { return okT(v) && okC(v) })[0]
      || vars.filter(function (v) { return okT(v) })[0]
      || null
  }

  function emparejar(descripcion, precioOcr, catalogo) {
    var parsed = parseDesc(descripcion)
    var objetivo = normTxt(parsed.nombre)
    var lista = Array.isArray(catalogo) ? catalogo : []
    var descN = normTxt(descripcion)
    var exactos = lista.filter(function (p) { return normTxt(p.nombre) === objetivo })
    var cands = exactos.length ? exactos : lista.filter(function (p) {
      var n = normTxt(p.nombre)
      return n && objetivo && (objetivo === n || objetivo.indexOf(n) === 0 || n.indexOf(objetivo) === 0)
    })
    if (!cands.length) {
      cands = lista.filter(function (p) {
        var n = normTxt(p.nombre)
        return n && n.length >= 4 && descN.indexOf(n) >= 0
      })
    }
    if (!cands.length) return { producto: null, variante: null, nombreExacto: parsed.nombre, talla: parsed.talla, color: parsed.color }
    var mejor = cands[0]
    var mejorScore = -1
    cands.forEach(function (prod) {
      var score = exactos.indexOf(prod) >= 0 ? 100 : 40
      var pp = precioCat(prod)
      if (precioOcr > 0 && pp > 0) {
        var diff = Math.abs(pp - precioOcr)
        if (diff < 0.05) score += 90
        else if (diff < 1) score += 50
        else score -= Math.min(80, diff)
      }
      var codigo = normTxt(prod.codigoInterno || prod.codigo || prod.codigoBarra || '')
      var aliases = aliasColor(parsed.color)
      if (aliases.some(function (a) { return a.length >= 2 && (codigo.indexOf(a) >= 0 || normTxt(prod.nombre).indexOf(a) >= 0) })) score += 45
      if (parsed.talla && (codigo.indexOf('t' + parsed.talla) >= 0 || codigo.indexOf(parsed.talla) >= 0)) score += 25
      if (varianteCat(prod, parsed.talla, parsed.color)) score += 35
      if (score > mejorScore) { mejorScore = score; mejor = prod }
    })
    return {
      producto: mejor,
      variante: varianteCat(mejor, parsed.talla, parsed.color),
      nombreExacto: (mejor && mejor.nombre) || parsed.nombre,
      talla: parsed.talla,
      color: parsed.color
    }
  }

  function findCatalog(hooks) {
    var best = []
    for (var i = 0; i < hooks.length; i++) {
      var v = hooks[i].memoizedState
      if (!Array.isArray(v) || !v.length) continue
      var ok = 0
      for (var j = 0; j < v.length && j < 20; j++) {
        var p = v[j]
        if (p && p.nombre && (p.codigoInterno || p.codigoBarra || p.variantesStock) && !p.productoOriginal) ok++
      }
      if (ok > 0 && v.length > best.length) best = v
    }
    return best
  }

  function normData(data, catalogo) {
    data = data || {}
    var nombre = String(data.razonSocial || data.cliente || data.nombreCliente || '').trim()
    var ruc = String(data.ruc || data.numeroDocumento || '').replace(/\D/g, '')
    var fecha = parseFecha(data.fecha)
    var forma = String(data.formaPago || data.condicion || '').toLowerCase().indexOf('cred') >= 0 ? 'Credito' : 'Contado'
    var tipo = ruc.length === 11 ? 'FACTURA' : ruc.length === 8 ? 'BOLETA' : 'NOTA VENTA'
    var nombreExacto = ''
    var productoPanel = null
    var variantePanel = null
    var items = (Array.isArray(data.productos) ? data.productos : []).map(function (p, idx) {
      var desc = String((p && (p.descripcion || p.nombre || p.producto)) || '').trim()
      if (!desc) return null
      var precio = Number((p && (p.precioUnitario != null ? p.precioUnitario : p.precio != null ? p.precio : p.pUnitario)) || 0) || 0
      var cant = Number((p && (p.cantidad != null ? p.cantidad : p.cant)) || 1) || 1
      var sin = precio - precio * 0.1525
      var match = emparejar(desc, precio, catalogo)
      var cat = match.producto
      if (!cat) return null
      var variante = match.variante || ((match.talla || match.color) ? { talla: match.talla || '', color: match.color || '' } : null)
      if (!nombreExacto) {
        nombreExacto = cat.nombre
        productoPanel = cat
        variantePanel = variante
      }
      return {
        id: cat.id,
        nombre: cat.nombre,
        codigo: cat.codigoInterno || cat.codigo || '',
        cantidad: cant,
        precio: precio,
        precioSinImpuesto: sin,
        subtotal: Math.max(0, sin * cant),
        descuento: 0,
        descuentoPorcentaje: 0,
        presentacion: 'Unidad',
        variante: variante,
        talla: (variante && variante.talla) || match.talla || null,
        color: (variante && variante.color) || match.color || null,
        costoUnitario: cat.precioCompra || cat.costoUnitario || 0,
        productoOriginal: cat
      }
    }).filter(Boolean)
    return {
      nombre: nombre,
      ruc: ruc,
      fecha: fecha,
      forma: forma,
      tipo: tipo,
      items: items,
      numero: data.numeroFactura || '',
      nombreExacto: nombreExacto,
      productoPanel: productoPanel,
      variantePanel: variantePanel
    }
  }

  function readModalDom() {
    var modal = null
    var nodes = document.querySelectorAll('h2, h3')
    for (var i = 0; i < nodes.length; i++) {
      if (/Datos Extraídos/i.test(nodes[i].textContent || '')) {
        modal = nodes[i].closest('.fixed, [class*="fixed"]') || nodes[i].closest('div')
        break
      }
    }
    if (!modal) return null
    var valOf = function (re) {
      var labs = modal.querySelectorAll('label')
      for (var j = 0; j < labs.length; j++) {
        if (re.test(labs[j].textContent || '')) {
          var box = labs[j].parentElement
          var inp = box && box.querySelector('input')
          if (inp) return inp.value
        }
      }
      return ''
    }
    var productos = []
    var rows = modal.querySelectorAll('tbody tr')
    rows.forEach(function (tr) {
      var ins = tr.querySelectorAll('input')
      if (ins.length >= 3) {
        productos.push({
          cantidad: ins[0].value,
          descripcion: ins[1].value,
          precioUnitario: ins[2].value,
          total: ins[3] ? ins[3].value : ''
        })
      }
    })
    return {
      ruc: valOf(/RUC|DNI/i),
      fecha: valOf(/Fecha/i),
      razonSocial: valOf(/Razón Social|Cliente/i),
      productos: productos,
      subtotal: valOf(/^Subtotal/i),
      igv: valOf(/IGV|Impuesto/i),
      total: valOf(/TOTAL/i)
    }
  }

  function fillVenta(data) {
    if (!/\/ventas\/realizar/i.test(location.pathname)) {
      return false
    }
    var fiber = findVentaFiber()
    if (!fiber) {
      console.warn('[OCR venta] No se encontró el formulario de venta')
      return false
    }
    var hooks = hooksOf(fiber)
    var parsed = normData(data, findCatalog(hooks))
    var formIdx = -1
    for (var i = 0; i < hooks.length; i++) {
      if (isFormData(hooks[i].memoizedState)) { formIdx = i; break }
    }
    if (formIdx < 0) return false

    var cartIdx = -1
    if (hooks[0] && hooks[0].memoizedState instanceof Date && hooks[3] && Array.isArray(hooks[3].memoizedState)) {
      cartIdx = 3
    }
    if (cartIdx < 0) {
      for (var j = 0; j < hooks.length - 2; j++) {
        if (Array.isArray(hooks[j].memoizedState) && typeof hooks[j + 1].memoizedState === 'boolean' && typeof hooks[j + 2].memoizedState === 'boolean') {
          cartIdx = j
          break
        }
      }
    }

    var searchIdx = -1
    var clienteIdx = -1
    var clientesArr = []
    for (var k = 0; k < hooks.length; k++) {
      var val = hooks[k].memoizedState
      if (searchIdx < 0 && typeof val === 'string' && k > 5) searchIdx = k
      if (Array.isArray(val) && val.some(function (c) { return c && (c.numeroDocumento || c.razonSocial || c.nombres) })) {
        clientesArr = val
      }
      if (clienteIdx < 0 && k > 8 && (val === null || (val && typeof val === 'object' && !Array.isArray(val) && !isFormData(val) && (val.id || val.nombres || val.nombre)))) {
        clienteIdx = k
      }
    }

    if (parsed.nombre || parsed.ruc) {
      var q = parsed.nombre.toLowerCase()
      var found = clientesArr.find(function (c) {
        var full = String((c.nombres || c.nombre || '') + ' ' + (c.apellidos || '')).trim().toLowerCase()
        var rz = String(c.razonSocial || '').toLowerCase()
        var doc = String(c.numeroDocumento || c.documento || '').replace(/\D/g, '')
        return (parsed.ruc && doc === parsed.ruc) || (q && (rz === q || full === q || rz.indexOf(q) >= 0 || full.indexOf(q) >= 0))
      })
      var cliente = found || {
        id: 'temp_' + Date.now(),
        nombres: parsed.nombre || parsed.ruc,
        nombre: parsed.nombre || parsed.ruc,
        razonSocial: parsed.nombre,
        numeroDocumento: parsed.ruc,
        tipoDocumento: parsed.ruc.length === 11 ? 'RUC' : parsed.ruc.length === 8 ? 'DNI' : '',
        direccionPrincipal: data.direccion || data.direccionCliente || ''
      }
      if (searchIdx >= 0) dispatch(hooks[searchIdx], cliente.nombres || parsed.nombre)
      if (clienteIdx >= 0) dispatch(hooks[clienteIdx], cliente)
    }

    if (cartIdx >= 0 && parsed.items.length) dispatch(hooks[cartIdx], parsed.items)

    var stringIdxs = []
    var prodSelIdx = -1
    for (var s = 0; s < hooks.length; s++) {
      if (typeof hooks[s].memoizedState === 'string') stringIdxs.push(s)
      var cur = hooks[s].memoizedState
      var nxt = hooks[s + 1] && hooks[s + 1].memoizedState
      if (prodSelIdx < 0 && nxt === '1' && (cur === null || (cur && typeof cur === 'object' && !Array.isArray(cur) && cur.nombre && !isFormData(cur)))) {
        prodSelIdx = s
      }
    }
    if (stringIdxs.length >= 2) dispatch(hooks[stringIdxs[1]], '')
    if (prodSelIdx >= 0) {
      dispatch(hooks[prodSelIdx], null)
      if (hooks[prodSelIdx + 11]) dispatch(hooks[prodSelIdx + 11], null)
      if (hooks[prodSelIdx + 12]) dispatch(hooks[prodSelIdx + 12], null)
    }

    var applyForm = function () {
      dispatch(hooks[formIdx], function (prev) {
        prev = prev || {}
        return Object.assign({}, prev, {
          fecha: parsed.fecha || prev.fecha,
          fechaEntrega: parsed.fecha || prev.fechaEntrega,
          formaPago: parsed.forma || prev.formaPago,
          tipoComprobante: parsed.tipo || prev.tipoComprobante,
          numeroOrdenCompra: parsed.numero || prev.numeroOrdenCompra || '',
          anotacion: 'Datos extraídos automáticamente mediante OCR.',
          cliente: parsed.nombre || prev.cliente,
          clienteId: prev.clienteId
        })
      })
    }
    applyForm()
    setTimeout(applyForm, 80)
    return parsed.items.length > 0
  }

  window.__apliFillVentaFromOCR = function (data) {
    try {
      var ok = fillVenta(data || readModalDom() || {})
      if (ok) {
        setTimeout(function () {
          if (!document.body.innerText.includes('No hay productos agregados')) return
          fillVenta(data || readModalDom() || {})
        }, 50)
      }
      return ok
    } catch (err) {
      console.error('[OCR venta]', err)
      return false
    }
  }

  document.addEventListener('click', function (ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest('button') : null
    if (!btn) return
    if (!/Usar Datos en Venta/i.test(btn.textContent || '')) return
    var data = readModalDom()
    if (data) window.__apliFillVentaFromOCR(data)
  }, true)
})()
