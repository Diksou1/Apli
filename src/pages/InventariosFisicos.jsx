import { useState, useEffect } from 'react'
import { Plus, Search, ClipboardList, CheckCircle2, Clock, AlertTriangle, X, Save, Play, Check, Download, Filter } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { getInventariosFisicos, saveInventarioFisico, updateInventarioFisico, getProductos, getAlmacenes } from '../utils/firebaseUtils'

const InventariosFisicos = () => {
  const { companyId } = useAuth()
  const [inventarios, setInventarios] = useState([])
  const [productos, setProductos] = useState([])
  const [almacenes, setAlmacenes] = useState([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [filtroEstado, setFiltroEstado] = useState('Todos')
  const [showModalNuevo, setShowModalNuevo] = useState(false)
  const [inventarioActivo, setInventarioActivo] = useState(null)
  const [saving, setSaving] = useState(false)

  const [formNuevo, setFormNuevo] = useState({
    nombre: '',
    almacenId: '',
    descripcion: '',
    fecha: new Date().toISOString().split('T')[0]
  })

  useEffect(() => {
    loadData()
  }, [companyId])

  const loadData = async () => {
    try {
      setLoading(true)
      const [invData, prodData, almData] = await Promise.all([
        getInventariosFisicos(companyId),
        getProductos(companyId),
        getAlmacenes(companyId)
      ])
      setInventarios(invData || [])
      setProductos(prodData || [])
      setAlmacenes(almData || [])
    } catch (error) {
      console.error('Error al cargar datos:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleCrearInventario = async (e) => {
    e.preventDefault()
    if (!formNuevo.nombre.trim()) return
    setSaving(true)
    try {
      // Generar líneas de conteo para todos los productos del almacén
      const lineas = productos.map(p => ({
        productoId: p.id,
        productoNombre: p.nombre,
        codigoInterno: p.codigoInterno || '',
        stockSistema: 0,
        stockContado: null,
        diferencia: null,
        contado: false,
        notas: ''
      }))

      const nuevoInventario = {
        ...formNuevo,
        estado: 'Borrador',
        lineas,
        totalProductos: lineas.length,
        productosContados: 0,
        creadoPor: 'Usuario',
        fechaInicio: null,
        fechaCierre: null
      }

      await saveInventarioFisico(nuevoInventario, companyId)
      await loadData()
      setShowModalNuevo(false)
      setFormNuevo({ nombre: '', almacenId: '', descripcion: '', fecha: new Date().toISOString().split('T')[0] })
    } catch (error) {
      console.error('Error al crear inventario:', error)
      alert('Error: ' + error.message)
    } finally {
      setSaving(false)
    }
  }

  const handleIniciar = async (inv) => {
    if (!confirm('¿Iniciar el conteo físico? El inventario pasará a estado "En Proceso".')) return
    try {
      await updateInventarioFisico(inv.id, { estado: 'En Proceso', fechaInicio: new Date().toISOString() }, companyId)
      await loadData()
    } catch (error) {
      alert('Error: ' + error.message)
    }
  }

  const handleAbrirConteo = (inv) => {
    setInventarioActivo({ ...inv })
  }

  const handleContarProducto = (lineaIdx, stockContado) => {
    const val = parseFloat(stockContado) || 0
    const lineas = [...inventarioActivo.lineas]
    lineas[lineaIdx] = {
      ...lineas[lineaIdx],
      stockContado: val,
      diferencia: val - (lineas[lineaIdx].stockSistema || 0),
      contado: true
    }
    const productosContados = lineas.filter(l => l.contado).length
    setInventarioActivo({ ...inventarioActivo, lineas, productosContados })
  }

  const handleGuardarConteo = async () => {
    setSaving(true)
    try {
      await updateInventarioFisico(inventarioActivo.id, {
        lineas: inventarioActivo.lineas,
        productosContados: inventarioActivo.productosContados
      }, companyId)
      await loadData()
      alert('Conteo guardado correctamente')
    } catch (error) {
      alert('Error: ' + error.message)
    } finally {
      setSaving(false)
    }
  }

  const handleCerrar = async (inv) => {
    if (!confirm('¿Cerrar y finalizar este inventario físico? Esta acción no se puede deshacer.')) return
    try {
      await updateInventarioFisico(inv.id, { estado: 'Cerrado', fechaCierre: new Date().toISOString() }, companyId)
      await loadData()
      if (inventarioActivo?.id === inv.id) setInventarioActivo(null)
    } catch (error) {
      alert('Error: ' + error.message)
    }
  }

  const filteredInventarios = inventarios.filter(inv => {
    const matchSearch = inv.nombre?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      inv.descripcion?.toLowerCase().includes(searchTerm.toLowerCase())
    const matchEstado = filtroEstado === 'Todos' || inv.estado === filtroEstado
    return matchSearch && matchEstado
  })

  const getEstadoConfig = (estado) => {
    switch (estado) {
      case 'Borrador': return { color: 'bg-gray-100 text-gray-600', icon: <Clock size={14} />, label: 'Borrador' }
      case 'En Proceso': return { color: 'bg-blue-100 text-blue-700', icon: <Play size={14} />, label: 'En Proceso' }
      case 'Cerrado': return { color: 'bg-green-100 text-green-700', icon: <CheckCircle2 size={14} />, label: 'Cerrado' }
      default: return { color: 'bg-gray-100 text-gray-600', icon: <Clock size={14} />, label: estado }
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p style={{ color: 'var(--color-text-secondary)' }}>Cargando inventarios físicos...</p>
        </div>
      </div>
    )
  }

  // Vista de conteo activo
  if (inventarioActivo) {
    const progreso = inventarioActivo.lineas?.length > 0
      ? Math.round((inventarioActivo.productosContados / inventarioActivo.lineas.length) * 100)
      : 0
    const discrepancias = inventarioActivo.lineas?.filter(l => l.contado && l.diferencia !== 0).length || 0

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <button
              onClick={() => setInventarioActivo(null)}
              className="text-sm flex items-center gap-1 mb-2 hover:underline"
              style={{ color: 'var(--color-text-secondary)' }}
            >
              ← Volver a Inventarios
            </button>
            <h1 className="text-2xl md:text-3xl font-bold mb-4 md:mb-6" style={{ color: 'var(--color-text)' }}>
              {inventarioActivo.nombre}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm px-3 py-1 bg-blue-100 text-blue-700 rounded-full font-medium">
              En Proceso
            </span>
          </div>
        </div>
        
        {/* Progress y Stats del conteo */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="card">
            <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Progreso</p>
            <div className="flex items-center gap-3 mt-2">
              <div className="flex-1 rounded-full h-2 bg-gray-100">
                <div className="h-2 rounded-full bg-blue-500" style={{ width: `${progreso}%` }}></div>
              </div>
              <span className="text-sm font-bold">{progreso}%</span>
            </div>
            <p className="text-xs mt-2" style={{ color: 'var(--color-text-secondary)' }}>
              {inventarioActivo.productosContados} de {inventarioActivo.lineas?.length} productos contados
            </p>
          </div>
          <div className="card flex justify-between items-center">
            <div>
              <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Discrepancias</p>
              <p className="text-2xl font-bold mt-1 text-orange-600">{discrepancias}</p>
            </div>
            <AlertTriangle size={24} className="text-orange-500" />
          </div>
        </div>

        {/* Tabla de Conteo */}
        <div className="card overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr style={{ borderBottom: '1px solid var(--color-border)' }}>
                <th className="pb-3 text-sm font-semibold" style={{ color: 'var(--color-text-secondary)' }}>Producto</th>
                <th className="pb-3 text-sm font-semibold text-center" style={{ color: 'var(--color-text-secondary)' }}>Stock Sistema</th>
                <th className="pb-3 text-sm font-semibold text-center" style={{ color: 'var(--color-text-secondary)' }}>Stock Físico (Conteo)</th>
                <th className="pb-3 text-sm font-semibold text-center" style={{ color: 'var(--color-text-secondary)' }}>Diferencia</th>
              </tr>
            </thead>
            <tbody>
              {inventarioActivo.lineas?.map((linea, idx) => (
                <tr key={idx} style={{ borderBottom: '1px solid var(--color-border)' }}>
                  <td className="py-3">
                    <p className="font-bold text-sm" style={{ color: 'var(--color-text)' }}>{linea.productoNombre}</p>
                    <p className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>{linea.codigoInterno}</p>
                  </td>
                  <td className="py-3 text-center font-medium" style={{ color: 'var(--color-text)' }}>
                    {linea.stockSistema}
                  </td>
                  <td className="py-3 px-2 w-48">
                    <input
                      type="number"
                      value={linea.stockContado === null ? '' : linea.stockContado}
                      onChange={(e) => handleContarProducto(idx, e.target.value)}
                      className="w-full text-center px-3 py-1.5 rounded-lg border font-bold"
                      placeholder="0"
                      style={{ 
                        background: linea.contado ? 'rgba(34,197,94,0.1)' : 'var(--color-bg)',
                        borderColor: linea.contado ? '#22c55e' : 'var(--color-border)'
                      }}
                    />
                  </td>
                  <td className="py-3 text-center">
                    {linea.contado && (
                      <span className={`text-sm font-bold px-2 py-1 rounded ${
                        linea.diferencia === 0 ? 'bg-green-100 text-green-700' : 
                        linea.diferencia > 0 ? 'bg-blue-100 text-blue-700' : 'bg-red-100 text-red-700'
                      }`}>
                        {linea.diferencia > 0 ? '+' : ''}{linea.diferencia}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Acciones del Conteo */}
        <div className="flex justify-end gap-3 sticky bottom-4">
          <button onClick={handleGuardarConteo} disabled={saving} className="btn-secondary shadow-lg flex items-center gap-2 bg-white">
            {saving ? <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-gray-600" /> : <Save size={16} />}
            Guardar Progreso
          </button>
          <button onClick={() => handleCerrar(inventarioActivo)} className="btn-primary shadow-lg flex items-center gap-2">
            <Check size={16} /> Finalizar Inventario
          </button>
        </div>
      </div>
    )
  }

  // VISTA PRINCIPAL (LISTADO)
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold mb-1" style={{ color: 'var(--color-text)' }}>Inventarios Físicos</h1>
        </div>
        <button onClick={() => setShowModalNuevo(true)} className="btn-primary flex items-center gap-2" id="btn-nuevo-inventario">
          <Plus size={18} /> Nuevo Inventario
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Total', value: inventarios.length, color: '#6366f1', bg: 'rgba(99,102,241,0.15)', icon: <ClipboardList size={24} style={{ color: '#6366f1' }} /> },
          { label: 'En Proceso', value: inventarios.filter(i => i.estado === 'En Proceso').length, color: '#3b82f6', bg: 'rgba(59,130,246,0.15)', icon: <Play size={24} style={{ color: '#3b82f6' }} /> },
          { label: 'Cerrados', value: inventarios.filter(i => i.estado === 'Cerrado').length, color: '#22c55e', bg: 'rgba(34,197,94,0.15)', icon: <CheckCircle2 size={24} style={{ color: '#22c55e' }} /> }
        ].map(stat => (
          <div key={stat.label} className="card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>{stat.label}</p>
                <p className="text-2xl font-bold mt-1" style={{ color: 'var(--color-text)' }}>{stat.value}</p>
              </div>
              <div className="p-3 rounded-xl" style={{ background: stat.bg }}>{stat.icon}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Filtros */}
      <div className="card flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input
            type="text"
            placeholder="Buscar inventarios..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-lg border"
            style={{ background: 'var(--color-bg)', color: 'var(--color-text)', borderColor: 'var(--color-border)' }}
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter size={16} style={{ color: 'var(--color-text-secondary)' }} />
          <select
            value={filtroEstado}
            onChange={e => setFiltroEstado(e.target.value)}
            className="px-3 py-2 rounded-lg border"
            style={{ background: 'var(--color-bg)', color: 'var(--color-text)', borderColor: 'var(--color-border)' }}
          >
            <option>Todos</option>
            <option>Borrador</option>
            <option>En Proceso</option>
            <option>Cerrado</option>
          </select>
        </div>
      </div>

      {/* Lista de Inventarios */}
      <div className="space-y-3">
        {filteredInventarios.length === 0 ? (
          <div className="card text-center py-16">
            <ClipboardList size={48} className="mx-auto mb-4" style={{ color: 'var(--color-text-secondary)' }} />
            <h3 className="text-lg font-semibold mb-2" style={{ color: 'var(--color-text)' }}>Sin inventarios físicos</h3>
            <p className="mb-4" style={{ color: 'var(--color-text-secondary)' }}>Crea un nuevo inventario físico para comenzar el conteo</p>
            <button onClick={() => setShowModalNuevo(true)} className="btn-primary">
              <Plus size={16} className="mr-2" /> Crear Inventario
            </button>
          </div>
        ) : (
          filteredInventarios.map(inv => {
            const estadoConf = getEstadoConfig(inv.estado)
            const progreso = inv.lineas?.length > 0 ? Math.round((inv.productosContados / inv.lineas.length) * 100) : 0
            return (
              <div key={inv.id} className="card hover:shadow-md transition-all duration-200">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div className="p-3 rounded-xl flex-shrink-0" style={{ background: 'rgba(99,102,241,0.1)' }}>
                      <ClipboardList size={22} style={{ color: '#6366f1' }} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold" style={{ color: 'var(--color-text)' }}>{inv.nombre}</h3>
                        <span className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${estadoConf.color}`}>
                          {estadoConf.icon} {estadoConf.label}
                        </span>
                      </div>
                      <p className="text-sm mt-0.5" style={{ color: 'var(--color-text-secondary)' }}>
                        {inv.descripcion || 'Sin descripción'} · {inv.fecha}
                      </p>
                      {inv.estado !== 'Borrador' && (
                        <div className="mt-2 flex items-center gap-2">
                          <div className="flex-1 max-w-xs rounded-full h-1.5" style={{ background: 'var(--color-border)' }}>
                            <div className="h-1.5 rounded-full" style={{ width: `${progreso}%`, background: '#6366f1' }} />
                          </div>
                          <span className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>
                            {inv.productosContados || 0}/{inv.lineas?.length || 0} productos
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    {inv.estado === 'Borrador' && (
                      <button onClick={() => handleIniciar(inv)} className="btn-primary text-sm flex items-center gap-1">
                        <Play size={14} /> Iniciar
                      </button>
                    )}
                    {inv.estado === 'En Proceso' && (
                      <>
                        <button onClick={() => handleAbrirConteo(inv)} className="btn-primary text-sm flex items-center gap-1">
                          <ClipboardList size={14} /> Contar
                        </button>
                        <button onClick={() => handleCerrar(inv)} className="btn-secondary text-sm flex items-center gap-1">
                          <Check size={14} /> Cerrar
                        </button>
                      </>
                    )}
                    {inv.estado === 'Cerrado' && (
                      <button onClick={() => handleAbrirConteo(inv)} className="btn-secondary text-sm flex items-center gap-1">
                        <Download size={14} /> Ver Resultados
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* Modal Nuevo Inventario */}
      {showModalNuevo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.5)' }}>
          <div className="w-full max-w-md rounded-2xl shadow-2xl" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
            <div className="flex items-center justify-between p-6" style={{ borderBottom: '1px solid var(--color-border)' }}>
              <h2 className="text-xl font-bold" style={{ color: 'var(--color-text)' }}>Nuevo Inventario Físico</h2>
              <button onClick={() => setShowModalNuevo(false)} className="p-2 rounded-lg hover:bg-gray-100">
                <X size={20} style={{ color: 'var(--color-text-secondary)' }} />
              </button>
            </div>
            <form onSubmit={handleCrearInventario} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>Nombre del Inventario *</label>
                <input
                  type="text"
                  value={formNuevo.nombre}
                  onChange={e => setFormNuevo({ ...formNuevo, nombre: e.target.value })}
                  required
                  placeholder="Ej: Inventario Mayo 2026"
                  className="w-full px-3 py-2 rounded-lg border"
                  style={{ background: 'var(--color-bg)', color: 'var(--color-text)', borderColor: 'var(--color-border)' }}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>Almacén</label>
                <select
                  value={formNuevo.almacenId}
                  onChange={e => setFormNuevo({ ...formNuevo, almacenId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border"
                  style={{ background: 'var(--color-bg)', color: 'var(--color-text)', borderColor: 'var(--color-border)' }}
                >
                  <option value="">— Todos los almacenes —</option>
                  {almacenes.map(a => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>Fecha</label>
                <input
                  type="date"
                  value={formNuevo.fecha}
                  onChange={e => setFormNuevo({ ...formNuevo, fecha: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border"
                  style={{ background: 'var(--color-bg)', color: 'var(--color-text)', borderColor: 'var(--color-border)' }}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>Descripción / Notas</label>
                <textarea
                  value={formNuevo.descripcion}
                  onChange={e => setFormNuevo({ ...formNuevo, descripcion: e.target.value })}
                  rows={2}
                  placeholder="Notas adicionales..."
                  className="w-full px-3 py-2 rounded-lg border resize-none"
                  style={{ background: 'var(--color-bg)', color: 'var(--color-text)', borderColor: 'var(--color-border)' }}
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowModalNuevo(false)} className="flex-1 btn-secondary">Cancelar</button>
                <button type="submit" disabled={saving} className="flex-1 btn-primary flex items-center justify-center gap-2">
                  {saving ? <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" /> : <Save size={16} />}
                  Crear Inventario
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default InventariosFisicos
