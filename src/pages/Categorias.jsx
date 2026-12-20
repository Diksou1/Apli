import { useState, useEffect } from 'react'
import { Plus, Search, Edit2, Trash2, Tag, ChevronRight, X, Save, Layers } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { getCategorias, saveCategoria, updateCategoria, deleteCategoria } from '../utils/firebaseUtils'

const Categorias = () => {
  const { companyId } = useAuth()
  const [categorias, setCategorias] = useState([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editingCategoria, setEditingCategoria] = useState(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    nombre: '',
    descripcion: '',
    color: '#6366f1',
    icono: '📦',
    categoriaPadreId: '',
    activa: true
  })

  const iconos = ['📦', '👕', '👟', '📱', '🍕', '🏠', '🚗', '💊', '📚', '🎮', '🌿', '⚙️', '🔧', '🎁', '💄', '🍷']
  const coloresPreset = ['#6366f1', '#8b5cf6', '#ec4899', '#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#64748b']

  useEffect(() => {
    loadCategorias()
  }, [companyId])

  const loadCategorias = async () => {
    try {
      setLoading(true)
      const data = await getCategorias(companyId)
      setCategorias(data || [])
    } catch (error) {
      console.error('Error al cargar categorías:', error)
      setCategorias([])
    } finally {
      setLoading(false)
    }
  }

  const handleOpenModal = (categoria = null) => {
    if (categoria) {
      setEditingCategoria(categoria)
      setForm({
        nombre: categoria.nombre || '',
        descripcion: categoria.descripcion || '',
        color: categoria.color || '#6366f1',
        icono: categoria.icono || '📦',
        categoriaPadreId: categoria.categoriaPadreId || '',
        activa: categoria.activa !== false
      })
    } else {
      setEditingCategoria(null)
      setForm({ nombre: '', descripcion: '', color: '#6366f1', icono: '📦', categoriaPadreId: '', activa: true })
    }
    setShowModal(true)
  }

  const handleCloseModal = () => {
    setShowModal(false)
    setEditingCategoria(null)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.nombre.trim()) return
    setSaving(true)
    try {
      if (editingCategoria) {
        await updateCategoria(editingCategoria.id, form, companyId)
      } else {
        await saveCategoria(form, companyId)
      }
      await loadCategorias()
      handleCloseModal()
    } catch (error) {
      console.error('Error al guardar categoría:', error)
      alert('Error al guardar: ' + error.message)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    if (!confirm('¿Eliminar esta categoría? Los productos asociados perderán su categoría.')) return
    try {
      await deleteCategoria(id, companyId)
      await loadCategorias()
    } catch (error) {
      console.error('Error al eliminar categoría:', error)
      alert('Error al eliminar: ' + error.message)
    }
  }

  const categoriasRaiz = categorias.filter(c => !c.categoriaPadreId)
  const getSubcategorias = (padreId) => categorias.filter(c => c.categoriaPadreId === padreId)

  const filteredCategorias = categorias.filter(c =>
    c.nombre?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.descripcion?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const categoriasToShow = searchTerm ? filteredCategorias : categorias

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p style={{ color: 'var(--color-text-secondary)' }}>Cargando categorías...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold mb-4 md:mb-6" style={{ color: 'var(--color-text)' }}>Categorías</h1>
        </div>
        <button
          onClick={() => handleOpenModal()}
          className="btn-primary flex items-center gap-2"
          id="btn-nueva-categoria"
        >
          <Plus size={18} />
          Nueva Categoría
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Total Categorías</p>
              <p className="text-2xl font-bold mt-1" style={{ color: 'var(--color-text)' }}>{categorias.length}</p>
            </div>
            <div className="p-3 rounded-xl" style={{ background: 'rgba(99,102,241,0.15)' }}>
              <Tag size={24} style={{ color: '#6366f1' }} />
            </div>
          </div>
        </div>
        <div className="card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Categorías Raíz</p>
              <p className="text-2xl font-bold mt-1" style={{ color: 'var(--color-text)' }}>{categoriasRaiz.length}</p>
            </div>
            <div className="p-3 rounded-xl" style={{ background: 'rgba(139,92,246,0.15)' }}>
              <Layers size={24} style={{ color: '#8b5cf6' }} />
            </div>
          </div>
        </div>
        <div className="card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Subcategorías</p>
              <p className="text-2xl font-bold mt-1" style={{ color: 'var(--color-text)' }}>{categorias.length - categoriasRaiz.length}</p>
            </div>
            <div className="p-3 rounded-xl" style={{ background: 'rgba(34,197,94,0.15)' }}>
              <ChevronRight size={24} style={{ color: '#22c55e' }} />
            </div>
          </div>
        </div>
      </div>

      {/* Buscador */}
      <div className="card">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
          <input
            type="text"
            placeholder="Buscar categorías..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-lg border"
            style={{ background: 'var(--color-bg)', color: 'var(--color-text)', borderColor: 'var(--color-border)' }}
            id="input-buscar-categoria"
          />
        </div>
      </div>

      {/* Lista de Categorías */}
      <div className="card">
        {categoriasToShow.length === 0 ? (
          <div className="text-center py-16">
            <Tag size={48} className="mx-auto mb-4" style={{ color: 'var(--color-text-secondary)' }} />
            <h3 className="text-lg font-semibold mb-2" style={{ color: 'var(--color-text)' }}>
              {searchTerm ? 'Sin resultados' : 'Sin categorías'}
            </h3>
            <p style={{ color: 'var(--color-text-secondary)' }}>
              {searchTerm ? 'Intenta con otro término de búsqueda' : 'Crea tu primera categoría para organizar tus productos'}
            </p>
            {!searchTerm && (
              <button onClick={() => handleOpenModal()} className="btn-primary mt-4">
                <Plus size={16} className="mr-2" /> Crear Categoría
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr style={{ borderBottom: '1px solid var(--color-border)' }}>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--color-text-secondary)' }}>Categoría</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--color-text-secondary)' }}>Descripción</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--color-text-secondary)' }}>Subcategorías</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--color-text-secondary)' }}>Estado</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--color-text-secondary)' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {categoriasToShow.map(cat => {
                  const subs = getSubcategorias(cat.id)
                  const padre = cat.categoriaPadreId ? categorias.find(c => c.id === cat.categoriaPadreId) : null
                  return (
                    <tr key={cat.id} className="hover:bg-opacity-50 transition-colors" style={{ borderBottom: '1px solid var(--color-border)' }}>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-3">
                          {padre && <ChevronRight size={14} style={{ color: 'var(--color-text-secondary)' }} />}
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center text-lg font-bold flex-shrink-0"
                            style={{ background: cat.color + '25', border: `2px solid ${cat.color}40` }}
                          >
                            {cat.icono || '📦'}
                          </div>
                          <div>
                            <p className="font-semibold" style={{ color: 'var(--color-text)' }}>{cat.nombre}</p>
                            {padre && <p className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>en {padre.nombre}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>{cat.descripcion || '—'}</p>
                      </td>
                      <td className="px-4 py-4">
                        <span className="px-2 py-1 rounded-full text-xs font-medium" style={{ background: 'rgba(99,102,241,0.1)', color: '#6366f1' }}>
                          {subs.length} subcategorías
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${cat.activa !== false ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                          {cat.activa !== false ? 'Activa' : 'Inactiva'}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleOpenModal(cat)}
                            className="p-2 rounded-lg transition-colors hover:bg-blue-50"
                            title="Editar"
                          >
                            <Edit2 size={16} style={{ color: '#3b82f6' }} />
                          </button>
                          <button
                            onClick={() => handleDelete(cat.id)}
                            className="p-2 rounded-lg transition-colors hover:bg-red-50"
                            title="Eliminar"
                          >
                            <Trash2 size={16} style={{ color: '#ef4444' }} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.5)' }}>
          <div className="w-full max-w-lg rounded-2xl shadow-2xl" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
            <div className="flex items-center justify-between p-6" style={{ borderBottom: '1px solid var(--color-border)' }}>
              <h2 className="text-xl font-bold" style={{ color: 'var(--color-text)' }}>
                {editingCategoria ? 'Editar Categoría' : 'Nueva Categoría'}
              </h2>
              <button onClick={handleCloseModal} className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
                <X size={20} style={{ color: 'var(--color-text-secondary)' }} />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {/* Nombre */}
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>Nombre *</label>
                <input
                  type="text"
                  value={form.nombre}
                  onChange={e => setForm({ ...form, nombre: e.target.value })}
                  required
                  placeholder="Ej: Electrónica, Ropa, Alimentos..."
                  className="w-full px-3 py-2 rounded-lg border"
                  style={{ background: 'var(--color-bg)', color: 'var(--color-text)', borderColor: 'var(--color-border)' }}
                />
              </div>

              {/* Descripción */}
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>Descripción</label>
                <textarea
                  value={form.descripcion}
                  onChange={e => setForm({ ...form, descripcion: e.target.value })}
                  rows={2}
                  placeholder="Descripción opcional..."
                  className="w-full px-3 py-2 rounded-lg border resize-none"
                  style={{ background: 'var(--color-bg)', color: 'var(--color-text)', borderColor: 'var(--color-border)' }}
                />
              </div>

              {/* Categoría Padre */}
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>Categoría Padre (opcional)</label>
                <select
                  value={form.categoriaPadreId}
                  onChange={e => setForm({ ...form, categoriaPadreId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border"
                  style={{ background: 'var(--color-bg)', color: 'var(--color-text)', borderColor: 'var(--color-border)' }}
                >
                  <option value="">— Sin categoría padre —</option>
                  {categorias.filter(c => c.id !== editingCategoria?.id && !c.categoriaPadreId).map(c => (
                    <option key={c.id} value={c.id}>{c.icono} {c.nombre}</option>
                  ))}
                </select>
              </div>

              {/* Icono */}
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: 'var(--color-text)' }}>Icono</label>
                <div className="flex flex-wrap gap-2">
                  {iconos.map(ico => (
                    <button
                      key={ico}
                      type="button"
                      onClick={() => setForm({ ...form, icono: ico })}
                      className={`w-10 h-10 rounded-lg text-xl flex items-center justify-center transition-all ${form.icono === ico ? 'ring-2 ring-indigo-500 scale-110' : 'hover:scale-105'}`}
                      style={{ background: form.icono === ico ? 'rgba(99,102,241,0.15)' : 'var(--color-bg)', border: '1px solid var(--color-border)' }}
                    >
                      {ico}
                    </button>
                  ))}
                </div>
              </div>

              {/* Color */}
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: 'var(--color-text)' }}>Color</label>
                <div className="flex flex-wrap gap-2 items-center">
                  {coloresPreset.map(color => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setForm({ ...form, color })}
                      className={`w-8 h-8 rounded-full transition-all ${form.color === color ? 'ring-2 ring-offset-2 ring-gray-400 scale-110' : 'hover:scale-105'}`}
                      style={{ background: color }}
                    />
                  ))}
                  <input
                    type="color"
                    value={form.color}
                    onChange={e => setForm({ ...form, color: e.target.value })}
                    className="w-8 h-8 rounded-full cursor-pointer border-none"
                    title="Color personalizado"
                  />
                </div>
              </div>

              {/* Estado */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, activa: !form.activa })}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${form.activa ? 'bg-green-500' : 'bg-gray-300'}`}
                >
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${form.activa ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
                <span className="text-sm" style={{ color: 'var(--color-text)' }}>{form.activa ? 'Activa' : 'Inactiva'}</span>
              </div>

              {/* Botones */}
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={handleCloseModal} className="flex-1 btn-secondary">
                  Cancelar
                </button>
                <button type="submit" disabled={saving} className="flex-1 btn-primary flex items-center justify-center gap-2">
                  {saving ? <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" /> : <Save size={16} />}
                  {saving ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default Categorias
