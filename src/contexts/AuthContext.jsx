import { createContext, useContext, useEffect, useState } from 'react'
import { getCurrentCompanyId } from '../utils/firebasePaths'

const AuthContext = createContext(null)

// Borra solo las claves de sesión, NO usar clear() para mantener moneda/tema
const clearSession = () => {
  for (const key of ['token', 'user', 'company', 'user_avatar', 'current_location', 'cubic_companyId']) {
    localStorage.removeItem(key)
  }
  try {
    for (const key of Object.keys(localStorage)) {
      if (/^(apli_|cubic_|firebase)/i.test(key)) localStorage.removeItem(key)
    }
    sessionStorage.removeItem('apli_pending_onboarding')
    sessionStorage.removeItem('apli_quest_extra')
    sessionStorage.removeItem('apli_oficio_hydrated')
    sessionStorage.removeItem('apli_oficio_company')
  } catch { /* ignore */ }
}

const pickBusinessType = (c) => {
  if (!c) return null
  const raw =
    c.businessType ||
    c.categoria ||
    c.tipo_negocio ||
    c.ai_business_context?.businessType ||
    c.ai_quest?.resolved?.categoryId ||
    null
  const v = String(raw || '').trim().toLowerCase()
  if (!v || v === 'total' || v === 'completo' || v.includes('modo total')) return null
  return String(raw).trim()
}

