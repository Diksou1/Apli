import fs from 'fs'

let s = fs.readFileSync('scratch_Sidebar_after_patches.jsx', 'utf8')

// Ensure Building2/LogOut already present — check imports from after_patches
if (!s.includes('Building2')) {
  s = s.replace('  Pencil,', '  Building2,\n  LogOut,\n  Pencil,')
}
if (!s.includes('logout } = useAuth()') && !s.includes('logout,')) {
  s = s.replace('const { company, user } = useAuth()', 'const { company, user, logout } = useAuth()')
  s = s.replace('const { company, user, logout } = useAuth()', 'const { company, user, logout } = useAuth()')
}

// Add mobile account helpers after useAppLocation line if missing
if (!s.includes('showMobileAccountPicker')) {
  const helpers = `  const [showMobileAccountPicker, setShowMobileAccountPicker] = useState(false)

  const isOwner = user?.role === 'owner' || user?.roleId === 'owner'

  const handleSelectAccount = (loc) => {
    const target = loc?.selectAs || loc
    setCurrentLocation(target)
    setShowMobileAccountPicker(false)
    if (isMobile) setIsOpen(false)
  }

  const handleQuickLogin = () => {
    setShowMobileAccountPicker(false)
    if (isMobile) setIsOpen(false)
    navigate('/login')
  }

  const handleLogout = () => {
    setShowMobileAccountPicker(false)
    if (isMobile) setIsOpen(false)
    logout()
  }

`
  s = s.replace(
    "  const { currentLocation, setCurrentLocation, locations, setLocations } = useAppLocation()\n",
    "  const { currentLocation, setCurrentLocation, locations, setLocations } = useAppLocation()\n" + helpers
  )
} else if (!s.includes('const isOwner')) {
  // has picker state from failed partial? unlikely
}

// Ensure props + useEffect for bottom-nav account open
if (!s.includes('openMobileAccountPicker = false')) {
  s = s.replace(
    'const Sidebar = ({ isOpen, setIsOpen, isMobile = false }) => {',
    'const Sidebar = ({ isOpen, setIsOpen, isMobile = false, openMobileAccountPicker = false, onMobileAccountPickerOpened }) => {'
  )
}
if (!s.includes('onMobileAccountPickerOpened?.()')) {
  const effect = `
  useEffect(() => {
    if (openMobileAccountPicker && isMobile) {
      setShowMobileAccountPicker(true)
      onMobileAccountPickerOpened?.()
    }
  }, [openMobileAccountPicker, isMobile, onMobileAccountPickerOpened])
`
  // insert after showMobileAccountPicker state block if present, else after helpers
  if (s.includes('const [showMobileAccountPicker, setShowMobileAccountPicker] = useState(false)')) {
    s = s.replace(
      'const [showMobileAccountPicker, setShowMobileAccountPicker] = useState(false)\n',
      'const [showMobileAccountPicker, setShowMobileAccountPicker] = useState(false)\n' + effect
    )
  }
}

// Replace desktop-only hamburger header with mobile profile header
const oldHeader = `          {/* Logo y Botón Hamburger - Estilo YouTube */}
          <div className="flex items-center justify-start px-4 lg:px-6 h-16 lg:h-20 border-b gap-4" style={{ borderColor: 'rgba(255, 255, 255, 0.05)' }}>
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="p-2 rounded-lg transition-colors touch-manipulation"
              style={{ color: 'var(--color-logo-text)', backgroundColor: 'transparent' }}
              title={isOpen ? "Ocultar menú" : "Mostrar menú"}
              aria-label={isOpen ? "Ocultar menú" : "Mostrar menú"}
            >
              <Menu size={24} />
            </button>

            <div className="flex items-center space-x-3">
              <div
                className="w-10 h-10 bg-transparent logo-container rounded-full flex items-center justify-center overflow-hidden cursor-pointer transition-transform duration-300 hover:scale-110"
                onClick={() => setLogoRotation(prev => prev + 360)}
                title="Haz clic para girar"
              >
                <img
                  src={logoIcon}
                  alt="Apli Logo"
                  className="w-full h-full object-contain transition-transform duration-700 ease-in-out"
                  style={{ transform: \`rotate(\${logoRotation}deg)\` }}
                />
              </div>
              <span className="text-3xl font-bold tracking-wide inline-block ml-1" style={{ color: 'var(--color-logo-text)' }}>Apli</span>
            </div>
          </div>`

