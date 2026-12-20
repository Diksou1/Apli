import React, { useState, useEffect } from 'react'
import { User, Lock, Mail, Building, Store } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { updatePassword, EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth'
import { doc, getDoc, updateDoc, setDoc } from 'firebase/firestore'
import { db } from '../config/firebase'

export default function MiPerfil() {
  const { user, userData } = useAuth()
  
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState({ type: '', text: '' })
  const [userDbData, setUserDbData] = useState(null)
  
  useEffect(() => {
    const fetchUserData = async () => {
      if (user && userData?.companyId) {
        // Obtenemos los datos directos de Firestore para ver la clave actual si existe
        try {
          const userDoc = await getDoc(doc(db, 'companies', userData.companyId, 'users', user.uid))
          if (userDoc.exists()) {
            setUserDbData(userDoc.data())
          } else {
             // Intento de busqueda en raiz
             const rootUserDoc = await getDoc(doc(db, 'users', user.uid))
             if (rootUserDoc.exists()) {
                 setUserDbData(rootUserDoc.data())
             }
          }
        } catch (error) {
          console.error("Error fetching user data:", error)
        }
      }
    }
    fetchUserData()
  }, [user, userData])

  const handleUpdatePassword = async (e) => {
    e.preventDefault()
    
    if (newPassword !== confirmPassword) {
      setMessage({ type: 'error', text: 'Las contraseñas nuevas no coinciden.' })
      return
    }
    
    if (newPassword.length < 6) {
      setMessage({ type: 'error', text: 'La contraseña debe tener al menos 6 caracteres.' })
      return
    }

    setLoading(true)
    setMessage({ type: '', text: '' })

    try {
      // 1. Reautenticar al usuario
      const credential = EmailAuthProvider.credential(user.email, currentPassword)
      await reauthenticateWithCredential(user, credential)
      
      // 2. Actualizar contraseña en Firebase Auth
      await updatePassword(user, newPassword)
      
      // 3. Actualizar contraseña en Firestore para que el dueño la vea
      if (userData?.companyId) {
         try {
           const userRef = doc(db, 'companies', userData.companyId, 'users', user.uid)
           await setDoc(userRef, { password: newPassword }, { merge: true })
         } catch(e) {
             // Fallback
         }
      }
      
      // Actualizar también en la colección general de users si existe
      try {
        const rootUserRef = doc(db, 'users', user.uid)
        await setDoc(rootUserRef, { password: newPassword }, { merge: true })
      } catch(e) {
          // Ignorar si no existe
      }

      setMessage({ type: 'success', text: '¡Contraseña actualizada exitosamente!' })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      
      // Actualizar estado local
      setUserDbData(prev => ({ ...prev, password: newPassword }))
      
    } catch (error) {
      console.error('Error actualizando contraseña:', error)
      if (error.code === 'auth/invalid-credential') {
        setMessage({ type: 'error', text: 'La contraseña actual es incorrecta.' })
      } else if (error.code === 'auth/too-many-requests') {
        setMessage({ type: 'error', text: 'Demasiados intentos. Intenta más tarde.' })
      } else {
        setMessage({ type: 'error', text: 'Error al actualizar la contraseña: ' + error.message })
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div
        className="flex justify-between items-center"
      >
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white mb-2">Mi Perfil</h1>
          <p className="text-gray-400">Gestiona tu información personal y seguridad</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Tarjeta de Información */}
        <div
          className="md:col-span-1 glass-card p-6 rounded-xl border border-white/10 space-y-6"
        >
          <div className="flex flex-col items-center text-center pb-6 border-b border-white/10">
            <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-brand-primary to-brand-accent flex items-center justify-center text-3xl font-bold text-white shadow-lg mb-4">
              {userData?.displayName?.charAt(0)?.toUpperCase() || user?.email?.charAt(0)?.toUpperCase() || 'U'}
            </div>
            <h2 className="text-xl font-bold text-white">{userData?.displayName || 'Usuario'}</h2>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-brand-primary/20 text-brand-primary mt-2">
              {userData?.role || 'Empleado'}
            </span>
          </div>

          <div className="space-y-4">
            <div className="flex items-center text-sm">
              <Mail className="text-gray-400 mr-3 w-4 h-4" />
              <span className="text-gray-200 truncate">{user?.email}</span>
            </div>
            <div className="flex items-center text-sm">
              <Building className="text-gray-400 mr-3 w-4 h-4" />
              <span className="text-gray-200 truncate">{userData?.companyId || 'Sin Empresa'}</span>
            </div>
            <div className="flex items-center text-sm">
              <Store className="text-gray-400 mr-3 w-4 h-4" />
              <span className="text-gray-200 truncate">{userData?.tiendaId || 'Global'}</span>
            </div>
            {userDbData?.password && (
              <div className="flex items-center text-sm p-3 bg-white/5 rounded-lg border border-white/10 mt-4">
                <Lock className="text-brand-accent mr-3 w-4 h-4" />
                <div>
                  <p className="text-xs text-gray-400 mb-1">Contraseña registrada</p>
                  <p className="text-gray-200 font-mono tracking-wider">{userDbData.password}</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Tarjeta de Cambio de Contraseña */}
        <div
          className="md:col-span-2 glass-card p-6 rounded-xl border border-white/10"
        >
          <h3 className="text-lg font-bold text-white mb-6 flex items-center">
            <Lock className="mr-2 text-brand-primary w-5 h-5" />
            Cambiar Contraseña
          </h3>

          {message.text && (
            <div className={`p-4 rounded-lg mb-6 text-sm ${
              message.type === 'success' 
                ? 'bg-green-500/20 text-green-200 border border-green-500/30' 
                : 'bg-red-500/20 text-red-200 border border-red-500/30'
            }`}>
              {message.text}
            </div>
          )}

          <form onSubmit={handleUpdatePassword} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Contraseña Actual
              </label>
              <input
                type="password"
                required
                className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-brand-primary/50 transition-all"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Ingresa tu contraseña actual"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Nueva Contraseña
              </label>
              <input
                type="password"
                required
                minLength={6}
                className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-brand-primary/50 transition-all"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Ingresa la nueva contraseña"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Confirmar Nueva Contraseña
              </label>
              <input
                type="password"
                required
                minLength={6}
                className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-brand-primary/50 transition-all"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Vuelve a escribir la nueva contraseña"
              />
            </div>

            <div className="pt-4">
              <button
                type="submit"
                disabled={loading}
                className={`w-full py-3 px-4 rounded-lg font-medium text-white transition-all ${
                  loading 
                    ? 'bg-brand-primary/50 cursor-not-allowed' 
                    : 'bg-brand-primary hover:bg-brand-secondary hover:shadow-lg hover:shadow-brand-primary/30'
                }`}
              >
                {loading ? 'Actualizando...' : 'Actualizar Contraseña'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
