import { useState, useEffect } from 'react'
import { Plus, Search, Edit2, Trash2, Award, X, Save, Globe, Building2 } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { getMarcas, saveMarca, updateMarca, deleteMarca } from '../utils/firebaseUtils'

const Marcas = () => {
  const { companyId } = useAuth()
  const [marcas, setMarcas] = useState([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editingMarca, setEditingMarca] = useState(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    nombre: '',
    descripcion: '',
    website: '',
    pais: '',
    color: '#6366f1',
    activa: true
  })

  const paises = ['Argentina', 'Bolivia', 'Brasil', 'Chile', 'Colombia', 'Ecuador', 'España', 'Estados Unidos', 'México', 'Paraguay', 'Perú', 'Uruguay', 'Venezuela', 'Otro']
  const coloresPreset = ['#6366f1', '#8b5cf6', '#ec4899', '#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#64748b']

  useEffect(() => {
    loadMarcas()
  }, [companyId])

  const loadMarcas = async () => {
    try {
      setLoading(true)
      const data = await getMarcas(companyId)
      setMarcas(data || [])
    } catch (error) {
      console.error('Error al cargar marcas:', error)
      setMarcas([])
    } finally {
      setLoading(false)
    }
  }

  const handleOpenModal = (marca = null) => {
    if (marca) {
      setEditingMarca(marca)
      setForm({
        nombre: marca.nombre || '',
        descripcion: marca.descripcion || '',
        website: marca.website || '',
        pais: marca.pais || '',
        color: marca.color || '#6366f1',
        activa: marca.activa !== false
      })
    } else {
      setEditingMarca(null)
      setForm({ nombre: '', descripcion: '', website: '', pais: '', color: '#6366f1', activa: true })
    }
    setShowModal(true)
  }

  const handleCloseModal = () => {
    setShowModal(false)
    setEditingMarca(null)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.nombre.trim()) return
    setSaving(true)
    try {
      if (editingMarca) {
        await updateMarca(editingMarca.id, form, companyId)
      } else {
        await saveMarca(form, companyId)
      }
      await loadMarcas()
      handleCloseModal()
    } catch (error) {
      console.error('Error al guardar marca:', error)
      alert('Error al guardar: ' + error.message)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    if (!confirm('¿Eliminar esta marca? Los productos asociados perderán su marca.')) return
    try {
      await deleteMarca(id, companyId)
      await loadMarcas()
    } catch (error) {
      console.error('Error al eliminar marca:', error)
      alert('Error al eliminar: ' + error.message)
    }
  }

  const filteredMarcas = marcas.filter(m =>
    m.nombre?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    m.pais?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    m.descripcion?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const marcasActivas = marcas.filter(m => m.activa !== false).length

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p style={{ color: 'var(--color-text-secondary)' }}>Cargando marcas...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold mb-4 md:mb-6" style={{ color: 'var(--color-text)' }}>Marcas</h1>
        </div>
        <button
          onClick={() => handleOpenModal()}
          className="btn-primary flex items-center gap-2"
          id="btn-nueva-marca"
        >
          <Plus size={18} />
          Nueva Marca
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Total Marcas</p>
              <p className="text-2xl font-bold mt-1" style={{ color: 'var(--color-text)' }}>{marcas.length}</p>
            </div>
            <div className="p-3 rounded-xl" style={{ background: 'rgba(99,102,241,0.15)' }}>
              <Award size={24} style={{ color: '#6366f1' }} />
            </div>
          </div>
        </div>
        <div className="card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Marcas Activas</p>
              <p className="text-2xl font-bold mt-1" style={{ color: 'var(--color-text)' }}>{marcasActivas}</p>
            </div>
            <div className="p-3 rounded-xl" style={{ background: 'rgba(34,197,94,0.15)' }}>
              <Award size={24} style={{ color: '#22c55e' }} />
            </div>
          </div>
        </div>
        <div className="card">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Países</p>
              <p className="text-2xl font-bold mt-1" style={{ color: 'var(--color-text)' }}>{new Set(marcas.map(m => m.pais).filter(Boolean)).size}</p>
            </div>
            <div className="p-3 rounded-xl" style={{ background: 'rgba(6,182,212,0.15)' }}>
              <Globe size={24} style={{ color: '#06b6d4' }} />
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
            placeholder="Buscar marcas..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-lg border"
            style={{ background: 'var(--color-bg)', color: 'var(--color-text)', borderColor: 'var(--color-border)' }}
            id="input-buscar-marca"
          />
        </div>
      </div>

      {/* Grid de Marcas */}
      {filteredMarcas.length === 0 ? (
        <div className="card text-center py-16">
          <Award size={48} className="mx-auto mb-4" style={{ color: 'var(--color-text-secondary)' }} />
          <h3 className="text-lg font-semibold mb-2" style={{ color: 'var(--color-text)' }}>
            {searchTerm ? 'Sin resultados' : 'Sin marcas'}
          </h3>
          <p style={{ color: 'var(--color-text-secondary)' }}>
            {searchTerm ? 'Intenta con otro término de búsqueda' : 'Crea tu primera marca'}
          </p>
          {!searchTerm && (
            <button onClick={() => handleOpenModal()} className="btn-primary mt-4">
              <Plus size={16} className="mr-2" /> Crear Marca
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredMarcas.map(marca => (
            <div
              key={marca.id}
              className="card hover:shadow-lg transition-all duration-200 group relative overflow-hidden"
            >
              {/* Color accent top bar */}
              <div className="absolute top-0 left-0 right-0 h-1 rounded-t-xl" style={{ background: marca.color || '#6366f1' }} />

              <div className="pt-2">
                {/* Avatar con inicial */}
                <div className="flex items-start justify-between mb-3">
                  <div
                    className="w-14 h-14 rounded-xl flex items-center justify-center text-2xl font-bold text-white shadow-md"
                    style={{ background: `linear-gradient(135deg, ${marca.color || '#6366f1'}, ${marca.color || '#6366f1'}99)` }}
                  >
                    {marca.nombre?.charAt(0)?.toUpperCase() || 'M'}
                  </div>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => handleOpenModal(marca)}
                      className="p-1.5 rounded-lg hover:bg-blue-50 transition-colors"
                      title="Editar"
                    >
                      <Edit2 size={14} style={{ color: '#3b82f6' }} />
                    </button>
                    <button
                      onClick={() => handleDelete(marca.id)}
                      className="p-1.5 rounded-lg hover:bg-red-50 transition-colors"
                      title="Eliminar"
                    >
                      <Trash2 size={14} style={{ color: '#ef4444' }} />
                    </button>
                  </div>
                </div>

                <h3 className="font-bold text-base mb-1" style={{ color: 'var(--color-text)' }}>{marca.nombre}</h3>

                {marca.descripcion && (
                  <p className="text-sm mb-2 line-clamp-2" style={{ color: 'var(--color-text-secondary)' }}>{marca.descripcion}</p>
                )}

                <div className="flex flex-wrap gap-2 mt-3">
                  {marca.pais && (
                    <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs" style={{ background: 'var(--color-bg)', color: 'var(--color-text-secondary)', border: '1px solid var(--color-border)' }}>
                      <Globe size={11} /> {marca.pais}
                    </span>
                  )}
                  {marca.website && (
                    <a
                      href={marca.website.startsWith('http') ? marca.website : `https://${marca.website}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs hover:underline"
                      style={{ background: 'rgba(99,102,241,0.1)', color: '#6366f1' }}
                    >
                      <Building2 size={11} /> Web
                    </a>
                  )}
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${marca.activa !== false ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                    {marca.activa !== false ? 'Activa' : 'Inactiva'}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.5)' }}>
          <div className="w-full max-w-lg rounded-2xl shadow-2xl" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
            <div className="flex items-center justify-between p-6" style={{ borderBottom: '1px solid var(--color-border)' }}>
              <h2 className="text-xl font-bold" style={{ color: 'var(--color-text)' }}>
                {editingMarca ? 'Editar Marca' : 'Nueva Marca'}
              </h2>
              <button onClick={handleCloseModal} className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
                <X size={20} style={{ color: 'var(--color-text-secondary)' }} />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>Nombre *</label>
                <input
                  type="text"
                  value={form.nombre}
                  onChange={e => setForm({ ...form, nombre: e.target.value })}
                  required
                  placeholder="Ej: Nike, Samsung, Apple..."
                  className="w-full px-3 py-2 rounded-lg border"
                  style={{ background: 'var(--color-bg)', color: 'var(--color-text)', borderColor: 'var(--color-border)' }}
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>Descripción</label>
                <textarea
                  value={form.descripcion}
                  onChange={e => setForm({ ...form, descripcion: e.target.value })}
                  rows={2}
                  placeholder="Descripción de la marca..."
                  className="w-full px-3 py-2 rounded-lg border resize-none"
                  style={{ background: 'var(--color-bg)', color: 'var(--color-text)', borderColor: 'var(--color-border)' }}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>País de Origen</label>
                  <select
                    value={form.pais}
                    onChange={e => setForm({ ...form, pais: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border"
                    style={{ background: 'var(--color-bg)', color: 'var(--color-text)', borderColor: 'var(--color-border)' }}
                  >
                    <option value="">— Seleccionar —</option>
                    {paises.map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>Sitio Web</label>
                  <input
                    type="text"
                    value={form.website}
                    onChange={e => setForm({ ...form, website: e.target.value })}
                    placeholder="www.marca.com"
                    className="w-full px-3 py-2 rounded-lg border"
                    style={{ background: 'var(--color-bg)', color: 'var(--color-text)', borderColor: 'var(--color-border)' }}
                  />
                </div>
              </div>

              {/* Color */}
              <div>
                <label className="block text-sm font-medium mb-2" style={{ color: 'var(--color-text)' }}>Color de Marca</label>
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

              <div className="flex gap-3 pt-2">
                <button type="button" onClick={handleCloseModal} className="flex-1 btn-secondary">Cancelar</button>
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

export default Marcas