const newHeader = `          {/* Logo y hamburguesa — solo escritorio */}
          {!isMobile && (
          <div className="flex items-center justify-start px-4 lg:px-6 h-16 lg:h-20 border-b gap-4" style={{ borderColor: 'rgba(255, 255, 255, 0.05)' }}>
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="p-2 rounded-lg transition-colors touch-manipulation"
              style={{ color: 'var(--color-logo-text)', backgroundColor: 'transparent' }}
              title={isOpen ? "Ocultar menú" : "Mostrar menú"}
              aria-label={isOpen ? "Ocultar menú" : "Mostrar menú"}
            >
              <Menu size={24} />
            </button>

            <div className="flex items-center space-x-3">
              <div
                className="w-10 h-10 bg-transparent logo-container rounded-full flex items-center justify-center overflow-hidden cursor-pointer transition-transform duration-300 hover:scale-110"
                onClick={() => setLogoRotation(prev => prev + 360)}
                title="Haz clic para girar"
              >
                <img
                  src={logoIcon}
                  alt="Apli Logo"
                  className="w-full h-full object-contain transition-transform duration-700 ease-in-out"
                  style={{ transform: \`rotate(\${logoRotation}deg)\` }}
                />
              </div>
              <span className="text-3xl font-bold tracking-wide inline-block ml-1" style={{ color: 'var(--color-logo-text)' }}>Apli</span>
            </div>
          </div>
          )}

          {isMobile && (
            <div className="px-4 pt-5 pb-3 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full overflow-hidden bg-gray-100 flex items-center justify-center flex-shrink-0">
                  {user?.photo_url ? (
                    <img src={user.photo_url} alt={user.name} className="w-full h-full object-cover" />
                  ) : (
                    <Users size={22} className="text-gray-500" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-[15px] truncate text-gray-900">{user?.name || 'Usuario'}</p>
                  <p className="text-xs text-gray-500 truncate">@{user?.email?.split('@')[0] || user?.role || 'usuario'}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setModalType('user')
                    setShowProfileModal(true)
                  }}
                  className="text-[10px] font-semibold px-2 py-1 rounded-full bg-gray-100 text-gray-600"
                >
                  Perfil
                </button>
              </div>
              {currentLocation && (
                <p className="mt-2 text-xs font-medium text-gray-500 truncate">
                  Viendo: <span className="text-gray-800">{currentLocation.name}</span>
                </p>
              )}
            </div>
          )}`

if (!s.includes('{isMobile && (') || !s.includes('Viendo:')) {
  if (!s.includes(oldHeader)) {
    console.log('HEADER OLD NOT FOUND')
  } else {
    s = s.replace(oldHeader, newHeader)
    console.log('HEADER OK')
  }
} else {
  console.log('HEADER already mobile')
}

const oldFooter = `          {/* Footer */}
          <div className="p-4 border-t border-primary-600">
            <div style={{ color: 'var(--color-sidebar-text)', opacity: 0.8 }} className="text-sm">
              <p className="font-medium">Versión 1.0.0</p>
              <div className="text-center opacity-70">
                <p className="text-xs mt-1">© 2026 Apli</p>
              </div>
            </div>
          </div>`

