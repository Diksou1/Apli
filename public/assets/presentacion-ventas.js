(function () {
  var KEY_FACTURA = 'apli_plantilla_factura'
  var KEY_BOLETA = 'apli_plantilla_boleta'
  var tipoActivo = 'factura'

  function plantillas() {
    if (tipoActivo === 'boleta') return window.PLANTILLAS_BOLETA_VISUAL || []
    return window.PLANTILLAS_FACTURA_VISUAL || []
  }

  function leer(key) {
    try { return localStorage.getItem(key) || '' } catch (e) { return '' }
  }

  function listaPorTipo(tipo) {
    if (tipo === 'boleta') return window.PLANTILLAS_BOLETA_VISUAL || []
    return window.PLANTILLAS_FACTURA_VISUAL || []
  }

  function nombreValido(tipo, nombre) {
    if (!nombre) return false
    return listaPorTipo(tipo).some(function (p) {
      return p.nombre === nombre || p.id === nombre || p.estiloVisual === nombre
    })
  }

  /** Siempre hay una seleccionada: la primera si no hay ninguna (o la guardada no existe). */
  function asegurarDefault(tipo) {
    var key = tipo === 'boleta' ? KEY_BOLETA : KEY_FACTURA
    var actual = leer(key)
    if (tipo !== 'boleta' && !actual) actual = leer('cotizacion_plantilla_activa')
    var list = listaPorTipo(tipo)
    if (!list.length) return null
    if (nombreValido(tipo, actual)) {
      var found = list.find(function (p) {
        return p.nombre === actual || p.id === actual || p.estiloVisual === actual
      })
      return found || list[0]
    }
    var first = list[0]
    guardar(tipo, first)
    return first
  }

  function asegurarDefaults() {
    asegurarDefault('factura')
    asegurarDefault('boleta')
  }

  function activaNombre() {
    var t = asegurarDefault(tipoActivo)
    return (t && t.nombre) || ''
  }

  function hideBotonCotizaciones() {
    document.querySelectorAll('button').forEach(function (b) {
      if (b.getAttribute('title') === 'Configurar diseño del PDF') {
        b.style.display = 'none'
      }
    })
  }

  function cloneLinkStyle(src, dest) {
    dest.className = String(src.className || '').replace(/\bshadow-sm\b/g, '')
    dest.style.backgroundColor = 'transparent'
  }

  function setPresActive() {
    if (typeof window.__apliSyncSidebarActive === 'function') window.__apliSyncSidebarActive()
  }

  function isPresentacionOpen() {
    return /\/ventas\/presentacion/i.test(location.pathname || '')
  }

  function injectSidebar() {
    if (document.getElementById('apli-nav-presentacion')) return
    var links = Array.prototype.slice.call(document.querySelectorAll('a[href]'))
    var after = null
    links.forEach(function (a) {
      var href = String(a.getAttribute('href') || '')
      var txt = String(a.textContent || '')
      if (href.indexOf('/ventas/facturacion') !== -1 && href.indexOf('finanzas') === -1) after = a
      if (!after && txt.indexOf('Facturación') !== -1) after = a
    })
    if (!after || !after.parentNode) return
    var a = document.createElement('a')
    a.id = 'apli-nav-presentacion'
    a.href = '/ventas/presentacion'
    cloneLinkStyle(after, a)
    a.innerHTML = '<span style="display:inline-flex;align-items:center;gap:12px">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg>' +
      '<span class="text-sm font-medium">Presentación</span></span>'
    a.addEventListener('click', function (e) {
      e.preventDefault()
      e.stopPropagation()
      if (e.stopImmediatePropagation) e.stopImmediatePropagation()
      try { sessionStorage.setItem('apli_open_presentacion', '1') } catch (err) {}
      try { history.pushState({}, '', '/ventas/presentacion') } catch (err2) {}
      if (typeof window.__apliCloseBoleta === 'function') window.__apliCloseBoleta()
      if (typeof window.__apliCloseFactura === 'function') window.__apliCloseFactura()
      showPage()
      setPresActive()
    }, true)
    after.parentNode.insertBefore(a, after.nextSibling)
  }

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('#apli-nav-presentacion')
    if (!a) return
    e.preventDefault()
    e.stopPropagation()
    if (e.stopImmediatePropagation) e.stopImmediatePropagation()
    try { sessionStorage.setItem('apli_open_presentacion', '1') } catch (err) {}
    try { history.pushState({}, '', '/ventas/presentacion') } catch (err2) {}
    if (typeof window.__apliCloseBoleta === 'function') window.__apliCloseBoleta()
    if (typeof window.__apliCloseFactura === 'function') window.__apliCloseFactura()
    showPage()
    setPresActive()
  }, true)

  function markSidebar() {
    setPresActive()
  }

  function guardar(tipo, t) {
    try {
      localStorage.setItem(tipo === 'boleta' ? KEY_BOLETA : KEY_FACTURA, t.nombre)
      if (tipo !== 'boleta') {
        localStorage.setItem('cotizacion_plantilla_activa', t.nombre)
        localStorage.setItem('apli_plantilla_documento', t.nombre)
        localStorage.setItem('cotizacion_plantilla_preview', t.nombre)
        window.__apliPlantillaPreview = t.nombre
        localStorage.setItem('cotizacion_pdf_config', JSON.stringify({
          elementos: [],
          margen: t.margen || 8,
          colorPrimario: t.colorPrimario || '#2563eb',
          colorSecundario: t.colorSecundario || '#6b7280',
          estiloVisual: t.estiloVisual || null
        }))
        if (window.__apliDatosCotizacion) {
          window.__apliDatosCotizacion.estiloVisual = t.estiloVisual
          window.__apliDatosCotizacion.plantillaPdf = t.nombre
        }
      }
    } catch (e) {}
  }

  function ver(t, tipo) {
    var estilo = window.estiloDesdeNombre ? window.estiloDesdeNombre(t.estiloVisual || t.nombre) : t.estiloVisual
    if (typeof window.abrirImpresoraPlantilla !== 'function') return
    window.abrirImpresoraPlantilla({
      cliente: tipo === 'boleta' ? 'CLIENTE BOLETA' : 'CLIENTE FACTURA',
      fecha: new Date().toISOString(),
      tipoComprobante: tipo === 'boleta' ? 'BOLETA' : 'FACTURA',
      estiloVisual: estilo,
      plantillaPdf: t.nombre,
      productos: [{ nombre: 'Artículo de ejemplo', cantidad: 1, precioUnitario: 100, subtotal: 100 }],
      subtotal: 100,
      impuesto: 18,
      total: 118
    }, { estiloVisual: estilo })
  }

  function pageHtml() {
    var list = plantillas()
    var activa = activaNombre()
    var cards = list.map(function (t) {
      var on = activa === t.nombre
      return '<div class="apli-pres-card" style="border:1px solid ' + (on ? '#3b82f6' : 'var(--color-border,#e5e7eb)') +
        ';border-radius:12px;overflow:hidden;background:var(--color-surface,#fff);' +
        (on ? 'box-shadow:0 0 0 2px #3b82f6;' : '') + '">' +
        (t.preview ? '<img src="' + t.preview + '" alt="' + t.nombre + '" loading="lazy" decoding="async" style="width:100%;height:160px;object-fit:contain;background:#fff;border-bottom:1px solid #e5e7eb">' : '') +
        '<div style="padding:16px"><h5 style="margin:0;font-size:18px;display:flex;gap:8px;align-items:center">' + t.nombre +
        (on ? '<span style="font-size:11px;background:#3b82f6;color:#fff;border-radius:999px;padding:2px 8px">En uso</span>' : '') +
        '</h5><p style="font-size:12px;color:#6b7280;margin:8px 0 16px">Plantilla para ' + (tipoActivo === 'boleta' ? 'boleta' : 'factura') + '</p>' +
        '<div style="display:flex;gap:8px">' +
        '<button data-apli-aplicar="' + t.id + '" style="flex:1;border:0;border-radius:8px;padding:8px 12px;font-weight:600;cursor:pointer;' +
        (on ? 'background:#16a34a;color:#fff' : 'background:#2563eb;color:#fff') + '">' + (on ? 'Seleccionada' : 'Aplicar') + '</button>' +
        '<button data-apli-ver="' + t.id + '" style="border:1px solid #e5e7eb;background:#fff;border-radius:8px;padding:8px 12px;font-weight:600;cursor:pointer">Ver</button>' +
        '</div></div></div>'
    }).join('')
    return '<div style="padding:8px 4px 32px">' +
      '<h1 style="font-size:30px;font-weight:800;margin:0;color:var(--color-text,#111)">Presentación</h1>' +
      '<p style="margin:6px 0 20px;color:var(--color-text-secondary,#6b7280)">Elige la plantilla visual de factura y boleta para Ventas POS / Online.</p>' +
      '<div style="display:inline-flex;border:1px solid var(--color-border,#e5e7eb);border-radius:10px;padding:4px;margin-bottom:20px;background:var(--color-surface,#fff)">' +
      '<button data-apli-tipo="factura" style="padding:8px 16px;border:0;border-radius:8px;font-weight:700;cursor:pointer;' +
      (tipoActivo === 'factura' ? 'background:#2563eb;color:#fff' : 'background:transparent;color:inherit') + '">Factura</button>' +
      '<button data-apli-tipo="boleta" style="padding:8px 16px;border:0;border-radius:8px;font-weight:700;cursor:pointer;' +
      (tipoActivo === 'boleta' ? 'background:#2563eb;color:#fff' : 'background:transparent;color:inherit') + '">Boleta</button>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px">' + cards + '</div></div>'
  }

  function bindPage(host) {
    host.onclick = function (e) {
      var tipoBtn = e.target.closest('[data-apli-tipo]')
      if (tipoBtn) {
        tipoActivo = tipoBtn.getAttribute('data-apli-tipo')
        renderPage()
        return
      }
      var aplicar = e.target.closest('[data-apli-aplicar]')
      if (aplicar) {
        var t = plantillas().find(function (p) { return p.id === aplicar.getAttribute('data-apli-aplicar') })
        if (t) { guardar(tipoActivo, t); renderPage() }
        return
      }
      var verBtn = e.target.closest('[data-apli-ver]')
      if (verBtn) {
        var t2 = plantillas().find(function (p) { return p.id === verBtn.getAttribute('data-apli-ver') })
        if (t2) ver(t2, tipoActivo)
      }
    }
  }

  function mainHost() {
    return document.querySelector('main') || document.getElementById('root')
  }

  function hideSiblings(wrap) {
    var main = mainHost()
    if (!main) return
    for (var i = 0; i < main.children.length; i++) {
      var child = main.children[i]
      if (child === wrap) continue
      child.style.display = 'none'
      child.setAttribute('data-apli-hidden-for-pres', '1')
    }
  }

  function showSiblings() {
    // Quitar clase overlay ANTES: el CSS usa display:none !important y gana al style inline
    if (typeof window.__apliSetOverlayMode === 'function') window.__apliSetOverlayMode('')
    document.querySelectorAll('[data-apli-hidden-for-pres]').forEach(function (el) {
      el.style.display = ''
      el.removeAttribute('data-apli-hidden-for-pres')
    })
  }

  function showPage() {
    var main = mainHost()
    if (!main) return
    asegurarDefaults()
    if (typeof window.__apliCloseBoleta === 'function') window.__apliCloseBoleta()
    if (typeof window.__apliCloseFactura === 'function') window.__apliCloseFactura()
    var host = document.getElementById('apli-presentacion-page')
    if (!host) {
      host = document.createElement('div')
      host.id = 'apli-presentacion-page'
      host.style.cssText = 'padding:8px 12px 28px;background:var(--color-background,#f3f4f6);min-height:100%;-webkit-overflow-scrolling:touch'
      main.insertBefore(host, main.firstChild)
    }
    if (typeof window.__apliSetOverlayMode === 'function') window.__apliSetOverlayMode('apli-overlay-pres')
    host.style.display = 'block'
    renderPage()
    markSidebar()
  }

  function hidePage() {
    var host = document.getElementById('apli-presentacion-page')
    if (host) {
      host.style.display = 'none'
      host.removeAttribute('data-ready')
    }
    showSiblings()
    if (typeof window.__apliSetOverlayMode === 'function') window.__apliSetOverlayMode('')
    try { sessionStorage.removeItem('apli_open_presentacion') } catch (e) {}
    markSidebar()
  }

  function renderPage() {
    var host = document.getElementById('apli-presentacion-page')
    if (!host) return
    asegurarDefaults()
    host.innerHTML = pageHtml()
    bindPage(host)
    host.setAttribute('data-ready', '1')
  }

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a')
    if (!a || a.id === 'apli-nav-presentacion') return
    var href = String(a.getAttribute('href') || '')
    if (href.indexOf('/ventas/presentacion') !== -1) return
    hidePage()
  }, true)

  window.addEventListener('popstate', function () {
    if (location.pathname.indexOf('/ventas/presentacion') !== -1) showPage()
    else hidePage()
  })

  function tick() {
    injectSidebar()
    if (/cotiz/i.test(location.pathname || '')) hideBotonCotizaciones()
    var onPres = /\/ventas\/presentacion/i.test(location.pathname || '')
    var want = false
    try { want = sessionStorage.getItem('apli_open_presentacion') === '1' } catch (e) {}
    if (!onPres) {
      if (want) {
        try { sessionStorage.removeItem('apli_open_presentacion') } catch (e2) {}
      }
      var host = document.getElementById('apli-presentacion-page')
      if (host && host.style.display !== 'none') hidePage()
      else {
        // Siempre limpiar overlay: si queda apli-overlay-pres, main queda en blanco (html alto 0)
        showSiblings()
        if (typeof window.__apliSetOverlayMode === 'function') window.__apliSetOverlayMode('')
        markSidebar()
      }
      return
    }
    var host2 = document.getElementById('apli-presentacion-page')
    if (!host2) showPage()
    else {
      host2.style.display = 'block'
      hideSiblings(host2)
      markSidebar()
    }
  }

  if (location.pathname.indexOf('/ventas/presentacion') !== -1) {
    try { sessionStorage.setItem('apli_open_presentacion', '1') } catch (e) {}
  }

  function onRoute() {
    if (typeof window.__apliQuiet === 'function') window.__apliQuiet(900)
    tick()
  }

  if (window.__apliOnRoute) window.__apliOnRoute(onRoute)
  else window.addEventListener('popstate', onRoute)
  if (window.__apliOnDom) {
    window.__apliOnDom(function () {
      if (!document.getElementById('apli-nav-presentacion')) injectSidebar()
      if (isPresentacionOpen()) tick()
    })
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      setTimeout(asegurarDefaults, 0)
      tick()
    })
  } else {
    setTimeout(asegurarDefaults, 0)
    tick()
  }
})()
