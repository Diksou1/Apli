(function(){
const PLANTILLAS_FACTURA_VISUAL = [
  {
    id: 'factura-electronica',
    nombre: 'Factura Electrónica',
    estiloVisual: 'factura-electronica',
    preview: '/plantillas/factura-electronica.png?v=1',
    builtin: true,
    margen: 8,
    colorPrimario: '#003B49',
    colorSecundario: '#FFD300',
    elementos: []
  },
  {
    id: 'factura-amarilla',
    nombre: 'Factura Amarilla',
    estiloVisual: 'factura-amarilla',
    preview: '/plantillas/factura-amarilla.webp',
    builtin: true,
    margen: 8,
    colorPrimario: '#003B49',
    colorSecundario: '#FFD300',
    elementos: []
  },
  {
    id: 'order-form',
    nombre: 'Order Form',
    estiloVisual: 'order-form',
    preview: '/plantillas/order-form.webp',
    builtin: true,
    margen: 8,
    colorPrimario: '#111111',
    colorSecundario: '#ffffff',
    elementos: []
  },
  {
    id: 'factura-comercial',
    nombre: 'Factura Comercial',
    estiloVisual: 'factura-comercial',
    preview: '/plantillas/factura-comercial.png',
    builtin: true,
    ambito: 'factura',
    margen: 8,
    colorPrimario: '#0070C0',
    colorSecundario: '#ffffff',
    elementos: []
  }
]

const PLANTILLAS_BOLETA_VISUAL = [
  {
    id: 'boleta-electronica',
    nombre: 'Boleta Electrónica',
    estiloVisual: 'factura-electronica',
    preview: '/plantillas/factura-electronica.png?v=1',
    builtin: true,
    ambito: 'boleta',
    margen: 8,
    colorPrimario: '#003B49',
    colorSecundario: '#FFD300',
    elementos: []
  },
  {
    id: 'boleta-amarilla',
    nombre: 'Boleta Amarilla',
    estiloVisual: 'factura-amarilla',
    preview: '/plantillas/factura-amarilla.webp',
    builtin: true,
    ambito: 'boleta',
    margen: 8,
    colorPrimario: '#003B49',
    colorSecundario: '#FFD300',
    elementos: []
  },
  {
    id: 'boleta-order-form',
    nombre: 'Order Form',
    estiloVisual: 'order-form',
    preview: '/plantillas/order-form.webp',
    builtin: true,
    ambito: 'boleta',
    margen: 8,
    colorPrimario: '#111111',
    colorSecundario: '#ffffff',
    elementos: []
  },
  {
    id: 'boleta-comercial',
    nombre: 'Boleta Comercial',
    estiloVisual: 'factura-comercial',
    preview: '/plantillas/factura-comercial.png',
    builtin: true,
    ambito: 'boleta',
    margen: 8,
    colorPrimario: '#0070C0',
    colorSecundario: '#ffffff',
    elementos: []
  },
  {
    id: 'boleta-de-venta',
    nombre: 'Boleta de Venta',
    estiloVisual: 'boleta-de-venta',
    preview: '/plantillas/boleta-de-venta.png?v=2',
    builtin: true,
    ambito: 'boleta',
    margen: 8,
    colorPrimario: '#1a4a9c',
    colorSecundario: '#ffffff',
    elementos: []
  }
]

const rows = (n) => Array.from({ length: n }, (_, i) => i + 1)

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

function pareceIdInterno(valor) {
  const s = String(valor || '').trim()
  if (!s || s.length < 16) return false
  if (/^(PRINCIPAL|SECUNDARIO)$/i.test(s)) return false
  return /^[A-Za-z0-9_-]{16,}$/.test(s) && /[a-z]/.test(s) && /[A-Z]/.test(s)
}

function localesConocidos(extras = {}) {
  const out = []
  const push = (id, name) => {
    const nid = String(id || '').trim()
    const nom = String(name || '').trim()
    if (!nid || !nom || nid === 'all') return
    if (out.some((x) => x.id === nid)) return
    out.push({ id: nid, name: nom })
  }
  const leer = (key) => {
    try { return JSON.parse(localStorage.getItem(key) || 'null') } catch { return null }
  }
  const cur = extras.currentLocation || leer('current_location')
  if (cur) push(cur.id, cur.name || cur.nombre)
  const list = extras.locations || leer('apli_locations')
  if (Array.isArray(list)) list.forEach((l) => push(l.id, l.name || l.nombre))
  if (typeof window !== 'undefined' && Array.isArray(window.__apliLocations)) {
    window.__apliLocations.forEach((l) => push(l.id, l.name || l.nombre))
  }
  return out
}

function nombreLocalVisible(valor, extras = {}) {
  const raw = String(valor || extras.localNombre || '').trim()
  const conocidos = localesConocidos(extras)
  const porId = (id) => conocidos.find((l) => l.id === id)
  if (raw) {
    const hit = porId(raw) || conocidos.find((l) => l.name === raw)
    if (hit) return hit.name
    if (pareceIdInterno(raw)) {
      const cur = extras.currentLocation || (() => {
        try { return JSON.parse(localStorage.getItem('current_location') || 'null') } catch { return null }
      })()
      if (cur && cur.id === raw && (cur.name || cur.nombre)) return cur.name || cur.nombre
      if (cur && cur.id && cur.id !== 'all' && (cur.name || cur.nombre)) return cur.name || cur.nombre
      return ''
    }
    if (/^PRINCIPAL$/i.test(raw)) {
      const p = conocidos.find((l) => l.id === 'PRINCIPAL' || /principal/i.test(l.name))
      return p?.name || 'Principal'
    }
    return raw
  }
  try {
    const loc = extras.currentLocation || JSON.parse(localStorage.getItem('current_location') || 'null')
    if (loc && loc.id && loc.id !== 'all') return loc.name || loc.nombre || ''
  } catch { /* ignore */ }
  return ''
}

function fmtMonedaPlantilla(n) {
  const v = Number(n)
  if (!Number.isFinite(v)) return ''
  return v.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

const formatFechaCorta = (valor) => {
  if (!valor) return ''
  try {
    if (typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}/.test(valor)) {
      const [y, m, d] = valor.slice(0, 10).split('-')
      return `${d}/${m}/${y}`
    }
    const dt = valor instanceof Date ? valor : new Date(valor)
    if (Number.isNaN(dt.getTime())) return String(valor)
    const d = String(dt.getDate()).padStart(2, '0')
    const m = String(dt.getMonth() + 1).padStart(2, '0')
    return `${d}/${m}/${dt.getFullYear()}`
  } catch {
    return String(valor)
  }
}

function padNumeroCotizacion(n) {
  const num = Math.max(0, parseInt(n, 10) || 0)
  return String(num).padStart(10, '0')
}

function extraerNumeroEntero(valor) {
  if (valor == null || valor === '') return null
  const s = String(valor).trim().replace(/^N[º°oO]?\s*/i, '')
  if (/^\d+$/.test(s)) return parseInt(s, 10)
  return null
}

function listaCotizacionesConocidas(extras = {}) {
  const out = []
  const push = (c) => {
    if (!c || !c.id) return
    if (out.some((x) => String(x.id) === String(c.id))) return
    out.push({ id: c.id, createdAt: c.createdAt, fecha: c.fecha, numero: c.numero })
  }
  if (Array.isArray(extras.lista)) extras.lista.forEach(push)
  if (typeof window !== 'undefined' && Array.isArray(window.__apliCotizaciones)) {
    window.__apliCotizaciones.forEach(push)
  }
  try {
    const stored = JSON.parse(localStorage.getItem('apli_cotizaciones_idx') || '[]')
    if (Array.isArray(stored)) stored.forEach(push)
  } catch { /* ignore */ }
  if (extras.cotizacion) push(extras.cotizacion)
  return out
}

function indexarCotizaciones(lista) {
  if (!Array.isArray(lista)) return
  if (typeof window !== 'undefined') window.__apliCotizaciones = lista
  try {
    const slim = lista.map((c) => ({ id: c.id, createdAt: c.createdAt, fecha: c.fecha, numero: c.numero })).filter((c) => c.id)
    localStorage.setItem('apli_cotizaciones_idx', JSON.stringify(slim))
  } catch { /* ignore */ }
}

function tiempoCotizacion(c) {
  const v = c && (c.createdAt || c.fecha)
  if (!v) return 0
  if (typeof v === 'number') return v
  if (typeof v === 'object') {
    if (typeof v.seconds === 'number') return v.seconds * 1000
    if (typeof v.toDate === 'function') {
      try { return v.toDate().getTime() } catch { /* ignore */ }
    }
  }
  const t = new Date(v).getTime()
  return Number.isFinite(t) ? t : 0
}

function formatearNumeroCotizacion(cotizacion = {}, extras = {}) {
  const directo = extraerNumeroEntero(cotizacion.numero)
    ?? extraerNumeroEntero(cotizacion.nro)
    ?? extraerNumeroEntero(cotizacion.numeroCorrelativo)
  if (directo) return padNumeroCotizacion(directo)

  const lista = listaCotizacionesConocidas({ ...extras, cotizacion })
  const orden = [...lista].sort((a, b) => {
    const ta = tiempoCotizacion(a)
    const tb = tiempoCotizacion(b)
    if (ta !== tb) return ta - tb
    return String(a.id || '').localeCompare(String(b.id || ''))
  })
  const idx = orden.findIndex((c) => String(c.id) === String(cotizacion.id || ''))
  if (idx >= 0) return padNumeroCotizacion(idx + 1)
  return padNumeroCotizacion(lista.length || 1)
}

function tipoDocumentoVisual(cotizacion = {}, extras = {}) {
  if (extras.docTipo) return String(extras.docTipo).toLowerCase()
  const tipo = String(cotizacion.tipoComprobante || cotizacion.tipo || cotizacion.docTipo || '').toLowerCase()
  if (tipo.includes('boleta') || tipo === 'be') return 'boleta'
  if (tipo.includes('factura') || tipo === 'fe') return 'factura'
  if (cotizacion.esCotizacion || tipo.includes('cotiz') || tipo.includes('nota')) return 'cotizacion'
  try {
    const path = String((typeof location !== 'undefined' && location.pathname) || '')
    if (path.includes('cotiz')) return 'cotizacion'
  } catch { /* ignore */ }
  return 'factura'
}

function datosDesdeCotizacion(cotizacion = {}, extras = {}) {
  let company = extras.company || null
  if (!company) {
    try { company = JSON.parse(localStorage.getItem('company') || 'null') } catch { company = null }
  }
  const clienteObj = extras.cliente || null
  const productos = cotizacion.productos || cotizacion.items || []
  const fecha = extras.formatDate ? extras.formatDate(cotizacion.fecha) : formatFechaCorta(cotizacion.fecha)
  const vencimiento = cotizacion.fechaVencimiento
    ? (extras.formatDate ? extras.formatDate(cotizacion.fechaVencimiento) : formatFechaCorta(cotizacion.fechaVencimiento))
    : ''
  const partes = String(fecha || '').split(/[/-]/)
  const items = productos.map((p, i) => {
    const talla = p.talla || p.variante?.talla || ''
    const color = p.color || p.variante?.color || ''
    const extra = [talla && `T${String(talla).replace(/^T/i, '')}`, color].filter(Boolean).join(' · ')
    const nombre = p.nombre || p.descripcion || ''
    const cant = Number(p.cantidad) || 0
    const precio = Number(p.precioUnitario ?? p.precio) || 0
    const desc = Number(p.descuentoMonto ?? p.descuento) || 0
    const linea = p.subtotal != null ? Number(p.subtotal) : (precio * cant) - desc
    return {
      n: i + 1,
      descripcion: extra ? `${nombre} (${extra})` : nombre,
      cantidad: cant || '',
      precio: fmtMonedaPlantilla(precio),
      total: fmtMonedaPlantilla(linea),
      costo: fmtMonedaPlantilla(p.costoUnitario ?? p.productoOriginal?.costoUnitario ?? p.productoOriginal?.precioCompra),
      descuento: desc ? fmtMonedaPlantilla(desc) : '',
      presentacion: p.presentacion || p.unidad || ''
    }
  })
  const nombreCliente = cotizacion.cliente
    || [clienteObj?.nombres || clienteObj?.nombre, clienteObj?.apellidos].filter(Boolean).join(' ').trim()
    || ''
  return {
    empresa: company?.razonSocial || company?.nombre || company?.name || extras.empresa || 'NOMBRE DE LA EMPRESA',
    fecha,
    fechaDia: partes[0] || '',
    fechaMes: partes[1] || '',
    fechaAnio: partes[2] || '',
    vencimiento,
    cliente: nombreCliente,
    direccion: cotizacion.clienteDireccion || cotizacion.direccionCliente || clienteObj?.direccion || clienteObj?.direccionFiscal || '',
    telefono: cotizacion.clienteTelefono || clienteObj?.telefono || company?.telefono || '',
    email: cotizacion.clienteEmail || clienteObj?.correoElectronico || clienteObj?.email || company?.email || company?.correo || '',
    web: company?.web || company?.sitioWeb || company?.paginaWeb || '',
    fax: company?.fax || company?.ruc || '',
    numero: formatearNumeroCotizacion(cotizacion, extras),
    vendedor: cotizacion.vendedor || '',
    local: nombreLocalVisible(cotizacion.localNombre || cotizacion.local, extras),
    almacen: nombreLocalVisible(cotizacion.almacenNombre || cotizacion.almacen, extras),
    moneda: cotizacion.moneda || 'Soles',
    observaciones: cotizacion.observaciones || '',
    items,
    subtotal: fmtMonedaPlantilla(cotizacion.subtotal),
    descuento: fmtMonedaPlantilla(cotizacion.descuento),
    impuesto: fmtMonedaPlantilla(cotizacion.impuesto),
    icbper: fmtMonedaPlantilla(cotizacion.icbper),
    total: fmtMonedaPlantilla(cotizacion.total),
    pago: cotizacion.formaPago || '',
    tipoComprobante: cotizacion.tipoComprobante || cotizacion.tipo || '',
    docTipo: tipoDocumentoVisual(cotizacion, extras),
    totalRaw: Number(cotizacion.total) || 0,
    rucEmpresa: company?.ruc || company?.tax_id || extras.rucEmpresa || '',
    docCliente: cotizacion.numeroDocumento || cotizacion.ruc || clienteObj?.numeroDocumento || clienteObj?.ruc || '',
    tipoDocCliente: cotizacion.tipoDocumento || (cotizacion.ruc ? 'RUC' : ''),
    serie: cotizacion.serie || '',
    galeria: cotizacion.galeria || extras.galeria || '',
    stand: cotizacion.stand || extras.stand || ''
  }
}

function htmlPlantillaFactura(estilo, datos = {}) {
  const empresa = esc(datos.empresa || 'NOMBRE DE LA EMPRESA')
  const fecha = esc(datos.fecha || '')
  const cliente = esc(datos.cliente || '')
  const direccion = esc(datos.direccion || '')
  const numero = esc(datos.numero || '')
  const telefono = esc(datos.telefono || '')
  const email = esc(datos.email || '')
  const web = esc(datos.web || '')
  const fax = esc(datos.fax || '')
  const vendedor = esc(datos.vendedor || '')
  const observaciones = esc(datos.observaciones || '')
  const subtotal = esc(datos.subtotal || '')
  const impuesto = esc(datos.impuesto || '')
  const total = esc(datos.total || '')
  const vencimiento = esc(datos.vencimiento || '')
  const items = Array.isArray(datos.items) ? datos.items : []
  const pago = String(datos.pago || '').toLowerCase()
  const tipoDoc = String(datos.docTipo || tipoDocumentoVisual({ tipoComprobante: datos.tipoComprobante }, {})).toLowerCase()
  const esBoleta = tipoDoc.includes('boleta') || estilo === 'boleta-de-venta'
  const esCotiz = tipoDoc.includes('cotiz')
  const tituloDoc = esCotiz ? 'COTIZACIÓN - NOTA DE VENTA' : esBoleta ? 'BOLETA' : 'FACTURA'
  const tituloCom = esCotiz ? 'Cotización - Nota de Venta' : esBoleta ? 'Boleta Comercial' : 'Factura Comercial'
  const tituloOrder = esCotiz ? 'Cotización' : esBoleta ? 'Boleta' : 'Order Form'
  const tituloAmarillo = esCotiz ? 'COTIZACIÓN<br/><span class="pfv-am-sub">NOTA DE VENTA</span>' : tituloDoc
  const galeria = esc(datos.galeria || datos.local || '')
  const stand = esc(datos.stand || '')

  const filaAmarilla = (n) => {
    const it = items[n - 1]
    if (!it) return `<tr><td>${n}</td><td></td><td></td><td></td><td></td></tr>`
    return `<tr><td>${n}</td><td>${esc(it.descripcion)}</td><td>${esc(it.cantidad)}</td><td>${esc(it.precio)}</td><td>${esc(it.total)}</td></tr>`
  }
  const filaOrder = (n) => {
    const it = items[n - 1]
    if (!it) return `<tr><td class="n">${n}</td><td></td><td></td><td class="amt"></td></tr>`
    return `<tr><td class="n">${esc(it.cantidad) || n}</td><td>${esc(it.descripcion)}</td><td>${esc(it.precio)}</td><td class="amt">${esc(it.total)}</td></tr>`
  }
  const filaCom = (n) => {
    const it = items[n - 1]
    if (!it) return `<tr><td></td><td></td><td></td><td></td></tr>`
    return `<tr><td>${esc(it.cantidad)}</td><td>${esc(it.descripcion)}</td><td>${esc(it.precio)}</td><td>${esc(it.total)}</td></tr>`
  }
  const filaBol = (n) => {
    const it = items[n - 1]
    if (!it) {
      const thanks = n === 14 ? '<em class="pfv-bol-gracias">Gracias por su Compra</em>' : ''
      return `<tr><td></td><td>${thanks}</td><td></td><td></td></tr>`
    }
    return `<tr><td>${esc(it.cantidad)}</td><td>${esc(it.descripcion)}</td><td>${esc(it.precio)}</td><td>${esc(it.total)}</td></tr>`
  }
  const payOn = (key) => (pago.includes(key) ? ' on' : '')

  if (estilo === 'boleta-de-venta') {
    return `
      <div class="pfv pfv-bol">
        <div class="pfv-bol-top">
          <div class="pfv-bol-brand">
            <h1>${empresa}</h1>
            <p>VENTA DE ARTÍCULOS NACIONALES E IMPORTADOS POR MAYOR Y MENOR</p>
          </div>
          <div class="pfv-bol-right">
            <div class="pfv-bol-box">
              <div class="tit">BOLETA DE VENTA</div>
              <div class="num">${numero}</div>
            </div>
            <div class="pfv-bol-date">
              <span>DIA<br/><b>${esc(datos.fechaDia || '')}</b></span>
              <span>MES<br/><b>${esc(datos.fechaMes || '')}</b></span>
              <span>AÑO<br/><b>${esc(datos.fechaAnio || '')}</b></span>
            </div>
          </div>
        </div>
        <div class="pfv-bol-fields">
          <div class="ln"><span>GALERIA</span><span class="q">“</span><u>${galeria}</u><span class="q">”</span><span>STAND</span><u class="short">${stand}</u></div>
          <div class="ln"><span>Señor(es):</span><u>${cliente}</u></div>
          <div class="ln"><span>Dirección:</span><u>${direccion}</u></div>
        </div>
        <table class="pfv-bol-table">
          <thead><tr><th class="c">CANT.</th><th>DESCRIPCIÓN</th><th class="p">P. UNIT.</th><th class="p">IMPORTE</th></tr></thead>
          <tbody>
            ${rows(16).map((n) => filaBol(n)).join('')}
          </tbody>
        </table>
        <div class="pfv-bol-end">
          <div class="notes">CONTROL INTERNO<br/>SALIDA LA MERCADERIA<br/>NO HAY LUGAR A RECLAMO</div>
          <div class="tot"><span>TOTAL S/</span><b>${total}</b></div>
        </div>
      </div>`
  }

  if (estilo === 'factura-electronica') {
    const totN = Number(datos.totalRaw != null ? datos.totalRaw : 0)
    const baseN = Math.round((totN / 1.18) * 100) / 100
    const igvN = Math.round((totN - baseN) * 100) / 100
    const tituloEle = esBoleta ? 'BOLETA ELECTRÓNICA' : 'FACTURA ELECTRÓNICA'
    const serieEle = esc(datos.serie || (esBoleta ? 'B001' : 'F001'))
    const numEle = esc(datos.numero || '00000001')
    const docLbl = esc(datos.tipoDocCliente || (esBoleta ? (datos.docCliente ? 'DNI' : '') : 'RUC'))
    const docNro = esc(datos.docCliente || '')
    const rucEmisor = esc(datos.rucEmpresa || datos.fax || '')
    const filasEle = rows(8).map((n) => {
      const it = items[n - 1]
      if (!it) return '<tr><td></td><td></td><td></td><td></td></tr>'
      return `<tr><td>${esc(it.descripcion)}</td><td>${esc(it.cantidad)}</td><td>S/ ${esc(it.precio)}</td><td>S/ ${esc(it.total)}</td></tr>`
    }).join('')
    return `
      <div class="pfv pfv-ele">
        <div class="pfv-ele-head">
          <div>
            <div class="pfv-ele-co">${empresa}</div>
            <div class="pfv-ele-ruc">${rucEmisor ? 'RUC ' + rucEmisor : ''}</div>
          </div>
          <div class="pfv-ele-right">
            <div class="pfv-ele-tit">${tituloEle}</div>
            <div class="pfv-ele-num">${serieEle}-${numEle}</div>
          </div>
        </div>
        <div class="pfv-ele-body">
          <div class="pfv-ele-lab">SEÑOR(ES)</div>
          <div class="pfv-ele-nom">${cliente}</div>
          <div class="pfv-ele-doc">${docLbl && docNro ? docLbl + ' ' + docNro : ''}</div>
          <div class="pfv-ele-meta">Fecha: ${fecha} &nbsp; Moneda: PEN${datos.pago ? ' · ' + esc(datos.pago) : ''}</div>
          <table class="pfv-ele-table">
            <thead><tr><th>DESCRIPCIÓN</th><th>CANT.</th><th>P. UNIT.</th><th>IMPORTE</th></tr></thead>
            <tbody>${filasEle}</tbody>
          </table>
          <div class="pfv-ele-sums">
            <div><span>Op. gravada</span><b>S/ ${baseN.toFixed(2)}</b></div>
            <div><span>IGV (18%)</span><b>S/ ${igvN.toFixed(2)}</b></div>
            <div class="tot"><span>TOTAL</span><b>S/ ${totN.toFixed(2)}</b></div>
          </div>
          <div class="pfv-ele-foot">Representación impresa de la ${esBoleta ? 'boleta' : 'factura'} electrónica.<br/>Emitida por FACTURADOR · Apli</div>
        </div>
      </div>`
  }

  if (estilo === 'factura-amarilla') {
    return `
      <div class="pfv pfv-amarilla">
        <div class="pfv-am-top">
          <div class="pfv-am-yellow">
            <svg class="pfv-am-yellow-fill" viewBox="0 0 10 10" preserveAspectRatio="none" aria-hidden="true"><rect width="10" height="10" fill="#FFD300"/></svg>
            <div class="pfv-am-yellow-body">
              <div class="pfv-am-title${esCotiz ? ' pfv-am-title-cotiz' : ''}">${tituloAmarillo}</div>
              <div class="pfv-am-line"></div>
              <div class="pfv-am-co">${empresa}</div>
            </div>
          </div>
          <div class="pfv-am-meta">
            <div class="pfv-am-fecha"><span>Fecha</span><b>${fecha}</b></div>
            <div class="pfv-am-rule">${esc(datos.numero ? 'Nº ' + datos.numero : '')}${vencimiento ? ' · Vence ' + vencimiento : ''}${vendedor ? ' · ' + vendedor : ''}</div>
            <div class="pfv-am-rule">${cliente}</div>
            <div class="pfv-am-rule">${esc(datos.local || datos.almacen || '')}${datos.moneda ? ' · ' + esc(datos.moneda) : ''}</div>
          </div>
        </div>
        <table class="pfv-am-table">
          <thead>
            <tr>
              <th class="c-n">N.º</th>
              <th class="c-d">Descripción artículo</th>
              <th class="c-q">Cant.</th>
              <th class="c-p">Precio</th>
              <th class="c-t">Total</th>
            </tr>
          </thead>
          <tbody>
            ${rows(15).map((n) => filaAmarilla(n)).join('')}
          </tbody>
        </table>
        <div class="pfv-am-foot">
          <div class="pfv-am-contact">
            <div><span class="ico">📠</span> Fax/Otros ${fax}</div>
            <div><span class="ico">☎</span> Teléfono ${telefono}</div>
            <div><span class="ico">✉</span> Correo electrónico ${email}</div>
            <div><span class="ico">🌐</span> Página web ${web}</div>
          </div>
          <div class="pfv-am-tot">
            <div><span>Subtotal:</span><i>${subtotal}</i></div>
            <div><span>Impuestos:</span><i>${impuesto}</i></div>
            <div><span>Total:</span><i>${total}</i></div>
            <div class="firma"><i></i><small>Firma</small></div>
          </div>
        </div>
      </div>`
  }

  if (estilo === 'order-form') {
    return `
      <div class="pfv pfv-order">
        <div class="pfv-or-title">${tituloOrder}</div>
        <div class="pfv-or-meta">
          <div>DATE: <b>${fecha}</b></div>
          <div>ORDER NUMBER: <b>${numero}</b></div>
        </div>
        <div class="pfv-or-grid">
          <div class="box name"><label>NAME</label><div>${cliente}</div></div>
          <div class="box phone"><label>PHONE</label><div>${telefono}</div></div>
          <div class="box email"><label>EMAIL</label><div>${email}</div></div>
          <div class="box addr"><label>ADDRESS</label><div>${direccion}</div></div>
        </div>
        <div class="pfv-or-pay">
          <span>PAYMENT</span>
          <label class="${payOn('efectivo') || payOn('cash')}"><i></i> CASH</label>
          <label class="${payOn('tarjeta') || payOn('card') || payOn('credito')}"><i></i> CREDIT CARD</label>
          <label class="${payOn('cheque') || payOn('check')}"><i></i> CHECK</label>
          <label class="${payOn('otro') || payOn('yape') || payOn('transfer')}"><i></i> OTHER</label>
        </div>
        <div class="pfv-or-notes"><span>NOTES</span><div>${observaciones}</div></div>
        <table class="pfv-or-table">
          <thead><tr><th>QTY</th><th>DESCRIPTION</th><th>PRICE</th><th>AMOUNT</th></tr></thead>
          <tbody>
            ${rows(12).map((n) => filaOrder(n)).join('')}
          </tbody>
        </table>
        <div class="pfv-or-foot">
          <div class="sign">SIGNED/SEALED</div>
          <div class="sums">
            <div><span>TAX</span><b>${impuesto}</b></div>
            <div><span>TOTAL</span><b>${total}</b></div>
          </div>
        </div>
      </div>`
  }

  return `
    <div class="pfv pfv-com">
      <div class="pfv-com-title">${tituloCom}</div>
      <div class="pfv-com-head">
        <div class="left">
          <div class="row"><label>SEÑOR (ES)</label><span>${cliente}</span></div>
          <div class="row"><label>DIRECCIÓN</label><span>${direccion}</span></div>
          <div class="opts">
            <div>CRÉDITO</div>
            <div>CONTADO</div>
            <div>VENDIDO POR ${vendedor}</div>
          </div>
        </div>
        <div class="fecha">
          <div class="flab">FECHA</div>
          <div class="fcols"><span>DÍA<br/>${esc(datos.fechaDia || '')}</span><span>MES<br/>${esc(datos.fechaMes || '')}</span><span>AÑO<br/>${esc(datos.fechaAnio || '')}</span></div>
        </div>
      </div>
      <table class="pfv-com-table">
        <thead><tr><th>CANT.</th><th>DESCRIPCIÓN</th><th>PRECIO</th><th>VALOR</th></tr></thead>
        <tbody>
          ${rows(12).map((n) => filaCom(n)).join('')}
        </tbody>
      </table>
      <div class="pfv-com-foot">
        <div class="son">Son: <u>${observaciones || total}</u></div>
        <div class="total"><span>TOTAL</span><b>${total}</b></div>
      </div>
      <div class="pfv-com-fine">GRACIAS POR SU COMPRA<br/>NO SE ADMITEN DEVOLUCIONES</div>
    </div>`
}
const CSS_PLANTILLAS_FACTURA = `
.editor-pdf-modal{min-height:0}
.editor-pdf-modal>.flex-1{min-height:0!important}
.editor-pdf-modal .editor-canvas-scroll,
.editor-pdf-modal .flex-1.flex.justify-center.overflow-auto{
  min-height:0!important;
  min-width:0!important;
  align-items:flex-start!important;
  justify-content:center!important;
  overflow:auto!important;
  overflow-y:scroll!important;
  -webkit-overflow-scrolling:touch;
}
.editor-pdf-modal .editor-canvas-scroll>.relative,
.editor-pdf-modal .flex-1.flex.justify-center.overflow-auto>.relative{
  overflow:visible!important;
  padding-bottom:80px!important;
}
.editor-pdf-modal .canvas-documento{overflow:visible!important}
.pfv,.pfv *{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;color-adjust:exact!important}
.pfv{position:absolute;inset:0;width:100%;height:100%;box-sizing:border-box;overflow:hidden;pointer-events:none;font-family:Arial,Helvetica,sans-serif}
.pfv *{box-sizing:border-box}
.pfv-amarilla{padding:4.5% 5% 3.5%;color:#003B49;background:#fff;display:flex;flex-direction:column}
.pfv-am-top{display:flex;justify-content:space-between;align-items:flex-start;gap:4%;margin-bottom:2.5%;flex-shrink:0}
.pfv-am-yellow{position:relative;width:52%;background:#FFD300!important;padding:0;overflow:hidden}
.pfv-am-yellow-fill{position:absolute;left:0;top:0;width:100%;height:100%;display:block;z-index:0}
.pfv-am-yellow-body{position:relative;z-index:1;padding:3.2% 3.5% 2.6%;display:flex;flex-direction:column;align-items:flex-start}
.pfv-am-title{font-size:2.15em;font-weight:800;letter-spacing:.02em;line-height:1.12;display:block;margin:0;padding:0 0 8px;border:0;background:transparent}
.pfv-am-title-cotiz{font-size:1.05em;letter-spacing:.01em;line-height:1.12;padding-bottom:6px}
.pfv-am-title-cotiz .pfv-am-sub{display:block;font-size:.92em;letter-spacing:.04em}
.pfv-am-line{width:88%;height:3px;margin:0 0 10px;padding:0;border:0;background:#003B49;flex-shrink:0}
.pfv-am-co{font-size:.72em;font-weight:700;letter-spacing:.08em;display:block}
.pfv-am-meta{width:38%;padding-top:2%}
.pfv-am-fecha{display:flex;gap:8px;align-items:flex-end;font-size:.78em;font-weight:700;margin-bottom:8px}
.pfv-am-fecha b{font-weight:600;border-bottom:1.5px solid #003B49;flex:1;min-height:1em}
.pfv-am-rule{border-bottom:1.5px solid #003B49;min-height:14px;margin-top:4px;font-size:.68em;font-weight:600;line-height:1.3}
.pfv-am-table{width:100%;border-collapse:collapse;font-size:.68em;flex:none;table-layout:fixed}
.pfv-am-table th,.pfv-am-table td{border:1.5px solid #003B49;padding:3px 4px;height:1.55em;max-height:1.55em;vertical-align:middle;line-height:1.2}
.pfv-am-table tbody tr{height:1.55em}
.pfv-am-table th{text-align:left;font-weight:700}
.pfv-am-table .c-n{width:8%}.pfv-am-table .c-d{width:48%}.pfv-am-table .c-q,.pfv-am-table .c-p,.pfv-am-table .c-t{width:14%}
.pfv-am-foot{display:flex;justify-content:space-between;margin-top:3%;align-items:flex-start;flex-shrink:0}
.pfv-am-contact{font-size:.72em;line-height:1.7}
.pfv-am-contact .ico{display:inline-block;width:1.4em}
.pfv-am-tot{width:38%;font-size:.78em;font-weight:700}
.pfv-am-tot > div{display:flex;align-items:flex-end;gap:8px;margin-bottom:8px}
.pfv-am-tot i{flex:1;border-bottom:1.5px solid #003B49;min-height:12px;font-style:normal;text-align:right}
.pfv-am-tot .firma{margin-top:18px;flex-direction:column;align-items:flex-end}
.pfv-am-tot .firma i{width:100%;display:block}
.pfv-am-tot .firma small{font-size:.75em;font-weight:600}

.pfv-order{padding:5% 6% 4%;color:#222;background:#fff;display:flex;flex-direction:column}
.pfv-or-title{font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:2.05em;text-align:center;color:#333;margin-bottom:2%}
.pfv-or-meta{display:flex;justify-content:space-between;font-size:.72em;font-weight:700;letter-spacing:.04em;margin-bottom:2.5%}
.pfv-or-grid{display:grid;grid-template-columns:1.3fr .9fr;grid-template-areas:"name phone" "name email" "addr addr";border:1.5px solid #111;margin-bottom:2%}
.pfv-or-grid .box{border:1px solid #111;padding:4px 6px;min-height:38px;font-size:.65em}
.pfv-or-grid .box label{display:block;font-weight:800;letter-spacing:.06em;font-size:.9em}
.pfv-or-grid .name{grid-area:name;min-height:76px}
.pfv-or-grid .phone{grid-area:phone}
.pfv-or-grid .email{grid-area:email}
.pfv-or-grid .addr{grid-area:addr;min-height:32px}
.pfv-or-pay{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;border:1.5px solid #111;padding:6px 8px;font-size:.62em;font-weight:700;margin-bottom:2%}
.pfv-or-pay > span{margin-right:6px}
.pfv-or-pay i{display:inline-block;width:10px;height:10px;border:1.5px solid #111;border-radius:50%;margin-right:4px;vertical-align:middle}
.pfv-or-pay label.on i{background:#111}
.pfv-or-notes{display:flex;align-items:center;gap:8px;border:1.5px solid #111;padding:6px 8px;font-size:.62em;font-weight:700;margin-bottom:2%}
.pfv-or-notes div{flex:1;border:1px solid #111;min-height:22px}
.pfv-or-table{width:100%;border-collapse:collapse;font-size:.62em;flex:none;table-layout:fixed}
.pfv-or-table th{background:#111;color:#fff;padding:5px 4px;font-weight:800;letter-spacing:.04em}
.pfv-or-table td{border:1px solid #111;padding:2px 4px;height:1.5em;max-height:1.5em;vertical-align:middle;line-height:1.2}
.pfv-or-table tbody tr{height:1.5em}
.pfv-or-table .n{width:8%;text-align:center;color:#888}
.pfv-or-table .amt{background-image:linear-gradient(to right,transparent 70%,transparent 70%),repeating-linear-gradient(to right,transparent 0,transparent calc(100% - 18px),#111 calc(100% - 18px),#111 calc(100% - 17px),transparent calc(100% - 17px))}
.pfv-or-foot{display:flex;justify-content:space-between;align-items:flex-end;margin-top:3%;font-size:.7em;font-weight:800}
.pfv-or-foot .sign{letter-spacing:.04em}
.pfv-or-foot .sums{width:42%}
.pfv-or-foot .sums div{display:flex;gap:8px;align-items:center;margin-top:6px}
.pfv-or-foot .sums b{flex:1;border:1.5px solid #111;min-height:22px;font-style:normal;text-align:right;padding:2px 4px}

.pfv-com{padding:4.5% 5%;color:#0070C0;background:#fff;display:flex;flex-direction:column}
.pfv-com-title{text-align:center;font-family:Georgia,'Times New Roman',serif;font-size:1.85em;font-weight:700;padding-bottom:6px;border-bottom:2px solid #0070C0;margin-bottom:2.5%}
.pfv-com-head{display:flex;gap:2%;border:1.5px solid #0070C0;margin-bottom:2%;font-size:.68em}
.pfv-com-head .left{flex:1}
.pfv-com-head .row{display:flex;gap:6px;padding:5px 6px;border-bottom:1px solid #0070C0}
.pfv-com-head .row label{font-weight:800;white-space:nowrap}
.pfv-com-head .row span{flex:1;border-bottom:1px dotted #0070C0}
.pfv-com-head .opts{display:grid;grid-template-columns:1fr 1fr 1.2fr}
.pfv-com-head .opts div{border-right:1px solid #0070C0;padding:6px;font-weight:800;text-align:center}
.pfv-com-head .opts div:last-child{border-right:0}
.pfv-com-head .fecha{width:28%;border-left:1.5px solid #0070C0;text-align:center}
.pfv-com-head .flab{font-weight:800;padding:4px;border-bottom:1px solid #0070C0}
.pfv-com-head .fcols{display:grid;grid-template-columns:1fr 1fr 1fr;height:calc(100% - 24px)}
.pfv-com-head .fcols span{border-right:1px solid #0070C0;padding-top:6px;font-weight:700}
.pfv-com-head .fcols span:last-child{border-right:0}
.pfv-com-table{width:100%;border-collapse:collapse;font-size:.68em;flex:none;table-layout:fixed}
.pfv-com-table th{background:#0070C0;color:#fff;padding:5px 4px;font-weight:800}
.pfv-com-table td{border:1px solid #0070C0;height:1.55em;max-height:1.55em;padding:2px 5px;vertical-align:middle;line-height:1.2}
.pfv-com-table tbody tr{height:1.55em}
.pfv-com-foot{display:flex;justify-content:space-between;align-items:center;margin-top:2%;font-size:.75em}
.pfv-com-foot .son{flex:1} .pfv-com-foot .son u{display:inline-block;width:70%;border-bottom:1px solid #0070C0}
.pfv-com-foot .total{display:flex;align-items:stretch}
.pfv-com-foot .total span{background:#0070C0;color:#fff;font-weight:800;padding:6px 12px}
.pfv-com-foot .total b{border:1.5px solid #0070C0;min-width:90px;padding:4px 8px;color:#0070C0}
.pfv-com-fine{margin-top:3%;font-size:.62em;font-weight:700;line-height:1.45}
.pfv-bol{padding:3.6% 5% 3%;color:#00008B;background:#fff;display:flex;flex-direction:column;font-family:Arial,Helvetica,sans-serif}
.pfv-bol-top{display:flex;justify-content:space-between;align-items:flex-start;gap:5%;margin-bottom:2%;flex-shrink:0}
.pfv-bol-brand{flex:1;padding-top:4px}
.pfv-bol-brand h1{font-family:Georgia,'Times New Roman',serif;font-size:2.05em;margin:0;letter-spacing:.08em;font-weight:800;color:#00008B}
.pfv-bol-brand p{font-family:Arial,Helvetica,sans-serif;font-size:.5em;margin:8px 0 0;letter-spacing:.04em;max-width:94%;line-height:1.4;font-weight:700;color:#00008B}
.pfv-bol-right{width:36%;flex-shrink:0}
.pfv-bol-box{border:3px solid #00008B;border-radius:14px;overflow:hidden;background:#00008B}
.pfv-bol-box .tit{background:#00008B;color:#fff;font-size:1.05em;font-weight:800;padding:10px 8px 8px;letter-spacing:.08em;text-align:center}
.pfv-bol-box .num{background:#fff;margin:0 10px 10px;min-height:1.55em;border-radius:2px;font-size:.85em;font-weight:700;padding:6px 8px;text-align:center;color:#00008B}
.pfv-bol-date{display:flex;gap:5px;margin-top:8px}
.pfv-bol-date span{flex:1;border:1.5px solid #00008B;background:#fff;text-align:center;font-size:.48em;font-weight:800;padding:4px 2px 6px;line-height:1.3;color:#00008B}
.pfv-bol-date span b{display:block;font-size:1.35em;font-weight:700;min-height:1em}
.pfv-bol-fields{font-size:.72em;font-weight:700;margin:4px 0 12px;color:#00008B}
.pfv-bol-fields .ln{display:flex;gap:8px;align-items:flex-end;margin-top:9px}
.pfv-bol-fields .q{flex:0 0 auto}
.pfv-bol-fields u{flex:1;border-bottom:1px dotted #00008B;min-height:1.15em;text-decoration:none;font-style:normal}
.pfv-bol-fields u.short{flex:0 0 22%}
.pfv-bol-table{width:100%;border-collapse:collapse;font-size:.62em;flex:none;table-layout:fixed}
.pfv-bol-table th{background:#00008B;color:#fff;padding:7px 4px;font-weight:800;letter-spacing:.04em}
.pfv-bol-table th.c{width:12%}.pfv-bol-table th.p{width:16%}
.pfv-bol-table td{border:1px solid #00008B;padding:2px 4px;height:1.45em;max-height:1.45em;vertical-align:middle}
.pfv-bol-table tbody tr{height:1.45em}
.pfv-bol-gracias{font-family:'Segoe Script','Brush Script MT','Comic Sans MS',cursive;font-size:1.35em;font-style:italic;font-weight:600;color:#00008B;display:block;text-align:center;padding:4px 0}
.pfv-bol-end{display:flex;justify-content:space-between;align-items:flex-end;font-size:.55em;font-weight:700;flex-shrink:0;margin-top:10px;color:#00008B}
.pfv-bol-end .notes{line-height:1.5;letter-spacing:.02em}
.pfv-bol-end .tot{display:flex;align-items:center;gap:8px;font-size:1.55em;font-weight:800}
.pfv-bol-end .tot b{border:2px solid #00008B;min-width:96px;padding:6px 10px;text-align:right;font-size:.85em;font-weight:700;background:#fff}
.pfv-ele{padding:0;color:#111;background:#fff;display:flex;flex-direction:column;font-family:Arial,Helvetica,sans-serif}
.pfv-ele-head{background:#FFD300;color:#003B49;padding:4.2% 5% 3.4%;display:flex;justify-content:space-between;align-items:flex-start;flex-shrink:0}
.pfv-ele-co{font-weight:800;font-size:.95em;letter-spacing:.02em}
.pfv-ele-ruc{font-size:.62em;font-weight:700;margin-top:6px}
.pfv-ele-right{text-align:right}
.pfv-ele-tit{font-weight:800;font-size:1.05em;letter-spacing:.03em}
.pfv-ele-num{font-size:.72em;font-weight:700;margin-top:8px}
.pfv-ele-body{padding:4% 5% 3.5%;flex:1;display:flex;flex-direction:column}
.pfv-ele-lab{font-size:.52em;color:#666;letter-spacing:.08em;font-weight:700}
.pfv-ele-nom{font-size:1.05em;font-weight:800;margin:4px 0 6px;color:#111}
.pfv-ele-doc{font-size:.7em;font-weight:600;color:#333}
.pfv-ele-meta{font-size:.62em;margin-top:10px;color:#333}
.pfv-ele-table{width:100%;border-collapse:collapse;margin-top:18px;font-size:.62em}
.pfv-ele-table th{background:#003B49;color:#FFD300;text-align:left;padding:8px 6px;font-weight:800}
.pfv-ele-table td{border-bottom:1px solid #eee;padding:7px 6px;height:1.55em}
.pfv-ele-sums{margin-top:18px;align-self:flex-end;width:46%;font-size:.7em;font-weight:700}
.pfv-ele-sums > div{display:flex;justify-content:space-between;margin-bottom:7px}
.pfv-ele-sums .tot{background:#FFD300;color:#003B49;padding:8px 10px;margin-top:4px}
.pfv-ele-foot{font-size:.5em;color:#666;margin-top:auto;padding-top:18px}
`

function estiloDesdeNombre(nombre) {
  if (!nombre) return null
  const n = String(nombre).trim()
  if (n === 'factura-electronica' || n === 'factura-amarilla' || n === 'order-form' || n === 'factura-comercial' || n === 'boleta-de-venta') return n
  const t = [...PLANTILLAS_FACTURA_VISUAL, ...PLANTILLAS_BOLETA_VISUAL].find((p) => p.nombre === n || p.id === n || p.estiloVisual === n)
  return t ? t.estiloVisual : null
}

function esDocumentoBoleta(cotizacion) {
  const tipo = String(cotizacion?.tipoComprobante || cotizacion?.tipo || cotizacion?.docTipo || '').toLowerCase()
  return tipo.includes('boleta') || tipo === 'be'
}

function estiloVisualActivo(configuracionPDF, cotizacion) {
  try {
    if (esDocumentoBoleta(cotizacion)) {
      const boleta = estiloDesdeNombre(localStorage.getItem('apli_plantilla_boleta'))
        || estiloDesdeNombre(cotizacion?.estiloVisual)
        || estiloDesdeNombre(cotizacion?.plantillaPdf)
        || estiloDesdeNombre('Boleta Amarilla')
        || 'factura-amarilla'
      return boleta
    }
    const factura = estiloDesdeNombre(localStorage.getItem('apli_plantilla_factura'))
    if (factura) return factura
    const aplicada = estiloDesdeNombre(localStorage.getItem('cotizacion_plantilla_activa'))
      || estiloDesdeNombre(localStorage.getItem('apli_plantilla_documento'))
      || estiloDesdeNombre(localStorage.getItem('cotizacion_plantilla_preview'))
      || estiloDesdeNombre(typeof window !== 'undefined' ? window.__apliPlantillaPreview : '')
    if (aplicada) return aplicada
  } catch { /* ignore storage */ }
  const desdeConfig = estiloDesdeNombre(configuracionPDF?.estiloVisual)
  if (desdeConfig) return desdeConfig
  return estiloDesdeNombre(cotizacion?.estiloVisual) || estiloDesdeNombre(cotizacion?.plantillaPdf) || null
}

async function cargarHtml2Canvas() {
  if (typeof window !== 'undefined' && typeof window.html2canvas === 'function') {
    return window.html2canvas
  }
  const deadline = Date.now() + 4000
  while (Date.now() < deadline) {
    if (typeof window.html2canvas === 'function') return window.html2canvas
    await new Promise((r) => setTimeout(r, 80))
  }
  const urls = ['/assets/html2canvas.esm-CBrSDip1.js']
  for (const url of urls) {
    try {
      const loader = new Function('u', 'return import(u)')
      const mod = await Promise.race([
        loader(url),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 5000))
      ])
      const fn = mod && (mod.default || mod)
      if (typeof fn === 'function') {
        window.html2canvas = fn
        return fn
      }
    } catch (err) {
      console.warn('html2canvas load', url, err)
    }
  }
  throw new Error('No se pudo cargar el motor para generar el PDF')
}

