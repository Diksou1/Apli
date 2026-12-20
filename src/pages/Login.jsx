import React, { useState } from 'react'
import { loginRequest } from '../services/api'
import { useAuth } from '../contexts/AuthContext'
import { useNavigate, Link } from 'react-router-dom'
import { Loader2, AlertCircle } from 'lucide-react'
import fondoLogin from '../assets/fondo_login.png'
import iconoLogin from '../assets/apli_logo.png'
import {
  normalizeVirtualEmail,
  syncFirebaseAuth,
  loginViaFirebaseFallback,
} from '../utils/authUtils'

export default function Login() {
  const [form, setForm] = useState({
    email: '',
    password: '',
  })

  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

  const { login } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)
    setLoading(true)

    const normalizedEmail = normalizeVirtualEmail(form.email)

    try {
      const data = await loginRequest({ ...form, email: normalizedEmail })

      if (data.token) {
        const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
        if (!isLocal) {
          const firebaseOk = await syncFirebaseAuth(normalizedEmail, form.password)
          if (!firebaseOk) {
            console.warn(
              'Sesión CRM OK pero Firebase Auth falló — stock/ventas pueden no cargar hasta crear usuario en Authentication.'
            )
          }
        }
        login(data)
        try { sessionStorage.removeItem('apli_pending_onboarding') } catch { /* ignore */ }
        navigate('/')
      }
    } catch (err) {
      const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      if (isLocal) {
        setError(err?.message || 'No se pudo conectar al servidor local. Ejecuta npm run preview.')
        return
      }

      // Solo usar Firebase si el backend no respondió (red/CORS). Un 401 no debe disparar Firebase.
      if (err?.status === 401 || (err?.message || '').toLowerCase().includes('credenciales')) {
        const msg = String(err?.message || '').toLowerCase()
        if (msg.includes('eliminada') || msg.includes('ya no tiene acceso')) {
          setError('Esta cuenta fue eliminada y ya no tiene acceso.')
          return
        }
        setError('Credenciales inválidas. Verifica tu contraseña.')
        return
      }

      try {
        const data = await loginViaFirebaseFallback(normalizedEmail, form.password)
        login(data)
        try { sessionStorage.removeItem('apli_pending_onboarding') } catch { /* ignore */ }
        navigate('/')
      } catch (fbErr) {
        const code = fbErr?.code
        if (code === 'auth/too-many-requests') {
          setError('Demasiados intentos. Espera unos minutos e intenta de nuevo.')
        } else if (code === 'auth/wrong-password' || code === 'auth/user-not-found' || code === 'auth/invalid-credential') {
          setError('Credenciales inválidas. Verifica tu contraseña.')
        } else {
          setError(fbErr.message || err.message)
        }
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-950 font-sans px-4 relative">
      <style>
        {`
          @keyframes rotateShadow {
            0%   { box-shadow: 0px 40px 60px -12px rgb(13 54 166 / 96%); }
            25%  { box-shadow: 40px 0px 60px -12px rgb(13 54 166 / 96%); }
            50%  { box-shadow: 0px -40px 60px -12px rgb(13 54 166 / 96%); }
            75%  { box-shadow: -40px 0px 60px -12px rgb(13 54 166 / 96%); }
            100% { box-shadow: 0px 40px 60px -12px rgb(13 54 166 / 96%); }
          }
          .animated-glowing-shadow {
            animation: rotateShadow 2s linear infinite;
          }
        `}
      </style>
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: `url(${fondoLogin})` }}
      >
        <div className="absolute inset-0 bg-zinc-950/70 backdrop-blur-sm"></div>
      </div>

      <div
        className="relative z-10 w-full max-w-[440px] rounded-[2rem] overflow-hidden backdrop-blur-2xl p-8 md:p-10 border border-white/10 animated-glowing-shadow"
        style={{ backgroundColor: 'rgb(52 7 252 / 65%)' }}
      >

        <div className="flex flex-col items-center mb-8">
          <div className="w-24 h-24 mb-1">
            <img src={iconoLogin} alt="Apli Logo" className="w-full h-full object-contain drop-shadow-2xl transition-all duration-200" />
          </div>
          <h1
            className="text-5xl font-bold text-white mb-6 tracking-wide drop-shadow-lg"
            style={{ fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}
          >
            Apli
          </h1>
          <h2 className="text-lg font-semibold text-white/90 mb-1">Bienvenido de vuelta</h2>
          <p className="text-white/60 text-center text-sm">Inicia sesión para entrar a tu espacio.</p>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-500 mt-0.5 shrink-0" />
            <p className="text-sm text-red-400 font-medium">{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-zinc-300 mb-1.5">Usuario / Email</label>
            <input
              type="text"
              required
              placeholder="Ingresa tu usuario o email"
              className="w-full px-4 py-3 bg-zinc-950/50 border border-zinc-700/50 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-zinc-300 mb-1.5">Contraseña</label>
            <input
              type="password"
              required
              placeholder="••••••••"
              className="w-full px-4 py-3 bg-zinc-950/50 border border-zinc-700/50 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>

          <button
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold py-3.5 px-4 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-4"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Ingresar'}
          </button>
        </form>

        <p className="mt-8 text-center text-sm text-zinc-400">
          ¿Aún no tienes cuenta? <Link to="/register" className="text-indigo-400 hover:text-indigo-300 font-medium">Registra tu empresa</Link>
        </p>
      </div>
    </div>
  )
}