const newFooter = `          {/* Footer */}
          {isMobile ? (
            <div className="px-3 pb-5 pt-2 border-t border-gray-100 space-y-2">
              {showMobileAccountPicker && (
                <div className="mb-3 rounded-2xl border border-gray-200 bg-gray-50 overflow-hidden">
                  <div className="px-3 py-2 border-b border-gray-200">
                    <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Cambiar cuenta</p>
                  </div>
                  <div className="max-h-52 overflow-y-auto py-1">
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => handleSelectAccount(ownerAccountOption)}
                        className={\`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors \${
                          currentLocation?.id === 'all' ? 'bg-purple-50' : 'hover:bg-white'
                        }\`}
                      >
                        <div className="w-9 h-9 rounded-full bg-purple-100 flex items-center justify-center flex-shrink-0">
                          <Building2 size={16} className="text-purple-700" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-gray-900 truncate">
                            {company?.razonSocial || company?.nombre || company?.name || 'Cuenta de empresa'}
                          </p>
                          <p className="text-[11px] text-gray-500 truncate">Vista consolidada (Global)</p>
                        </div>
                        {currentLocation?.id === 'all' && (
                          <div className="w-2 h-2 rounded-full bg-purple-600 flex-shrink-0" />
                        )}
                      </button>
                    )}
                    {accountPickerOptions.filter(opt => opt.id !== 'all' && opt.type !== 'all').map((opt) => {
                      const isActive = opt.id === currentLocation?.id
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSelectAccount(opt)}
                          className={\`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors \${
                            isActive ? 'bg-purple-50' : 'hover:bg-white'
                          }\`}
                        >
                          <div className="w-9 h-9 rounded-full bg-gray-200 overflow-hidden flex items-center justify-center flex-shrink-0">
                            {opt.logo_url ? (
                              <img src={opt.logo_url} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <Store size={16} className="text-gray-600" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-gray-900 truncate">{opt.pickerLabel || opt.name}</p>
                            <p className="text-[11px] text-gray-500 truncate">{opt.pickerSubtitle || 'Sucursal / tienda'}</p>
                          </div>
                          {isActive && (
                            <div className="w-2 h-2 rounded-full bg-purple-600 flex-shrink-0" />
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowMobileAccountPicker(prev => !prev)}
                className="w-full py-3.5 rounded-2xl bg-[#E8E8E8] text-gray-900 font-bold text-sm tracking-wide hover:bg-[#dcdcdc] active:scale-[0.98] transition-all"
              >
                Cambiar cuenta
              </button>
              <button
                type="button"
                onClick={handleQuickLogin}
                className="w-full py-3.5 rounded-2xl bg-[#E8E8E8] text-gray-900 font-bold text-sm tracking-wide hover:bg-[#dcdcdc] active:scale-[0.98] transition-all"
              >
                Inicio de sesión rápido
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-3.5 rounded-2xl bg-[#E8E8E8] text-gray-900 font-bold text-sm tracking-wide hover:bg-[#dcdcdc] active:scale-[0.98] transition-all flex items-center justify-center gap-2"
              >
                <LogOut size={16} />
                Cerrar sesión
              </button>
            </div>
          ) : (
            <div className="p-4 border-t border-primary-600">
              <div style={{ color: 'var(--color-sidebar-text)', opacity: 0.8 }} className="text-sm">
                <p className="font-medium">Versión 1.0.0</p>
                <p className="text-xs mt-1">© 2026 Apli</p>
              </div>
            </div>
          )}`

if (!s.includes('Cambiar cuenta')) {
  if (!s.includes(oldFooter)) {
    // try alternate footer without nested div
    const alt = `          {/* Footer */}
          <div className="p-4 border-t border-primary-600">
            <div style={{ color: 'var(--color-sidebar-text)', opacity: 0.8 }} className="text-sm">
              <p className="font-medium">Versión 1.0.0</p>
              <p className="text-xs mt-1">© 2026 Apli</p>
            </div>
          </div>`
    if (s.includes(alt)) {
      s = s.replace(alt, newFooter)
      console.log('FOOTER OK alt')
    } else {
      console.log('FOOTER OLD NOT FOUND')
      const i = s.indexOf('{/* Footer */}')
      console.log(JSON.stringify(s.slice(i, i + 280)))
    }
  } else {
    s = s.replace(oldFooter, newFooter)
    console.log('FOOTER OK')
  }
} else {
  console.log('FOOTER already has Cambiar')
}

// Ensure isOwner exists even if showMobileAccountPicker was already somehow present from broken state
if (!s.includes('const isOwner =')) {
  s = s.replace(
    'const [showMobileAccountPicker, setShowMobileAccountPicker] = useState(false)',
    `const [showMobileAccountPicker, setShowMobileAccountPicker] = useState(false)

  const isOwner = user?.role === 'owner' || user?.roleId === 'owner'

  const handleSelectAccount = (loc) => {
    const target = loc?.selectAs || loc
    setCurrentLocation(target)
    setShowMobileAccountPicker(false)
    if (isMobile) setIsOpen(false)
  }

  const handleQuickLogin = () => {
    setShowMobileAccountPicker(false)
    if (isMobile) setIsOpen(false)
    navigate('/login')
  }

  const handleLogout = () => {
    setShowMobileAccountPicker(false)
    if (isMobile) setIsOpen(false)
    logout()
  }`
  )
  console.log('HANDLERS injected')
}

fs.writeFileSync('src/components/Sidebar.jsx', s)
console.log({
  Cambiar: s.includes('Cambiar cuenta'),
  Viendo: s.includes('Viendo:'),
  isOwner: s.includes('const isOwner'),
  handlers: s.includes('handleQuickLogin'),
  props: s.includes('openMobileAccountPicker = false'),
  white: s.includes("background: isMobile ? '#ffffff'")
})
