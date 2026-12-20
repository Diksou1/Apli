import { useEffect, useState } from 'react'
import { Download, FileText, Search, Ticket } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useCurrency } from '../contexts/CurrencyContext'
import { getVentas, updateVenta } from '../utils/firebaseUtils'
import { formatDate } from '../utils/dateUtils'
import { abrirImpresoraPlantilla } from '../utils/plantillasFacturaVisual'

const LIMITE_IDENTIFICACION = 700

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

const puedeConvertirABoleta = (venta) => {
  if (esFactura(venta) || esBoleta(venta)) return false
  return esNotaVenta(venta) || clienteVacio(venta)
}

const Boletas = () => {
  const { companyId } = useAuth()
  const { formatCurrency } = useCurrency()
  const [ventas, setVentas] = useState([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [vista, setVista] = useState('convertir')
  const [ventaSel, setVentaSel] = useState(null)
  const [convirtiendo, setConvirtiendo] = useState(false)
  const [clienteForm, setClienteForm] = useState({
    tipoDocumento: 'DNI',
    numeroDocumento: '',
    nombres: ''
  })

  const loadData = async () => {
    try {
      setLoading(true)
      const data = await getVentas(companyId)
      setVentas(data || [])
    } catch (error) {
      console.error('Error al cargar ventas para boletas:', error)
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
      String(venta.vendedor || '').toLowerCase().includes(q)
    )
  }

  const convertibles = ventas.filter((v) => puedeConvertirABoleta(v) && v.estado !== 'Anulada' && matchSearch(v))
  const boletasEmitidas = ventas.filter((v) => esBoleta(v) && matchSearch(v))
  const lista = vista === 'convertir' ? convertibles : boletasEmitidas
  const pendientesIdentificacion = convertibles.filter((v) => (v.total || 0) >= LIMITE_IDENTIFICACION).length

  const abrirConversion = (venta) => {
    if (esFactura(venta)) {
      alert('No se puede convertir una factura a boleta.')
      return
    }
    if (esBoleta(venta)) {
      alert('Esta venta ya es una boleta. No se puede convertir de boleta a factura ni volver a convertirla.')
      return
    }
    if (!puedeConvertirABoleta(venta)) {
      alert('Solo se pueden convertir notas de venta (o ventas sin cliente) a boleta.')
      return
    }
    setClienteForm({
      tipoDocumento: venta.tipoDocumento || 'DNI',
      numeroDocumento: venta.numeroDocumento || venta.documentoCliente || '',
      nombres: clienteVacio(venta) ? '' : (venta.cliente || venta.nombreCliente || '')
    })
    setVentaSel(venta)
  }

  const confirmarConversion = async () => {
    if (!ventaSel) return
    const total = Number(ventaSel.total || 0)
    const productos = ventaSel.productos || ventaSel.items || []
    if (!productos.length) {
      alert('La venta debe tener descripción, cantidad y precios de los productos.')
      return
    }
    if (!ventaSel.fecha) {
      alert('La venta debe tener fecha de emisión.')
      return
    }

    let cliente = String(clienteForm.nombres || '').trim()
    let tipoDocumento = clienteForm.tipoDocumento
    let numeroDocumento = String(clienteForm.numeroDocumento || '').replace(/\D/g, '')

    if (total >= LIMITE_IDENTIFICACION) {
      if (!cliente) {
        alert('Desde S/ 700 es obligatorio el nombre y apellidos del comprador.')
        return
      }
      if (!numeroDocumento) {
        alert('Desde S/ 700 es obligatorio el número de documento del comprador.')
        return
      }
      if (tipoDocumento === 'DNI' && numeroDocumento.length !== 8) {
        alert('El DNI debe tener 8 dígitos.')
        return
      }
    } else if (!cliente) {
      cliente = 'Clientes Varios'
      tipoDocumento = ''
      numeroDocumento = ''
    }

    try {
      setConvirtiendo(true)
      await updateVenta(ventaSel.id, {
        tipoComprobante: 'BOLETA',
        cliente,
        nombreCliente: cliente,
        tipoDocumento,
        numeroDocumento,
        convertidoDesde: tipoNorm(ventaSel) || 'NOTA VENTA',
        convertidoABoletaEn: new Date().toISOString()
      }, companyId)
      setVentaSel(null)
      await loadData()
      setVista('emitidas')
    } catch (error) {
      console.error(error)
      alert('No se pudo convertir la nota de venta a boleta.')
    } finally {
      setConvirtiendo(false)
    }
  }

  const handleDescargarPDF = (venta) => {
    const productos = venta.productos || venta.items || []
    const plantilla =
      localStorage.getItem('apli_plantilla_boleta') ||
      localStorage.getItem('apli_plantilla_documento') ||
      'Boleta Amarilla'
    const ok = abrirImpresoraPlantilla(
      {
        ...venta,
        cliente: venta.cliente || venta.nombreCliente || 'Clientes Varios',
        productos,
        items: productos,
        tipoComprobante: 'BOLETA',
        docTipo: 'boleta',
        estiloVisual: plantilla,
        plantillaPdf: plantilla
      },
      { estiloVisual: plantilla },
      { docTipo: 'boleta', estilo: plantilla }
    )
    if (!ok) alert('Aplica una plantilla de boleta en Ventas POS / Online → Presentación.')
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
        <h1 className="text-3xl font-bold" style={{ color: 'var(--color-text)' }}>Boleta</h1>
        <p className="text-sm mt-1" style={{ color: 'var(--color-text-secondary)' }}>
          Convierte notas de venta a boleta electrónica. No se convierte de factura a boleta ni de boleta a factura.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="border rounded-lg p-4" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
          <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Por convertir</p>
          <p className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>{convertibles.length}</p>
        </div>
        <div className="border rounded-lg p-4" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
          <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Boletas emitidas</p>
          <p className="text-2xl font-bold text-blue-600">{boletasEmitidas.length}</p>
        </div>
        <div className="border rounded-lg p-4" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
          <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Requieren DNI (≥ S/ 700)</p>
          <p className="text-2xl font-bold text-amber-600">{pendientesIdentificacion}</p>
        </div>
        <div className="border rounded-lg p-4" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
          <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Anónimas (&lt; S/ 700)</p>
          <p className="text-2xl font-bold text-green-600">{convertibles.filter((v) => (v.total || 0) < LIMITE_IDENTIFICACION).length}</p>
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
            Boletas emitidas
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
                  <th key={h} className={`px-4 py-3 text-sm font-semibold ${h === 'Total' || h === 'Acciones' ? 'text-center' : 'text-left'}`} style={{ color: 'var(--color-text)' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lista.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-4 py-8 text-center" style={{ color: 'var(--color-text-secondary)' }}>
                    {vista === 'convertir' ? 'No hay notas de venta pendientes de convertir a boleta' : 'No hay boletas emitidas'}
                  </td>
                </tr>
              ) : (
                lista.map((venta) => (
                  <tr key={venta.id} className="border-t" style={{ borderColor: 'var(--color-border)' }}>
                    <td className="px-4 py-3 text-sm" style={{ color: 'var(--color-text-secondary)' }}>{formatDate(venta.fecha)}</td>
                    <td className="px-4 py-3 text-sm font-medium" style={{ color: 'var(--color-text)' }}>{venta.tipoComprobante || 'NOTA VENTA'}</td>
                    <td className="px-4 py-3 text-sm" style={{ color: 'var(--color-text)' }}>{venta.cliente || 'Sin cliente'}</td>
                    <td className="px-4 py-3 text-sm" style={{ color: 'var(--color-text-secondary)' }}>{venta.vendedor || '-'}</td>
                    <td className="px-4 py-3 text-sm text-right font-semibold" style={{ color: 'var(--color-text)' }}>{formatCurrency(venta.total || 0)}</td>
                    <td className="px-4 py-3 text-sm">
                      <span className={`px-2 py-1 rounded text-xs ${venta.estado === 'Completada' ? 'bg-green-100 text-green-800' : venta.estado === 'Anulada' ? 'bg-red-100 text-red-800' : 'bg-yellow-100 text-yellow-800'}`}>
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
                            Convertir a boleta
                          </button>
                        ) : (
                          <button onClick={() => setVentaSel({ ...venta, soloVer: true })} className="p-1 text-blue-600 hover:bg-blue-50 rounded" title="Ver">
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
              <h2 className="font-bold">{ventaSel.soloVer ? 'Detalle de boleta' : 'Convertir nota de venta a boleta'}</h2>
              <button onClick={() => setVentaSel(null)} className="text-white">✕</button>
            </div>
            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p style={{ color: 'var(--color-text-secondary)' }}>Comprobante actual</p>
                  <p className="font-semibold" style={{ color: 'var(--color-text)' }}>{ventaSel.tipoComprobante || 'NOTA VENTA'}</p>
                </div>
                <div>
                  <p style={{ color: 'var(--color-text-secondary)' }}>Fecha</p>
                  <p className="font-semibold" style={{ color: 'var(--color-text)' }}>{formatDate(ventaSel.fecha)}</p>
                </div>
                <div>
                  <p style={{ color: 'var(--color-text-secondary)' }}>Total</p>
                  <p className="font-bold text-lg" style={{ color: 'var(--color-text)' }}>{formatCurrency(ventaSel.total || 0)}</p>
                </div>
                <div>
                  <p style={{ color: 'var(--color-text-secondary)' }}>Identificación</p>
                  <p className="font-semibold" style={{ color: (ventaSel.total || 0) >= LIMITE_IDENTIFICACION ? '#d97706' : '#059669' }}>
                    {(ventaSel.total || 0) >= LIMITE_IDENTIFICACION ? 'Obligatoria (≥ S/ 700)' : 'Opcional (Clientes Varios)'}
                  </p>
                </div>
              </div>

              {(ventaSel.productos || ventaSel.items || []).length > 0 && (
                <div className="border-t pt-3" style={{ borderColor: 'var(--color-border)' }}>
                  <p className="text-sm font-semibold mb-2" style={{ color: 'var(--color-text)' }}>Productos</p>
                  {(ventaSel.productos || ventaSel.items).map((p, i) => (
                    <div key={i} className="flex justify-between text-sm">
                      <span>{p.cantidad || 1} {p.presentacion || 'und'} · {p.nombre}</span>
                      <span>{formatCurrency(p.subtotal || ((p.precioUnitario || p.precio || 0) * (p.cantidad || 1)))}</span>
                    </div>
                  ))}
                </div>
              )}

              {!ventaSel.soloVer && (
                <div className="space-y-3 border-t pt-3" style={{ borderColor: 'var(--color-border)' }}>
                  {(ventaSel.total || 0) < LIMITE_IDENTIFICACION && (
                    <p className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>
                      Menos de S/ 700: puedes dejarlo como Clientes Varios o Anónimo.
                    </p>
                  )}
                  <div>
                    <label className="block text-xs font-bold uppercase mb-1" style={{ color: 'var(--color-text-secondary)' }}>Tipo de documento</label>
                    <select
                      value={clienteForm.tipoDocumento}
                      onChange={(e) => setClienteForm((p) => ({ ...p, tipoDocumento: e.target.value }))}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                      style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-background)', color: 'var(--color-text)' }}
                    >
                      <option value="DNI">DNI</option>
                      <option value="CE">Carné de Extranjería</option>
                      <option value="PASAPORTE">Pasaporte</option>
                      <option value="CEDULA">Cédula Diplomática</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase mb-1" style={{ color: 'var(--color-text-secondary)' }}>Número de documento</label>
                    <input
                      value={clienteForm.numeroDocumento}
                      onChange={(e) => setClienteForm((p) => ({ ...p, numeroDocumento: e.target.value }))}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                      style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-background)', color: 'var(--color-text)' }}
                      placeholder={(ventaSel.total || 0) >= LIMITE_IDENTIFICACION ? 'Obligatorio' : 'Opcional'}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase mb-1" style={{ color: 'var(--color-text-secondary)' }}>Apellidos y nombres</label>
                    <input
                      value={clienteForm.nombres}
                      onChange={(e) => setClienteForm((p) => ({ ...p, nombres: e.target.value }))}
                      className="w-full px-3 py-2 border rounded-lg text-sm"
                      style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-background)', color: 'var(--color-text)' }}
                      placeholder={(ventaSel.total || 0) >= LIMITE_IDENTIFICACION ? 'Obligatorio' : 'Clientes Varios'}
                    />
                  </div>
                </div>
              )}
            </div>
            <div className="px-5 py-3 border-t flex flex-col-reverse sm:flex-row sm:justify-end gap-2" style={{ borderColor: 'var(--color-border)' }}>
              <button onClick={() => setVentaSel(null)} className="px-4 py-2 border rounded-lg text-sm" style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}>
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
                  <Ticket size={14} />
                  {convirtiendo ? 'Convirtiendo...' : 'Emitir boleta'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Boletas
