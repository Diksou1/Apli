import { useEffect, useRef, useState } from 'react'
import { Download, FileText, Loader2, Receipt, Search } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useCurrency } from '../contexts/CurrencyContext'
import { getVentas, updateVenta, getClientes } from '../utils/firebaseUtils'
import { formatDate } from '../utils/dateUtils'
import { abrirImpresoraPlantilla } from '../utils/plantillasFacturaVisual'
import { consultarRucCompleto } from '../utils/apiPeru'

const tipoNorm = (venta) =>
  String(venta?.tipoComprobante || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim()

const esFactura = (venta) => {
  const t = tipoNorm(venta)
  return t.includes('FACTURA') || t === 'FE'
}

const esBoleta = (venta) => {
  const t = tipoNorm(venta)
  return t.includes('BOLETA') || t === 'BE'
}

const esNotaVenta = (venta) => {
  if (esFactura(venta) || esBoleta(venta)) return false
  const t = tipoNorm(venta)
  return !t || t.includes('NOTA') || t === 'NV' || t === 'NOTA VENTA'
}

const clienteVacio = (venta) => {
  const c = String(venta?.cliente || venta?.nombreCliente || '').trim()
  return !c || /^(clientes?\s+varios|anonimo|anónimo|cliente general|sin cliente|-)$/i.test(c)
}

const puedeConvertirAFactura = (venta) => {
  if (esFactura(venta) || esBoleta(venta)) return false
  return esNotaVenta(venta) || clienteVacio(venta)
}

const normalizeProductos = (venta) => {
  let raw = venta?.productos || venta?.items || venta?.detalle || venta?.productosVenta || []
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw)
    } catch {
      raw = []
    }
  }
  if (!Array.isArray(raw)) raw = []
  const list = raw
    .map((p) => {
      if (!p || typeof p !== 'object') return null
      const nombre = p.nombre || p.descripcion || p.producto || p.name || ''
      const cant = Number(p.cantidad != null ? p.cantidad : p.qty) || 0
      const precio = Number(p.precioUnitario != null ? p.precioUnitario : p.precio != null ? p.precio : p.price) || 0
      const sub = p.subtotal != null ? Number(p.subtotal) : precio * cant
      return {
        nombre,
        descripcion: nombre,
        cantidad: cant,
        precioUnitario: precio,
        precio,
        subtotal: sub,
        talla: p.talla || p.variante?.talla || '',
        color: p.color || p.variante?.color || '',
        presentacion: p.presentacion || ''
      }
    })
    .filter(Boolean)
  if (!list.length && Number(venta?.total) > 0) {
    list.push({
      nombre: 'Venta / factura',
      descripcion: 'Venta / factura',
      cantidad: 1,
      precioUnitario: Number(venta.total) || 0,
      precio: Number(venta.total) || 0,
      subtotal: Number(venta.total) || 0
    })
  }
  return list
}

const plantillaFacturaActiva = () => {
  try {
    const b = localStorage.getItem('apli_plantilla_factura') || localStorage.getItem('cotizacion_plantilla_activa') || ''
    if (b) return b
    const list = window.PLANTILLAS_FACTURA_VISUAL || []
    if (list[0]?.nombre) {
      localStorage.setItem('apli_plantilla_factura', list[0].nombre)
      return list[0].nombre
    }
  } catch {
    /* ignore */
  }
  return 'Factura Amarilla'
}

