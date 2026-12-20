import { useState, useEffect, useMemo, useRef } from 'react'
import { FileText, Plus, Search, Edit, Trash, X, Package, Boxes } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import {
  getBOMs,
  saveBOM,
  updateBOM,
  deleteBOM,
  getProductos,
  getMateriasPrimas,
  saveMateriaPrima
} from '../utils/firebaseUtils'

const UNIDADES = ['Unidad', 'Par', 'Metro', 'Gramo', 'Mililitro', 'Kilogramo', 'Docena']
const CATEGORIAS = ['Suela', 'Textil', 'Herraje', 'Químico', 'Empaque', 'Otro']
const CAT_CODE = { Suela: 'SUE', Textil: 'TEX', Herraje: 'HER', Químico: 'QUI', Empaque: 'EMP', Otro: 'OTR' }

const emptyForm = () => ({
  nombre: '',
  productoId: '',
  producto: '',
  descripcion: '',
  materiales: []
})

const generarCodigoMateria = (nombre, categoria, existentes) => {
  const cat = CAT_CODE[categoria] || 'OTR'
  const partes = String(nombre || '').trim().toUpperCase().split(/\s+/).filter(Boolean)
  const base = `MP-${cat}-${partes.length ? partes.map((p) => p.substring(0, 3)).join('-') : 'ITEM'}`
  const usados = new Set((existentes || []).map((m) => String(m.codigo || '').toUpperCase()).filter(Boolean))
  if (!usados.has(base)) return base
  let n = 2
  while (usados.has(`${base}-${String(n).padStart(2, '0')}`)) n += 1
  return `${base}-${String(n).padStart(2, '0')}`
}

const coincide = (texto, query) => {
  const q = String(query || '').toLowerCase().trim().split(/\s+/).filter(Boolean)
  if (!q.length) return true
  const hay = String(texto || '').toLowerCase()
  return q.every((p) => hay.includes(p))
}

