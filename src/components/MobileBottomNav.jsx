import { useNavigate, useLocation as useRouterLocation } from 'react-router-dom'
import { useTheme } from '../contexts/ThemeContext'
import { useAuth } from '../contexts/AuthContext'
import { useAppLocation } from '../contexts/LocationContext'
import { ShoppingCart, Package, FileText, Receipt, Building2 } from 'lucide-react'

const AVATAR_PX = 40

const AccountAvatar = ({ imageUrl, label, isGlobal }) => {
  const initial = String(label || '?').trim().charAt(0).toUpperCase() || '?'

  return (
    <div
      aria-hidden="true"
      style={{
        width: AVATAR_PX,
        height: AVATAR_PX,
        minWidth: AVATAR_PX,
        minHeight: AVATAR_PX,
        borderRadius: '50%',
        overflow: 'hidden',
        flexShrink: 0,
        boxSizing: 'border-box',
        border: '2px solid #9333ea',
        backgroundColor: '#f3e8ff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 2px 8px rgba(147, 51, 234, 0.2)'
      }}
    >
      {imageUrl ? (
        <img
          src={imageUrl}
          alt=""
          width={AVATAR_PX}
          height={AVATAR_PX}
          decoding="async"
          style={{
            width: AVATAR_PX,
            height: AVATAR_PX,
            minWidth: AVATAR_PX,
            minHeight: AVATAR_PX,
            maxWidth: AVATAR_PX,
            maxHeight: AVATAR_PX,
            objectFit: 'cover',
            objectPosition: 'center',
            display: 'block',
            borderRadius: '50%'
          }}
        />
      ) : isGlobal ? (
        <Building2 style={{ width: 20, height: 20, color: '#9333ea', flexShrink: 0 }} />
      ) : (
        <span
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 16,
            fontWeight: 700,
            color: '#7e22ce',
            lineHeight: 1,
            userSelect: 'none'
          }}
        >
          {initial}
        </span>
      )}
    </div>
  )
}

const MobileBottomNav = ({ isVisible, onAccountClick }) => {
  const navigate = useNavigate()
  const routerLocation = useRouterLocation()
  const { theme } = useTheme()
  const { company } = useAuth()
  const { currentLocation } = useAppLocation()

  const accountLabel = currentLocation?.id === 'all'
    ? (company?.razonSocial || company?.nombre || company?.name || 'Empresa')
    : (currentLocation?.name || 'Tienda')

  const accountIsGlobal = currentLocation?.id === 'all'
  const accountImage = accountIsGlobal
    ? (company?.logo_url || null)
    : (currentLocation?.logo_url || null)

  const navItems = [
    {
      id: 'ventas',
      path: '/ventas/realizar',
      icon: ShoppingCart,
      label: 'Ventas',
      activePattern: /^\/ventas\/realizar/
    },
    {
      id: 'productos',
      path: '/productos',
      icon: Package,
      label: 'Productos',
      activePattern: /^\/productos/
    },
    {
      id: 'cotizaciones',
      path: '/ventas/cotizaciones',
      icon: FileText,
      label: 'Cotización',
      activePattern: /^\/ventas\/cotizaciones/
    },
    {
      id: 'facturacion',
      path: '/ventas/facturacion',
      icon: Receipt,
      label: 'Facturación',
      activePattern: /^\/ventas\/facturacion/
    }
  ]

  return (
    <div
      className="fixed bottom-0 left-0 right-0 lg:hidden bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] transition-transform duration-300 z-50 px-1 pb-safe mobile-bottom-nav-bar"
      style={{
        transform: isVisible ? 'translateY(0)' : 'translateY(100%)',
        backgroundColor: theme.colors?.surface || 'white',
        borderColor: theme.colors?.border || '#e5e7eb'
      }}
    >
      <div className="flex items-center h-16">
        <button
          type="button"
          onClick={onAccountClick}
          className="mobile-bottom-nav-account flex flex-col items-center justify-center flex-shrink-0 gap-0.5 h-full border-r border-gray-100 dark:border-gray-800 focus:outline-none active:opacity-80"
          style={{ width: 72, minWidth: 72, maxWidth: 72 }}
          title={accountLabel}
        >
          <AccountAvatar
            imageUrl={accountImage}
            label={accountLabel}
            isGlobal={accountIsGlobal}
          />
          <span className="w-full max-w-[68px] px-0.5 text-[8px] font-bold text-purple-700 dark:text-purple-300 text-center leading-tight truncate">
            {accountLabel}
          </span>
        </button>

        <div className="flex flex-1 items-center justify-around min-w-0">
          {navItems.map((btn) => {
            const Icon = btn.icon
            const isActive = btn.activePattern.test(routerLocation.pathname)

            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => navigate(btn.path)}
                className="flex flex-col items-center justify-center flex-1 h-full gap-1 min-w-0 focus:outline-none"
              >
                <div
                  className={`flex items-center justify-center p-1.5 rounded-xl transition-all duration-300 ${
                    isActive
                      ? 'bg-primary-50 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400 scale-110'
                      : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                  }`}
                >
                  <Icon className={`w-5 h-5 ${isActive ? 'scale-110' : ''} transition-transform duration-300`} />
                </div>
                <span
                  className={`text-[9px] font-medium truncate w-full text-center px-0.5 transition-colors duration-300 ${
                    isActive
                      ? 'text-primary-600 dark:text-primary-400 font-bold'
                      : 'text-gray-500 dark:text-gray-400'
                  }`}
                >
                  {btn.label}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export default MobileBottomNav
