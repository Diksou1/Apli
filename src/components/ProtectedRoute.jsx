import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { readPendingOnboarding } from '../utils/pendingOnboarding'

const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-16 h-16 border-4 border-primary-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    )
  }

  if (!isAuthenticated) {
    // Solo quest de registro NUEVO (sin token). Nunca cuentas logueadas.
    const hasToken = typeof localStorage !== 'undefined' && localStorage.getItem('token')
    if (!hasToken && readPendingOnboarding() && location.pathname !== '/setup-business') {
      return <Navigate to="/setup-business" replace />
    }
    return <Navigate to="/login" replace />
  }

  // Usuario ya logueado: nunca Business / setup
  try { sessionStorage.removeItem('apli_pending_onboarding') } catch { /* ignore */ }
  if (location.pathname === '/setup-business') {
    return <Navigate to="/" replace />
  }

  return children
}

export default ProtectedRoute