const companyKey = (c) => String(c?.id || c?.companyId || c?.firestore_company_id || c?.erp_company_id || '').trim()

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth debe usarse dentro de AuthProvider')
  }
  return context
}

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(null)
  const [user, setUser] = useState(null)
  const [company, setCompany] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Validar en el montaje si tiene JWT
    const withTimeout = (promise, ms, label) => {
      let timer
      return Promise.race([
        promise,
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(`timeout ${label} (${ms}ms)`)), ms)
        })
      ]).finally(() => clearTimeout(timer))
    }

    const loadAuth = async () => {
      try {
        const storedToken = localStorage.getItem('token')
        const storedUser = localStorage.getItem('user')
        const storedCompany = localStorage.getItem('company')

        if (!storedToken || storedToken === 'undefined') {
          setLoading(false)
          return
        }

        // Función auxiliar para parsear JSON de forma segura
        const safeParse = (val) => {
          if (!val || val === 'undefined') return null
          try {
            return JSON.parse(val)
          } catch (e) {
            return null
          }
        }

        const parsedUser = safeParse(storedUser)
        const parsedCompany = safeParse(storedCompany)

        // Sesión local YA: evita spinner eterno / flash blanco mientras Firestore cuelga
        setToken(storedToken)
        if (parsedUser) setUser(parsedUser)
        if (parsedCompany) setCompany(parsedCompany)
        setLoading(false)

        // La sesión vive en localStorage y el JWT dura 30 días, así que hay que
        // comprobar contra el servidor que la cuenta siga existiendo. Si no,
        // una cuenta borrada seguiría entrando al sistema al recargar.
        let backendStatus = 0
        try {
          const { API_URL } = await import('../services/api')
          const res = await withTimeout(
            fetch(`${API_URL}/saas/me`, {
              headers: { Authorization: `Bearer ${storedToken}` }
            }),
            8000,
            'saas/me'
          )
          backendStatus = res.status
          if (res.ok) {
            const { user: freshUser, company: freshCompany } = await res.json()
            if (freshUser) {
              setUser(freshUser)
              localStorage.setItem('user', JSON.stringify(freshUser))
            }
            if (freshCompany) {
              const prev = parsedCompany || {}
              const sameCompany = !!companyKey(prev) && companyKey(prev) === companyKey(freshCompany)
              // /saas/me suele venir de Postgres sin oficio: no heredar el tipo de OTRA empresa (móvil).
              const resolvedType = pickBusinessType(freshCompany) || (sameCompany ? pickBusinessType(prev) : null)
              const merged = {
                ...(sameCompany ? prev : {}),
                ...freshCompany,
                businessType: resolvedType || freshCompany.businessType || null,
                categoria: resolvedType || freshCompany.categoria || null,
                ai_quest: freshCompany.ai_quest || (sameCompany ? prev.ai_quest : null) || null,
                ai_business_context: freshCompany.ai_business_context || (sameCompany ? prev.ai_business_context : null) || null,
                ai_company_brief: freshCompany.ai_company_brief || (sameCompany ? prev.ai_company_brief : null) || null,
                horario_atencion: freshCompany.horario_atencion || (sameCompany ? prev.horario_atencion : null) || null,
                horarios: freshCompany.horarios || (sameCompany ? prev.horarios : null) || null
              }
              setCompany(merged)
              localStorage.setItem('company', JSON.stringify(merged))
            }
          }
        } catch (err) {
          // Sin red / timeout: no cerramos sesión ni bloqueamos la UI.
          console.warn('No se pudo revalidar la sesión contra el backend:', err)
        }

        if (parsedCompany) {
          // Obtener la información más fresca de la empresa y usuario desde Firestore
          try {
            const { getCompany } = await import('../utils/firebaseUtils')
            const { db } = await import('../config/firebase.js')
            const { doc, getDoc } = await import('firebase/firestore')

            const companyIdToUse = parsedCompany.id || parsedCompany.companyId
            
            if (companyIdToUse) {
              const dbCompany = await withTimeout(getCompany(companyIdToUse), 8000, 'getCompany')
              if (dbCompany) {
                const base = parsedCompany || {}
                const resolvedType = pickBusinessType(dbCompany) || pickBusinessType(base)
                const freshCompany = {
                  ...base,
                  ...dbCompany,
                  businessType: resolvedType || dbCompany.businessType || base.businessType || null,
                  categoria: resolvedType || dbCompany.categoria || base.categoria || null
                }
                setCompany(freshCompany)
                localStorage.setItem('company', JSON.stringify(freshCompany))
              }

              if (parsedUser && parsedUser.id) {
                const userRef = doc(db, 'companies', companyIdToUse, 'users', parsedUser.id)
                const userSnap = await withTimeout(getDoc(userRef), 8000, 'getDoc user')
                if (userSnap.exists()) {
                  const dbUser = userSnap.data()
                  const freshUser = { 
                    ...parsedUser, 
                    role: dbUser.roleId || dbUser.role || parsedUser.role,
                    tiendaId: dbUser.tiendaId || parsedUser.tiendaId,
                    name: dbUser.displayName || dbUser.name || parsedUser.name,
                    photo_url: dbUser.photo_url || parsedUser.photo_url
                  }
                  setUser(freshUser)
                  localStorage.setItem('user', JSON.stringify(freshUser))
                }
              }
            }
          } catch (err) {
            console.error('Error fetching fresh company/user data on mount:', err)
          }
        }

        // La cuenta no está ni en Postgres ni en Firestore: fue eliminada.
        // 401/403/404 son respuestas explícitas; un 500 o un fallo de red no
        // cuentan para no expulsar a nadie por una caída del servidor.
        const cuentaRechazada = [401, 403, 404].includes(backendStatus)
        if (cuentaRechazada) {
          console.warn(`[APLI] La cuenta ya no existe (HTTP ${backendStatus}). Cerrando sesión.`)
          clearSession()
          setToken(null)
          setUser(null)
          setCompany(null)
          if (!window.location.pathname.startsWith('/login')) {
            window.location.replace('/login')
          }
          return
        }

      } catch (error) {
        console.error('Error loading auth state:', error)
      } finally {
        setLoading(false)
      }
    }

    loadAuth()
  }, [])

  const login = (data) => {
    if (data.token) {
      localStorage.setItem('token', data.token)
      if (data.user) localStorage.setItem('user', JSON.stringify(data.user))
      if (data.company) localStorage.setItem('company', JSON.stringify(data.company))

      setToken(data.token)
      setUser(data.user || null)
      setCompany(data.company || null)
    }
  }

  const updateCompany = (newCompanyData) => {
    setCompany(prev => {
      const updated = { ...prev, ...newCompanyData }
      localStorage.setItem('company', JSON.stringify(updated))
      return updated
    })
  }

  const updateAuthUser = (newUserData) => {
    setUser(prev => {
      const updated = { ...prev, ...newUserData }
      localStorage.setItem('user', JSON.stringify(updated))
      if (newUserData.photo_url) {
        localStorage.setItem('user_avatar', newUserData.photo_url)
      }
      return updated
    })
  }

  const logout = () => {
    clearSession()
    setToken(null)
    setUser(null)
    setCompany(null)
    try {
      indexedDB.deleteDatabase('firebaseLocalStorageDb')
    } catch { /* ignore */ }
    import('../config/firebase')
      .then(({ auth }) => import('firebase/auth').then(({ signOut }) => signOut(auth).catch(() => {})))
      .catch(() => {})
  }

  // Wrappers de compatibilidad para código antiguo de Cubic
  const isAuthenticated = !!token && token !== 'undefined'
  const resolvedCompanyId = getCurrentCompanyId()
  const companyId =
    resolvedCompanyId && resolvedCompanyId !== '__sin_empresa__'
      ? resolvedCompanyId
      : company?.firestore_company_id ||
        company?.erp_company_id ||
        company?.iconos_company_id ||
        company?.id ||
        company?.companyId
  const isAdmin = () => user?.role === 'owner' || user?.role === 'admin'

  const value = {
    token,
    user,
    company,
    companyId,
    isAuthenticated,
    isAdmin,
    loading,
    login,
    logout,
    updateCompany,
    updateAuthUser
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}