const FacturacionElectronica = () => {
  const { companyId } = useAuth()
  const { formatCurrency } = useCurrency()
  const [ventas, setVentas] = useState([])
  const [clientes, setClientes] = useState([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [vista, setVista] = useState('convertir')
  const [ventaSel, setVentaSel] = useState(null)
  const [convirtiendo, setConvirtiendo] = useState(false)
  const [consultandoRuc, setConsultandoRuc] = useState(false)
  const [errorRuc, setErrorRuc] = useState('')
  const ultimaConsultaRucRef = useRef('')
  const emptyClienteForm = () => ({
    ruc: '',
    razonSocial: '',
    direccionPrincipal: '',
    ubigeo: '',
    departamento: '',
    provincia: '',
    distrito: '',
    estadoSunat: '',
    condicionSunat: '',
    correoElectronico: '',
    telefono: '',
    regimen: ''
  })
  const [clienteForm, setClienteForm] = useState(emptyClienteForm)

  const clientePorRuc = (ruc) => {
    const dig = String(ruc || '').replace(/\D/g, '')
    if (!dig) return null
    return (clientes || []).find((c) => String(c.numeroDocumento || c.ruc || '').replace(/\D/g, '') === dig) || null
  }

  const consultarRucApiPeru = async (rucDigits, { silent = true } = {}) => {
    const ruc = String(rucDigits || '').replace(/\D/g, '')
    if (ruc.length !== 11) {
      if (!silent) alert('El RUC debe tener 11 dígitos')
      return
    }
    if (consultandoRuc) return
    setConsultandoRuc(true)
    setErrorRuc('')
    try {
      const existing = clientePorRuc(ruc)
      const { mapped, data } = await consultarRucCompleto(ruc)
      const razon = String(mapped.razonSocial || '').trim()
      if (!razon && !existing) throw new Error('API Perú no devolvió razón social')

      const fuentes = []
      if (mapped._fuentes?.ruc) fuentes.push('RUC')
      if (mapped._fuentes?.domicilio) fuentes.push('domicilio')
      if (mapped._fuentes?.contacto) fuentes.push('contacto')

      setClienteForm((p) => ({
        ...p,
        ruc,
        razonSocial: razon || existing?.razonSocial || existing?.nombre || p.razonSocial || '',
        direccionPrincipal:
          mapped.direccionPrincipal ||
          p.direccionPrincipal ||
          existing?.direccionPrincipal ||
          existing?.direccion ||
          '',
        ubigeo: mapped.ubigeo || p.ubigeo || existing?.ubigeo || '',
        departamento: mapped.departamento || '',
        provincia: mapped.provincia || '',
        distrito: mapped.distrito || '',
        estadoSunat: mapped.estadoSunat || '',
        condicionSunat: mapped.condicionSunat || '',
        regimen: mapped.regimen || existing?.regimen || '',
        correoElectronico:
          mapped.correoElectronico ||
          existing?.correoElectronico ||
          existing?.email ||
          p.correoElectronico ||
          '',
        telefono: mapped.telefono || existing?.telefono || p.telefono || ''
      }))
      ultimaConsultaRucRef.current = ruc

      if (!mapped._fuentes?.contacto && !existing?.correoElectronico && !existing?.email) {
        setErrorRuc(
          fuentes.length
            ? `Datos de ${fuentes.join(' + ')}. Contacto (correo/teléfono) no declarado en SUNAT.`
            : ''
        )
      } else if (fuentes.length) {
        setErrorRuc('')
      }

      // Guardar listas extras por si se muestran luego
      if (data?.contacto) {
        /* noop — ya mapeado */
      }
    } catch (err) {
      console.error('Error API Perú RUC:', err)
      const existing = clientePorRuc(ruc)
      if (existing) {
        setClienteForm((p) => ({
          ...p,
          ruc,
          razonSocial: existing.razonSocial || existing.nombre || existing.nombreCliente || p.razonSocial,
          direccionPrincipal: existing.direccionPrincipal || existing.direccion || '',
          ubigeo: existing.ubigeo || '',
          correoElectronico: existing.correoElectronico || existing.email || '',
          telefono: existing.telefono || '',
          regimen: existing.regimen || ''
        }))
        setErrorRuc('API Perú no respondió; se usaron datos del cliente guardado')
      } else {
        setErrorRuc(err.message || 'No se pudo consultar el RUC')
        if (!silent) alert(err.message || 'No se pudo consultar el RUC en API Perú')
      }
    } finally {
      setConsultandoRuc(false)
    }
  }

  useEffect(() => {
    if (!ventaSel || ventaSel.soloVer) return
    const ruc = String(clienteForm.ruc || '').replace(/\D/g, '')
    if (ruc.length !== 11) {
      if (ruc.length < 11) setErrorRuc('')
      return
    }
    if (ultimaConsultaRucRef.current === ruc) return
    ultimaConsultaRucRef.current = ruc
    consultarRucApiPeru(ruc, { silent: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clienteForm.ruc, ventaSel])

  const loadData = async () => {
    try {
      setLoading(true)
      const [data, clientesData] = await Promise.all([
        getVentas(companyId),
        getClientes(companyId).catch(() => [])
      ])
      setVentas(data || [])
      setClientes(clientesData || [])
    } catch (error) {
      console.error('Error al cargar ventas para facturación:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [companyId])

  const matchSearch = (venta) => {
    const q = searchTerm.toLowerCase()
    if (!q) return true
    return (
      String(venta.cliente || '').toLowerCase().includes(q) ||
      String(venta.tipoComprobante || '').toLowerCase().includes(q) ||
      String(venta.id || '').toLowerCase().includes(q) ||
      String(venta.vendedor || '').toLowerCase().includes(q) ||
      String(venta.numeroDocumento || venta.ruc || '').toLowerCase().includes(q)
    )
  }

  const convertibles = ventas.filter((v) => puedeConvertirAFactura(v) && v.estado !== 'Anulada' && matchSearch(v))
  const facturasEmitidas = ventas.filter((v) => esFactura(v) && matchSearch(v))
  const lista = vista === 'convertir' ? convertibles : facturasEmitidas
  const completadas = facturasEmitidas.filter((v) => v.estado === 'Completada' || !v.estado)
  const anuladas = facturasEmitidas.filter((v) => v.estado === 'Anulada')
  const totalFacturado = completadas.reduce((sum, v) => sum + (Number(v.total) || 0), 0)

  const abrirConversion = (venta) => {
    if (esBoleta(venta)) {
      alert('No se puede convertir una boleta a factura.')
      return
    }
    if (esFactura(venta)) {
      alert('Esta venta ya es una factura.')
      return
    }
    if (!puedeConvertirAFactura(venta)) {
      alert('Solo se pueden convertir notas de venta (o ventas sin cliente) a factura.')
      return
    }
    const ruc = String(venta.numeroDocumento || venta.ruc || '').replace(/\D/g, '')
    const existing = clientePorRuc(ruc)
    setClienteForm({
      ...emptyClienteForm(),
      ruc,
      razonSocial: clienteVacio(venta) ? (existing?.razonSocial || '') : (venta.cliente || venta.nombreCliente || ''),
      direccionPrincipal: venta.direccionCliente || existing?.direccionPrincipal || existing?.direccion || '',
      correoElectronico: venta.emailCliente || venta.correoElectronico || existing?.correoElectronico || existing?.email || '',
      telefono: venta.telefonoCliente || existing?.telefono || '',
      ubigeo: existing?.ubigeo || ''
    })
    ultimaConsultaRucRef.current = ''
    setErrorRuc('')
    setVentaSel(venta)
  }

  const confirmarConversion = async () => {
    if (!ventaSel) return
    const productos = normalizeProductos(ventaSel)
    if (!productos.length) {
      alert('La venta debe tener descripción, cantidad y precios de los productos.')
      return
    }
    if (!ventaSel.fecha) {
      alert('La venta debe tener fecha de emisión.')
      return
    }

    const ruc = String(clienteForm.ruc || '').replace(/\D/g, '')
    const razonSocial = String(clienteForm.razonSocial || '').trim()
    if (ruc.length !== 11) {
      alert('El RUC debe tener 11 dígitos.')
      return
    }
    if (!razonSocial) {
      alert('La razón social es obligatoria.')
      return
    }

    try {
      setConvirtiendo(true)
      await updateVenta(
        ventaSel.id,
        {
          tipoComprobante: 'FACTURA',
          cliente: razonSocial,
          nombreCliente: razonSocial,
          tipoDocumento: 'RUC',
          numeroDocumento: ruc,
          ruc,
          direccionCliente: String(clienteForm.direccionPrincipal || '').trim(),
          direccion: String(clienteForm.direccionPrincipal || '').trim(),
          ubigeo: String(clienteForm.ubigeo || '').trim(),
          departamento: String(clienteForm.departamento || '').trim(),
          provincia: String(clienteForm.provincia || '').trim(),
          distrito: String(clienteForm.distrito || '').trim(),
          estadoSunat: String(clienteForm.estadoSunat || '').trim(),
          condicionSunat: String(clienteForm.condicionSunat || '').trim(),
          correoElectronico: String(clienteForm.correoElectronico || '').trim(),
          emailCliente: String(clienteForm.correoElectronico || '').trim(),
          telefonoCliente: String(clienteForm.telefono || '').trim(),
          telefono: String(clienteForm.telefono || '').trim(),
          regimen: String(clienteForm.regimen || '').trim(),
          convertidoDesde: tipoNorm(ventaSel) || 'NOTA VENTA',
          convertidoAFacturaEn: new Date().toISOString()
        },
        companyId
      )
      setVentaSel(null)
      await loadData()
      setVista('emitidas')
    } catch (error) {
      console.error(error)
      alert('No se pudo convertir la nota de venta a factura.')
    } finally {
      setConvirtiendo(false)
    }
  }

  const handleDescargarPDF = (venta) => {
    const productos = normalizeProductos(venta)
    const plantilla = plantillaFacturaActiva()
    const ok = abrirImpresoraPlantilla(
      {
        ...venta,
        cliente: venta.cliente || venta.nombreCliente || '',
        nombreCliente: venta.nombreCliente || venta.cliente || '',
        productos,
        items: productos,
        tipoComprobante: 'FACTURA',
        docTipo: 'factura',
        numeroDocumento: venta.numeroDocumento || venta.ruc || '',
        estiloVisual: plantilla,
        plantillaPdf: plantilla
      },
      { estiloVisual: plantilla },
      { docTipo: 'factura', estilo: plantilla }
    )
    if (!ok) alert('Aplica una plantilla de factura en Ventas POS / Online → Presentación (pestaña Factura).')
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-16 h-16 border-4 border-primary-600 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold" style={{ color: 'var(--color-text)' }}>
          Facturación Electrónica
        </h1>
        <p className="text-sm mt-1" style={{ color: 'var(--color-text-secondary)' }}>
          Convierte notas de venta a factura electrónica. No se convierte de boleta a factura ni de factura a boleta.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="border rounded-lg p-4" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
          <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Por convertir</p>
          <p className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>{convertibles.length}</p>
        </div>
        <div className="border rounded-lg p-4" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
          <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Facturas emitidas</p>
          <p className="text-2xl font-bold text-blue-600">{facturasEmitidas.length}</p>
        </div>
        <div className="border rounded-lg p-4" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
          <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Total facturado</p>
          <p className="text-2xl font-bold text-green-600">{formatCurrency(totalFacturado)}</p>
        </div>
        <div className="border rounded-lg p-4" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
          <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Anuladas</p>
          <p className="text-2xl font-bold text-red-600">{anuladas.length}</p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex rounded-lg border overflow-hidden" style={{ borderColor: 'var(--color-border)' }}>
          <button
            onClick={() => setVista('convertir')}
            className={`px-4 py-2 text-sm font-semibold ${vista === 'convertir' ? 'bg-primary-600 text-white' : ''}`}
            style={vista === 'convertir' ? undefined : { backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}
          >
            Notas de venta
          </button>
          <button
            onClick={() => setVista('emitidas')}
            className={`px-4 py-2 text-sm font-semibold ${vista === 'emitidas' ? 'bg-primary-600 text-white' : ''}`}
            style={vista === 'emitidas' ? undefined : { backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}
          >
            Facturas emitidas
          </button>
        </div>
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input
            type="text"
            placeholder="Buscar por cliente, comprobante o número..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border rounded-lg"
            style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
          />
        </div>
      </div>

      <div className="border rounded-lg overflow-hidden" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead style={{ backgroundColor: 'var(--color-background)' }}>
              <tr>
                {['Fecha', 'Comprobante', 'Cliente', 'Vendedor', 'Total', 'Estado', 'Acciones'].map((h) => (
                  <th
                    key={h}
                    className={`px-4 py-3 text-sm font-semibold ${h === 'Total' || h === 'Acciones' ? 'text-center' : 'text-left'}`}
                    style={{ color: 'var(--color-text)' }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lista.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-4 py-8 text-center" style={{ color: 'var(--color-text-secondary)' }}>
                    {vista === 'convertir'
                      ? 'No hay notas de venta pendientes de convertir a factura'
                      : 'No hay facturas emitidas'}
                  </td>
                </tr>
              ) : (
                lista.map((venta) => (
                  <tr key={venta.id} className="border-t" style={{ borderColor: 'var(--color-border)' }}>
                    <td className="px-4 py-3 text-sm" style={{ color: 'var(--color-text-secondary)' }}>
                      {formatDate(venta.fecha)}
                    </td>
                    <td className="px-4 py-3 text-sm font-medium" style={{ color: 'var(--color-text)' }}>
                      {venta.tipoComprobante || 'NOTA VENTA'}
                    </td>
                    <td className="px-4 py-3 text-sm" style={{ color: 'var(--color-text)' }}>
                      {venta.cliente || 'Sin cliente'}
                    </td>
                    <td className="px-4 py-3 text-sm" style={{ color: 'var(--color-text-secondary)' }}>
                      {venta.vendedor || '-'}
                    </td>
                    <td className="px-4 py-3 text-sm text-right font-semibold" style={{ color: 'var(--color-text)' }}>
                      {formatCurrency(venta.total || 0)}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span
                        className={`px-2 py-1 rounded text-xs ${
                          venta.estado === 'Completada'
                            ? 'bg-green-100 text-green-800'
                            : venta.estado === 'Anulada'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-yellow-100 text-yellow-800'
                        }`}
                      >
                        {venta.estado || 'Pendiente'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <div className="flex items-center justify-center gap-2">
                        {vista === 'convertir' ? (
                          <button
                            onClick={() => abrirConversion(venta)}
                            className="px-3 py-1.5 bg-primary-600 text-white text-xs font-bold rounded hover:bg-primary-700"
                          >
                            Convertir a factura
                          </button>
                        ) : (
                          <button
                            onClick={() => setVentaSel({ ...venta, soloVer: true })}
                            className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                            title="Ver"
                          >
                            <FileText size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {ventaSel && (
        <div className="fixed inset-0 z-[200] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-lg rounded-t-2xl sm:rounded-lg overflow-hidden shadow-2xl" style={{ backgroundColor: 'var(--color-surface)' }}>
            <div className="bg-primary-600 text-white px-5 py-4 flex items-center justify-between">
              <h2 className="font-bold">
                {ventaSel.soloVer ? 'Detalle de factura' : 'Convertir nota de venta a factura'}
              </h2>
              <button onClick={() => setVentaSel(null)} className="text-white">
                ✕
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p style={{ color: 'var(--color-text-secondary)' }}>Comprobante actual</p>
                  <p className="font-semibold" style={{ color: 'var(--color-text)' }}>
                    {ventaSel.tipoComprobante || 'NOTA VENTA'}
                  </p>
                </div>
                <div>
                  <p style={{ color: 'var(--color-text-secondary)' }}>Fecha</p>
                  <p className="font-semibold" style={{ color: 'var(--color-text)' }}>
                    {formatDate(ventaSel.fecha)}
                  </p>
                </div>
                <div>
                  <p style={{ color: 'var(--color-text-secondary)' }}>Total</p>
                  <p className="font-bold text-lg" style={{ color: 'var(--color-text)' }}>
                    {formatCurrency(ventaSel.total || 0)}
                  </p>
                </div>
                <div>
                  <p style={{ color: 'var(--color-text-secondary)' }}>Requisito</p>
                  <p className="font-semibold" style={{ color: '#4f46e5' }}>
                    RUC + razón social
                  </p>
                </div>
              </div>

              {ventaSel.soloVer && (
                <div className="text-sm space-y-1">
                  <p>
                    Cliente: <b style={{ color: 'var(--color-text)' }}>{ventaSel.cliente || '-'}</b>
                  </p>
                  <p>
                    RUC:{' '}
                    <b style={{ color: 'var(--color-text)' }}>
                      {ventaSel.numeroDocumento || ventaSel.ruc || '-'}
                    </b>
                  </p>
                  {(ventaSel.direccionCliente || ventaSel.direccion) && (
                    <p>
                      Dirección: <b style={{ color: 'var(--color-text)' }}>{ventaSel.direccionCliente || ventaSel.direccion}</b>
                    </p>
                  )}
                  {(ventaSel.correoElectronico || ventaSel.emailCliente) && (
                    <p>
                      Correo: <b style={{ color: 'var(--color-text)' }}>{ventaSel.correoElectronico || ventaSel.emailCliente}</b>
                    </p>
                  )}
                  {(ventaSel.telefono || ventaSel.telefonoCliente) && (
                    <p>
                      Teléfono: <b style={{ color: 'var(--color-text)' }}>{ventaSel.telefono || ventaSel.telefonoCliente}</b>
                    </p>
                  )}
                </div>
              )}

              {normalizeProductos(ventaSel).length > 0 && (
                <div className="border-t pt-3" style={{ borderColor: 'var(--color-border)' }}>
                  <p className="text-sm font-semibold mb-2" style={{ color: 'var(--color-text)' }}>
                    Productos
                  </p>
                  {normalizeProductos(ventaSel).map((p, i) => {
                    const line =
                      p.subtotal != null && p.subtotal !== ''
                        ? Number(p.subtotal)
                        : (Number(p.precioUnitario || p.precio) || 0) * (Number(p.cantidad) || 1)
                    return (
                      <div key={i} className="flex justify-between text-sm gap-3">
                        <span className="min-w-0 break-words">
                          {p.cantidad || 1} {p.presentacion || 'und'} · {p.nombre}
                        </span>
                        <span className="shrink-0 font-medium">{formatCurrency(line || 0)}</span>
                      </div>
                    )
                  })}
                </div>
              )}

              {!ventaSel.soloVer && (
                <div className="space-y-3 border-t pt-3" style={{ borderColor: 'var(--color-border)' }}>
                  <p className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>
                    Al completar el RUC se consultan API Perú y los datos del cliente guardado (correo, teléfono, etc.).
                  </p>
                  <div>
                    <label className="block text-xs font-bold uppercase mb-1" style={{ color: 'var(--color-text-secondary)' }}>
                      RUC (11 dígitos)
                    </label>
                    <div className="flex gap-2">
                      <input
                        value={clienteForm.ruc}
                        onChange={(e) => {
                          const ruc = e.target.value.replace(/\D/g, '').slice(0, 11)
                          setClienteForm((p) => ({ ...p, ruc }))
                          if (ruc.length < 11) ultimaConsultaRucRef.current = ''
                        }}
                        onBlur={() => {
                          const ruc = String(clienteForm.ruc || '').replace(/\D/g, '')
                          if (ruc.length === 11 && ultimaConsultaRucRef.current !== ruc) {
                            ultimaConsultaRucRef.current = ruc
                            consultarRucApiPeru(ruc, { silent: true })
                          }
                        }}
                        className="flex-1 px-3 py-2 border rounded-lg text-sm"
                        style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-background)', color: 'var(--color-text)' }}
                        placeholder="20123456789"
                        maxLength={11}
                        inputMode="numeric"
                      />
                      <button
                        type="button"
                        onClick={() => consultarRucApiPeru(clienteForm.ruc, { silent: false })}
                        disabled={consultandoRuc || String(clienteForm.ruc || '').replace(/\D/g, '').length !== 11}
                        className="px-3 py-2 bg-primary-600 text-white rounded-lg text-sm font-bold disabled:opacity-50 flex items-center gap-1"
                        title="Buscar en API Perú"
                      >
                        {consultandoRuc ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
                        Buscar
                      </button>
                    </div>
                    {errorRuc && (
                      <p className="text-xs text-amber-600 mt-1">{errorRuc}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase mb-1" style={{ color: 'var(--color-text-secondary)' }}>
                      Razón social
                    </label>
                    <input
                      value={clienteForm.razonSocial}
                      onChange={(e) => setClienteForm((p) => ({ ...p, razonSocial: e.target.value }))}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                      style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-background)', color: 'var(--color-text)' }}
                      placeholder={consultandoRuc ? 'Consultando API Perú...' : 'Se completa al buscar el RUC'}
                      disabled={consultandoRuc}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase mb-1" style={{ color: 'var(--color-text-secondary)' }}>
                      Dirección
                    </label>
                    <input
                      value={clienteForm.direccionPrincipal}
                      onChange={(e) => setClienteForm((p) => ({ ...p, direccionPrincipal: e.target.value }))}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                      style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-background)', color: 'var(--color-text)' }}
                      placeholder="Dirección fiscal"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-bold uppercase mb-1" style={{ color: 'var(--color-text-secondary)' }}>
                        Ubigeo
                      </label>
                      <input
                        value={clienteForm.ubigeo}
                        onChange={(e) => setClienteForm((p) => ({ ...p, ubigeo: e.target.value }))}
                        className="w-full px-3 py-2 border rounded-lg text-sm"
                        style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-background)', color: 'var(--color-text)' }}
                        placeholder="Ubigeo"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase mb-1" style={{ color: 'var(--color-text-secondary)' }}>
                        Estado SUNAT
                      </label>
                      <input
                        value={clienteForm.estadoSunat}
                        onChange={(e) => setClienteForm((p) => ({ ...p, estadoSunat: e.target.value }))}
                        className="w-full px-3 py-2 border rounded-lg text-sm"
                        style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-background)', color: 'var(--color-text)' }}
                        placeholder="ACTIVO"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-xs font-bold uppercase mb-1" style={{ color: 'var(--color-text-secondary)' }}>
                        Dpto.
                      </label>
                      <input
                        value={clienteForm.departamento}
                        onChange={(e) => setClienteForm((p) => ({ ...p, departamento: e.target.value }))}
                        className="w-full px-3 py-2 border rounded-lg text-sm"
                        style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-background)', color: 'var(--color-text)' }}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase mb-1" style={{ color: 'var(--color-text-secondary)' }}>
                        Provincia
                      </label>
                      <input
                        value={clienteForm.provincia}
                        onChange={(e) => setClienteForm((p) => ({ ...p, provincia: e.target.value }))}
                        className="w-full px-3 py-2 border rounded-lg text-sm"
                        style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-background)', color: 'var(--color-text)' }}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase mb-1" style={{ color: 'var(--color-text-secondary)' }}>
                        Distrito
                      </label>
                      <input
                        value={clienteForm.distrito}
                        onChange={(e) => setClienteForm((p) => ({ ...p, distrito: e.target.value }))}
                        className="w-full px-3 py-2 border rounded-lg text-sm"
                        style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-background)', color: 'var(--color-text)' }}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase mb-1" style={{ color: 'var(--color-text-secondary)' }}>
                      Condición
                    </label>
                    <input
                      value={clienteForm.condicionSunat}
                      onChange={(e) => setClienteForm((p) => ({ ...p, condicionSunat: e.target.value }))}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                      style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-background)', color: 'var(--color-text)' }}
                      placeholder="HABIDO"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-bold uppercase mb-1" style={{ color: 'var(--color-text-secondary)' }}>
                        Correo electrónico
                      </label>
                      <input
                        type="email"
                        value={clienteForm.correoElectronico}
                        onChange={(e) => setClienteForm((p) => ({ ...p, correoElectronico: e.target.value }))}
                        className="w-full px-3 py-2 border rounded-lg text-sm"
                        style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-background)', color: 'var(--color-text)' }}
                        placeholder="correo@ejemplo.com"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase mb-1" style={{ color: 'var(--color-text-secondary)' }}>
                        Teléfono
                      </label>
                      <input
                        value={clienteForm.telefono}
                        onChange={(e) => setClienteForm((p) => ({ ...p, telefono: e.target.value }))}
                        className="w-full px-3 py-2 border rounded-lg text-sm"
                        style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-background)', color: 'var(--color-text)' }}
                        placeholder="999999999"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div
              className="px-5 py-3 border-t flex flex-col-reverse sm:flex-row sm:justify-end gap-2"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <button
                onClick={() => setVentaSel(null)}
                className="px-4 py-2 border rounded-lg text-sm"
                style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
              >
                Cerrar
              </button>
              {ventaSel.soloVer ? (
                <button
                  onClick={() => handleDescargarPDF(ventaSel)}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-bold flex items-center justify-center gap-2"
                >
                  <Download size={14} />
                  Descargar PDF
                </button>
              ) : (
                <button
                  onClick={confirmarConversion}
                  disabled={convirtiendo}
                  className="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm font-bold disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Receipt size={14} />
                  {convirtiendo ? 'Convirtiendo...' : 'Emitir factura'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default FacturacionElectronica
