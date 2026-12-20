import fs from 'fs'

const src = fs.readFileSync('src/utils/plantillasFacturaVisual.js', 'utf8')
  .replace(/export const /g, 'const ')
  .replace(/export async function /g, 'async function ')
  .replace(/export function /g, 'function ')

const runtime = `
function datosEmpresa() {
  try {
    var c = JSON.parse(localStorage.getItem('company') || 'null')
    return { empresa: (c && (c.razonSocial || c.nombre || c.name)) || 'NOMBRE DE LA EMPRESA' }
  } catch (e) {
    return { empresa: 'NOMBRE DE LA EMPRESA' }
  }
}

function mergePlantillas(list) {
  var custom = (Array.isArray(list) ? list : []).filter(function (p) {
    if (!p || !p.nombre) return false
    if (p.builtin) return false
    if (p.nombre === 'DEMO' || p.nombre === 'Plantilla en Blanco') return false
    return !PLANTILLAS_FACTURA_VISUAL.some(function (b) { return b.nombre === p.nombre || b.id === p.id })
  })
  return PLANTILLAS_FACTURA_VISUAL.map(function (p) { return Object.assign({}, p) }).concat(custom)
}

function rememberCurrentLocation() {
  try {
    var cur = JSON.parse(localStorage.getItem('current_location') || 'null')
    if (!cur || !cur.id || cur.id === 'all' || !(cur.name || cur.nombre)) return
    var list = []
    try { list = JSON.parse(localStorage.getItem('apli_locations') || '[]') } catch (e) { list = [] }
    if (!Array.isArray(list)) list = []
    var found = false
    list = list.map(function (l) {
      if (String(l.id) === String(cur.id)) {
        found = true
        return { id: cur.id, name: cur.name || cur.nombre || l.name }
      }
      return l
    })
    if (!found) list.push({ id: cur.id, name: cur.name || cur.nombre })
    localStorage.setItem('apli_locations', JSON.stringify(list))
    window.__apliLocations = list
  } catch (e) {}
}

function rememberListaCotizaciones() {
  try {
    if (window.__apliDatosCotizacion && window.__apliDatosCotizacion.id) {
      var list = []
      try { list = JSON.parse(localStorage.getItem('apli_cotizaciones_idx') || '[]') } catch (e2) { list = [] }
      if (!Array.isArray(list)) list = []
      var c = window.__apliDatosCotizacion
      if (!list.some(function (x) { return String(x.id) === String(c.id) })) {
        list.push({ id: c.id, createdAt: c.createdAt, fecha: c.fecha, numero: c.numero })
        localStorage.setItem('apli_cotizaciones_idx', JSON.stringify(list))
      }
    }
    if (Array.isArray(window.__apliCotizaciones) && typeof indexarCotizaciones === 'function') {
      indexarCotizaciones(window.__apliCotizaciones)
    }
  } catch (e) {}
}

function injectCss() {
  if (document.getElementById('apli-pfv-css')) return
  var tag = document.createElement('style')
  tag.id = 'apli-pfv-css'
  tag.textContent = CSS_PLANTILLAS_FACTURA
  document.head.appendChild(tag)
}

function enableEditorFullSheetScroll() {
  var editor = document.querySelector('.editor-pdf-modal')
  if (!editor) return
  var canvas = editor.querySelector('.canvas-documento')
  if (!canvas) return
  var wrap = canvas.parentElement
  var scroller = wrap && wrap.parentElement
  if (scroller && !scroller.classList.contains('editor-canvas-scroll')) {
    scroller.classList.add('editor-canvas-scroll')
    scroller.style.minHeight = '0'
    scroller.style.minWidth = '0'
    scroller.style.alignItems = 'flex-start'
    scroller.style.justifyContent = 'center'
    scroller.style.overflow = 'auto'
    scroller.style.overflowY = 'scroll'
  }
  if (wrap && wrap.style.overflow !== 'visible') {
    wrap.style.overflow = 'visible'
    wrap.style.paddingBottom = '80px'
    wrap.style.maxHeight = 'none'
  }
  if (canvas.style.overflow !== 'visible') canvas.style.overflow = 'visible'
}

function plantillaPorNombre(name) {
  if (!name) return null
  return PLANTILLAS_FACTURA_VISUAL.find(function (x) { return x.nombre === name || x.id === name || x.estiloVisual === name }) || null
}

function plantillaDesdeTexto(txt) {
  txt = String(txt || '')
  return PLANTILLAS_FACTURA_VISUAL.find(function (x) { return txt.indexOf(x.nombre) !== -1 }) || null
}

function templateActiva(paper) {
  var fromAttr = paper && paper.getAttribute && paper.getAttribute('data-plantilla')
  var previewOpen = !!document.querySelector('h3') && Array.prototype.some.call(document.querySelectorAll('h3'), function (h) {
    return String(h.textContent || '').indexOf('Vista Previa del PDF') !== -1
  })
  var name = fromAttr || window.__apliPlantillaPreview || localStorage.getItem('cotizacion_plantilla_preview') || localStorage.getItem('cotizacion_plantilla_activa')
  if (previewOpen && window.__apliPlantillaPreview) name = window.__apliPlantillaPreview
  return plantillaPorNombre(name)
}

function datosParaPintar() {
  if (window.__apliDatosCotizacion) {
    return datosDesdeCotizacion(window.__apliDatosCotizacion)
  }
  var base = datosEmpresa()
  return Object.assign({
    fecha: '{fecha}',
    vencimiento: '{vencimiento}',
    cliente: '{cliente}',
    direccion: '{direccion}',
    telefono: '{telefono}',
    email: '{email}',
    web: '{web}',
    fax: '{ruc}',
    numero: '{nro}',
    vendedor: '{vendedor}',
    local: '{local}',
    observaciones: '{observaciones}',
    subtotal: '{subtotal}',
    impuesto: '{impuesto}',
    total: '{total}',
    items: []
  }, base)
}

function paintPaper(paper, t) {
  var overlay = paper.querySelector('.apli-factura-visual')
  if (!t) {
    if (overlay) overlay.remove()
    return
  }
  if (!overlay) {
    overlay = document.createElement('div')
    overlay.className = 'apli-factura-visual'
    overlay.style.cssText = 'position:absolute;inset:0;z-index:8;pointer-events:none'
    paper.insertBefore(overlay, paper.firstChild)
  }
  var w = paper.offsetWidth || 378
  overlay.style.fontSize = (w / 210 * 8.15) + 'px'
  var datos = datosParaPintar()
  var hash = t.estiloVisual + ':' + ((datos.items && datos.items.length) || 0) + ':' + (datos.cliente || '') + ':' + (datos.total || '')
  if (overlay.getAttribute('data-hash') !== hash || !overlay.querySelector('.pfv')) {
    overlay.setAttribute('data-estilo', t.estiloVisual)
    overlay.setAttribute('data-hash', hash)
    overlay.innerHTML = htmlPlantillaFactura(t.estiloVisual, datos)
  }
}

function paintCanvas() {
  document.querySelectorAll('.canvas-documento').forEach(function (paper) {
    paintPaper(paper, templateActiva(paper))
  })
}

function bloquearAccionesOficiales(card) {
  card.querySelectorAll('button').forEach(function (btn) {
    var title = btn.getAttribute('title') || ''
    if (title.indexOf('Eliminar') !== -1 || title.indexOf('Editar') !== -1) {
      btn.style.display = 'none'
      btn.setAttribute('disabled', 'disabled')
    }
  })
}

function activarPlantilla(t) {
  if (!t) return
  window.__apliPlantillaPreview = t.nombre
  try {
    localStorage.setItem('cotizacion_plantilla_activa', t.nombre)
    localStorage.setItem('apli_plantilla_documento', t.nombre)
    localStorage.setItem('cotizacion_plantilla_preview', t.nombre)
    if (window.__apliDatosCotizacion) {
      window.__apliDatosCotizacion.estiloVisual = t.estiloVisual
      window.__apliDatosCotizacion.plantillaPdf = t.nombre
    }
    var cfg = {}
    try { cfg = JSON.parse(localStorage.getItem('cotizacion_pdf_config') || '{}') || {} } catch (e2) { cfg = {} }
    cfg.estiloVisual = t.estiloVisual
    localStorage.setItem('cotizacion_pdf_config', JSON.stringify(cfg))
  } catch (e) {}
  paintCanvas()
  setTimeout(paintCanvas, 40)
  setTimeout(paintCanvas, 180)
  setTimeout(paintCanvas, 500)
}

function wireCard(card, t) {
  if (card.dataset.pfvWired === '1') return
  card.dataset.pfvWired = '1'
  card.addEventListener('click', function (e) {
    var btn = e.target.closest('button')
    var title = btn ? (btn.getAttribute('title') || '') : ''
    var label = btn ? String(btn.textContent || '').replace(/\s+/g, ' ').trim() : ''
    if (btn && (title.indexOf('Eliminar') !== -1 || title.indexOf('Editar') !== -1)) {
      e.preventDefault()
      e.stopPropagation()
      if (e.stopImmediatePropagation) e.stopImmediatePropagation()
      return
    }
    activarPlantilla(t)
  }, true)
}

function decorateGallery() {
  var title = document.querySelector('.modal-title-plantillas')
  if (!title) return
  var modal = title.closest('.modal-plantillas-container') || title.parentElement.parentElement
  if (!modal) return
  var grid = modal.querySelector('.grid')
  if (grid) {
    grid.style.gridTemplateColumns = 'repeat(3, minmax(0, 1fr))'
    grid.style.maxWidth = '100%'
  }
  modal.querySelectorAll('.tarjeta-plantilla').forEach(function (card) {
    var h5 = card.querySelector('h5')
    var txt = h5 ? String(h5.textContent || '') : ''
    var t = plantillaDesdeTexto(txt)
    if (!t) return
    if (!card.querySelector('img[data-pfv-thumb]')) {
      var img = document.createElement('img')
      img.setAttribute('data-pfv-thumb', '1')
      img.src = t.preview
      img.alt = t.nombre
      img.style.cssText = 'width:100%;height:220px;object-fit:contain;background:#fff;display:block;border-bottom:1px solid #e5e7eb'
      card.insertBefore(img, card.firstChild)
    }
    bloquearAccionesOficiales(card)
    wireCard(card, t)
  })
}

try {
  var origSet = localStorage.setItem.bind(localStorage)
  var origGet = localStorage.getItem.bind(localStorage)
  localStorage.setItem = function (k, v) {
    if (k === 'cotizacion_plantillas') {
      try { v = JSON.stringify(mergePlantillas(JSON.parse(v))) } catch (e) {}
    }
    return origSet(k, v)
  }
  localStorage.getItem = function (k) {
    var v = origGet(k)
    if (k !== 'cotizacion_plantillas') return v
    try { return JSON.stringify(mergePlantillas(v ? JSON.parse(v) : [])) } catch (e) { return JSON.stringify(PLANTILLAS_FACTURA_VISUAL) }
  }
  origSet('cotizacion_plantillas', origGet('cotizacion_plantillas') || '[]')
} catch (e) {}

function htmlNotaVenta(cot) {
  cot = cot || {}
  var productos = cot.productos || cot.items || []
  var filas = productos.map(function (p) {
    var nom = p.nombre || p.descripcion || ''
    var cant = p.cantidad || 1
    var prec = Number(p.precioUnitario != null ? p.precioUnitario : p.precio) || 0
    var tot = p.subtotal != null ? Number(p.subtotal) : prec * cant
    return '<tr><td>' + nom + (p.codigoInterno ? '<br/><small>Cód: ' + p.codigoInterno + '</small>' : '') + '</td><td>' + cant + '</td><td>' + (p.presentacion || 'Unidad') + '</td><td>S/ ' + prec.toFixed(2) + '</td><td>S/ ' + tot.toFixed(2) + '</td></tr>'
  }).join('')
  var nro = (typeof formatearNumeroCotizacion === 'function') ? formatearNumeroCotizacion(cot) : '0000000001'
  return '<div class="nv"><div class="nv-head"><h1>COTIZACIÓN - NOTA DE VENTA</h1><div>' + (cot.cliente || '') + '</div></div><p><b>Nº</b> ' + nro + '</p><h2>INFORMACIÓN DEL CLIENTE</h2><p>' + (cot.cliente || '') + '</p><h2>DETALLE DE PRODUCTOS</h2><table><thead><tr><th>Producto</th><th>Cant.</th><th>Pres.</th><th>P. Unit.</th><th>Total</th></tr></thead><tbody>' + filas + '</tbody></table><div class="nv-tot"><div>Subtotal: S/ ' + Number(cot.subtotal || 0).toFixed(2) + '</div><div>Impuesto: S/ ' + Number(cot.impuesto || 0).toFixed(2) + '</div><div class="nv-grand">TOTAL: S/ ' + Number(cot.total || 0).toFixed(2) + '</div></div></div>'
}

function descargarNotaVenta() {
  if (typeof window.__apliDescargarNotaVenta === 'function') {
    window.__apliDescargarNotaVenta()
    return
  }
  var cot = window.__apliDatosCotizacion || {}
  var w = window.open('', '_blank')
  if (!w) {
    alert('Permite ventanas emergentes para guardar el PDF')
    return
  }
  w.document.open()
  w.document.write('<!doctype html><html><head><title>COTIZACIÓN - NOTA DE VENTA</title><style>@page{size:A4;margin:16mm}body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:0}.nv-head{background:#2563eb;color:#fff;padding:18px;text-align:center}.nv-head h1{margin:0;font-size:20px}.nv{padding:0 0 24px}h2{font-size:13px;margin:18px 0 8px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #ddd;padding:6px;text-align:left}.nv-tot{margin-top:16px;text-align:right}.nv-grand{font-size:18px;font-weight:800;color:#2563eb}</style></head><body>' + htmlNotaVenta(cot) + '</body></html>')
  w.document.close()
  setTimeout(function () { w.focus(); w.print() }, 400)
}
function wireEditorDownload() {
  var editor = document.querySelector('.editor-pdf-modal')
  if (!editor || editor.querySelector('[data-apli-dl]')) return
  var previa = null
  editor.querySelectorAll('button').forEach(function (b) {
    if (String(b.textContent || '').indexOf('Previa') !== -1) previa = b
  })
  if (!previa || !previa.parentElement) return
  var btn = document.createElement('button')
  btn.setAttribute('data-apli-dl', '1')
  btn.type = 'button'
  btn.title = 'Descargar COTIZACIÓN - NOTA DE VENTA'
  btn.style.cssText = 'background:#111827;color:#fff;padding:8px 12px;border-radius:8px;font-weight:600'
  btn.textContent = 'Descargar'
  btn.addEventListener('click', function (e) {
    e.preventDefault()
    e.stopPropagation()
    abrirImpresoraPlantilla(window.__apliDatosCotizacion || {}, null, { docTipo: 'cotizacion' })
  })
  previa.parentElement.insertBefore(btn, previa.nextSibling)
}

injectCss()
rememberCurrentLocation()
rememberListaCotizaciones()
window.abrirImpresoraPlantilla = abrirImpresoraPlantilla
window.PLANTILLAS_FACTURA_VISUAL = PLANTILLAS_FACTURA_VISUAL
window.PLANTILLAS_BOLETA_VISUAL = PLANTILLAS_BOLETA_VISUAL
window.estiloDesdeNombre = estiloDesdeNombre
window.estiloVisualActivo = estiloVisualActivo
window.__apliGenPdfCotiz = async function (cotizacion, config, fallback) {
  var estilo = (typeof estiloVisualActivo === 'function') ? estiloVisualActivo(config, cotizacion) : null
  if (estilo && typeof abrirImpresoraPlantilla === 'function') {
    abrirImpresoraPlantilla(cotizacion, config, { docTipo: 'cotizacion' })
    return { save: function () {} }
  }
  try {
    return fallback()
  } catch (err) {
    console.error('PDF nota de venta:', err)
    throw err
  }
}

document.addEventListener('click', function (ev) {
  var btn = ev.target && ev.target.closest && ev.target.closest('button')
  if (!btn) return
  var label = String(btn.textContent || '').replace(/\s+/g, ' ').trim()
  var title = String(btn.getAttribute('title') || '')
  if (label.indexOf('Descargar') === -1 && title.indexOf('Descargar') === -1) return
  if (btn.getAttribute('data-apli-dl') === '1') return
  var path = String(location.pathname || '')
  if (path.indexOf('cotiz') === -1 && path.indexOf('factura') === -1 && path.indexOf('venta') === -1) return
  var cot = window.__apliDatosCotizacion
  var estilo = estiloVisualActivo(null, cot)
  if (!estilo) return
  ev.preventDefault()
  ev.stopImmediatePropagation()
  var extras = {}
  if (path.indexOf('cotiz') !== -1) extras.docTipo = 'cotizacion'
  abrirImpresoraPlantilla(cot || {}, null, extras)
}, true)
var mo = new MutationObserver(function () {
  injectCss()
  rememberCurrentLocation()
  decorateGallery()
  paintCanvas()
  wireEditorDownload()
  enableEditorFullSheetScroll()
})
mo.observe(document.documentElement, { childList: true, subtree: true })
setInterval(function () {
  rememberCurrentLocation()
  rememberListaCotizaciones()
  decorateGallery()
  paintCanvas()
  wireEditorDownload()
  enableEditorFullSheetScroll()
}, 600)
`

const out = '(function(){\n' + src + '\n' + runtime + '\n})();\n'
fs.mkdirSync('public/assets', { recursive: true })
fs.writeFileSync('dist/assets/plantillas-factura-visual.js', out)
fs.writeFileSync('public/assets/plantillas-factura-visual.js', out)
console.log('wrote plantillas-factura-visual.js', out.length)
