import React, { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Loader2, Sparkles, AlertCircle } from 'lucide-react'
import iconoLogin from '../assets/apli_logo.png'
import { savePendingOnboarding } from '../utils/pendingOnboarding'

export default function Register() {
  const [form, setForm] = useState({
    companyName: '',
    storeName: '',
    ownerName: '',
    ownerEmail: '',
    ownerPassword: '',
    ruc: '',
    taxRegime: '',
  })

  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const handleRucChange = (e) => {
    const value = e.target.value.replace(/\D/g, '').substring(0, 11)
    setForm((prev) => ({
      ...prev,
      ruc: value,
      taxRegime:
        value.length >= 2 && prev.ruc.substring(0, 2) !== value.substring(0, 2)
          ? ''
          : prev.taxRegime
    }))
  }

  const rucType = form.ruc.length >= 2 ? parseInt(form.ruc.substring(0, 2)) : null
  const showRegimes = form.ruc.length >= 2 && (rucType === 10 || rucType === 20)

  const availableRegimes = [
    { id: 'NRUS', name: 'Nuevo RUS', types: [10] },
    { id: 'RER', name: 'Régimen Especial (RER)', types: [10, 20] },
    { id: 'RMT', name: 'Régimen MYPE Tributario', types: [10, 20] },
    { id: 'RG', name: 'Régimen General', types: [10, 20] }
  ].filter((r) => (rucType ? r.types.includes(rucType) : true))

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (form.ruc.length !== 11) {
      setError('El RUC debe tener 11 dígitos')
      return
    }
    if (showRegimes && !form.taxRegime) {
      setError('Por favor selecciona un régimen tributario')
      return
    }
    if (!form.ownerEmail || !form.ownerPassword) {
      setError('Email y contraseña son obligatorios')
      return
    }

    setError(null)
    setLoading(true)
    try {
      // Nuevo onboarding: no mezclar con sesión previa (token de otra cuenta)
      try {
        for (const key of ['token', 'user', 'company', 'user_avatar', 'current_location', 'cubic_companyId']) {
          localStorage.removeItem(key)
        }
        sessionStorage.removeItem('apli_quest_extra')
      } catch { /* ignore */ }
      savePendingOnboarding(form)
      navigate('/setup-business')
    } catch (err) {
      setError(err.message || 'No se pudo continuar')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-950 font-sans px-4">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-900/40 via-zinc-950 to-zinc-950" />

      <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 md:grid-cols-2 rounded-3xl overflow-hidden bg-zinc-900/60 backdrop-blur-xl border border-zinc-800 shadow-2xl">
        <div className="hidden md:flex flex-col justify-between p-12 bg-gradient-to-br from-indigo-600 to-violet-900 text-white">
          <div>
            <div className="flex items-center gap-4 mb-10">
              <div className="w-14 h-14">
                <img src={iconoLogin} alt="Apli Logo" className="w-full h-full object-contain drop-shadow-xl" />
              </div>
              <h1 className="text-4xl text-white tracking-wide drop-shadow-md font-bold">Apli</h1>
            </div>
            <h2 className="text-4xl font-extrabold leading-tight mb-6">
              Escala tus ventas.
              <br />
              Automatiza tu negocio.
            </h2>
            <p className="text-indigo-100/80 text-lg max-w-md">
              Únete a las empresas que optimizan sus flujos de trabajo, controlan su stock en tiempo real y venden más con IA.
            </p>
          </div>
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Sparkles className="w-5 h-5 text-indigo-300" />
              <span className="font-medium text-indigo-50">Tu empresa se crea solo al terminar el quest</span>
            </div>
          </div>
        </div>

        <div className="p-8 md:p-12 overflow-y-auto max-h-[90vh]">
          <div className="max-w-sm mx-auto">
            <h2 className="text-3xl font-bold text-white mb-2">Comienza ahora</h2>
            <p className="text-zinc-400 mb-8">Completa tus datos y luego el quest. Sin terminarlo, no se crea nada.</p>

            {error && (
              <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-500 mt-0.5" />
                <p className="text-sm text-red-400 font-medium">{error}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-zinc-300 mb-1.5">Nombre de la Empresa</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Mi Tienda Increíble"
                  className="w-full px-4 py-2.5 bg-zinc-950/50 border border-zinc-700/50 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                  value={form.companyName}
                  onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-300 mb-1.5">Nombre de la Primera Tienda / Sede</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Sede Central"
                  className="w-full px-4 py-2.5 bg-zinc-950/50 border border-zinc-700/50 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                  value={form.storeName}
                  onChange={(e) => setForm({ ...form, storeName: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-300 mb-1.5">RUC del Negocio</label>
                <input
                  type="text"
                  required
                  placeholder="20XXXXXXXXX o 10XXXXXXXXX"
                  className="w-full px-4 py-2.5 bg-zinc-950/50 border border-zinc-700/50 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                  value={form.ruc}
                  onChange={handleRucChange}
                />
              </div>

              {showRegimes && (
                <div className="animate-in fade-in slide-in-from-top-2 duration-300">
                  <label className="block text-sm font-medium text-zinc-300 mb-1.5">Régimen Tributario</label>
                  <select
                    required
                    className="w-full px-4 py-2.5 bg-zinc-950/50 border border-zinc-700/50 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all appearance-none cursor-pointer"
                    value={form.taxRegime}
                    onChange={(e) => setForm({ ...form, taxRegime: e.target.value })}
                  >
                    <option value="" className="bg-zinc-900">
                      Seleccionar régimen
                    </option>
                    {availableRegimes.map((regime) => (
                      <option key={regime.id} value={regime.id} className="bg-zinc-900">
                        {regime.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-zinc-300 mb-1.5">Tu Nombre</label>
                <input
                  type="text"
                  placeholder="Ej. Juan Pérez"
                  className="w-full px-4 py-2.5 bg-zinc-950/50 border border-zinc-700/50 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                  value={form.ownerName}
                  onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-300 mb-1.5">Email de Trabajo</label>
                <input
                  type="email"
                  required
                  placeholder="juan@empresa.com"
                  className="w-full px-4 py-2.5 bg-zinc-950/50 border border-zinc-700/50 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                  value={form.ownerEmail}
                  onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-300 mb-1.5">Contraseña</label>
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  className="w-full px-4 py-2.5 bg-zinc-950/50 border border-zinc-700/50 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                  value={form.ownerPassword}
                  onChange={(e) => setForm({ ...form, ownerPassword: e.target.value })}
                />
              </div>

              <button
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold py-3 px-4 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-4"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Continuar al quest'}
              </button>
              <p className="text-center text-xs text-zinc-500 pt-1">
                Aún no se crea tu empresa. Se crea solo si terminas las preguntas.
              </p>
            </form>

            <p className="mt-8 text-center text-sm text-zinc-400">
              ¿Ya tienes una cuenta?{' '}
              <Link to="/login" className="text-indigo-400 hover:text-indigo-300 font-medium">
                Inicia sesión aquí
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
