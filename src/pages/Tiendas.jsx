import { useState, useEffect, useRef } from 'react'
import { LayoutDashboard, Plus, Search, Edit, Trash, X, Package, ArrowRight, Store, Shield } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { getAlmacenes, saveAlmacen, updateAlmacen, deleteAlmacen, getStockAlmacen, getProductos, saveTransferencia, getTransferencias, updateStockAlmacen, saveMovimientoKardex } from '../utils/firebaseUtils'
import { createUserWithCompany } from '../utils/adminUtils'
import { formatDate } from '../utils/dateUtils'

const Tiendas = () => {
  const { companyId } = useAuth()
  const [tiendas, setTiendas] = useState([])
  const [productos, setProductos] = useState([])
  const [stockPorAlmacen, setStockPorAlmacen] = useState({})
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [modoModal, setModoModal] = useState('crear')
  const [tiendaSeleccionada, setTiendaSeleccionada] = useState(null)
  const [tiendaSeleccionadaStock, setTiendaSeleccionadaStock] = useState(null)
  const [firstStoreId, setFirstStoreId] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Campos para la cuenta de administrador de la tienda
  const [adminEmail, setAdminEmail] = useState('')
  const [adminPassword, setAdminPassword] = useState('')
  const [adminDisplayName, setAdminDisplayName] = useState('')

  const [formData, setFormData] = useState({
    nombre: '',
    direccion: '',
    responsable: '',
    telefono: '',
    estado: 'Activo',
    tipo: 'tienda',
    notas: ''
  })

  useEffect(() => {
    loadData()
  }, [companyId])

  const loadData = async () => {
    try {
      setLoading(true)
      const [almacenesData, productosData, stockData] = await Promise.all([
        getAlmacenes(companyId),
        getProductos(companyId),
        getStockAlmacen(null, companyId)
      ])
      
      // Filtrar solo las ubicaciones tipo 'tienda'
      const tiendasData = almacenesData.filter(alm => alm.tipo === 'tienda')
      
      // Incluir una tienda principal por defecto si no existe ninguna tienda registrada aún
      if (tiendasData.length === 0) {
        tiendasData.unshift({
          id: 'PRINCIPAL',
          nombre: 'Tienda Principal',
          direccion: 'Dirección principal',
          responsable: 'Administrador',
          telefono: '',
          estado: 'Activo',
          tipo: 'tienda',
          notas: 'Tienda principal por defecto'
        })
      }
      
      // Determinar cuál es la primera tienda registrada (la más antigua)
      let firstId = null
      if (tiendasData.length > 0) {
        const sorted = [...tiendasData].sort((a, b) => {
          const tA = a.createdAt?.seconds || a.createdAt?._seconds || (a.createdAt instanceof Date ? a.createdAt.getTime() : 0) || 0
          const tB = b.createdAt?.seconds || b.createdAt?._seconds || (b.createdAt instanceof Date ? b.createdAt.getTime() : 0) || 0
          if (a.id === 'PRINCIPAL') return -1
          if (b.id === 'PRINCIPAL') return 1
          return tA - tB
        })
        firstId = sorted[0]?.id || null
      }
      setFirstStoreId(firstId)
      
      setTiendas(tiendasData || [])
      setProductos(productosData || [])

      // Organizar stock por tienda (filtrando solo productos que realmente existen en el catálogo)
      const stockPorAlmacenObj = {}
      tiendasData.forEach(alm => {
        stockPorAlmacenObj[alm.id] = stockData.filter(s => 
          s.almacenId === alm.id && 
          productosData.some(p => p.id === s.productoId)
        )
      })
      setStockPorAlmacen(stockPorAlmacenObj)
    } catch (error) {
      console.error('Error al cargar datos:', error)
      setTiendas([])
      setProductos([])
      setStockPorAlmacen({})
    } finally {
      setLoading(false)
    }
  }

  const handleCrearTienda = () => {
    setModoModal('crear')
    setTiendaSeleccionada(null)
    setFormData({
      nombre: '',
      direccion: '',
      responsable: '',
      telefono: '',
      estado: 'Activo',
      tipo: 'tienda',
      notes: '',
      notas: ''
    })
    setAdminEmail('')
    setAdminPassword('')
    setAdminDisplayName('')
    setShowModal(true)
  }

  const handleEditarTienda = (tienda) => {
    setModoModal('editar')
    setTiendaSeleccionada(tienda)
    setFormData({
      nombre: tienda.nombre || '',
      direccion: tienda.direccion || '',
      responsable: tienda.responsable || '',
      telefono: tienda.telefono || '',
      estado: tienda.estado || 'Activo',
      tipo: 'tienda',
      notas: tienda.notas || ''
    })
    setAdminEmail('')
    setAdminPassword('')
    setAdminDisplayName('')
    setShowModal(true)
  }

  const handleGuardarTienda = async () => {
    if (isSubmitting) return
    setIsSubmitting(true)
    try {
      if (!formData.nombre) {
        alert('El nombre de la tienda es obligatorio')
        setIsSubmitting(false)
        return
      }

      if (!formData.responsable) {
        alert('El responsable / administrador de la tienda es obligatorio')
        setIsSubmitting(false)
        return
      }

      if (modoModal === 'crear') {
        // Validaciones del administrador de la tienda
        if (!adminEmail) {
          alert('El usuario o correo electrónico del administrador de la tienda es obligatorio')
          setIsSubmitting(false)
          return
        }
        
        // Convertimos a email virtual si es necesario para Firebase Auth (ej: dikson@123 -> dikson_123@virtual-erp.pe)
        const formattedAdminEmail = adminEmail.includes('@') && adminEmail.includes('.')
          ? adminEmail.toLowerCase().trim()
          : `${adminEmail.replace(/@/g, '_').toLowerCase().trim()}@virtual-erp.pe`

        if (!adminPassword || adminPassword.length < 6) {
          alert('La contraseña del administrador es obligatoria y debe tener al menos 6 caracteres')
          setIsSubmitting(false)
          return
        }

        // 1. Guardar la tienda en base de datos
        const savedStore = await saveAlmacen(formData, companyId)
        const tiendaId = savedStore.id

        // 2. Intentar crear el usuario administrador asociado a esta sucursal/tienda
        try {
          await createUserWithCompany({
            email: formattedAdminEmail,
            password: adminPassword,
            displayName: adminDisplayName || formData.responsable || 'Administrador de ' + formData.nombre,
            companyId: companyId,
            role: 'admin',
            isAdmin: true,
            activo: true,
            tiendaId: tiendaId
          })
          
          alert('✅ Tienda registrada y cuenta del administrador creada exitosamente')
        } catch (createError) {
          console.warn('Fallo la creación con Cloud Function, intentando fallback en Firestore:', createError)
          
          // Replicar fallback de Usuarios.jsx (guardar en Firestore y alertar al usuario)
          try {
            const { doc, setDoc, collection, serverTimestamp } = await import('firebase/firestore')
            const { db } = await import('../config/firebase')

            const usersRef = collection(db, 'users')
            const newUserRef = doc(usersRef)

            await setDoc(newUserRef, {
              email: formattedAdminEmail,
              companyId: companyId,
              role: 'admin',
              admin: true,
              displayName: adminDisplayName || formData.responsable || 'Administrador de ' + formData.nombre,
              activo: true,
              tiendaId: tiendaId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
              pendingAuthCreation: true
            })

            alert('✅ Tienda registrada exitosamente.\n\n⚠️ NOTA: La cuenta del administrador se guardó en la base de datos, pero deberás crearla manualmente en la consola Firebase Authentication con:\n📧 Correo/Usuario: ' + formattedAdminEmail + '\n🔑 Contraseña: ' + adminPassword)
          } catch (fallbackError) {
            console.error('Error en fallback de creación de usuario:', fallbackError)
            alert('✅ Tienda registrada, pero no se pudo crear la cuenta del administrador: ' + fallbackError.message)
          }
        }
      } else {
        await updateAlmacen(tiendaSeleccionada.id, formData, companyId)
        alert('✅ Tienda actualizada exitosamente')
      }

      await loadData()
      setShowModal(false)
    } catch (error) {
      console.error('Error al guardar tienda:', error)
      alert('Error al guardar la tienda: ' + error.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleEliminarTienda = async (tienda) => {
    if (tienda.id === firstStoreId || tienda.id === 'PRINCIPAL' || tienda.id.startsWith('virtual_')) {
      alert('⚠️ Regla fundamental: La primera tienda registrada no puede ser eliminada. El sistema requiere al menos una tienda activa para operar y gestionar inventario, ventas y compras.')
      return
    }
    if (tiendas.length <= 1) {
      alert('⚠️ Regla fundamental: No se puede eliminar la única tienda registrada. El sistema requiere al menos una tienda activa para operar y gestionar inventario, ventas y compras.')
      return
    }
    if (!window.confirm(`¿Está seguro de eliminar la tienda ${tienda.nombre}?`)) {
      return
    }

    try {
      await deleteAlmacen(tienda.id)
      await loadData()
      alert('✅ Tienda eliminada exitosamente')
    } catch (error) {
      console.error('Error al eliminar tienda:', error)
      alert('Error al eliminar la tienda: ' + error.message)
    }
  }

  const getStockTotalTienda = (tiendaId) => {
    const stock = stockPorAlmacen[tiendaId] || []
    return stock.reduce((sum, s) => sum + parseFloat(s.cantidad || 0), 0)
  }

  const verStockTienda = (tienda) => {
    setTiendaSeleccionadaStock(tienda)
  }

  const filteredTiendas = tiendas.filter(t =>
    t.nombre?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    t.direccion?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600 mx-auto mb-4"></div>
          <p style={{ color: 'var(--color-text-secondary)' }}>Cargando tiendas...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold" style={{ color: 'var(--color-text)' }}>
          Gestión de Tiendas
        </h1>
        <p className="mt-2" style={{ color: 'var(--color-text-secondary)' }}>
          Registra y administra tus puntos de venta físicos.
        </p>
      </div>

      {/* Estadísticas */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="p-4 rounded-lg border" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Total Tiendas</p>
              <p className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>{tiendas.length}</p>
            </div>
            <Store className="text-purple-500" size={32} />
          </div>
        </div>
        <div className="p-4 rounded-lg border" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>Stock Global en Tiendas</p>
              <p className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
                {Math.round(tiendas.reduce((sum, t) => sum + getStockTotalTienda(t.id), 0))}
              </p>
            </div>
            <Package className="text-blue-500" size={32} />
          </div>
        </div>
      </div>

      {/* Acciones */}
      <div className="mb-6 flex flex-col md:flex-row gap-4 justify-between">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
          <input
            type="text"
            placeholder="Buscar tiendas..."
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
        <div className="flex gap-2">
          <button 
            onClick={handleCrearTienda}
            className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors flex items-center gap-2 shadow-lg"
          >
            <Plus size={20} />
            Registrar Nueva Tienda
          </button>
        </div>
      </div>

      {/* Tabla de Tiendas */}
      <div className="border rounded-lg overflow-hidden mb-6" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)' }}>
        <table className="w-full">
          <thead className="bg-gray-50" style={{ backgroundColor: 'var(--color-surface-secondary)' }}>
            <tr>
              <th className="px-4 py-3 text-left text-sm font-semibold" style={{ color: 'var(--color-text)' }}>Tienda</th>
              <th className="px-4 py-3 text-left text-sm font-semibold" style={{ color: 'var(--color-text)' }}>Dirección</th>
              <th className="px-4 py-3 text-left text-sm font-semibold" style={{ color: 'var(--color-text)' }}>Responsable</th>
              <th className="px-4 py-3 text-right text-sm font-semibold" style={{ color: 'var(--color-text)' }}>Stock Actual</th>
              <th className="px-4 py-3 text-left text-sm font-semibold" style={{ color: 'var(--color-text)' }}>Estado</th>
              <th className="px-4 py-3 text-left text-sm font-semibold" style={{ color: 'var(--color-text)' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filteredTiendas.length === 0 ? (
              <tr>
                <td colSpan="6" className="px-4 py-12 text-center" style={{ color: 'var(--color-text-secondary)' }}>
                  <Store size={48} className="mx-auto mb-4 opacity-30" />
                  <p className="text-lg font-medium mb-2">No hay tiendas registradas</p>
                  <p className="text-sm">Comienza registrando tu primera tienda</p>
                </td>
              </tr>
            ) : (
              filteredTiendas.map((tienda) => (
                <tr key={tienda.id} className="border-t hover:bg-gray-50" style={{ borderColor: 'var(--color-border)' }}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center text-purple-600">
                        <Store size={16} />
                      </div>
                      <p className="font-semibold" style={{ color: 'var(--color-text)' }}>{tienda.nombre}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3" style={{ color: 'var(--color-text)' }}>{tienda.direccion || '-'}</td>
                  <td className="px-4 py-3" style={{ color: 'var(--color-text)' }}>{tienda.responsable || '-'}</td>
                  <td className="px-4 py-3 text-right font-semibold" style={{ color: 'var(--color-text)' }}>
                    {Math.round(getStockTotalTienda(tienda.id))}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-1 text-xs rounded-full ${
                      tienda.estado === 'Activo' 
                        ? 'bg-green-100 text-green-800' 
                        : 'bg-gray-100 text-gray-800'
                    }`}>
                      {tienda.estado || 'Activo'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button 
                        onClick={() => verStockTienda(tienda)}
                        className="p-1 hover:bg-gray-100 rounded text-blue-600" 
                        title="Ver Stock"
                      >
                        <Package size={16} />
                      </button>
                      <button 
                        onClick={() => handleEditarTienda(tienda)} 
                        className="p-1 hover:bg-gray-100 rounded" 
                        title="Editar"
                      >
                        <Edit size={16} />
                      </button>
                      {tienda.id === firstStoreId || tienda.id === 'PRINCIPAL' || tienda.id.startsWith('virtual_') || tiendas.length <= 1 ? (
                        <button 
                          className="p-1 cursor-not-allowed opacity-40 text-gray-400" 
                          title="La primera/única tienda registrada no puede ser eliminada"
                          disabled
                        >
                          <Trash size={16} />
                        </button>
                      ) : (
                        <button 
                          onClick={() => handleEliminarTienda(tienda)} 
                          className="p-1 hover:bg-gray-100 rounded text-red-600" 
                          title="Eliminar"
                        >
                          <Trash size={16} />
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

      {/* Modal Tienda */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div 
            className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto" 
            style={{ backgroundColor: 'var(--color-surface)' }}
          >
            <div className="p-6 border-b flex justify-between items-center" style={{ borderColor: 'var(--color-border)' }}>
              <h2 className="text-2xl font-bold" style={{ color: 'var(--color-text)' }}>
                {modoModal === 'crear' ? 'Registrar Nueva Tienda' : 'Editar Tienda'}
              </h2>
              <button 
                onClick={() => setShowModal(false)} 
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={24} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>Nombre de la Tienda *</label>
                <input
                  type="text"
                  value={formData.nombre}
                  onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg"
                  style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}
                  placeholder="Ej: Tienda Miraflores"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>Dirección</label>
                <input
                  type="text"
                  value={formData.direccion}
                  onChange={(e) => setFormData({ ...formData, direccion: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg"
                  style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}
                  placeholder="Dirección física de la tienda"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>Responsable / Administrador *</label>
                  <input
                    type="text"
                    value={formData.responsable}
                    onChange={(e) => {
                      const val = e.target.value
                      setFormData({ ...formData, responsable: val })
                      if (modoModal === 'crear') {
                        setAdminDisplayName(val)
                      }
                    }}
                    className="w-full px-3 py-2 border rounded-lg"
                    style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}
                    placeholder="Nombre del encargado"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>Teléfono</label>
                  <input
                    type="text"
                    value={formData.telefono}
                    onChange={(e) => setFormData({ ...formData, telefono: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg"
                    style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}
                    placeholder="Teléfono de la tienda"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>Estado</label>
                <select
                  value={formData.estado}
                  onChange={(e) => setFormData({ ...formData, estado: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg"
                  style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}
                >
                  <option value="Activo">Activo (Abierta)</option>
                  <option value="Inactivo">Inactivo (Cerrada)</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>Notas</label>
                <textarea
                  value={formData.notas}
                  onChange={(e) => setFormData({ ...formData, notas: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg"
                  style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}
                  rows="3"
                  placeholder="Horarios, referencias, etc."
                />
              </div>

              {/* Campos para la creación de la cuenta de administrador de la tienda */}
              {modoModal === 'crear' && (
                <div className="border-t pt-4 mt-4" style={{ borderColor: 'var(--color-border)' }}>
                  <h3 className="text-md font-semibold mb-2 flex items-center gap-2" style={{ color: 'var(--color-text)' }}>
                    <Shield size={18} className="text-purple-600" />
                    Cuenta del Administrador de la Tienda
                  </h3>
                  <p className="text-xs mb-3" style={{ color: 'var(--color-text-secondary)' }}>
                    Crea la cuenta de usuario para el administrador de esta tienda. Podrá gestionar la tienda y crear sus propios trabajadores.
                  </p>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>Usuario / Email *</label>
                      <input
                        type="text"
                        value={adminEmail}
                        onChange={(e) => setAdminEmail(e.target.value)}
                        className="w-full px-3 py-2 border rounded-lg"
                        style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}
                        placeholder="Ej: dikson o admin@tienda.pe"
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>Contraseña *</label>
                        <input
                          type="password"
                          value={adminPassword}
                          onChange={(e) => setAdminPassword(e.target.value)}
                          className="w-full px-3 py-2 border rounded-lg"
                          style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}
                          placeholder="Mínimo 6 caracteres"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1" style={{ color: 'var(--color-text)' }}>Nombre del Admin (Opcional)</label>
                        <input
                          type="text"
                          value={adminDisplayName}
                          onChange={(e) => setAdminDisplayName(e.target.value)}
                          className="w-full px-3 py-2 border rounded-lg"
                          style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}
                          placeholder="Ej: Juan Pérez"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="p-6 border-t flex justify-end gap-3" style={{ borderColor: 'var(--color-border)' }}>
              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-2 border rounded-lg hover:bg-gray-100 transition-colors"
                style={{ borderColor: 'var(--color-border)', color: 'var(--color-text)' }}
              >
                Cancelar
              </button>
              <button
                onClick={handleGuardarTienda}
                disabled={isSubmitting}
                className={`px-4 py-2 text-white rounded-lg transition-colors shadow-md ${isSubmitting ? 'bg-purple-400 cursor-not-allowed' : 'bg-purple-600 hover:bg-purple-700'}`}
              >
                {isSubmitting ? 'Guardando...' : (modoModal === 'crear' ? 'Registrar Tienda' : 'Guardar Cambios')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Tiendas
