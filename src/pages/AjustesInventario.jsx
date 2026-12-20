import { useState, useEffect } from 'react'
import { Settings, Save, Eye, EyeOff, SlidersHorizontal, Tag, Award, Package, FileText, DollarSign, BarChart2, CheckCircle2, ToggleLeft, ToggleRight } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'

const STORAGE_KEY = 'producto_form_config'

const CAMPOS_CONFIG = [
  {
    seccion: 'Identificación',
    icono: <Tag size={16} />,
    campos: [
      { key: 'codigoInterno', label: 'Código Interno', descripcion: 'Código alfanumérico interno del producto', default: true, required: false },
      { key: 'codigoBarra', label: 'Código de Barra', descripcion: 'Código EAN/QR del producto con generador automático', default: true, required: false },
    ]
  },
  {
    seccion: 'Información General',
    icono: <Package size={16} />,
    campos: [
      { key: 'nombre', label: 'Nombre / Referencia', descripcion: 'Nombre del producto (obligatorio)', default: true, required: true },
      { key: 'descripcion', label: 'Descripción', descripcion: 'Descripción larga del producto', default: true, required: false },
      { key: 'categoria', label: 'Categoría', descripcion: 'Categoría a la que pertenece el producto', default: true, required: false },
      { key: 'marca', label: 'Marca', descripcion: 'Marca o fabricante del producto', default: false, required: false },
    ]
  },
  {
    seccion: 'Stock e Inventario',
    icono: <BarChart2 size={16} />,
    campos: [
      { key: 'stockMinimo', label: 'Stock Mínimo', descripcion: 'Cantidad mínima antes de alerta de reposición', default: true, required: false },
      { key: 'ventaConInventario', label: 'Venta con Inventario', descripcion: 'Controla si descuenta stock al vender', default: true, required: false },
      { key: 'stockInicial', label: 'Stock Inicial', descripcion: 'Cantidad inicial al crear el producto', default: true, required: false },
      { key: 'almacen', label: 'Almacén', descripcion: 'Almacén de origen del stock inicial', default: true, required: false },
    ]
  },
  {
    seccion: 'Precios y Costos',
    icono: <DollarSign size={16} />,
    campos: [
      { key: 'precioCompra', label: 'Precio de Compra', descripcion: 'Costo de adquisición del producto', default: true, required: false },
      { key: 'precioVenta', label: 'Precio de Venta', descripcion: 'Precio principal de venta al público', default: true, required: false },
      { key: 'margen', label: 'Margen de Ganancia', descripcion: 'Porcentaje de margen calculado automáticamente', default: true, required: false },
      { key: 'presentaciones', label: 'Presentaciones / Empaques', descripcion: 'Múltiples unidades y precios (unidad, docena, caja...)', default: true, required: false },
    ]
  },
  {
    seccion: 'Fiscal / Tributario',
    icono: <FileText size={16} />,
    campos: [
      { key: 'impuesto', label: 'Tipo de Impuesto', descripcion: 'IGV, Exonerado o Inafecto', default: false, required: false },
      { key: 'impuestoPorcentaje', label: 'Porcentaje de Impuesto', descripcion: 'Tasa del impuesto aplicado', default: false, required: false },
      { key: 'afectacionImpuesto', label: 'Afectación de Impuesto', descripcion: 'GRAVABLE, INAFECTO, EXONERADO', default: false, required: false },
      { key: 'productoBolsaICBPER', label: 'Bolsa ICBPER', descripcion: 'Si el producto aplica impuesto de bolsa', default: false, required: false },
      { key: 'cualidad', label: 'Cualidad', descripcion: 'Si el producto es medible o no medible', default: false, required: false },
    ]
  },
  {
    seccion: 'Características',
    icono: <Tag size={16} />,
    campos: [
      { key: 'trabajaTallaColor', label: 'Tallas y Colores', descripcion: 'Si el producto tiene variantes de talla/color', default: false, required: false },
      { key: 'garantia', label: 'Garantía', descripcion: 'Meses de garantía y condiciones', default: true, required: false },
      { key: 'imagenes', label: 'Imágenes', descripcion: 'Fotos del producto', default: true, required: false },
    ]
  },
]

