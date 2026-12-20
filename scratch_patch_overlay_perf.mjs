import fs from 'fs'
import path from 'path'

const dist = 'C:/Users/Marihuana/Downloads/Apli/dist'

function patchBoleta() {
  let boleta = fs.readFileSync(path.join(dist, 'assets/boleta-page.js'), 'utf8')

  if (!boleta.includes('__apliLoadOrders')) {
    boleta = boleta.replace(
      `  async function loadVentas() {
    var cid = companyId()
    if (!cid) throw new Error('No hay empresa en sesión')
    var url = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/companies/' + encodeURIComponent(cid) + '/orders?pageSize=300&key=' + API_KEY
    var res = await fetch(url)
    if (!res.ok) throw new Error('No se pudieron cargar las ventas')
    var data = await res.json()
    return (data.documents || []).map(function (doc) {
      var id = String(doc.name || '').split('/').pop()
      var row = unwrap(doc.fields)
      row.id = id
      return row
    })
  }`,
      `  async function loadVentas(force) {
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
  }`
    )
  }

  if (!boleta.includes('var booting = false')) {
    boleta = boleta.replace(
      "var state = { ventas: [], vista: 'convertir', q: '', sel: null }",
      `var booting = false
  var bootGen = 0
  var state = { ventas: [], vista: 'convertir', q: '', sel: null }`
    )
  }

  const oldBoot = `  function hideSiblings(wrap) {
    var main = document.querySelector('main')
    if (!main) return
    for (var i = 0; i < main.children.length; i++) {
      var child = main.children[i]
      if (child === wrap) continue
      child.style.display = 'none'
      child.setAttribute('data-apli-hidden-for-boleta', '1')
    }
  }

  function showSiblings() {
    document.querySelectorAll('[data-apli-hidden-for-boleta]').forEach(function (el) {
      el.style.display = ''
      el.removeAttribute('data-apli-hidden-for-boleta')
    })
  }

  function closeBoleta() {
    var old = document.getElementById('apli-boleta-root')
    if (old) old.remove()
    showSiblings()
    if (typeof window.__apliFilterFacturas === 'function') window.__apliFilterFacturas()
  }

  async function boot(keep) {
    if (!onPage()) {
      closeBoleta()
      return
    }
    if (typeof window.__apliCloseFactura === 'function') window.__apliCloseFactura()
    var main = document.querySelector('main')
    if (!main) return
    var wrap = document.getElementById('apli-boleta-root')
    if (!wrap) {
      wrap = document.createElement('div')
      wrap.id = 'apli-boleta-root'
      main.insertBefore(wrap, main.firstChild)
    }
    hideSiblings(wrap)
    if (!keep) wrap.innerHTML = '<div class="p-8 text-sm text-gray-500">Cargando boletas...</div>'
    try {
      state.ventas = await loadVentas()
      render()
    } catch (e) {
      wrap.innerHTML = '<div class="p-8 text-sm text-red-600">' + (e.message || 'Error al cargar') + '</div>'
    }
  }

  window.__apliOpenBoleta = function () { boot(false) }
  window.__apliCloseBoleta = closeBoleta

  function syncRoute() {
    if (onPage()) {
      if (typeof window.__apliQuiet === 'function') window.__apliQuiet(1000)
      var wrap = document.getElementById('apli-boleta-root')
      if (!wrap) boot(false)
      else hideSiblings(wrap)
    } else {
      closeBoleta()
    }
  }`

  const newBoot = `  function closeBoleta() {
    booting = false
    var old = document.getElementById('apli-boleta-root')
    if (old) old.remove()
    if (typeof window.__apliSetOverlayMode === 'function') window.__apliSetOverlayMode('')
  }

  async function boot(keep) {
    if (!onPage()) { closeBoleta(); return }
    if (booting && !keep) return
    if (typeof window.__apliCloseFactura === 'function') window.__apliCloseFactura()
    var main = document.querySelector('main')
    if (!main) return
    var wrap = document.getElementById('apli-boleta-root')
    if (!wrap) {
      wrap = document.createElement('div')
      wrap.id = 'apli-boleta-root'
      main.insertBefore(wrap, main.firstChild)
    }
    if (typeof window.__apliSetOverlayMode === 'function') window.__apliSetOverlayMode('apli-overlay-boleta')
    booting = true
    var gen = ++bootGen
    if (!keep || !wrap.querySelector('table')) {
      wrap.innerHTML = '<div class="p-8 text-sm text-gray-500">Cargando boletas...</div>'
    }
    try {
      state.ventas = await loadVentas(!!keep)
      if (gen !== bootGen || !onPage()) return
      render()
    } catch (e) {
      if (gen !== bootGen) return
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
    if (onPage()) {
      if (!document.getElementById('apli-boleta-root')) boot(false)
      else if (typeof window.__apliSetOverlayMode === 'function') window.__apliSetOverlayMode('apli-overlay-boleta')
    } else {
      closeBoleta()
    }
  }`

  if (!boleta.includes(oldBoot)) {
    console.error('boleta oldBoot not found')
    process.exit(2)
  }
  boleta = boleta.replace(oldBoot, newBoot)

  if (!boleta.includes('__apliInvalidateOrders')) {
    boleta = boleta.replace(
      `    if (!res.ok) throw new Error('No se pudo guardar la boleta')
  }`,
      `    if (!res.ok) throw new Error('No se pudo guardar la boleta')
    if (typeof window.__apliInvalidateOrders === 'function') window.__apliInvalidateOrders()
  }`
    )
  }

  // Soft fallback if exact block missing: still force mode on sync if close still old
  if (!boleta.includes('apli-overlay-boleta')) {
    console.error('FAILED boleta overlay patch')
    process.exit(2)
  }

  fs.writeFileSync(path.join(dist, 'assets/boleta-page.js'), boleta)
  console.log('boleta ok')
}

