import { useState, useEffect, useRef } from 'react'
import { useNavigate, useLocation as useRouterLocation } from 'react-router-dom'
import { Bell, Search, User, Menu, Clock, LogOut, ChevronDown, Camera, Settings, UserPlus, X, Image, Upload, Palette, Trash2, Sparkles, MapPin, Globe, Warehouse, Store, RefreshCw, ChevronRight, Building2, LayoutGrid, ShoppingCart, Calendar, Package, FileText, Receipt } from 'lucide-react'
import { useAppLocation } from '../contexts/LocationContext'
import { useTheme } from '../contexts/ThemeContext'
import { useAuth } from '../contexts/AuthContext'
import { useNotifications } from '../contexts/NotificationContext'
import { getNetworkTime, formatTime, formatDate } from '../utils/dateUtils'
import GlobalSearch from './GlobalSearch'
import NotificationPanel from './NotificationPanel'
import logoIcon from '../assets/apli_logo.png'
import { uploadProfilePhoto, deleteProfilePhoto, updateProfilePhotoUrl, updateCompanyLogoUrl } from '../services/api'
import { updateAlmacen } from '../utils/firebaseUtils'
import { replaceStorageImage, deleteStorageUrl } from '../utils/storageReplace'

const Header = ({ toggleSidebar, toggleAIChat, showAIChat, sidebarOpen }) => {
  const navigate = useNavigate()
  const routerLocation = useRouterLocation()
  const onFullAiChat = routerLocation.pathname.startsWith('/reportes/ia')
  const { theme } = useTheme()
  const { logout, user, company, updateAuthUser, updateCompany } = useAuth()
  const { currentLocation, setCurrentLocation, locations, setLocations } = useAppLocation()
  const [locationMenuOpen, setLocationMenuOpen] = useState(false)
  const locationMenuRef = useRef(null)
  const [showChangePhotoModal, setShowChangePhotoModal] = useState(false)
  const [userAvatar, setUserAvatar] = useState(() => {
    // Prioridad: 1. Foto en el objeto usuario, 2. LocalStorage, 3. null
    return user?.photo_url || localStorage.getItem('user_avatar') || null
  })
  const [showIllustrationsModal, setShowIllustrationsModal] = useState(false)
  const [showGooglePhotosModal, setShowGooglePhotosModal] = useState(false)
  const fileInputRef = useRef(null)
  const cameraVideoRef = useRef(null)
  const cameraStreamRef = useRef(null)
  const [showCameraModal, setShowCameraModal] = useState(false)
  const userMenuRef = useRef(null)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [currentTime, setCurrentTime] = useState('')
  const [currentDate, setCurrentDate] = useState('')
  const [notificationPanelOpen, setNotificationPanelOpen] = useState(false)
  const { unreadCount } = useNotifications()
  const [modalType, setModalType] = useState('user') // 'user' o 'company'
  const [headerMode, setHeaderMode] = useState(() => localStorage.getItem('header_mode') || 'search')
  const [modeMenuOpen, setModeMenuOpen] = useState(false)
  const modeMenuRef = useRef(null)
  const [isMobileView, setIsMobileView] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 1024
  )
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)

  useEffect(() => {
    const onResize = () => setIsMobileView(window.innerWidth < 1024)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    if (!isMobileView) setMobileSearchOpen(false)
  }, [isMobileView])

  // Ilustraciones predefinidas (avatares)
  const avatarIllustrations = [
    { id: 1, emoji: '👤', name: 'Usuario' },
    { id: 2, emoji: '🧑‍💼', name: 'Ejecutivo' },
    { id: 3, emoji: '👨‍💻', name: 'Desarrollador' },
    { id: 4, emoji: '👩‍💼', name: 'Profesional' },
    { id: 5, emoji: '🦸', name: 'Héroe' },
    { id: 6, emoji: '🎭', name: 'Actor' },
    { id: 7, emoji: '🎨', name: 'Artista' },
    { id: 8, emoji: '🚀', name: 'Innovador' },
  ]

  // Sincronizar userAvatar con el objeto user cuando este cargue
  useEffect(() => {
    if (user?.photo_url) {
      setUserAvatar(user.photo_url)
    }
  }, [user?.photo_url])

  // Guardar avatar en localStorage cuando cambie (como fallback)
  useEffect(() => {
    if (userAvatar) {
      localStorage.setItem('user_avatar', userAvatar)
    }
  }, [userAvatar])

  // Función para actualizar el avatar o logo
  const updateAvatar = async (avatarUrl, file = null, base64 = null) => {
    try {
      if (modalType === 'user' && !user?.id) return;
      if (modalType === 'company' && !company?.id) return;

      let finalPhotoUrl = avatarUrl;
      const oldPhotoUrl = modalType === 'user' 
        ? user.photo_url 
        : (currentLocation && currentLocation.id !== 'all' ? currentLocation.logo_url : company.logo_url);

      if (file || base64) {
        const folder = modalType === 'user' 
          ? `profile_photos/${user.id}` 
          : (currentLocation && currentLocation.id !== 'all' ? `store_logos/${currentLocation.id}` : `company_logos/${company.id}`);
        let blob = file
        if (!blob) {
          const response = await fetch(base64);
          blob = await response.blob();
        }
        finalPhotoUrl = await replaceStorageImage({ folder, blob, oldUrl: oldPhotoUrl });
      }

      // 2. Actualizar en el Backend (SQL/Firestore)
      if (modalType === 'user') {
        await updateProfilePhotoUrl(user.id, finalPhotoUrl);
        updateAuthUser({ photo_url: finalPhotoUrl });
        setUserAvatar(finalPhotoUrl);
      } else {
        if (currentLocation && currentLocation.id !== 'all') {
          // Actualizar logo de la tienda activa en Firestore
          await updateAlmacen(currentLocation.id, {
            logo_url: finalPhotoUrl,
            foto_url: finalPhotoUrl,
            logo: finalPhotoUrl,
            foto: finalPhotoUrl
          }, company.id);

          // Actualizar localizaciones en el contexto para reactividad inmediata
          const updatedLocations = locations.map(loc => 
            loc.id === currentLocation.id ? { ...loc, logo_url: finalPhotoUrl } : loc
          );
          setLocations(updatedLocations);
          setCurrentLocation({
            ...currentLocation,
            logo_url: finalPhotoUrl
          });
        } else {
          // Actualizar logo global de la empresa
          await updateCompanyLogoUrl(company.id, finalPhotoUrl);
          updateCompany({ logo_url: finalPhotoUrl });
        }
      }
      
      if (!(file || base64)) {
        await deleteStorageUrl(oldPhotoUrl)
      }

      setShowChangePhotoModal(false);
      setShowIllustrationsModal(false);
      setShowGooglePhotosModal(false);
      setShowCameraModal(false);
      
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach(track => track.stop());
        cameraStreamRef.current = null;
      }
    } catch (error) {
      console.error('Error al actualizar:', error);
      alert('Error al guardar la imagen. Verifica tu conexión.');
    }
  };

  // Función para eliminar el avatar o logo
  const deleteAvatar = async (e) => {
    e.stopPropagation()
    try {
      if (modalType === 'user' && user?.id) {
        const oldPhotoUrl = user.photo_url;
        await updateProfilePhotoUrl(user.id, 'REMOVE');
        await deleteStorageUrl(oldPhotoUrl);
        updateAuthUser({ photo_url: null })
        setUserAvatar(null)
      } else if (modalType === 'company' && company?.id) {
        if (currentLocation && currentLocation.id !== 'all') {
          // Eliminar foto de la tienda activa
          const oldLogoUrl = currentLocation.logo_url;
          await updateAlmacen(currentLocation.id, {
            logo_url: null,
            foto_url: null,
            logo: null,
            foto: null
          }, company.id);

          await deleteStorageUrl(oldLogoUrl);

          // Actualizar localizaciones
          const updatedLocations = locations.map(loc => 
            loc.id === currentLocation.id ? { ...loc, logo_url: null } : loc
          );
          setLocations(updatedLocations);
          setCurrentLocation({
            ...currentLocation,
            logo_url: null
          });
        } else {
          // Eliminar foto global de la empresa
          const oldLogoUrl = company.logo_url;
          await updateCompanyLogoUrl(company.id, 'REMOVE');
          await deleteStorageUrl(oldLogoUrl);
          updateCompany({ logo_url: null })
        }
      }
      localStorage.removeItem('user_avatar')
    } catch (error) {
      console.error('Error al eliminar:', error)
      alert('Error al eliminar la foto.')
    }
  }

  // Función para manejar subida de archivo
  const handleFileUpload = (event) => {
    const file = event.target.files[0]
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader()
      reader.onloadend = () => {
        updateAvatar(reader.result, file)
      }
      reader.readAsDataURL(file)
    }
  }

  // Función para iniciar la cámara
  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'user' },
        audio: false 
      })
      cameraStreamRef.current = stream
      if (cameraVideoRef.current) {
        cameraVideoRef.current.srcObject = stream
      }
      setShowCameraModal(true)
    } catch (error) {
      console.error('Error al acceder a la cámara:', error)
      alert('No se pudo acceder a la cámara. Asegúrate de dar permisos.')
    }
  }

  // Función para capturar foto desde la cámara
  const capturePhoto = () => {
    if (cameraVideoRef.current) {
      const video = cameraVideoRef.current
      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      const ctx = canvas.getContext('2d')
      ctx.drawImage(video, 0, 0)
      const photoUrl = canvas.toDataURL('image/png')
      updateAvatar(photoUrl, null, photoUrl)
    }
  }

  // Limpiar stream de cámara cuando se cierre el modal
  useEffect(() => {
    return () => {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach(track => track.stop())
        cameraStreamRef.current = null
      }
    }
  }, [showCameraModal])

  // Actualizar hora cada segundo
  useEffect(() => {
    const updateTime = async () => {
      try {
        const networkTime = await getNetworkTime()
        setCurrentTime(formatTime(networkTime))
        setCurrentDate(formatDate(networkTime))
      } catch {
        // Fallback a hora local
        const now = new Date()
        setCurrentTime(formatTime(now))
        setCurrentDate(formatDate(now))
      }
    }

    // Actualizar inmediatamente
    updateTime()
    
    // Actualizar cada segundo
    const interval = setInterval(updateTime, 1000)

    return () => clearInterval(interval)
  }, [])

  // Cerrar menús al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setUserMenuOpen(false)
      }
      if (locationMenuRef.current && !locationMenuRef.current.contains(event.target)) {
        setLocationMenuOpen(false)
      }
      if (modeMenuRef.current && !modeMenuRef.current.contains(event.target)) {
        setModeMenuOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('touchstart', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('touchstart', handleClickOutside)
    }
  }, [userMenuOpen, locationMenuOpen])

  return (
    <header 
      className="border-b shadow-sm transition-colors duration-300 w-full flex-shrink-0"
      style={{
        backgroundColor: theme.colors.surface,
        borderColor: theme.colors.border,
        width: '100%',
        maxWidth: '100vw',
        minWidth: '320px',
        boxSizing: 'border-box',
        position: 'relative',
        zIndex: 10,
        overflow: 'visible'
      }}
    >
      <div className={`flex items-center w-full gap-4 px-1 sm:px-2 md:px-4 lg:px-6 ${isMobileView ? 'h-14 px-3' : 'h-14 lg:h-16'}`} style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box', flexWrap: 'nowrap' }}>
        {isMobileView ? (
          <>
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <button
                type="button"
                onClick={toggleSidebar}
                className="p-1 -ml-1 rounded-lg active:bg-black/5 transition-colors"
                title="Menú"
                aria-label="Abrir menú"
              >
                <Menu size={26} style={{ color: theme.colors.text }} />
              </button>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="text-[1.65rem] font-black tracking-tight leading-none truncate"
                style={{ color: theme.colors.text, fontFamily: 'system-ui, sans-serif' }}
              >
                Apli
              </button>
            </div>
            <div className="flex items-center gap-0.5 flex-shrink-0">
              <button
                type="button"
                onClick={() => setMobileSearchOpen(true)}
                className="p-2 rounded-lg active:bg-black/5 transition-colors"
                title="Buscar"
                aria-label="Buscar"
              >
                <Search size={22} style={{ color: theme.colors.text }} />
              </button>

              {(user?.role === 'owner' || user?.role === 'admin') && (
                <button
                  type="button"
                  onClick={() => navigate('/reportes/ia')}
                  className="p-2 rounded-lg active:bg-black/5 transition-colors"
                  title="Consultar a la IA"
                  aria-label="Consultar a la IA"
                >
                  <Sparkles size={22} style={{ color: theme.colors.text }} />
                </button>
              )}

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotificationPanelOpen(!notificationPanelOpen)}
                  className="p-2 rounded-lg active:bg-black/5 transition-colors"
                  title="Notificaciones"
                  aria-label="Notificaciones"
                >
                  <Bell size={22} style={{ color: theme.colors.text }} fill="currentColor" />
                  {unreadCount > 0 && (
                    <span
                      className="absolute top-1 right-1 min-w-[14px] h-3.5 bg-red-500 rounded-full border flex items-center justify-center text-[8px] text-white font-bold px-0.5"
                      style={{ borderColor: theme.colors.surface }}
                    >
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>
                <NotificationPanel
                  isOpen={notificationPanelOpen}
                  onClose={() => setNotificationPanelOpen(false)}
                />
              </div>
            </div>
          </>
        ) : (
          <>
        {/* Menú hamburguesa y Logo - Similar a YouTube */}
        <div className="flex items-center gap-4 flex-shrink-0">
          {!sidebarOpen && (
            <>
              <button
                onClick={toggleSidebar}
                className="hover:bg-gray-100 p-2 rounded-lg transition-colors"
                title="Mostrar menú"
                aria-label="Toggle menu"
                style={{ color: theme.colors.textSecondary }}
              >
                <Menu size={24} />
              </button>
              
              <div className="flex items-center space-x-3 mr-2 cursor-pointer" onClick={() => navigate('/')}>
                 <div 
                   className="w-10 h-10 bg-transparent logo-container rounded-full flex items-center justify-center overflow-hidden transition-transform duration-300 hover:scale-110"
                   onClick={(e) => {
                     e.stopPropagation();
                   }}
                 >
                   <img src={logoIcon} alt="Apli Logo" className="w-full h-full object-contain" />
                 </div>
                 <span className="text-3xl font-bold tracking-wide inline-block ml-1" style={{ color: theme.colors.text }}>Apli</span>
              </div>
            </>
          )}
        </div>

        {/* Buscador Global / Fila de Botones */}
        <div 
          className="flex-1 min-w-0 relative flex items-center" 
          style={{ 
            flex: '1 1 0%', 
            minWidth: '100px', 
            maxWidth: '100%',
            width: '100%',
            overflow: 'visible'
          }}
        >
          {headerMode === 'search' ? (
            <div className="flex items-center w-full gap-3">
              <button
                type="button"
                onClick={() => {
                  setHeaderMode('buttons')
                  localStorage.setItem('header_mode', 'buttons')
                }}
                className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 transition-all duration-300 border border-transparent hover:border-gray-200 dark:hover:border-gray-700/50 text-gray-500 dark:text-gray-400 focus:outline-none hover:scale-105 active:scale-95 flex-shrink-0"
                title="Cambiar a Botones de Acceso Rápido"
              >
                <LayoutGrid size={20} className="transition-transform duration-300 hover:rotate-12 text-primary-600 dark:text-primary-400" />
              </button>
              
              <div className="flex-1 min-w-0">
                <GlobalSearch />
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-3 sm:gap-5 md:gap-8 w-full max-w-3xl mx-auto h-full px-2">
              <button
                type="button"
                onClick={() => {
                  setHeaderMode('search')
                  localStorage.setItem('header_mode', 'search')
                }}
                className="relative flex-1 max-w-[85px] h-14 sm:h-16 flex items-center justify-center transition-all group focus:outline-none"
              >
                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center transition-all duration-300 text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-gray-100/50 dark:hover:bg-gray-800/50">
                  <Search size={22} className="sm:w-6 sm:h-6 transition-transform duration-300 group-hover:-rotate-12 text-primary-600 dark:text-primary-400" />
                </div>
                <div className="absolute top-[105%] px-2.5 py-1 bg-gray-900/95 dark:bg-gray-950/95 text-white text-[10px] font-bold rounded-md shadow-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-200 z-50 whitespace-nowrap border border-gray-800 tracking-wider">
                  MOSTRAR BUSCADOR
                </div>
              </button>

              {[
                {
                  id: 'ventas',
                  path: '/ventas/realizar',
                  icon: ShoppingCart,
                  tooltip: 'REALIZAR VENTAS',
                  activePattern: /^\/ventas\/realizar/
                },
                {
                  id: 'reservas',
                  path: '/reservas/calendario',
                  icon: Calendar,
                  tooltip: 'RESERVA (SEPARADOS O RECOJO)',
                  activePattern: /^\/reservas/
                },
                {
                  id: 'productos',
                  path: '/productos',
                  icon: Package,
                  tooltip: 'PRODUCTOS',
                  activePattern: /^\/productos/
                },
                {
                  id: 'cotizaciones',
                  path: '/ventas/cotizaciones',
                  icon: FileText,
                  tooltip: 'COTIZACIÓN',
                  activePattern: /^\/ventas\/cotizaciones/
                },
                {
                  id: 'facturacion',
                  path: '/ventas/facturacion',
                  icon: Receipt,
                  tooltip: 'FACTURACIÓN',
                  activePattern: /^\/ventas\/facturacion/
                }
              ].map((btn) => {
                const Icon = btn.icon
                const isActive = btn.activePattern.test(routerLocation.pathname)
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => navigate(btn.path)}
                    className="relative flex-1 max-w-[85px] h-14 sm:h-16 flex items-center justify-center transition-all group focus:outline-none"
                  >
                    <div 
                      className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center transition-all duration-300 ${
                        isActive 
                          ? 'bg-primary-50 dark:bg-primary-950/20 text-primary-600 dark:text-primary-400 scale-105 shadow-sm border border-primary-100 dark:border-primary-900/30' 
                          : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-gray-100/50 dark:hover:bg-gray-800/50'
                      }`}
                    >
                      <Icon size={22} className="sm:w-6 sm:h-6 transition-transform duration-300 group-hover:scale-110" />
                    </div>
                    
                    <div 
                      className={`absolute bottom-0 left-1 right-1 h-0.5 rounded-t-full transition-all duration-300 ${
                        isActive ? 'bg-primary-600 scale-x-100' : 'bg-transparent scale-x-0 group-hover:scale-x-50 group-hover:bg-gray-300 dark:group-hover:bg-gray-600'
                      }`}
                    />
                    
                    <div className="absolute top-[105%] px-2.5 py-1 bg-gray-900/95 dark:bg-gray-950/95 text-white text-[10px] font-bold rounded-md shadow-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-200 z-50 whitespace-nowrap border border-gray-800 tracking-wider">
                      {btn.tooltip}
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Elementos del lado derecho - estilo Facebook */}
        <div className="flex items-center gap-2 flex-shrink-0">

          {!onFullAiChat && (
            <button
              onClick={() => {
                toggleAIChat()
              }}
              title="Consultar a la IA"
              className="relative w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-all duration-150 active:scale-95"
              style={{
                backgroundColor: showAIChat ? `${theme.colors.primary[500]}25` : (theme.colors.isDark ? 'rgba(255,255,255,0.15)' : '#e4e6eb'),
                color: showAIChat ? theme.colors.primary[600] : (theme.colors.isDark ? '#e4e6eb' : '#050505'),
              }}
            >
              <Sparkles size={22} fill="currentColor" />
            </button>
          )}

          {/* Botón Notificaciones */}
          <div className="relative flex-shrink-0">
            <button
              onClick={() => setNotificationPanelOpen(!notificationPanelOpen)}
              title="Notificaciones"
              className="relative w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-all duration-150 active:scale-95"
              style={{
                backgroundColor: notificationPanelOpen ? `${theme.colors.primary[500]}25` : (theme.colors.isDark ? 'rgba(255,255,255,0.15)' : '#e4e6eb'),
                color: notificationPanelOpen ? theme.colors.primary[600] : (theme.colors.isDark ? '#e4e6eb' : '#050505'),
              }}
              aria-label="Notificaciones"
            >
              <Bell size={22} fill="currentColor" />
              {unreadCount > 0 && (
                <span
                  className="absolute top-0.5 right-0.5 min-w-[16px] h-4 bg-red-500 rounded-full border-2 flex items-center justify-center text-[9px] text-white font-bold px-0.5"
                  style={{ borderColor: theme.colors.surface }}
                >
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
            <NotificationPanel
              isOpen={notificationPanelOpen}
              onClose={() => setNotificationPanelOpen(false)}
            />
          </div>

          {/* Botón Perfil / Tienda */}
          <div
            className="relative flex-shrink-0"
            ref={userMenuRef}
          >
            <button
              onClick={(e) => {
                e.stopPropagation()
                setUserMenuOpen(!userMenuOpen)
              }}
              title="Cuenta"
              className="relative w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-all duration-150 active:scale-95 overflow-hidden"
              style={{
                backgroundColor: userMenuOpen ? `${theme.colors.primary[500]}25` : (theme.colors.isDark ? 'rgba(255,255,255,0.12)' : '#e4e6eb'),
                border: userMenuOpen ? `2px solid ${theme.colors.primary[500]}` : '2px solid transparent',
              }}
              aria-label="Menú de empresa"
            >
              {currentLocation?.id === 'all' ? (
                <div
                  className="w-full h-full flex items-center justify-center text-white"
                  style={{ background: `linear-gradient(135deg, ${theme.colors.primary[500]}, ${theme.colors.primary[700]})` }}
                >
                  <Building2 size={18} />
                </div>
              ) : currentLocation?.logo_url ? (
                <img src={currentLocation.logo_url} alt="Logo Tienda" className="w-full h-full object-contain" />
              ) : (
                <div
                  className="w-full h-full flex items-center justify-center text-white font-bold text-xs"
                  style={{ background: `linear-gradient(135deg, ${theme.colors.primary[500]}, ${theme.colors.primary[700]})` }}
                >
                  {currentLocation?.name ? currentLocation.name.substring(0, 2).toUpperCase() : 'TI'}
                </div>
              )}
            </button>

            {/* Indicador de cámara para cambiar logo (fuera del botón principal) */}
            {currentLocation?.id !== 'all' && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  setModalType('company')
                  setShowChangePhotoModal(true)
                  setUserMenuOpen(false)
                }}
                className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full shadow flex items-center justify-center z-10"
                style={{ color: 'white', backgroundColor: theme.colors.primary[500], border: `1.5px solid ${theme.colors.surface}` }}
                title="Cambiar logo"
              >
                <Camera size={9} />
              </button>
            )}

            {/* Menú tipo Facebook (Selector de Perfiles/Tiendas) */}
            {userMenuOpen && (
              <div
                className="absolute right-0 top-full mt-2 rounded-xl shadow-2xl border z-50 flex flex-col p-3 animate-in fade-in zoom-in-95 duration-200"
                style={{
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                  width: '360px'
                }}
              >
                {/* Contenedor principal de perfiles */}
                <div 
                  className="rounded-xl shadow-sm border mb-3 overflow-hidden"
                  style={{ 
                    backgroundColor: theme.colors.card || theme.colors.surface,
                    borderColor: theme.colors.border
                  }}
                >
                  {/* Perfil Activo (Tienda / Almacén Actual) */}
                  <div 
                    className="flex items-center justify-between p-4 transition-colors cursor-pointer group hover:bg-black/5 dark:hover:bg-white/5"
                    onClick={(e) => {
                      e.stopPropagation();
                      setUserMenuOpen(false);
                      navigate('/admin');
                    }}
                  >
                    <div className="flex flex-col flex-1 min-w-0">
                      <span className="font-bold text-[17px] leading-tight truncate" style={{ color: theme.colors.text }}>
                        {company?.razonSocial || company?.nombre || company?.name || 'Mi Empresa'}
                      </span>
                      <span className="text-[13px] opacity-70 mt-0.5 font-medium" style={{ color: theme.colors.textSecondary }}>
                        {company?.ruc ? `RUC: ${company.ruc}` : 'Sin RUC'}
                      </span>
                    </div>
                    <div 
                      className="w-8 h-8 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-x-2 group-hover:translate-x-0"
                      style={{ backgroundColor: `${theme.colors.primary[500]}15` }}
                    >
                      <Settings size={16} style={{ color: theme.colors.primary[500] }} />
                    </div>
                  </div>

                  <div className="h-px w-full bg-black/10 dark:bg-white/10"></div>

                  {/* Lista de tiendas (mostrando la activa seleccionada) */}
                  <div className="flex flex-col py-1.5">
                    {/* Opción VER COMO EMPRESA (Solo habilitada para el dueño) */}
                    {(user?.role === 'owner' || user?.roleId === 'owner') && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          const allLoc = locations.find(l => l.id === 'all') || { id: 'all', name: 'Todas las Tiendas', type: 'all' };
                          setCurrentLocation(allLoc);
                          setUserMenuOpen(false);
                        }}
                        className="flex items-center gap-3 p-2 mx-2 my-0.5 rounded-lg transition-colors text-left group"
                        style={{
                          backgroundColor: currentLocation?.id === 'all' ? `${theme.colors.primary[500]}12` : 'transparent',
                          border: currentLocation?.id === 'all' ? `1px solid ${theme.colors.primary[500]}25` : '1px solid transparent'
                        }}
                      >
                        <div className="relative">
                          <div 
                            className="w-10 h-10 rounded-full flex items-center justify-center border shadow-sm transition-transform group-hover:scale-105"
                            style={{ 
                              background: `linear-gradient(135deg, ${theme.colors.primary[500]}15, ${theme.colors.primary[500]}25)`,
                              borderColor: theme.colors.border,
                              color: theme.colors.primary[600]
                            }}
                          >
                            <Building2 size={18} />
                          </div>
                          <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white shadow-md border flex items-center justify-center transition-transform group-hover:rotate-180" style={{ borderColor: theme.colors.border }}>
                            <RefreshCw size={10} style={{ color: theme.colors.textSecondary }} />
                          </div>
                        </div>
                        <div className="flex-1 truncate">
                          <span className="font-bold text-[13.5px] block uppercase tracking-wide text-primary-600" style={{ color: theme.colors.primary[600] }}>
                            VER COMO EMPRESA
                          </span>
                          <span className="text-[11px] opacity-70 block font-medium" style={{ color: theme.colors.textSecondary }}>
                            Vista consolidada (Global)
                          </span>
                        </div>
                        {currentLocation?.id === 'all' && (
                          <div className="w-2.5 h-2.5 rounded-full bg-blue-500 mr-2 flex-shrink-0 animate-pulse" title="Vista consolidada activa"></div>
                        )}
                      </button>
                    )}

                    {locations.filter(loc => loc.type !== 'all').slice(0, 5).map(loc => {
                      const isActive = loc.id === currentLocation?.id;
                      return (
                        <button
                          key={loc.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            setCurrentLocation(loc);
                            setUserMenuOpen(false);
                          }}
                          className="flex items-center gap-3 p-2 mx-2 my-0.5 rounded-lg transition-colors text-left group"
                          style={{
                            backgroundColor: isActive ? `${theme.colors.primary[500]}12` : 'transparent',
                            border: isActive ? `1px solid ${theme.colors.primary[500]}25` : '1px solid transparent'
                          }}
                        >
                          <div className="relative">
                            <div 
                              className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center border shadow-sm transition-transform group-hover:scale-105"
                              style={{ 
                                backgroundColor: loc.logo_url ? '#ffffff' : `${theme.colors.primary[500]}10`,
                                borderColor: theme.colors.border,
                                color: theme.colors.primary[600]
                              }}
                            >
                              {loc.logo_url ? (
                                <img src={loc.logo_url} alt={loc.name} className="w-full h-full object-cover" />
                              ) : (
                                loc.type === 'warehouse' ? <Warehouse size={18} /> : <Store size={18} />
                              )}
                            </div>
                            <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white shadow-md border flex items-center justify-center transition-transform group-hover:rotate-180" style={{ borderColor: theme.colors.border }}>
                              <RefreshCw size={10} style={{ color: theme.colors.textSecondary }} />
                            </div>
                          </div>
                          <span className="font-semibold text-[15px] flex-1 truncate" style={{ color: theme.colors.text }}>
                            {loc.name}
                          </span>
                          {/* Indicador de tienda activa: Solo se muestra el punto azul si es la tienda seleccionada actualmente */}
                          {isActive && (
                            <div className="w-2.5 h-2.5 rounded-full bg-blue-500 mr-2 flex-shrink-0 animate-pulse" title="Tienda abierta actualmente"></div>
                          )}
                        </button>
                      );
                    })}
                    
                    {/* Botón Ver todos los perfiles */}
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        setLocationMenuOpen(true);
                        setUserMenuOpen(false);
                      }}
                      className="mx-3 mt-2 mb-1 py-2 rounded-lg text-[15px] font-semibold transition-colors flex items-center justify-center hover:opacity-80"
                      style={{ color: theme.colors.text, backgroundColor: `${theme.colors.textSecondary}15` }}
                    >
                      Ver mas
                    </button>
                  </div>
                </div>

                {/* Opciones Adicionales */}
                <div className="flex flex-col gap-1 px-1">
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      setUserMenuOpen(false)
                      navigate('/admin')
                    }}
                    className="w-full text-left px-2 py-2.5 rounded-lg flex items-center gap-3 transition-colors hover:bg-black/5 dark:hover:bg-white/5 touch-manipulation"
                  >
                    <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${theme.colors.textSecondary}20` }}>
                      <Settings size={20} style={{ color: theme.colors.text }} />
                    </div>
                    <span className="font-semibold text-[15px]" style={{ color: theme.colors.text }}>Configuración</span>
                    <ChevronRight size={20} className="ml-auto opacity-40" style={{ color: theme.colors.text }} />
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      setUserMenuOpen(false)
                      navigate('/admin/usuarios')
                    }}
                    className="w-full text-left px-2 py-2.5 rounded-lg flex items-center gap-3 transition-colors hover:bg-black/5 dark:hover:bg-white/5 touch-manipulation"
                  >
                    <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${theme.colors.textSecondary}20` }}>
                      <UserPlus size={20} style={{ color: theme.colors.text }} />
                    </div>
                    <span className="font-semibold text-[15px]" style={{ color: theme.colors.text }}>Gestionar accesos</span>
                    <ChevronRight size={20} className="ml-auto opacity-40" style={{ color: theme.colors.text }} />
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      setUserMenuOpen(false)
                      logout()
                      navigate('/login')
                    }}
                    className="w-full text-left px-2 py-2.5 rounded-lg flex items-center gap-3 transition-colors hover:bg-black/5 dark:hover:bg-white/5 touch-manipulation"
                  >
                    <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${theme.colors.textSecondary}20` }}>
                      <LogOut size={20} style={{ color: theme.colors.text }} />
                    </div>
                    <span className="font-semibold text-[15px]" style={{ color: theme.colors.text }}>Cerrar sesión</span>
                  </button>
                </div>
              </div>
            )}
          </div>
          </div>
          </>
        )}
      </div>

      {mobileSearchOpen && isMobileView && (
        <div
          className="fixed inset-0 z-[2000] flex flex-col lg:hidden"
          style={{ backgroundColor: theme.colors.surface }}
        >
          <div
            className="flex items-center gap-2 px-3 h-14 border-b flex-shrink-0"
            style={{ borderColor: theme.colors.border }}
          >
            <button
              type="button"
              onClick={() => setMobileSearchOpen(false)}
              className="p-2 rounded-lg active:bg-black/5"
              aria-label="Cerrar búsqueda"
            >
              <X size={22} style={{ color: theme.colors.text }} />
            </button>
            <div className="flex-1 min-w-0">
              <GlobalSearch
                autoFocus
                onResultSelect={() => setMobileSearchOpen(false)}
              />
            </div>
          </div>
        </div>
      )}

          {/* Modal para cambiar foto del perfil */}
          {showChangePhotoModal && (
            <div 
              className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
              onClick={() => setShowChangePhotoModal(false)}
            >
              <div 
                className="rounded-lg shadow-xl border overflow-hidden max-w-md w-full mx-4"
                style={{
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border
                }}
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header del Modal */}
                <div 
                  className="px-6 py-4 border-b flex items-center justify-between"
                  style={{ borderColor: theme.colors.border }}
                >
                  <h2 
                    className="text-xl font-semibold"
                    style={{ color: theme.colors.text }}
                  >
                    {modalType === 'user' ? 'Cambia tu foto de perfil' : 'Cambia el logo del Almacén / Tienda'}
                  </h2>
                  <button
                    onClick={() => setShowChangePhotoModal(false)}
                    className="p-1 rounded-full hover:bg-opacity-10 transition-colors"
                    style={{ 
                      color: theme.colors.textSecondary,
                      backgroundColor: 'transparent'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = `${theme.colors.primary[500]}15`
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = 'transparent'
                    }}
                  >
                    <X size={20} />
                  </button>
                </div>

                {/* Contenido del Modal */}
                <div className="p-6">
                  {/* Avatar actual */}
                  <div className="flex justify-center mb-6">
                    <div className="relative">
                      {modalType === 'user' ? (
                        userAvatar ? (
                          <img 
                            src={userAvatar} 
                            alt="Avatar actual" 
                            className="w-24 h-24 rounded-full object-cover border-2"
                            style={{ borderColor: theme.colors.primary[500] }}
                          />
                        ) : (
                          <div 
                            className="w-24 h-24 rounded-full flex items-center justify-center text-white font-semibold text-2xl"
                            style={{
                              background: `linear-gradient(135deg, ${theme.colors.primary[500]}, ${theme.colors.primary[700]})`,
                              border: `3px solid ${theme.colors.primary[500]}`
                            }}
                          >
                            {user?.name ? user.name.substring(0, 2).toUpperCase() : 'AU'}
                          </div>
                        )
                      ) : (
                        (currentLocation && currentLocation.id !== 'all' ? currentLocation.logo_url : company?.logo_url) ? (
                          <img 
                            src={currentLocation && currentLocation.id !== 'all' ? currentLocation.logo_url : company.logo_url} 
                            alt="Logo actual" 
                            className="w-24 h-24 rounded-full object-contain border-2 bg-white"
                            style={{ borderColor: theme.colors.primary[500] }}
                          />
                        ) : (
                          <div 
                            className="w-24 h-24 rounded-full flex items-center justify-center text-white font-semibold text-2xl"
                            style={{
                              background: `linear-gradient(135deg, ${theme.colors.primary[500]}, ${theme.colors.primary[700]})`,
                              border: `3px solid ${theme.colors.primary[500]}`
                            }}
                          >
                            {currentLocation && currentLocation.id !== 'all' 
                              ? (currentLocation.name ? currentLocation.name.substring(0, 2).toUpperCase() : 'TD')
                              : (company?.name ? company.name.substring(0, 2).toUpperCase() : 'CP')}
                          </div>
                        )
                      )}
                      <button
                        className="absolute bottom-0 right-0 p-2 rounded-full"
                        style={{
                          backgroundColor: theme.colors.primary[500],
                          color: 'white'
                        }}
                      >
                        <Camera size={16} />
                      </button>
                      {/* Botón de eliminar - Solo visible cuando hay imagen */}
                      {((modalType === 'user' && userAvatar) || 
                        (modalType === 'company' && (currentLocation && currentLocation.id !== 'all' ? currentLocation.logo_url : company?.logo_url))) && (
                        <button
                          onClick={deleteAvatar}
                          className="absolute top-0 right-0 p-1.5 rounded-full transition-all hover:scale-110 cursor-pointer"
                          style={{
                            backgroundColor: '#ef4444',
                            color: 'white',
                            boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                          }}
                          title="Eliminar foto"
                          aria-label="Eliminar foto"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Input oculto para subir archivo */}
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept="image/*"
                    onChange={handleFileUpload}
                    style={{ display: 'none' }}
                  />

                  {/* Opciones para cambiar foto */}
                  <div className="grid grid-cols-2 gap-4">
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        setShowIllustrationsModal(true)
                      }}
                      className="flex flex-col items-center gap-2 p-4 rounded-lg border transition-colors hover:bg-opacity-10"
                      style={{
                        borderColor: theme.colors.border,
                        backgroundColor: 'transparent',
                        color: theme.colors.text
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = `${theme.colors.primary[500]}15`
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'transparent'
                      }}
                    >
                      <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ backgroundColor: `${theme.colors.primary[500]}20` }}>
                        <Palette size={24} style={{ color: theme.colors.primary[500] }} />
                      </div>
                      <span className="text-sm font-medium text-center">Explorar ilustraciones</span>
                    </button>

                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        fileInputRef.current?.click()
                      }}
                      className="flex flex-col items-center gap-2 p-4 rounded-lg border transition-colors hover:bg-opacity-10"
                      style={{
                        borderColor: theme.colors.border,
                        backgroundColor: 'transparent',
                        color: theme.colors.text
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = `${theme.colors.primary[500]}15`
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'transparent'
                      }}
                    >
                      <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ backgroundColor: `${theme.colors.primary[500]}20` }}>
                        <Upload size={24} style={{ color: theme.colors.primary[500] }} />
                      </div>
                      <span className="text-sm font-medium text-center">Subir desde el dispositivo</span>
                    </button>

                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        startCamera()
                      }}
                      className="flex flex-col items-center gap-2 p-4 rounded-lg border transition-colors hover:bg-opacity-10"
                      style={{
                        borderColor: theme.colors.border,
                        backgroundColor: 'transparent',
                        color: theme.colors.text
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = `${theme.colors.primary[500]}15`
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'transparent'
                      }}
                    >
                      <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ backgroundColor: `${theme.colors.primary[500]}20` }}>
                        <Camera size={24} style={{ color: theme.colors.primary[500] }} />
                      </div>
                      <span className="text-sm font-medium text-center">Toma una foto</span>
                    </button>
          </div>
                </div>
              </div>
            </div>
          )}

          {/* Modal para explorar ilustraciones */}
          {showIllustrationsModal && (
            <div 
              className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
              onClick={() => {
                setShowIllustrationsModal(false)
                setShowChangePhotoModal(true)
              }}
            >
              <div 
                className="rounded-lg shadow-xl border overflow-hidden max-w-2xl w-full mx-4 max-h-[80vh] overflow-y-auto"
                style={{
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div 
                  className="px-6 py-4 border-b flex items-center justify-between sticky top-0"
                  style={{ 
                    borderColor: theme.colors.border,
                    backgroundColor: theme.colors.surface
                  }}
                >
                  <h2 
                    className="text-xl font-semibold"
                    style={{ color: theme.colors.text }}
                  >
                    Selecciona una ilustración
                  </h2>
                  <button
                    onClick={() => {
                      setShowIllustrationsModal(false)
                      setShowChangePhotoModal(true)
                    }}
                    className="p-1 rounded-full hover:bg-opacity-10 transition-colors"
                    style={{ 
                      color: theme.colors.textSecondary,
                      backgroundColor: 'transparent'
                    }}
                  >
                    <X size={20} />
                  </button>
                </div>
                <div className="p-6">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {avatarIllustrations.map((avatar) => (
                      <button
                        key={avatar.id}
                        onClick={() => {
                          // Convertir emoji a data URL
                          const canvas = document.createElement('canvas')
                          canvas.width = 200
                          canvas.height = 200
                          const ctx = canvas.getContext('2d')
                          ctx.font = '120px Arial'
                          ctx.textAlign = 'center'
                          ctx.textBaseline = 'middle'
                          ctx.fillText(avatar.emoji, 100, 100)
                          const emojiUrl = canvas.toDataURL('image/png')
                          updateAvatar(emojiUrl)
                        }}
                        className="flex flex-col items-center gap-2 p-4 rounded-lg border transition-colors hover:bg-opacity-10"
              style={{
                          borderColor: theme.colors.border,
                          backgroundColor: 'transparent'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = `${theme.colors.primary[500]}15`
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = 'transparent'
                        }}
                      >
                        <div 
                          className="w-16 h-16 rounded-full flex items-center justify-center text-4xl"
                          style={{ backgroundColor: `${theme.colors.primary[500]}10` }}
                        >
                          {avatar.emoji}
                        </div>
                        <span className="text-xs font-medium" style={{ color: theme.colors.text }}>
                          {avatar.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Modal para Google Fotos */}
          {showGooglePhotosModal && (
            <div 
              className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
              onClick={() => {
                setShowGooglePhotosModal(false)
                setShowChangePhotoModal(true)
              }}
            >
              <div 
                className="rounded-lg shadow-xl border overflow-hidden max-w-md w-full mx-4"
                style={{
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div 
                  className="px-6 py-4 border-b flex items-center justify-between"
                  style={{ borderColor: theme.colors.border }}
                >
                  <h2 
                    className="text-xl font-semibold"
                    style={{ color: theme.colors.text }}
                  >
                    Conectar con Google Fotos
                  </h2>
                  <button
                    onClick={() => {
                      setShowGooglePhotosModal(false)
                      setShowChangePhotoModal(true)
                    }}
                    className="p-1 rounded-full hover:bg-opacity-10 transition-colors"
                    style={{ 
                      color: theme.colors.textSecondary,
                      backgroundColor: 'transparent'
                    }}
                  >
                    <X size={20} />
                  </button>
                </div>
                <div className="p-6">
                  <p className="text-sm mb-4" style={{ color: theme.colors.textSecondary }}>
                    Para conectar tu cuenta de Google Fotos, necesitarás autorizar el acceso desde tu cuenta de Google.
                  </p>
                  <div className="flex gap-3 justify-end">
                    <button
                      onClick={() => {
                        setShowGooglePhotosModal(false)
                        setShowChangePhotoModal(true)
                      }}
                      className="px-4 py-2 rounded-lg border transition-colors"
                      style={{
                        borderColor: theme.colors.border,
                        backgroundColor: 'transparent',
                        color: theme.colors.text
                      }}
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={() => {
                        alert('Funcionalidad de Google Fotos próximamente disponible. Por ahora, usa "Subir desde el dispositivo" para seleccionar una foto.')
                        setShowGooglePhotosModal(false)
                        setShowChangePhotoModal(true)
                      }}
                      className="px-4 py-2 rounded-lg transition-colors"
                      style={{
                        backgroundColor: theme.colors.primary[500],
                        color: 'white'
                      }}
                    >
                      Conectar
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Modal para tomar foto con cámara */}
          {showCameraModal && (
            <div 
              className="fixed inset-0 bg-black bg-opacity-90 flex items-center justify-center z-50"
              onClick={() => {
                setShowCameraModal(false)
                setShowChangePhotoModal(true)
                if (cameraStreamRef.current) {
                  cameraStreamRef.current.getTracks().forEach(track => track.stop())
                  cameraStreamRef.current = null
                }
              }}
            >
              <div 
                className="rounded-lg shadow-xl border overflow-hidden max-w-md w-full mx-4"
                style={{
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div 
                  className="px-6 py-4 border-b flex items-center justify-between"
                  style={{ borderColor: theme.colors.border }}
                >
                  <h2 
                    className="text-xl font-semibold"
                    style={{ color: theme.colors.text }}
                  >
                    Toma una foto
                  </h2>
                  <button
                    onClick={() => {
                      setShowCameraModal(false)
                      setShowChangePhotoModal(true)
                      if (cameraStreamRef.current) {
                        cameraStreamRef.current.getTracks().forEach(track => track.stop())
                        cameraStreamRef.current = null
                      }
                    }}
                    className="p-1 rounded-full hover:bg-opacity-10 transition-colors"
                    style={{ 
                      color: theme.colors.textSecondary,
                      backgroundColor: 'transparent'
                    }}
                  >
                    <X size={20} />
                  </button>
                </div>
                <div className="p-6">
                  <div className="relative mb-4 rounded-lg overflow-hidden bg-black" style={{ aspectRatio: '4/3' }}>
                    <video
                      ref={cameraVideoRef}
                      autoPlay
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex gap-3 justify-center">
                    <button
                      onClick={() => {
                        setShowCameraModal(false)
                        setShowChangePhotoModal(true)
                        if (cameraStreamRef.current) {
                          cameraStreamRef.current.getTracks().forEach(track => track.stop())
                          cameraStreamRef.current = null
                        }
                      }}
                      className="px-4 py-2 rounded-lg border transition-colors"
                      style={{
                        borderColor: theme.colors.border,
                        backgroundColor: 'transparent',
                        color: theme.colors.text
                      }}
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={capturePhoto}
                      className="px-6 py-2 rounded-full transition-colors flex items-center gap-2"
                      style={{
                        backgroundColor: theme.colors.primary[500],
                        color: 'white'
                      }}
                    >
                      <Camera size={20} />
                      Capturar
            </button>
          </div>
                </div>
              </div>
            </div>
          )}
    </header>
  )
}

export default Header