const AjustesInventario = () => {
  const { companyId } = useAuth()
  const [config, setConfig] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) return JSON.parse(saved)
    } catch {}
    // Valores por defecto
    const defaults = {}
    CAMPOS_CONFIG.forEach(sec => {
      sec.campos.forEach(campo => {
        defaults[campo.key] = campo.default
      })
    })
    return defaults
  })
  const [saved, setSaved] = useState(false)

  const toggleCampo = (key, required) => {
    if (required) return // No se puede deshabilitar campos requeridos
    setConfig(prev => ({ ...prev, [key]: !prev[key] }))
    setSaved(false)
  }

  const handleSave = () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
  }

  const handleReset = () => {
    const defaults = {}
    CAMPOS_CONFIG.forEach(sec => {
      sec.campos.forEach(campo => {
        defaults[campo.key] = campo.default
      })
    })
    setConfig(defaults)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(defaults))
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
  }

  const totalVisible = Object.values(config).filter(Boolean).length
  const totalCampos = CAMPOS_CONFIG.reduce((sum, sec) => sum + sec.campos.length, 0)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold mb-4 md:mb-6" style={{ color: 'var(--color-text)' }}>Ajustes de Inventario</h1>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleReset}
            className="btn-secondary text-sm"
          >
            Restaurar defecto
          </button>
          <button
            onClick={handleSave}
            className="btn-primary flex items-center gap-2 text-sm"
            id="btn-guardar-ajustes"
          >
            {saved ? <CheckCircle2 size={16} /> : <Save size={16} />}
            {saved ? '¡Guardado!' : 'Guardar cambios'}
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Campos visibles</p>
              <p className="text-2xl font-bold mt-1" style={{ color: 'var(--color-text)' }}>{totalVisible}</p>
            </div>
            <div className="p-3 rounded-xl" style={{ background: 'rgba(34,197,94,0.15)' }}>
              <Eye size={24} style={{ color: '#22c55e' }} />
            </div>
          </div>
        </div>
        <div className="card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Campos ocultos</p>
              <p className="text-2xl font-bold mt-1" style={{ color: 'var(--color-text)' }}>{totalCampos - totalVisible}</p>
            </div>
            <div className="p-3 rounded-xl" style={{ background: 'rgba(239,68,68,0.15)' }}>
              <EyeOff size={24} style={{ color: '#ef4444' }} />
            </div>
          </div>
        </div>
        <div className="card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Total campos</p>
              <p className="text-2xl font-bold mt-1" style={{ color: 'var(--color-text)' }}>{totalCampos}</p>
            </div>
            <div className="p-3 rounded-xl" style={{ background: 'rgba(99,102,241,0.15)' }}>
              <SlidersHorizontal size={24} style={{ color: '#6366f1' }} />
            </div>
          </div>
        </div>
      </div>

      {/* Aviso */}
      <div className="flex items-start gap-3 p-4 rounded-xl" style={{ background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.2)' }}>
        <Settings size={18} style={{ color: '#6366f1' }} className="flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold" style={{ color: '#6366f1' }}>¿Cómo funciona?</p>
          <p className="text-sm mt-0.5" style={{ color: 'var(--color-text-secondary)' }}>
            Activa o desactiva los campos que quieres ver al crear o editar un producto. 
            Los campos marcados con <span className="font-semibold text-red-500">requerido</span> no se pueden desactivar. 
            Los cambios se aplican inmediatamente al guardar.
          </p>
        </div>
      </div>

      {/* Secciones de configuración */}
      <div className="space-y-4">
        {CAMPOS_CONFIG.map(seccion => (
          <div key={seccion.seccion} className="card overflow-hidden">
            {/* Encabezado de sección */}
            <div className="flex items-center gap-2 mb-4 pb-3" style={{ borderBottom: '1px solid var(--color-border)' }}>
              <div className="p-1.5 rounded-lg" style={{ background: 'rgba(99,102,241,0.1)', color: '#6366f1' }}>
                {seccion.icono}
              </div>
              <h3 className="font-bold text-base" style={{ color: 'var(--color-text)' }}>{seccion.seccion}</h3>
              <span className="ml-auto text-xs px-2 py-0.5 rounded-full font-medium" style={{ background: 'var(--color-bg)', color: 'var(--color-text-secondary)' }}>
                {seccion.campos.filter(c => config[c.key]).length}/{seccion.campos.length} activos
              </span>
            </div>

            {/* Lista de campos */}
            <div className="space-y-2">
              {seccion.campos.map(campo => {
                const isActive = config[campo.key] ?? campo.default
                const isRequired = campo.required

                return (
                  <div
                    key={campo.key}
                    className={`flex items-center justify-between p-3 rounded-xl transition-all duration-200 ${isActive ? 'opacity-100' : 'opacity-60'}`}
                    style={{ background: isActive ? 'rgba(34,197,94,0.05)' : 'var(--color-bg)', border: `1px solid ${isActive ? 'rgba(34,197,94,0.2)' : 'var(--color-border)'}` }}
                  >
                    <div className="flex items-center gap-3 flex-1">
                      <div className={`w-2 h-2 rounded-full flex-shrink-0 ${isActive ? 'bg-green-500' : 'bg-gray-300'}`} />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>{campo.label}</span>
                          {isRequired && (
                            <span className="text-xs px-1.5 py-0.5 rounded font-bold bg-red-100 text-red-600">requerido</span>
                          )}
                        </div>
                        <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-secondary)' }}>{campo.descripcion}</p>
                      </div>
                    </div>

                    <button
                      onClick={() => toggleCampo(campo.key, isRequired)}
                      disabled={isRequired}
                      className={`flex-shrink-0 ml-4 transition-all duration-200 ${isRequired ? 'opacity-40 cursor-not-allowed' : 'hover:scale-105 cursor-pointer'}`}
                      title={isRequired ? 'Este campo es obligatorio' : (isActive ? 'Ocultar campo' : 'Mostrar campo')}
                    >
                      {isActive
                        ? <ToggleRight size={32} style={{ color: '#22c55e' }} />
                        : <ToggleLeft size={32} style={{ color: '#94a3b8' }} />
                      }
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Guardar flotante */}
      <div className="sticky bottom-4 flex justify-end">
        <button
          onClick={handleSave}
          className="btn-primary shadow-xl flex items-center gap-2"
          style={{ boxShadow: '0 8px 32px rgba(99,102,241,0.35)' }}
        >
          {saved ? <CheckCircle2 size={18} /> : <Save size={18} />}
          {saved ? '¡Cambios guardados!' : 'Guardar configuración'}
        </button>
      </div>
    </div>
  )
}

export default AjustesInventario