function patchFactura() {
  let fac = fs.readFileSync(path.join(dist, 'assets/factura-page.js'), 'utf8')

  if (!fac.includes('__apliLoadOrders')) {
    fac = fac.replace(
      `  async function loadVentas() {
    var cid = companyId()
    if (!cid) throw new Error('No hay empresa en sesión')
    var url = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/companies/' + encodeURIComponent(cid) + '/orders?pageSize=300&key=' + API_KEY
    var res = await fetch(url)
    if (!res.ok) throw new Error('No se pudieron cargar las ventas')
    var data = await res.json()
    return (data.documents || []).map(function (doc) {
      var id = String(doc.name || '').split('/').pop()
      var row = unwrap(doc.fields)
      row.id = id
      return row
    })
  }`,
      `  async function loadVentas(force) {
    if (typeof window.__apliLoadOrders === 'function') return window.__apliLoadOrders(!!force)
    throw new Error('Recarga la página')
  }`
    )
  }

  if (!fac.includes('var booting = false')) {
    fac = fac.replace(
      "var state = { ventas: [], vista: 'convertir', q: '', sel: null }",
      `var booting = false
  var bootGen = 0
  var state = { ventas: [], vista: 'convertir', q: '', sel: null }`
    )
  }

  const oldBoot = `  function hideSiblings(wrap) {
    var main = document.querySelector('main')
    if (!main) return
    for (var i = 0; i < main.children.length; i++) {
      var child = main.children[i]
      if (child === wrap) continue
      if (child.id === 'apli-boleta-root' || child.id === 'apli-presentacion-page') continue
      child.style.display = 'none'
      child.setAttribute('data-apli-hidden-for-factura', '1')
    }
  }

  function showSiblings() {
    document.querySelectorAll('[data-apli-hidden-for-factura]').forEach(function (el) {
      el.style.display = ''
      el.removeAttribute('data-apli-hidden-for-factura')
    })
  }

  function closeFactura() {
    var old = document.getElementById('apli-factura-root')
    if (old) old.remove()
    showSiblings()
    if (document.body) document.body.classList.remove('apli-on-factura-page')
  }

  async function boot(keep) {
    if (!onPage()) {
      closeFactura()
      return
    }
    if (typeof window.__apliCloseBoleta === 'function') window.__apliCloseBoleta()
    var main = document.querySelector('main')
    if (!main) return
    var wrap = document.getElementById('apli-factura-root')
    if (!wrap) {
      wrap = document.createElement('div')
      wrap.id = 'apli-factura-root'
      main.insertBefore(wrap, main.firstChild)
    }
    document.body.classList.add('apli-on-factura-page')
    hideSiblings(wrap)
    if (!keep) wrap.innerHTML = '<div class="p-8 text-sm text-gray-500">Cargando facturación...</div>'
    try {
      state.ventas = await loadVentas()
      render()
    } catch (e) {
      wrap.innerHTML = '<div class="p-8 text-sm text-red-600">' + (e.message || 'Error al cargar') + '</div>'
    }
  }

  window.__apliOpenFactura = function () { boot(false) }
  window.__apliCloseFactura = closeFactura

  function syncRoute() {
    if (onPage()) {
      if (typeof window.__apliQuiet === 'function') window.__apliQuiet(1000)
      var wrap = document.getElementById('apli-factura-root')
      if (!wrap) boot(false)
      else hideSiblings(wrap)
    } else {
      closeFactura()
    }
  }`

  const newBoot = `  function closeFactura() {
    booting = false
    var old = document.getElementById('apli-factura-root')
    if (old) old.remove()
    if (document.body) document.body.classList.remove('apli-on-factura-page')
    if (typeof window.__apliSetOverlayMode === 'function') window.__apliSetOverlayMode('')
  }

  async function boot(keep) {
    if (!onPage()) { closeFactura(); return }
    if (booting && !keep) return
    if (typeof window.__apliCloseBoleta === 'function') window.__apliCloseBoleta()
    var main = document.querySelector('main')
    if (!main) return
    var wrap = document.getElementById('apli-factura-root')
    if (!wrap) {
      wrap = document.createElement('div')
      wrap.id = 'apli-factura-root'
      main.insertBefore(wrap, main.firstChild)
    }
    document.body.classList.add('apli-on-factura-page')
    if (typeof window.__apliSetOverlayMode === 'function') window.__apliSetOverlayMode('apli-overlay-factura')
    booting = true
    var gen = ++bootGen
    if (!keep || !wrap.querySelector('table')) {
      wrap.innerHTML = '<div class="p-8 text-sm text-gray-500">Cargando facturación...</div>'
    }
    try {
      state.ventas = await loadVentas(!!keep)
      if (gen !== bootGen || !onPage()) return
      render()
    } catch (e) {
      if (gen !== bootGen) return
      wrap.innerHTML = '<div class="p-8 text-sm text-red-600">' + (e.name === 'AbortError' ? 'Tiempo agotado. ' : '') + (e.message || 'Error al cargar') +
        ' <button id="apli-factura-retry" class="underline">Reintentar</button></div>'
      var r = document.getElementById('apli-factura-retry')
      if (r) r.onclick = function () { booting = false; boot(false) }
    } finally {
      if (gen === bootGen) booting = false
    }
  }

  window.__apliOpenFactura = function () { boot(false) }
  window.__apliCloseFactura = closeFactura

  function syncRoute() {
    if (onPage()) {
      if (!document.getElementById('apli-factura-root')) boot(false)
      else if (typeof window.__apliSetOverlayMode === 'function') window.__apliSetOverlayMode('apli-overlay-factura')
    } else {
      closeFactura()
    }
  }`

  if (!fac.includes(oldBoot)) {
    console.error('factura oldBoot missing')
    process.exit(3)
  }
  fac = fac.replace(oldBoot, newBoot)

  if (!fac.includes('__apliInvalidateOrders')) {
    fac = fac.replace(
      `    if (!res.ok) throw new Error('No se pudo guardar la factura')
  }`,
      `    if (!res.ok) throw new Error('No se pudo guardar la factura')
    if (typeof window.__apliInvalidateOrders === 'function') window.__apliInvalidateOrders()
  }`
    )
  }

  fs.writeFileSync(path.join(dist, 'assets/factura-page.js'), fac)
  console.log('factura ok')
}

patchBoleta()
patchFactura()
