/**
 * Pantalla negra de 15 tarjetas (app antigua) — desactivada.
 * El quest real es el overlay blanco: public/assets/quest-negocio.js
 * Tras crear cuenta, el login entra directo al ERP.
 */
import { Navigate } from 'react-router-dom'
import { readPendingOnboarding } from '../utils/pendingOnboarding'
import { useAuth } from '../contexts/AuthContext'

export { getFirstStepId as ONBOARDING_QUEST_START } from '../utils/businessQuestFlow'

export default function BusinessSelection() {
  const { isAuthenticated, loading } = useAuth()
  const pending = readPendingOnboarding()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-zinc-500 text-sm">
        Cargando…
      </div>
    )
  }

  // Registro a medias: el quest blanco (quest-negocio.js) pinta encima de /setup-business
  if (pending) {
    return (
      <div className="min-h-screen bg-white" aria-hidden="true" data-apli-legacy-setup="off" />
    )
  }

  if (isAuthenticated) {
    return <Navigate to="/" replace />
  }

  return <Navigate to="/register" replace />
}
