(function () {
  /* Cache compartida de órdenes: Boleta y Factura no vuelven a pedir lo mismo. */
  var PROJECT = 'cubic-9dfb1'
  var API_KEY = 'AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA'
  var TTL = 20000
  var cache = { cid: '', at: 0, rows: null, promise: null }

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

  function fetchWithTimeout(url, ms) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    var timer = setTimeout(function () {
      if (ctrl) ctrl.abort()
    }, ms || 10000)
    return fetch(url, ctrl ? { signal: ctrl.signal } : undefined).finally(function () {
      clearTimeout(timer)
    })
  }

  async function loadOrders(force) {
    var cid = companyId()
    if (!cid) throw new Error('No hay empresa en sesión')
    var now = Date.now()
    if (!force && cache.cid === cid && cache.rows && (now - cache.at) < TTL) {
      return cache.rows.slice()
    }
    if (!force && cache.cid === cid && cache.promise) return cache.promise
    cache.cid = cid
    cache.promise = (async function () {
      var url = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/companies/' + encodeURIComponent(cid) + '/orders?pageSize=300&key=' + API_KEY
      var res = await fetchWithTimeout(url, 10000)
      if (!res.ok) throw new Error('No se pudieron cargar las ventas')
      var data = await res.json()
      var rows = (data.documents || []).map(function (doc) {
        var id = String(doc.name || '').split('/').pop()
        var row = unwrap(doc.fields)
        row.id = id
        return row
      })
      cache.rows = rows
      cache.at = Date.now()
      cache.promise = null
      return rows.slice()
    })().catch(function (e) {
      cache.promise = null
      throw e
    })
    return cache.promise
  }

  function invalidateOrders() {
    cache.rows = null
    cache.at = 0
    cache.promise = null
  }

  function setOverlayMode(mode) {
    if (!document.body) return
    document.body.classList.remove('apli-overlay-boleta', 'apli-overlay-factura', 'apli-overlay-pres')
    if (mode) document.body.classList.add(mode)
  }

  function clearOverlayIfNeeded() {
    var p = String(location.pathname || '')
    if (/\/ventas\/boleta/i.test(p) || /\/ventas\/facturacion/i.test(p) || /\/ventas\/presentacion/i.test(p)) return
    setOverlayMode('')
    // Restaurar nodos ocultos por Presentación (bug: hidePage no los devolvía)
    document.querySelectorAll('[data-apli-hidden-for-pres]').forEach(function (el) {
      el.style.display = ''
      el.removeAttribute('data-apli-hidden-for-pres')
    })
  }

  window.__apliLoadOrders = loadOrders
  window.__apliInvalidateOrders = invalidateOrders
  window.__apliSetOverlayMode = setOverlayMode
  clearOverlayIfNeeded()
  if (window.__apliOnRoute) window.__apliOnRoute(clearOverlayIfNeeded)
  else window.addEventListener('popstate', clearOverlayIfNeeded)
  // Si la clase overlay queda pegada fuera de esas rutas, el dashboard queda blanco (html 0px)
  if (window.__apliOnDom) window.__apliOnDom(clearOverlayIfNeeded)
  setInterval(clearOverlayIfNeeded, 2000)
})()
