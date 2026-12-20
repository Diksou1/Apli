(function () {
  function path() {
    return String(location.pathname || '')
  }

  function currentKey() {
    var p = path()
    if (/\/ventas\/boleta/i.test(p)) return 'boleta'
    if (/\/ventas\/presentacion/i.test(p)) return 'presentacion'
    if (/\/ventas\/facturacion-finanzas/i.test(p)) return 'other'
    if (/\/ventas\/facturacion/i.test(p)) return 'facturacion'
    if (/\/ventas\/notas/i.test(p)) return 'notas'
    if (/\/ventas\/cotizaciones/i.test(p)) return 'cotizaciones'
    if (/\/ventas\/realizar/i.test(p)) return 'realizar'
    if (/\/ventas\/pedidos-gestion/i.test(p)) return 'other'
    if (/\/ventas\/pedidos/i.test(p)) return 'historial'
    return 'other'
  }

  function isOverlay() {
    var k = currentKey()
    return k === 'boleta' || k === 'presentacion'
  }

  function fold(t) {
    return String(t || '').replace(/\s+/g, ' ').trim()
  }

  function linkKey(a) {
    if (!a || !a.getAttribute) return ''
    if (a.getAttribute('data-apli-boleta-nav')) return 'boleta'
    if (a.id === 'apli-nav-presentacion') return 'presentacion'
    var href = String(a.getAttribute('href') || '')
    if (/\/ventas\/boleta/i.test(href)) return 'boleta'
    if (/\/ventas\/presentacion/i.test(href)) return 'presentacion'
    if (/\/ventas\/facturacion-finanzas/i.test(href)) return 'other'
    if (/\/ventas\/facturacion/i.test(href)) return 'facturacion'
    if (/\/ventas\/notas/i.test(href)) return 'notas'
    if (/\/ventas\/cotizaciones/i.test(href)) return 'cotizaciones'
    if (/\/ventas\/realizar/i.test(href)) return 'realizar'
    if (/\/ventas\/pedidos-gestion/i.test(href)) return 'other'
    if (/\/ventas\/pedidos/i.test(href)) return 'historial'
    var t = fold(a.textContent)
    if (/^Boleta$/i.test(t)) return 'boleta'
    if (/Presentaci/i.test(t)) return 'presentacion'
    if (/Facturaci/i.test(t) && /Electr/i.test(t)) return 'facturacion'
    if (/Notas de Cr/i.test(t)) return 'notas'
    if (/Cotizaciones/i.test(t)) return 'cotizaciones'
    if (/Realizar Venta/i.test(t)) return 'realizar'
    if (/Historial de Ventas/i.test(t)) return 'historial'
    return ''
  }

  function ventasLinks() {
    var list = []
    document.querySelectorAll('a[href*="/ventas/"], [data-apli-boleta-nav], #apli-nav-presentacion').forEach(function (a) {
      if (list.indexOf(a) === -1) list.push(a)
    })
    return list
  }

  function paintOn(el) {
    el.setAttribute('data-apli-one', '1')
    el.style.setProperty('background-color', '#e0f2fe', 'important')
    el.style.setProperty('box-shadow', 'none', 'important')
    el.classList.add('shadow-sm')
    el.setAttribute('aria-current', 'page')
  }

  function paintOff(el, hard) {
    el.removeAttribute('data-apli-one')
    el.removeAttribute('aria-current')
    el.classList.remove('shadow-sm')
    if (hard) {
      el.style.setProperty('background-color', 'transparent', 'important')
      el.style.setProperty('box-shadow', 'none', 'important')
    } else {
      el.style.removeProperty('background-color')
      el.style.removeProperty('box-shadow')
    }
  }

  function syncActive() {
    if (!document.body) return
    var key = currentKey()
    var overlay = isOverlay()
    document.body.classList.toggle('apli-sb-lock', overlay)
    ventasLinks().forEach(function (a) {
      var k = linkKey(a)
      if (!k) return
      if (overlay) {
        if (k === key) paintOn(a)
        else paintOff(a, true)
      } else if (k === 'boleta' || k === 'presentacion') {
        paintOff(a, true)
      } else {
        paintOff(a, false)
      }
    })
  }

  window.__apliSyncSidebarActive = syncActive

  if (window.__apliOnRoute) window.__apliOnRoute(syncActive)
  else {
    window.addEventListener('popstate', syncActive)
    document.addEventListener('click', function () { setTimeout(syncActive, 80) }, true)
  }
  if (window.__apliOnDom) window.__apliOnDom(syncActive)
  syncActive()
})()