function descargarCanvasComoPdf(canvas, filename) {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.93)
  const jpeg = atob(dataUrl.split(',')[1])
  const n = jpeg.length
  const img = new Uint8Array(n)
  for (let i = 0; i < n; i++) img[i] = jpeg.charCodeAt(i)
  const w = 595.28
  const h = 841.89
  const parts = []
  const xref = []
  let pos = 0
  const strToU8 = (s) => {
    const u = new Uint8Array(s.length)
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255
    return u
  }
  const add = (u8) => { parts.push(u8); pos += u8.length }
  const addStr = (s) => add(strToU8(s))
  addStr('%PDF-1.4\n')
  xref[1] = pos
  addStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
  xref[2] = pos
  addStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n')
  xref[3] = pos
  addStr('3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + w + ' ' + h + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n')
  xref[4] = pos
  addStr('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + canvas.width + ' /Height ' + canvas.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + n + ' >>\nstream\n')
  add(img)
  addStr('\nendstream\nendobj\n')
  xref[5] = pos
  const content = 'q ' + w + ' 0 0 ' + h + ' 0 0 cm /Im0 Do Q'
  addStr('5 0 obj\n<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream\nendobj\n')
  const xrefStart = pos
  addStr('xref\n0 6\n0000000000 65535 f \n')
  for (let i = 1; i <= 5; i++) addStr(('0000000000' + xref[i]).slice(-10) + ' 00000 n \n')
  addStr('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xrefStart + '\n%%EOF')
  let total = 0
  parts.forEach((p) => { total += p.length })
  const out = new Uint8Array(total)
  let o = 0
  parts.forEach((p) => { out.set(p, o); o += p.length })
  const blob = new Blob([out], { type: 'application/pdf' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename || 'cotizacion.pdf'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2500)
}

async function rasterizarPlantilla(estilo, datos) {
  const h2c = await cargarHtml2Canvas()
  const host = document.createElement('div')
  host.setAttribute('data-apli-pdf', '1')
  host.style.cssText = 'position:fixed;left:0;top:0;width:794px;height:1123px;background:#fff;z-index:1;pointer-events:none'
  const st = document.createElement('style')
  st.textContent = CSS_PLANTILLAS_FACTURA
  host.appendChild(st)
  const page = document.createElement('div')
  page.style.cssText = 'position:relative;width:794px;height:1123px;font-size:30.85px;background:#fff'
  page.innerHTML = htmlPlantillaFactura(estilo, datos)
  host.appendChild(page)
  document.body.appendChild(host)
  await new Promise((r) => setTimeout(r, 80))
  try {
    return await h2c(page, {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
      allowTaint: true,
      width: 794,
      height: 1123,
      windowWidth: 794,
      windowHeight: 1123,
      logging: false,
      imageTimeout: 2000,
      onclone: (clonedDoc) => {
        const y = clonedDoc.querySelector('.pfv-am-yellow')
        if (y) {
          y.style.background = '#FFD300'
          y.style.boxShadow = 'none'
          y.style.overflow = 'visible'
        }
        const line = clonedDoc.querySelector('.pfv-am-line')
        if (line) {
          line.style.height = '3px'
          line.style.border = '0'
          line.style.background = '#003B49'
        }
      }
    })
  } finally {
    host.remove()
  }
}

async function pintarPlantillaEnPdf(doc, estilo, datos) {
  const canvas = await rasterizarPlantilla(estilo, datos)
  doc.addImage(canvas.toDataURL('image/jpeg', 0.93), 'JPEG', 0, 0, 210, 297)
  return doc
}

function abrirImpresoraPlantilla(cotizacion, configuracionPDF, extras) {
  extras = extras || {}
  const cot = cotizacion || {}
  if (!extras.docTipo && esDocumentoBoleta(cot)) extras.docTipo = 'boleta'
  const esBol = String(extras.docTipo || '').toLowerCase().includes('boleta') || esDocumentoBoleta(cot)
  let estilo = estiloDesdeNombre(extras.estilo)
    || estiloDesdeNombre(configuracionPDF && configuracionPDF.estiloVisual)
    || estiloVisualActivo(configuracionPDF, cot)
  if (esBol) {
    const boletaOnly = estiloDesdeNombre(extras.estilo)
      || estiloDesdeNombre(localStorage.getItem('apli_plantilla_boleta'))
      || estiloDesdeNombre(cot.plantillaPdf)
      || 'boleta-de-venta'
    // No usar plantillas solo-factura (amarilla/order) para boleta
    if (!estilo || estilo === 'factura-amarilla' || estilo === 'order-form') estilo = boletaOnly
    if (!estilo) estilo = 'boleta-de-venta'
  }
  if (!estilo) return false
  const datos = datosDesdeCotizacion(cot, extras)
  if (esBol) datos.docTipo = 'boleta'
  const w = window.open('', '_blank')
  if (!w) {
    alert('Permite ventanas emergentes para abrir la impresora en otra pestaña')
    return false
  }
  const tituloWin = datos.docTipo === 'cotizacion' ? 'COTIZACIÓN - NOTA DE VENTA' : (esBol ? 'BOLETA' : 'FACTURA')
  w.document.open()
  w.document.write(
    '<!doctype html><html><head><meta charset="utf-8"><title>' + tituloWin + '</title>' +
    '<style>@page{size:A4;margin:0}html,body{margin:0;padding:0;width:210mm;height:297mm;background:#fff;' +
    '-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;color-adjust:exact!important}' +
    '*{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;color-adjust:exact!important}' +
    '.pfv{position:relative!important;inset:auto!important;width:210mm!important;height:297mm!important}' +
    '</style><style>' + CSS_PLANTILLAS_FACTURA + '</style></head><body>' +
    htmlPlantillaFactura(estilo, datos) + '</body></html>'
  )
  w.document.close()
  const imprimir = () => {
    try { w.focus(); w.print() } catch (e) { console.warn(e) }
  }
  if (w.document.readyState === 'complete') setTimeout(imprimir, 250)
  else w.onload = () => setTimeout(imprimir, 250)
  return true
}

async function descargarPlantillaSeleccionada(cotizacion, configuracionPDF, extras = {}) {
  return abrirImpresoraPlantilla(cotizacion, configuracionPDF, extras)
}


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
    var label = btn ? String(btn.textContent || '').replace(/s+/g, ' ').trim() : ''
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
  var label = String(btn.textContent || '').replace(/s+/g, ' ').trim()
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
  if (plantillaTimer) return
  plantillaTimer = setTimeout(function () {
    plantillaTimer = null
    tickPlantillas()
  }, 700)
})
var plantillaTimer = null
function needsPlantillaWork() {
  var p = String(location.pathname || '')
  if (p.indexOf('cotiz') !== -1 || p.indexOf('/ventas/realizar') !== -1) return true
  return !!(document.querySelector('.canvas-documento, .modal-title-plantillas, .editor-pdf-modal'))
}
function tickPlantillas() {
  if (!needsPlantillaWork()) return
  injectCss()
  rememberCurrentLocation()
  decorateGallery()
  paintCanvas()
  wireEditorDownload()
  enableEditorFullSheetScroll()
}
if (window.__apliOnDom) {
  window.__apliOnDom(function () { tickPlantillas() })
} else {
  mo.observe(document.documentElement, { childList: true, subtree: true })
}
if (window.__apliOnRoute) window.__apliOnRoute(function () { tickPlantillas() })
setInterval(function () {
  if (!needsPlantillaWork()) return
  rememberCurrentLocation()
  rememberListaCotizaciones()
  decorateGallery()
  paintCanvas()
  wireEditorDownload()
  enableEditorFullSheetScroll()
}, 2500)

})();