const ListasMateriales = () => {
  const { companyId } = useAuth()
  const [boms, setBoms] = useState([])
  const [productos, setProductos] = useState([])
  const [materias, setMaterias] = useState([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [modoModal, setModoModal] = useState('crear')
  const [bomSeleccionado, setBomSeleccionado] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [formData, setFormData] = useState(emptyForm())
  const [nombreManual, setNombreManual] = useState(false)
  const [prodQuery, setProdQuery] = useState('')
  const [prodOpen, setProdOpen] = useState(false)
  const [matQuery, setMatQuery] = useState('')
  const [matOpen, setMatOpen] = useState(false)
  const [matSel, setMatSel] = useState(null)
  const [cantidad, setCantidad] = useState('')
  const [showNuevaMp, setShowNuevaMp] = useState(false)
  const [nuevaMp, setNuevaMp] = useState({ nombre: '', unidad: 'Unidad', categoria: 'Otro' })
  const [creandoMp, setCreandoMp] = useState(false)
  const prodBox = useRef(null)
  const matBox = useRef(null)

  useEffect(() => {
    loadData()
  }, [companyId])

  useEffect(() => {
    const onDown = (e) => {
      if (prodBox.current && !prodBox.current.contains(e.target)) setProdOpen(false)
      if (matBox.current && !matBox.current.contains(e.target)) setMatOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  const loadData = async () => {
    try {
      setLoading(true)
      const [bomsData, productosData, materiasData] = await Promise.all([
        getBOMs(companyId),
        getProductos(companyId),
        getMateriasPrimas(companyId)
      ])
      setBoms(bomsData || [])
      setProductos(productosData || [])
      setMaterias(materiasData || [])
    } catch (error) {
      console.error('Error al cargar datos:', error)
      setBoms([])
      setProductos([])
      setMaterias([])
    } finally {
      setLoading(false)
    }
  }

  const materiasActivas = useMemo(
    () => (materias || []).filter((m) => m.activa !== false),
    [materias]
  )

  const productosFiltrados = useMemo(() => {
    return (productos || [])
      .filter((p) => coincide(`${p.nombre || ''} ${p.codigoInterno || ''} ${p.codigoBarra || ''}`, prodQuery))
      .slice(0, 12)
  }, [productos, prodQuery])

  const materiasFiltradas = useMemo(() => {
    const usados = new Set(formData.materiales.map((m) => m.materiaPrimaId || m.productoId))
    return materiasActivas
      .filter((m) => !usados.has(m.id))
      .filter((m) => coincide(`${m.nombre || ''} ${m.codigo || ''} ${m.categoria || ''}`, matQuery))
      .slice(0, 12)
  }, [materiasActivas, formData.materiales, matQuery])

  const resetPicker = () => {
    setProdQuery('')
    setProdOpen(false)
    setMatQuery('')
    setMatOpen(false)
    setMatSel(null)
    setCantidad('')
    setShowNuevaMp(false)
    setNuevaMp({ nombre: '', unidad: 'Unidad', categoria: 'Otro' })
  }

  const handleCrearBOM = () => {
    setModoModal('crear')
    setBomSeleccionado(null)
    setFormData(emptyForm())
    setNombreManual(false)
    resetPicker()
    setShowModal(true)
  }

  const handleEditarBOM = (bom) => {
    setModoModal('editar')
    setBomSeleccionado(bom)
    const materiales = (bom.materiales || []).filter((m) => m.productoId !== bom.productoId || m.materiaPrimaId)
    setFormData({
      nombre: bom.nombre || '',
      productoId: bom.productoId || '',
      producto: bom.producto || '',
      descripcion: bom.descripcion || '',
      materiales
    })
    setNombreManual(true)
    resetPicker()
    setShowModal(true)
  }

  const elegirProducto = (prod) => {
    const ya = boms.find((b) => b.productoId === prod.id && (!bomSeleccionado || b.id !== bomSeleccionado.id))
    if (ya && modoModal === 'crear') {
      const ok = window.confirm(`"${prod.nombre}" ya tiene un BOM. ¿Abrirlo para editar?`)
      if (ok) {
        handleEditarBOM(ya)
        return
      }
    }
    setFormData((prev) => ({
      ...prev,
      productoId: prod.id,
      producto: prod.nombre || '',
      nombre: nombreManual && prev.nombre ? prev.nombre : `BOM ${prod.nombre || ''}`.trim(),
      materiales: prev.materiales.filter((m) => m.productoId !== prod.id || m.materiaPrimaId)
    }))
    setProdQuery('')
    setProdOpen(false)
  }

  const agregarMaterial = (materia = matSel, qty = cantidad) => {
    if (!materia) {
      alert('Elige una materia prima de la lista')
      return
    }
    const n = parseFloat(qty)
    if (!Number.isFinite(n) || n <= 0) {
      alert('La cantidad debe ser mayor a 0')
      return
    }
    if (formData.materiales.some((m) => (m.materiaPrimaId || m.productoId) === materia.id)) {
      alert('Esta materia prima ya está en la receta')
      return
    }
    setFormData((prev) => ({
      ...prev,
      materiales: [
        ...prev.materiales,
        {
          materiaPrimaId: materia.id,
          productoId: materia.id,
          producto: materia.nombre || '',
          cantidad: n,
          unidad: materia.unidad || 'Unidad',
          categoria: materia.categoria || ''
        }
      ]
    }))
    setMatSel(null)
    setMatQuery('')
    setCantidad('')
    setMatOpen(false)
  }

  const quitarMaterial = (index) => {
    setFormData((prev) => ({
      ...prev,
      materiales: prev.materiales.filter((_, i) => i !== index)
    }))
  }

  const registrarMateria = async () => {
    const nombre = String(nuevaMp.nombre || '').trim()
    if (!nombre) {
      alert('Escribe el nombre de la materia prima')
      return
    }
    try {
      setCreandoMp(true)
      const payload = {
        nombre,
        codigo: generarCodigoMateria(nombre, nuevaMp.categoria, materias),
        categoria: nuevaMp.categoria || 'Otro',
        unidad: nuevaMp.unidad || 'Unidad',
        stock: 0,
        costoUnitario: 0,
        descripcion: '',
        activa: true
      }
      const creada = await saveMateriaPrima(payload, companyId)
      const lista = await getMateriasPrimas(companyId)
      setMaterias(lista || [])
      setShowNuevaMp(false)
      setNuevaMp({ nombre: '', unidad: 'Unidad', categoria: 'Otro' })
      setMatSel(creada)
      setMatQuery(creada.nombre || nombre)
    } catch (error) {
      alert('No se pudo registrar la materia prima: ' + error.message)
    } finally {
      setCreandoMp(false)
    }
  }

  const handleGuardarBOM = async () => {
    try {
      if (!formData.productoId) {
        alert('Elige el producto final que fabricas')
        return
      }
      if (!formData.materiales.length) {
        alert('Agrega al menos una materia prima a la receta')
        return
      }
      const invalidos = formData.materiales.filter((m) => !m.materiaPrimaId)
      if (invalidos.length) {
        alert('La receta solo admite materias primas. Quita los productos terminados.')
        return
      }
      setGuardando(true)
      const producto = productos.find((p) => p.id === formData.productoId)
      const bomData = {
        ...formData,
        nombre: (formData.nombre || `BOM ${producto?.nombre || formData.producto || ''}`).trim(),
        producto: producto?.nombre || formData.producto
      }
      if (modoModal === 'crear') {
        await saveBOM(bomData, companyId)
      } else {
        await updateBOM(bomSeleccionado.id, bomData, companyId)
      }
      await loadData()
      setShowModal(false)
    } catch (error) {
      console.error('Error al guardar BOM:', error)
      alert('Error al guardar BOM: ' + error.message)
    } finally {
      setGuardando(false)
    }
  }

  const handleEliminarBOM = async (bom) => {
    if (!window.confirm(`¿Eliminar el BOM ${bom.nombre}?`)) return
    try {
      await deleteBOM(bom.id)
      await loadData()
    } catch (error) {
      alert('Error al eliminar BOM: ' + error.message)
    }
  }

  const getNombreProducto = (productoId) => {
    const producto = productos.find((p) => p.id === productoId)
    return producto ? producto.nombre : productoId
  }

  const filteredBOMs = boms.filter((bom) =>
    coincide(`${bom.nombre || ''} ${getNombreProducto(bom.productoId) || bom.producto || ''}`, searchTerm)
  )

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p style={{ color: 'var(--color-text-secondary)' }}>Cargando BOMs...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold" style={{ color: 'var(--color-text)' }}>
          Listas de Materiales (BOM)
        </h1>
        <p className="mt-2" style={{ color: 'var(--color-text-secondary)' }}>
          Cada BOM es la receta de 1 producto: qué fabricas y qué materias primas consume.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">
        <div className="rounded-xl border p-4" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
          <p className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: 'var(--color-text-secondary)' }}>Producto final</p>
          <p className="font-semibold" style={{ color: 'var(--color-text)' }}>Lo que fabricas</p>
          <p className="text-sm mt-1" style={{ color: 'var(--color-text-secondary)' }}>Ejemplo: zapatilla, polo, kit. Sale del catálogo de productos.</p>
        </div>
        <div className="rounded-xl border p-4" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
          <p className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: 'var(--color-text-secondary)' }}>Materias primas</p>
          <p className="font-semibold" style={{ color: 'var(--color-text)' }}>Lo que se consume</p>
          <p className="text-sm mt-1" style={{ color: 'var(--color-text-secondary)' }}>
            Solo insumos de{' '}
            <a href="/inventarios/materias-primas" className="underline font-medium">Materias Primas</a>
            : suela, tela, cordones, pegamento. Nunca productos terminados.
          </p>
        </div>
      </div>

      <div className="mb-6 flex flex-col md:flex-row gap-4 justify-between">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
          <input
            type="text"
            placeholder="Buscar por BOM o producto..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border rounded-lg"
            style={{
              borderColor: 'var(--color-border)',
              backgroundColor: 'var(--color-surface)',
              color: 'var(--color-text)'
            }}
          />
        </div>
        <button
          onClick={handleCrearBOM}
          className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2"
        >
          <Plus size={20} />
          Nuevo BOM
        </button>
      </div>

      <div className="border rounded-lg overflow-hidden" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
        <table className="w-full">
          <thead className="bg-gray-50" style={{ backgroundColor: 'var(--color-surface-secondary)' }}>
            <tr>
              <th className="px-4 py-3 text-left text-sm font-semibold" style={{ color: 'var(--color-text)' }}>BOM</th>
              <th className="px-4 py-3 text-left text-sm font-semibold" style={{ color: 'var(--color-text)' }}>Producto final</th>
              <th className="px-4 py-3 text-left text-sm font-semibold" style={{ color: 'var(--color-text)' }}>Receta</th>
              <th className="px-4 py-3 text-left text-sm font-semibold" style={{ color: 'var(--color-text)' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filteredBOMs.length === 0 ? (
              <tr>
                <td colSpan="4" className="px-4 py-12 text-center" style={{ color: 'var(--color-text-secondary)' }}>
                  <FileText size={48} className="mx-auto mb-4 opacity-30" />
                  <p className="text-lg font-medium mb-2">Todavía no hay BOMs</p>
                  <p className="text-sm mb-4">Elige un producto final y arma su receta con materias primas.</p>
                  <button
                    onClick={handleCrearBOM}
                    className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 inline-flex items-center gap-2"
                  >
                    <Plus size={18} />
                    Crear el primer BOM
                  </button>
                </td>
              </tr>
            ) : (
              filteredBOMs.map((bom) => (
                <tr key={bom.id} className="border-t hover:bg-gray-50" style={{ borderColor: 'var(--color-border)' }}>
                  <td className="px-4 py-3">
                    <p className="font-semibold" style={{ color: 'var(--color-text)' }}>{bom.nombre || `BOM-${bom.id.substring(0, 8)}`}</p>
                  </td>
                  <td className="px-4 py-3" style={{ color: 'var(--color-text)' }}>
                    {getNombreProducto(bom.productoId) || bom.producto}
                  </td>
                  <td className="px-4 py-3" style={{ color: 'var(--color-text)' }}>
                    {(bom.materiales || []).length} materia{(bom.materiales || []).length === 1 ? '' : 's'} prima{(bom.materiales || []).length === 1 ? '' : 's'}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button onClick={() => handleEditarBOM(bom)} className="p-1 hover:bg-gray-100 rounded" title="Editar">
                        <Edit size={16} />
                      </button>
                      <button onClick={() => handleEliminarBOM(bom)} className="p-1 hover:bg-gray-100 rounded text-red-600" title="Eliminar">
                        <Trash size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[1000] p-4">
          <div
            className="bg-white rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col"
            style={{ backgroundColor: 'var(--color-surface)' }}
          >
            <div className="px-6 py-4 border-b flex justify-between items-start gap-4" style={{ borderColor: 'var(--color-border)' }}>
              <div>
                <h2 className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
                  {modoModal === 'crear' ? 'Nuevo BOM' : 'Editar BOM'}
                </h2>
                <p className="text-sm mt-1" style={{ color: 'var(--color-text-secondary)' }}>
                  Dos pasos: elige el producto final y arma la receta con materias primas.
                </p>
              </div>
              <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600">
                <X size={24} />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              <section className="rounded-xl border p-4" style={{ borderColor: 'var(--color-border)' }}>
                <div className="flex items-center gap-2 mb-3">
                  <span className="w-6 h-6 rounded-full bg-green-600 text-white text-xs font-bold flex items-center justify-center">1</span>
                  <div>
                    <h3 className="font-semibold" style={{ color: 'var(--color-text)' }}>Producto final</h3>
                    <p className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>Lo que fabricas. Ejemplo: zapatilla.</p>
                  </div>
                </div>
                <div className="relative" ref={prodBox}>
                  {formData.productoId ? (
                    <div className="flex items-center gap-2 p-3 border rounded-lg bg-green-50 border-green-200">
                      <Package size={18} className="text-green-700 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-green-900 truncate">{formData.producto || getNombreProducto(formData.productoId)}</p>
                        {(() => {
                          const prod = productos.find((p) => p.id === formData.productoId)
                          return prod?.codigoInterno ? <p className="text-xs text-green-700">SKU: {prod.codigoInterno}</p> : null
                        })()}
                      </div>
                      <button
                        type="button"
                        onClick={() => setFormData((prev) => ({ ...prev, productoId: '', producto: '', nombre: nombreManual ? prev.nombre : '' }))}
                        className="p-1 hover:bg-green-100 rounded text-green-800"
                        title="Cambiar producto"
                      >
                        <X size={18} />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="relative">
                        <input
                          type="text"
                          value={prodQuery}
                          onChange={(e) => { setProdQuery(e.target.value); setProdOpen(true) }}
                          onFocus={() => setProdOpen(true)}
                          placeholder="Buscar producto terminado por nombre o SKU..."
                          className="w-full px-3 py-2 pr-10 border rounded-lg"
                          style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}
                        />
                        <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                      </div>
                      {prodOpen && (
                        <div className="absolute z-50 w-full mt-1 border rounded-lg shadow-lg max-h-60 overflow-y-auto" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
                          {productosFiltrados.length === 0 ? (
                            <p className="p-4 text-sm text-center" style={{ color: 'var(--color-text-secondary)' }}>
                              {prodQuery.trim() ? `No se encontraron productos para "${prodQuery}"` : 'No hay productos terminados. Créalos en Productos.'}
                            </p>
                          ) : (
                            productosFiltrados.map((prod) => (
                              <button
                                type="button"
                                key={prod.id}
                                onClick={() => elegirProducto(prod)}
                                className="w-full text-left px-4 py-3 hover:bg-gray-50 border-b last:border-b-0"
                                style={{ borderColor: 'var(--color-border)' }}
                              >
                                <p className="font-medium" style={{ color: 'var(--color-text)' }}>{prod.nombre}</p>
                                {prod.codigoInterno && <p className="text-xs mt-1" style={{ color: 'var(--color-text-secondary)' }}>SKU: {prod.codigoInterno}</p>}
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </section>

              <section className="rounded-xl border p-4" style={{ borderColor: 'var(--color-border)' }}>
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center">2</span>
                    <div>
                      <h3 className="font-semibold" style={{ color: 'var(--color-text)' }}>Materias primas</h3>
                      <p className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>
                        Receta por 1 unidad. Solo insumos de Materias Primas, nunca productos terminados.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNuevaMp((v) => !v)}
                    className="text-sm font-medium text-blue-700 hover:underline shrink-0"
                  >
                    {showNuevaMp ? 'Cerrar alta' : 'Registrar materia prima'}
                  </button>
                </div>

                {showNuevaMp && (
                  <div className="mb-3 p-3 rounded-lg border bg-blue-50 border-blue-200 space-y-2">
                    <p className="text-xs text-blue-900">Alta rápida. Queda guardada en Materias Primas y se puede usar en este BOM.</p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={nuevaMp.nombre}
                        onChange={(e) => setNuevaMp({ ...nuevaMp, nombre: e.target.value })}
                        placeholder="Ej: Suela TPU"
                        className="px-3 py-2 border rounded-lg"
                        style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}
                      />
                      <select
                        value={nuevaMp.categoria}
                        onChange={(e) => setNuevaMp({ ...nuevaMp, categoria: e.target.value })}
                        className="px-3 py-2 border rounded-lg"
                        style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}
                      >
                        {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                      <select
                        value={nuevaMp.unidad}
                        onChange={(e) => setNuevaMp({ ...nuevaMp, unidad: e.target.value })}
                        className="px-3 py-2 border rounded-lg"
                        style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}
                      >
                        {UNIDADES.map((u) => <option key={u} value={u}>{u}</option>)}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={registrarMateria}
                      disabled={creandoMp}
                      className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm disabled:opacity-50"
                    >
                      {creandoMp ? 'Guardando...' : 'Guardar en Materias Primas'}
                    </button>
                  </div>
                )}

                {materiasActivas.length === 0 && !showNuevaMp ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                    Aún no hay materias primas. Registra suela, tela, cordones o pegamento para armar la receta.
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" onClick={() => setShowNuevaMp(true)} className="px-3 py-1.5 bg-amber-700 text-white rounded-lg text-sm">
                        Registrar aquí
                      </button>
                      <a href="/inventarios/materias-primas" className="px-3 py-1.5 border rounded-lg text-sm">Ir a Materias Primas</a>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 mb-3">
                    <div className="sm:col-span-7 relative" ref={matBox}>
                      {matSel ? (
                        <div className="flex items-center gap-2 p-2 border rounded-lg bg-blue-50 border-blue-200 h-full">
                          <Boxes size={16} className="text-blue-700 shrink-0" />
                          <span className="flex-1 text-sm font-medium text-blue-900 truncate">{matSel.nombre}</span>
                          <button type="button" onClick={() => { setMatSel(null); setMatQuery('') }} className="p-0.5 hover:bg-blue-100 rounded text-blue-800">
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <>
                          <input
                            type="text"
                            value={matQuery}
                            onChange={(e) => { setMatQuery(e.target.value); setMatOpen(true) }}
                            onFocus={() => setMatOpen(true)}
                            placeholder="Buscar suela, tela, cordones..."
                            className="w-full px-3 py-2 pr-10 border rounded-lg"
                            style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}
                          />
                          <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                          {matOpen && (
                            <div className="absolute z-50 w-full mt-1 border rounded-lg shadow-lg max-h-48 overflow-y-auto" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
                              {materiasFiltradas.length === 0 ? (
                                <p className="p-3 text-xs text-center" style={{ color: 'var(--color-text-secondary)' }}>
                                  {matQuery.trim() ? `No se encontró "${matQuery}"` : 'No quedan materias primas por agregar'}
                                </p>
                              ) : (
                                materiasFiltradas.map((m) => (
                                  <button
                                    type="button"
                                    key={m.id}
                                    onClick={() => { setMatSel(m); setMatQuery(m.nombre || ''); setMatOpen(false) }}
                                    className="w-full text-left px-3 py-2 hover:bg-gray-50 border-b last:border-b-0 text-sm"
                                    style={{ borderColor: 'var(--color-border)' }}
                                  >
                                    <span className="font-medium" style={{ color: 'var(--color-text)' }}>{m.nombre}</span>
                                    <span className="text-xs ml-2" style={{ color: 'var(--color-text-secondary)' }}>
                                      {[m.codigo, m.categoria, m.unidad].filter(Boolean).join(' · ')}
                                    </span>
                                  </button>
                                ))
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={cantidad}
                        onChange={(e) => setCantidad(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregarMaterial() } }}
                        placeholder={matSel ? `Cant. (${matSel.unidad || 'Unidad'})` : 'Cantidad'}
                        className="w-full px-3 py-2 border rounded-lg"
                        style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="button"
                        onClick={() => agregarMaterial()}
                        className="w-full px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"
                      >
                        Agregar
                      </button>
                    </div>
                  </div>
                )}

                {formData.materiales.length === 0 ? (
                  <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>La receta está vacía. Agrega las materias primas de 1 unidad.</p>
                ) : (
                  <div className="border rounded-lg overflow-hidden" style={{ borderColor: 'var(--color-border)' }}>
                    <table className="w-full text-sm">
                      <thead style={{ backgroundColor: 'var(--color-surface-secondary)' }}>
                        <tr>
                          <th className="px-3 py-2 text-left" style={{ color: 'var(--color-text)' }}>Materia prima</th>
                          <th className="px-3 py-2 text-right" style={{ color: 'var(--color-text)' }}>Cantidad</th>
                          <th className="px-3 py-2 text-left" style={{ color: 'var(--color-text)' }}>Unidad</th>
                          <th className="px-3 py-2"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {formData.materiales.map((material, index) => {
                          const invalido = !material.materiaPrimaId
                          return (
                            <tr key={`${material.materiaPrimaId || material.productoId}-${index}`} className={`border-t ${invalido ? 'bg-red-50' : ''}`} style={{ borderColor: 'var(--color-border)' }}>
                              <td className="px-3 py-2" style={{ color: 'var(--color-text)' }}>
                                <p className="font-medium">{material.producto}</p>
                                {invalido && <p className="text-xs text-red-600">Producto terminado. Quítalo y usa Materias Primas.</p>}
                              </td>
                              <td className="px-3 py-2 text-right" style={{ color: 'var(--color-text)' }}>{material.cantidad}</td>
                              <td className="px-3 py-2" style={{ color: 'var(--color-text-secondary)' }}>{material.unidad}</td>
                              <td className="px-3 py-2 text-right">
                                <button type="button" onClick={() => quitarMaterial(index)} className="p-1 hover:bg-gray-100 rounded text-red-600">
                                  <Trash size={16} />
                                </button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>Nombre del BOM</label>
                <input
                  type="text"
                  value={formData.nombre}
                  onChange={(e) => { setNombreManual(true); setFormData({ ...formData, nombre: e.target.value }) }}
                  className="w-full px-3 py-2 border rounded-lg"
                  style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}
                  placeholder="Se completa solo con el producto"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t flex justify-end gap-3" style={{ borderColor: 'var(--color-border)' }}>
              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-2 border rounded-lg hover:bg-gray-100 transition-colors"
                style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
              >
                Cancelar
              </button>
              <button
                onClick={handleGuardarBOM}
                disabled={guardando}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
              >
                {guardando ? 'Guardando...' : (modoModal === 'crear' ? 'Guardar BOM' : 'Guardar cambios')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default ListasMateriales
