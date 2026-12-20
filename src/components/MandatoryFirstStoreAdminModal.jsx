import React, { useState, useEffect } from 'react'
import { Shield, Sparkles, Loader2, User, Key, Store, Mail, ChevronDown } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useAppLocation } from '../contexts/LocationContext'
import { useTheme } from '../contexts/ThemeContext'
import { createUserWithCompany, getUsersByCompany } from '../utils/adminUtils'

export default function MandatoryFirstStoreAdminModal() {
  const { user, companyId } = useAuth()
  const { locations } = useAppLocation()
  const { theme } = useTheme()
  
  const isOwner = user?.role === 'owner' || user?.role === 'superadmin' || (user?.role === 'admin' && !user?.tiendaId)
  
  const [hasFirstStoreAdmin, setHasFirstStoreAdmin] = useState(true)
  const [checking, setChecking] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  
  const [formData, setFormData] = useState({
    displayName: '',
    email: '',
    password: '',
    tiendaId: ''
  })

  useEffect(() => {
    if (!isOwner || !companyId) {
      setChecking(false)
      return
    }

    const checkUsers = async () => {
      try {
        setChecking(true)
        const usersList = await getUsersByCompany(companyId)
        // Check if there is any other user besides the currently logged in owner
        const otherUsers = usersList.filter(u => u.email?.toLowerCase() !== user?.email?.toLowerCase())
        
        // If there are no other users, force the store admin creation
        if (otherUsers.length === 0) {
          setHasFirstStoreAdmin(false)
          // Pre-select the first store location if available
          const firstStore = locations.find(loc => loc.id !== 'all')
          if (firstStore) {
            setFormData(prev => ({ ...prev, tiendaId: firstStore.id }))
          }
        } else {
          setHasFirstStoreAdmin(true)
        }
      } catch (err) {
        console.error('Error al verificar primer administrador:', err)
      } finally {
        setChecking(false)
      }
    }

    checkUsers()
  }, [companyId, user?.email, isOwner, locations])

  // Automatically update selected store when locations list changes
  useEffect(() => {
    if (!formData.tiendaId && locations.length > 0) {
      const firstStore = locations.find(loc => loc.id !== 'all')
      if (firstStore) {
        setFormData(prev => ({ ...prev, tiendaId: firstStore.id }))
      }
    }
  }, [locations, formData.tiendaId])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!formData.displayName || !formData.email || !formData.password || !formData.tiendaId) {
      setError('Por favor, completa todos los campos obligatorios.')
      return
    }
    if (formData.password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.')
      return
    }

    setError(null)
    setLoading(true)

    try {
      // Formatear el usuario/email según la regla establecida
      const formattedEmail = formData.email.includes('@') && formData.email.includes('.')
        ? formData.email.toLowerCase().trim()
        : `${formData.email.replace(/@/g, '_').toLowerCase().trim()}@virtual-erp.pe`

      await createUserWithCompany({
        email: formattedEmail,
        password: formData.password,
        displayName: formData.displayName,
        companyId: companyId,
        role: 'admin', // Es el Administrador de la Tienda 1
        isAdmin: true,
        activo: true,
        tiendaId: formData.tiendaId
      })

      // Éxito: ocultar modal permanentemente
      setHasFirstStoreAdmin(true)
      alert(`✅ ¡Configuración Exitosa!\n\nSe ha creado el Administrador de la primera tienda:\nUsuario: ${formattedEmail}`)
    } catch (err) {
      console.error('Error al crear administrador obligatorio:', err)
      setError(err.message || 'Error al crear el administrador de la tienda.')
    } finally {
      setLoading(false)
    }
  }

  if (checking || hasFirstStoreAdmin || !isOwner) {
    return null
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-zinc-950/40 dark:bg-black/60 backdrop-blur-md overflow-y-auto animate-in fade-in duration-300">
      <div 
        className="relative w-full max-w-lg rounded-3xl p-8 border shadow-[0_20px_50px_rgba(0,0,0,0.12)] overflow-hidden animate-in fade-in zoom-in duration-300"
        style={{
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          fontFamily: theme.font || 'Inter, sans-serif'
        }}
      >
        {/* Dynamic Glow Accents using theme primary */}
        <div 
          className="absolute -top-10 -right-10 w-44 h-44 rounded-full blur-3xl pointer-events-none opacity-20"
          style={{ backgroundColor: theme.colors.primary[500] }}
        ></div>
        <div 
          className="absolute -bottom-10 -left-10 w-44 h-44 rounded-full blur-3xl pointer-events-none opacity-20"
          style={{ backgroundColor: theme.colors.primary[600] }}
        ></div>
        
        {/* Header */}
        <div className="text-center mb-8 relative z-10">
          <div 
            className="mx-auto w-16 h-16 border rounded-2xl flex items-center justify-center mb-4 shadow-sm animate-pulse"
            style={{
              backgroundColor: `${theme.colors.primary[500]}10`,
              borderColor: `${theme.colors.primary[500]}25`,
              color: theme.colors.primary[600]
            }}
          >
            <Shield className="w-8 h-8" />
          </div>
          
          <h2 className="text-2xl font-extrabold tracking-tight mb-2 animate-in fade-in slide-in-from-top duration-300" style={{ color: theme.colors.text }}>
            Configuración de Tienda Obligatoria
          </h2>
          <p className="text-[13.5px] leading-relaxed px-1" style={{ color: theme.colors.textSecondary }}>
            Como Propietario (Owner), es obligatorio crear la cuenta del <strong style={{ color: theme.colors.primary[600] }}>Administrador de la Primera Tienda (Tienda 1)</strong> antes de poder operar tu ERP.
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-sm text-red-600 dark:text-red-400 font-medium">
            ⚠️ {error}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-5 relative z-10">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: theme.colors.text }}>
              Nombre del Administrador
            </label>
            <div className="relative">
              <User 
                className="absolute left-4 top-1/2 transform -translate-y-1/2 w-4.5 h-4.5"
                style={{ color: theme.colors.textSecondary }}
              />
              <input
                type="text"
                required
                placeholder="Ej. Juan Pérez Admin"
                className="w-full pl-12 pr-4 py-3 border rounded-2xl transition-all outline-none"
                style={{
                  backgroundColor: theme.colors.card || theme.colors.background,
                  borderColor: theme.colors.border,
                  color: theme.colors.text,
                  boxShadow: 'none'
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = theme.colors.primary[500]
                  e.target.style.boxShadow = `0 0 0 3px ${theme.colors.primary[500]}15`
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = theme.colors.border
                  e.target.style.boxShadow = 'none'
                }}
                value={formData.displayName}
                onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: theme.colors.text }}>
              Usuario o Correo de Acceso
            </label>
            <div className="relative">
              <Mail 
                className="absolute left-4 top-1/2 transform -translate-y-1/2 w-4.5 h-4.5"
                style={{ color: theme.colors.textSecondary }}
              />
              <input
                type="text"
                required
                placeholder="Ej: admin_tienda1"
                className="w-full pl-12 pr-4 py-3 border rounded-2xl transition-all outline-none"
                style={{
                  backgroundColor: theme.colors.card || theme.colors.background,
                  borderColor: theme.colors.border,
                  color: theme.colors.text,
                  boxShadow: 'none'
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = theme.colors.primary[500]
                  e.target.style.boxShadow = `0 0 0 3px ${theme.colors.primary[500]}15`
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = theme.colors.border
                  e.target.style.boxShadow = 'none'
                }}
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              />
            </div>
            <p className="text-[10px] mt-1.5 leading-normal" style={{ color: theme.colors.textSecondary }}>
              Si no ingresas un dominio con punto (p. ej. .com), se guardará automáticamente como <strong style={{ color: theme.colors.text }}>usuario@virtual-erp.pe</strong> sin usar el .com
            </p>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: theme.colors.text }}>
              Contraseña de Acceso
            </label>
            <div className="relative">
              <Key 
                className="absolute left-4 top-1/2 transform -translate-y-1/2 w-4.5 h-4.5"
                style={{ color: theme.colors.textSecondary }}
              />
              <input
                type="password"
                required
                placeholder="Mínimo 6 caracteres"
                className="w-full pl-12 pr-4 py-3 border rounded-2xl transition-all outline-none"
                style={{
                  backgroundColor: theme.colors.card || theme.colors.background,
                  borderColor: theme.colors.border,
                  color: theme.colors.text,
                  boxShadow: 'none'
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = theme.colors.primary[500]
                  e.target.style.boxShadow = `0 0 0 3px ${theme.colors.primary[500]}15`
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = theme.colors.border
                  e.target.style.boxShadow = 'none'
                }}
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: theme.colors.text }}>
              Tienda / Sucursal Asignada
            </label>
            <div className="relative">
              <Store 
                className="absolute left-4 top-1/2 transform -translate-y-1/2 w-4.5 h-4.5 pointer-events-none"
                style={{ color: theme.colors.textSecondary }}
              />
              <select
                required
                className="w-full pl-12 pr-10 py-3 border rounded-2xl transition-all outline-none appearance-none cursor-pointer"
                style={{
                  backgroundColor: theme.colors.card || theme.colors.background,
                  borderColor: theme.colors.border,
                  color: theme.colors.text,
                  boxShadow: 'none'
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = theme.colors.primary[500]
                  e.target.style.boxShadow = `0 0 0 3px ${theme.colors.primary[500]}15`
                }}
                onBlur={(e) => {
                  e.target.style.borderColor = theme.colors.border
                  e.target.style.boxShadow = 'none'
                }}
                value={formData.tiendaId}
                onChange={(e) => setFormData({ ...formData, tiendaId: e.target.value })}
              >
                <option value="" style={{ backgroundColor: theme.colors.surface, color: theme.colors.text }}>Seleccionar tienda...</option>
                {locations.filter(loc => loc.id !== 'all').map(loc => (
                  <option 
                    key={loc.id} 
                    value={loc.id}
                    style={{ backgroundColor: theme.colors.surface, color: theme.colors.text }}
                  >
                    🏢 {loc.name}
                  </option>
                ))}
              </select>
              <ChevronDown 
                className="absolute right-4 top-1/2 transform -translate-y-1/2 w-4 h-4 pointer-events-none opacity-60"
                style={{ color: theme.colors.text }}
              />
            </div>
            <p className="text-[10px] mt-1.5 leading-normal" style={{ color: theme.colors.textSecondary }}>
              El administrador creado estará exclusivamente a cargo de la tienda seleccionada.
            </p>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 text-white font-bold py-3.5 px-4 rounded-2xl transition-all disabled:opacity-50 disabled:cursor-not-allowed mt-6 shadow-md hover:shadow-lg hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
            style={{
              background: `linear-gradient(135deg, ${theme.colors.primary[500]}, ${theme.colors.primary[700]})`,
              boxShadow: `0 8px 20px -4px ${theme.colors.primary[500]}40`
            }}
          >
            {loading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <>
                <Sparkles className="w-5 h-5 opacity-90" />
                <span>Inicializar Administrador de Tienda</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  )
}
