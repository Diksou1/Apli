(function () {
  function onBoleta() {
    return /\/ventas\/boleta/i.test(location.pathname || '')
  }

  function syncActive() {
    if (typeof window.__apliSyncSidebarActive === 'function') window.__apliSyncSidebarActive()
  }

  function text(el) {
    return String((el && el.textContent) || '').replace(/\s+/g, ' ').trim()
  }

  function isFacturacionLink(el) {
    if (!el || !el.getAttribute) return false
    var href = el.getAttribute('href') || ''
    if (href.indexOf('/ventas/facturacion') === -1) return false
    if (href.indexOf('facturacion-finanzas') !== -1) return false
    var t = text(el)
    return t.indexOf('Facturación') !== -1 || t.indexOf('Facturacion') !== -1
  }

  function openBoleta(e) {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
      if (e.stopImmediatePropagation) e.stopImmediatePropagation()
    }
    try { sessionStorage.removeItem('apli_open_presentacion') } catch (err) {}
    if (typeof window.__apliCloseFactura === 'function') window.__apliCloseFactura()
    var host = document.getElementById('apli-presentacion-page')
    if (host) {
      host.style.display = 'none'
      host.removeAttribute('data-ready')
    }
    document.querySelectorAll('[data-apli-hidden-for-pres]').forEach(function (el) {
      el.style.display = ''
      el.removeAttribute('data-apli-hidden-for-pres')
    })
    if (location.pathname !== '/ventas/boleta') {
      history.pushState({ apliBoleta: 1 }, '', '/ventas/boleta')
    }
    if (typeof window.__apliOpenBoleta === 'function') window.__apliOpenBoleta()
    syncActive()
  }

  function injectNav() {
    var links = document.querySelectorAll('a[href*="/ventas/facturacion"]')
    for (var i = 0; i < links.length; i++) {
      var link = links[i]
      if (!isFacturacionLink(link)) continue
      var parent = link.parentElement
      if (!parent || parent.querySelector('[data-apli-boleta-nav]')) continue
      var item = document.createElement('a')
      item.setAttribute('data-apli-boleta-nav', '1')
      item.setAttribute('href', '/ventas/boleta')
      item.className = String(link.className || '').replace(/\bshadow-sm\b/g, '')
      item.innerHTML = link.innerHTML
      item.style.backgroundColor = 'transparent'
      var walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT)
      var node
      while ((node = walker.nextNode())) {
        if (/facturaci/i.test(node.nodeValue)) {
          node.nodeValue = node.nodeValue.replace(/facturaci[oó]n electr[oó]nica/ig, 'Boleta')
        }
      }
      if (!/boleta/i.test(text(item))) {
        var label = item.querySelector('span, p, div')
        if (label) label.textContent = 'Boleta'
      }
      item.addEventListener('click', openBoleta, true)
      var after = parent.querySelector('#apli-nav-presentacion') || link
      parent.insertBefore(item, after.nextSibling)
    }
    syncActive()
  }

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('[data-apli-boleta-nav], a[href="/ventas/boleta"], a[href$="/ventas/boleta"]')
    if (!a) return
    openBoleta(e)
  }, true)

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]')
    if (!a) return
    if (a.getAttribute('data-apli-boleta-nav') || /\/ventas\/boleta/i.test(a.getAttribute('href') || '')) return
    if (typeof window.__apliCloseBoleta === 'function') window.__apliCloseBoleta()
    setTimeout(syncActive, 60)
  }, true)

  function onRoute() {
    injectNav()
    syncActive()
    if (!onBoleta() && typeof window.__apliCloseBoleta === 'function') window.__apliCloseBoleta()
  }

  if (window.__apliOnRoute) window.__apliOnRoute(onRoute)
  else {
    injectNav()
    window.addEventListener('popstate', onRoute)
  }
  if (window.__apliOnDom) {
    window.__apliOnDom(function () {
      if (!document.querySelector('[data-apli-boleta-nav]')) injectNav()
    })
  } else {
    setTimeout(injectNav, 400)
    setTimeout(injectNav, 1200)
  }
})()
