import { useNavigate, useLocation as useRouterLocation } from 'react-router-dom'
import { useTheme } from '../contexts/ThemeContext'
import { useAuth } from '../contexts/AuthContext'
import { useLocation as useStoreLocation } from '../contexts/LocationContext'
import { ShoppingCart, Package, FileText, Receipt, Building2, Store } from 'lucide-react'

const MobileBottomNav = ({ isVisible, onAccountClick }) => {
  const navigate = useNavigate()
  const routerLocation = useRouterLocation()
  const { theme } = useTheme()
  const { company } = useAuth()
  const { currentLocation } = useStoreLocation()

  const accountLabel = currentLocation?.id === 'all'
    ? (company?.razonSocial || company?.nombre || company?.name || 'Empresa')
    : (currentLocation?.name || 'Tienda')

  const accountIsGlobal = currentLocation?.id === 'all'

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
      className={`fixed bottom-0 left-0 right-0 md:hidden bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] transition-transform duration-300 z-50 px-1 pb-safe`}
      style={{
        transform: isVisible ? 'translateY(0)' : 'translateY(100%)',
        backgroundColor: theme.colors?.surface || 'white',
        borderColor: theme.colors?.border || '#e5e7eb'
      }}
    >
      <div className="flex items-stretch h-16">
        <button
          type="button"
          onClick={onAccountClick}
          className="flex flex-col items-center justify-center w-[72px] min-w-[72px] max-w-[72px] flex-shrink-0 gap-0.5 px-1 border-r border-gray-100 dark:border-gray-800 focus:outline-none"
          title={accountLabel}
        >
          <div className="w-8 h-8 rounded-full bg-purple-50 dark:bg-purple-900/30 flex items-center justify-center overflow-hidden">
            {!accountIsGlobal && currentLocation?.logo_url ? (
              <img src={currentLocation.logo_url} alt="" className="w-full h-full object-cover" />
            ) : accountIsGlobal ? (
              <Building2 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            ) : (
              <Store className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            )}
          </div>
          <span className="text-[8px] font-bold text-purple-700 dark:text-purple-300 truncate w-full text-center leading-tight">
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
