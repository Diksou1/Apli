(function () {
  /* React Facturación se reemplaza por factura-page.js (mismo estilo que Boleta). */
  function onFacturacion() {
    var p = String(location.pathname || '')
    if (/\/ventas\/boleta/i.test(p) || /\/ventas\/presentacion/i.test(p)) return false
    return /\/ventas\/facturacion/i.test(p) && p.indexOf('facturacion-finanzas') === -1
  }

  function run() {
    if (!document.body) return
    if (!onFacturacion()) {
      document.body.classList.remove('apli-on-factura-page')
      return
    }
    if (typeof window.__apliOpenFactura === 'function' && !document.getElementById('apli-factura-root')) {
      window.__apliOpenFactura()
    }
  }

  window.__apliFilterFacturas = run

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(run, 100) })
  else setTimeout(run, 100)
  if (window.__apliOnRoute) window.__apliOnRoute(run)
})()
