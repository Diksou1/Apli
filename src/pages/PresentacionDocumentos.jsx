import { useMemo, useState } from 'react'
import { CheckCircle, Eye } from 'lucide-react'
import { PLANTILLAS_FACTURA_VISUAL, PLANTILLAS_BOLETA_VISUAL, estiloDesdeNombre, abrirImpresoraPlantilla } from '../utils/plantillasFacturaVisual'

const KEY_FACTURA = 'apli_plantilla_factura'
const KEY_BOLETA = 'apli_plantilla_boleta'

function leerNombre(key) {
  try {
    return localStorage.getItem(key) || ''
  } catch {
    return ''
  }
}

function guardarPlantilla(tipo, plantilla) {
  const key = tipo === 'boleta' ? KEY_BOLETA : KEY_FACTURA
  try {
    localStorage.setItem(key, plantilla.nombre)
    if (tipo !== 'boleta') {
      localStorage.setItem('cotizacion_plantilla_activa', plantilla.nombre)
      localStorage.setItem('apli_plantilla_documento', plantilla.nombre)
      localStorage.setItem('cotizacion_plantilla_preview', plantilla.nombre)
      const persistida = {
        elementos: [],
        margen: plantilla.margen || 8,
        colorPrimario: plantilla.colorPrimario || '#2563eb',
        colorSecundario: plantilla.colorSecundario || '#6b7280',
        estiloVisual: plantilla.estiloVisual || null
      }
      localStorage.setItem('cotizacion_pdf_config', JSON.stringify(persistida))
      if (typeof window.__apliSetConfiguracionPDF === 'function') {
        window.__apliSetConfiguracionPDF(persistida)
      }
      window.__apliPlantillaPreview = plantilla.nombre
      if (window.__apliDatosCotizacion) {
        window.__apliDatosCotizacion.estiloVisual = plantilla.estiloVisual
        window.__apliDatosCotizacion.plantillaPdf = plantilla.nombre
      }
    }
  } catch (e) {
    console.error(e)
  }
}

function verPlantilla(plantilla, tipo) {
  const estilo = estiloDesdeNombre(plantilla.estiloVisual || plantilla.nombre)
  abrirImpresoraPlantilla({
    cliente: tipo === 'boleta' ? 'CLIENTE BOLETA' : 'CLIENTE FACTURA',
    fecha: new Date().toISOString(),
    tipoComprobante: tipo === 'boleta' ? 'BOLETA' : 'FACTURA',
    estiloVisual: estilo,
    plantillaPdf: plantilla.nombre,
    productos: [{ nombre: 'Artículo de ejemplo', cantidad: 1, precioUnitario: 100, subtotal: 100 }],
    subtotal: 100,
    impuesto: 18,
    total: 118
  }, { estiloVisual: estilo })
}

export default function PresentacionDocumentos() {
  const [tipo, setTipo] = useState('factura')
  const [activaFactura, setActivaFactura] = useState(() => leerNombre(KEY_FACTURA) || leerNombre('cotizacion_plantilla_activa'))
  const [activaBoleta, setActivaBoleta] = useState(() => leerNombre(KEY_BOLETA))

  const activa = tipo === 'boleta' ? activaBoleta : activaFactura
  const plantillas = useMemo(
    () => (tipo === 'boleta' ? PLANTILLAS_BOLETA_VISUAL : PLANTILLAS_FACTURA_VISUAL),
    [tipo]
  )

  const aplicar = (plantilla) => {
    guardarPlantilla(tipo, plantilla)
    if (tipo === 'boleta') setActivaBoleta(plantilla.nombre)
    else setActivaFactura(plantilla.nombre)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold" style={{ color: 'var(--color-text)' }}>Presentación</h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-text-secondary)' }}>
          Elige la plantilla visual de factura y boleta para Ventas POS / Online.
        </p>
      </div>

      <div className="inline-flex rounded-lg border p-1" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
        <button
          type="button"
          onClick={() => setTipo('factura')}
          className={`px-4 py-2 rounded-md text-sm font-semibold ${tipo === 'factura' ? 'bg-blue-600 text-white' : ''}`}
          style={tipo === 'factura' ? undefined : { color: 'var(--color-text)' }}
        >
          Factura
        </button>
        <button
          type="button"
          onClick={() => setTipo('boleta')}
          className={`px-4 py-2 rounded-md text-sm font-semibold ${tipo === 'boleta' ? 'bg-blue-600 text-white' : ''}`}
          style={tipo === 'boleta' ? undefined : { color: 'var(--color-text)' }}
        >
          Boleta
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {plantillas.map((plantilla) => {
          const enUso = activa === plantilla.nombre
          return (
            <div
              key={plantilla.id}
              className={`border rounded-lg overflow-hidden ${enUso ? 'ring-2 ring-blue-500' : ''}`}
              style={{ borderColor: enUso ? '#3b82f6' : 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}
            >
              {plantilla.preview && (
                <img
                  src={plantilla.preview}
                  alt={plantilla.nombre}
                  className="w-full object-contain bg-white border-b"
                  style={{ height: '220px', borderColor: 'var(--color-border)' }}
                />
              )}
              <div className="p-4">
                <h5 className="font-semibold text-lg flex items-center gap-2" style={{ color: 'var(--color-text)' }}>
                  {plantilla.nombre}
                  {enUso && (
                    <span className="text-xs px-2 py-0.5 bg-blue-500 text-white rounded-full">En uso</span>
                  )}
                </h5>
                <p className="text-xs mt-1 mb-4" style={{ color: 'var(--color-text-secondary)' }}>
                  Plantilla para {tipo === 'boleta' ? 'boleta' : 'factura'}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => aplicar(plantilla)}
                    className="flex-1 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium flex items-center justify-center gap-1"
                  >
                    <CheckCircle size={16} />
                    Aplicar
                  </button>
                  <button
                    type="button"
                    onClick={() => verPlantilla(plantilla, tipo)}
                    className="px-3 py-2 border rounded-lg hover:bg-gray-50 text-sm font-medium flex items-center gap-1"
                    style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
                  >
                    <Eye size={16} />
                    Ver
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
