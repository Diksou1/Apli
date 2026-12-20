import { useState, useRef, useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useCurrency } from '../contexts/CurrencyContext'
import { useAuth } from '../contexts/AuthContext'
import { isModuleAllowed, getModuleLabel, CATEGORY_MODULES, mapLabelToModuleValue, resolveAccountBusinessType } from '../utils/businessModules'
import { updateProfilePhotoUrl, updateCompanyLogoUrl } from '../services/api'
import { useAppLocation } from '../contexts/LocationContext'
import { updateAlmacen } from '../utils/firebaseUtils'
import { replaceStorageImage, deleteStorageUrl } from '../utils/storageReplace'
import {
  LayoutDashboard,
  Package,
  Users,
  UserPlus,
  ShoppingCart,
  CheckSquare,
  BarChart3,
  Mail,
  X,
  Menu,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  GripVertical,
  Plus,
  FileText,
  XCircle,
  RotateCcw,
  Megaphone,
  Target,
  Brain,
  DollarSign,
  Receipt,
  CreditCard,
  Wallet,
  FileCheck,
  TrendingUp,
  ClipboardList,
  ShoppingBag,
  Warehouse,
  Truck,
  Factory,
  UserCog,
  Clock,
  Briefcase,
  FolderKanban,
  FolderOpen,
  Shield,
  Settings,
  AlertCircle,
  Calendar,
  Phone,
  Video,
  Sparkles,
  Store,
  Building2,
  LogOut,
  Pencil,
  Camera,
  Upload,
  Image as ImageIcon,
  Trash2,
  Layout,
  Ticket,
  Bot
} from 'lucide-react'
import logoIcon from '../assets/apli_logo.png'

const Sidebar = ({ isOpen, setIsOpen, isMobile = false, openMobileAccountPicker = false, onMobileAccountPickerOpened }) => {
  const location = useLocation()
  const navigate = useNavigate()
  const { currency, setCurrency } = useCurrency()
  const { company, user, logout } = useAuth()
  const [arrastrando, setArrastrando] = useState(false)
  const inicioArrastreRef = useRef(null)
  const sidebarRef = useRef(null)
  const [menusAbiertos, setMenusAbiertos] = useState({
    ventas: false,
    reportes: false,
    finanzas: false,
    crm: false,
    compras: false,
    inventarios: false,
    produccion: false,
    rrhh: false,
    proyectos: false,
    documental: false,
    seguridad: false,
    configuraciones: false
  })

  const [submenusAbiertos, setSubmenusAbiertos] = useState({
    'ventas-ventas': false,
    'ventas-preventa': false,
    'ventas-comercial': false,
    'ventas-postventa': false
  })

  const [logoRotation, setLogoRotation] = useState(0)
  const [showProfileModal, setShowProfileModal] = useState(false)
  const [modalType, setModalType] = useState('user') // 'user' o 'company'
  const [showIllustrations, setShowIllustrations] = useState(false)
  const [isCapturing, setIsCapturing] = useState(false)
  const fileInputRef = useRef(null)
  const videoRef = useRef(null)
  const { updateAuthUser, updateCompany } = useAuth()
  const { currentLocation, setCurrentLocation, locations, setLocations } = useAppLocation()
  const [showMobileAccountPicker, setShowMobileAccountPicker] = useState(false)

  useEffect(() => {
    if (openMobileAccountPicker && isMobile) {
      setShowMobileAccountPicker(true)
      onMobileAccountPickerOpened?.()
    }
  }, [openMobileAccountPicker, isMobile, onMobileAccountPickerOpened])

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


  const persistAvatarUpdate = async (avatarUrl, file = null, base64 = null) => {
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
      } else {
        if (currentLocation && currentLocation.id !== 'all') {
          // Actualizar logo de la tienda activa en Firestore
          await updateAlmacen(currentLocation.id, {
            logo_url: finalPhotoUrl,
            foto_url: finalPhotoUrl,
            logo: finalPhotoUrl,
            foto: finalPhotoUrl
          }, company.id);

          // Actualizar localizaciones reactivamente
          const updatedLocations = locations.map(loc => 
            loc.id === currentLocation.id ? { ...loc, logo_url: finalPhotoUrl } : loc
          );
          setLocations(updatedLocations);
          setCurrentLocation({
            ...currentLocation,
            logo_url: finalPhotoUrl
          });
        } else {
          await updateCompanyLogoUrl(company.id, finalPhotoUrl);
          updateCompany({ logo_url: finalPhotoUrl });
        }
      }
      
      if (!(file || base64)) {
        await deleteStorageUrl(oldPhotoUrl)
      }

      setShowProfileModal(false);
      setShowIllustrations(false);
      setIsCapturing(false);
      stopCamera();
    } catch (error) {
      console.error('Error al persistir imagen:', error);
      alert('Error al guardar. Verifica tu conexión.');
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0]
    if (!file) return
    persistAvatarUpdate(null, file)
  }

  const startCamera = async () => {
    try {
      setIsCapturing(true)
      const stream = await navigator.mediaDevices.getUserMedia({ video: true })
      if (videoRef.current) videoRef.current.srcObject = stream
    } catch (err) {
      alert("No se pudo acceder a la cámara")
      setIsCapturing(false)
    }
  }

  const capturePhoto = () => {
    if (!videoRef.current) return
    const canvas = document.createElement('canvas')
    canvas.width = videoRef.current.videoWidth
    canvas.height = videoRef.current.videoHeight
    canvas.getContext('2d').drawImage(videoRef.current, 0, 0)
    const dataUrl = canvas.toDataURL('image/png')
    persistAvatarUpdate(null, null, dataUrl)
  }

  const deleteAvatar = async (e) => {
    e.stopPropagation()
    try {
      if (modalType === 'user' && user?.id) {
        const oldPhotoUrl = user.photo_url;
        await updateProfilePhotoUrl(user.id, 'REMOVE');
        await deleteStorageUrl(oldPhotoUrl);
        updateAuthUser({ photo_url: null })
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
          const oldLogoUrl = company.logo_url;
          await updateCompanyLogoUrl(company.id, 'REMOVE');
          await deleteStorageUrl(oldLogoUrl);
          updateCompany({ logo_url: null })
        }
      }
      setShowProfileModal(false)
    } catch (error) {
      console.error('Error al eliminar:', error)
    }
  }

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      videoRef.current.srcObject.getTracks().forEach(track => track.stop())
    }
  }

  const illustrations = [
    // Hombres
    { id: 1, name: 'Ejecutivo', url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Felix' },
    { id: 2, name: 'Developer', url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Jack' },
    { id: 3, name: 'Creativo', url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Oliver' },
    { id: 4, name: 'Soporte', url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Leo' },
    { id: 5, name: 'Admin', url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Max' },
    { id: 6, name: 'Líder', url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Alex' },
    { id: 7, name: 'Estratega', url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Jace' },
    { id: 8, name: 'Innovador', url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Jasper' },
    
    // Mujeres
    { id: 9, name: 'Ejecutiva', url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Zoe' },
    { id: 10, name: 'Developer F', url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Luna' },
    { id: 11, name: 'Creativa', url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Avery' },
    { id: 12, name: 'Soporte F', url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Misty' },
    { id: 13, name: 'Admin F', url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Sasha' },
    { id: 14, name: 'Líder F', url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Bella' },
    { id: 15, name: 'Estratega F', url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Willow' },
    { id: 16, name: 'Innovadora', url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Jade' }
  ]

  const menuItems = [
    // 0. Dashboard
    { path: '/', icon: LayoutDashboard, label: 'Dashboard' },

    // 1. Stock y Tiendas (Antes Inventarios y Logística)
    {
      path: '/inventarios',
      icon: Warehouse,
      label: 'Stock y Tiendas',
      submenu: [
        { path: '/productos', icon: Package, label: 'Productos' },
        { path: '/inventarios/tiendas', icon: Store, label: 'Tiendas' },
        { path: '/inventarios/almacenes', icon: Warehouse, label: 'Almacenes' },
        { path: '/inventarios/stock', icon: ClipboardList, label: 'Stock Actual' },
        { path: '/inventarios/kardex', icon: FileText, label: 'Kardex' },
        { path: '/inventarios/transferencias', icon: Truck, label: 'Transferencias' }
      ]
    },

    // 2. Punto de Venta (POS)
    {
      path: '/ventas',
      icon: ShoppingCart,
      label: 'Punto de Venta (POS)',
      submenu: [
        { path: '/ventas/realizar', icon: Plus, label: 'Realizar Venta / POS' },
        { path: '/ventas/pedidos', icon: FileText, label: 'Historial de Ventas' },
        { path: '/ventas/facturacion', icon: Receipt, label: 'Facturación Electrónica' },
        { path: '/ventas/boleta', icon: Ticket, label: 'Boleta' },
        { path: '/ventas/presentacion', icon: Layout, label: 'Presentación' },
        { path: '/ventas/notas', icon: FileCheck, label: 'Notas de Crédito y Débito' },
        { path: '/ventas/cotizaciones', icon: FileText, label: 'Cotizaciones' },
        {
          label: 'Postventa',
          icon: XCircle,
          submenu: [
            { path: '/ventas/devoluciones', icon: RotateCcw, label: 'Devoluciones' },
            { path: '/ventas/garantias', icon: CheckSquare, label: 'Garantías' },
            { path: '/ventas/reclamos', icon: AlertCircle, label: 'Reclamos' }
          ]
        }
      ]
    },

    // 3. Reposición y Compras
    {
      path: '/compras',
      icon: ShoppingBag,
      label: 'Reposición y Compras',
      submenu: [
        { path: '/compras/solicitudes', icon: ClipboardList, label: 'Solicitudes de Compra' },
        { path: '/compras/ordenes', icon: FileText, label: 'Órdenes de Compra' },
        { path: '/compras/recepcion', icon: Package, label: 'Recepción y Control' },
        { path: '/compras/proveedores', icon: Users, label: 'Proveedores' },
        { path: '/compras/courriers', icon: Truck, label: 'Courriers' },
        { path: '/compras/evaluacion', icon: CheckSquare, label: 'Evaluación de Proveedores' }
      ]
    },

    // 4. Finanzas y Contabilidad
    {
      path: '/finanzas',
      icon: DollarSign,
      label: 'Finanzas y Contabilidad',
      submenu: [
        { path: '/finanzas/contabilidad', icon: FileCheck, label: 'Contabilidad General' },
        { path: '/finanzas/cuentas-cobrar', icon: TrendingUp, label: 'Cuentas por Cobrar' },
        { path: '/finanzas/cuentas-pagar', icon: CreditCard, label: 'Cuentas por Pagar' },
        { path: '/finanzas/tesoreria', icon: Wallet, label: 'Tesorería' },
        { path: '/finanzas/fiscal', icon: Receipt, label: 'Fiscal / Impuestos' }
      ]
    },

    // 5. Business Intelligence (BI)
    {
      path: '/reportes',
      icon: BarChart3,
      label: 'Business Intelligence',
      submenu: [
        { path: '/reportes/generales', icon: BarChart3, label: 'Dashboard Analítico' },
        { path: '/reportes/comerciales', icon: ShoppingCart, label: 'Análisis de Ventas' },
        { path: '/reportes/financieros', icon: DollarSign, label: 'Estados Financieros' },
        { path: '/reportes/objetivos', icon: Target, label: 'KPIs y Objetivos' },
        { path: '/reportes/ia', icon: Sparkles, label: 'Insights con IA' }
      ]
    },

    // 6. CRM
    {
      path: '/crm',
      icon: UserPlus,
      label: 'CRM',
      submenu: [
        { path: '/crm/leads', icon: UserPlus, label: 'Leads y Prospectos' },
        { path: '/crm/oportunidades', icon: TrendingUp, label: 'Oportunidades' },
        { path: '/crm/pipeline', icon: BarChart3, label: 'Pipeline / Embudo' },
        { path: '/crm/actividades', icon: Calendar, label: 'Actividades' },
        { path: '/crm/avatar-bot', icon: Bot, label: 'Avatar/bot' },
        { path: '/clientes', icon: Users, label: 'Maestro de Clientes' },
        { path: '/marketing', icon: Megaphone, label: 'Marketing y Campañas' },
        { path: '/correo', icon: Mail, label: 'Centro de Mensajes' }
      ]
    },

    // 6.5 Reservas y Citas
    {
      path: '/reservas',
      icon: Calendar,
      label: 'Reservas y Citas',
      submenu: [
        { path: '/reservas/ventas-hoy', icon: TrendingUp, label: 'Ventas de Hoy' },
        { path: '/reservas/calendario', icon: Calendar, label: 'Calendario de Reservas' },
        { path: '/reservas/cuartos', icon: LayoutDashboard, label: 'Gestión de Cuartos', businessOnly: ['hotel'] },
        { path: '/reservas/mesas', icon: LayoutDashboard, label: 'Gestión de Mesas', businessOnly: ['restaurante', 'hotel'] }
      ]
    },

    // 7. Recursos Humanos
    {
      path: '/rrhh',
      icon: UserCog,
      label: 'Recursos Humanos',
      submenu: [
        { path: '/rrhh/personal', icon: Users, label: 'Gestión de Personal' },
        { path: '/rrhh/asistencia', icon: Clock, label: 'Tiempo y Asistencia' },
        { path: '/rrhh/nomina', icon: DollarSign, label: 'Nómina' },
        { path: '/rrhh/talento', icon: Briefcase, label: 'Talento Humano' }
      ]
    },

    // 8. Gestión Documental
    {
      path: '/documental',
      icon: FolderOpen,
      label: 'Gestión Documental',
      submenu: [
        { path: '/documental/documentos', icon: FileText, label: 'Biblioteca Digital' },
        { path: '/documental/aprobaciones', icon: CheckSquare, label: 'Flujos de Firma' }
      ]
    },

    // 9. Producción y Operaciones
    {
      path: '/produccion',
      icon: Factory,
      label: 'Producción',
      submenu: [
        { path: '/produccion/cocina', icon: ClipboardList, label: 'Comandas / Cocina', businessOnly: ['restaurante'] },
        { path: '/produccion/ordenes', icon: ClipboardList, label: 'Órdenes de Producción' },
        { path: '/produccion/bom', icon: FileText, label: 'Listas de Materiales' },
        { path: '/produccion/rutas', icon: Settings, label: 'Rutas de Trabajo' },
        { path: '/produccion/costeo', icon: DollarSign, label: 'Costeo de Productos' },
        { path: '/produccion/calidad', icon: CheckSquare, label: 'Control de Calidad' }
      ]
    },

    // 10. Proyectos y Servicios
    {
      path: '/proyectos',
      icon: FolderKanban,
      label: 'Proyectos y Servicios',
      submenu: [
        { path: '/tareas', icon: CheckSquare, label: 'Tablero de Tareas' },
        { path: '/proyectos/proyectos', icon: FolderKanban, label: 'Gestión de Proyectos' },
        { path: '/proyectos/recursos', icon: Users, label: 'Asignación de Recursos' }
      ]
    },

    // 11. Seguridad y Administración
    {
      path: '/admin',
      icon: Shield,
      label: 'Administración',
      submenu: [
        { path: '/admin', icon: Shield, label: 'Consola de Control' },
        { path: '/admin/usuarios', icon: Users, label: 'Usuarios y Accesos' },
        { path: '/admin/permisos', icon: Settings, label: 'Roles y Permisos' },
        { path: '/admin/auditoria', icon: FileCheck, label: 'Log de Auditoría' },
        { path: '/admin/integraciones', icon: Settings, label: 'Conexiones Externas' }
      ]
    },

    // 12. Configuraciones
    {
      path: '/configuraciones',
      icon: Settings,
      label: 'Configuraciones',
      submenu: [
        { type: 'currency', label: 'Cambiar Moneda' },
        { path: '/configuraciones/cerebro', icon: Brain, label: 'Cerebro IA' }
      ]
    }
  ]

  // Abrir automáticamente los menús según la ruta actual
  useEffect(() => {
    const nuevosMenusAbiertos = {
      ventas: false,
      reportes: false,
      finanzas: false,
      crm: false,
      compras: false,
      inventarios: false,
      produccion: false,
      rrhh: false,
      proyectos: false,
      documental: false,
      reservas: false,
      seguridad: false,
      configuraciones: false
    }

    // Copiar el estado actual de submenús (NO resetear)
    const nuevosSubmenusAbiertos = { ...submenusAbiertos }

    // Detectar qué menú debe estar abierto según la ruta
    if (location.pathname.startsWith('/ventas') ||
      (location.pathname.startsWith('/clientes') && !location.pathname.startsWith('/crm'))) {
      nuevosMenusAbiertos.ventas = true
      // Abrir submenús según la ruta - SOLO ABRIR, nunca cerrar si ya está abierto
      if (location.pathname.startsWith('/ventas/realizar') ||
        location.pathname.startsWith('/ventas/boleta') ||
        location.pathname.startsWith('/ventas/pedidos') ||
        location.pathname.startsWith('/ventas/facturacion') ||
        location.pathname.startsWith('/ventas/presentacion') ||
        location.pathname.startsWith('/ventas/notas') ||
        location.pathname === '/ventas') {
        nuevosSubmenusAbiertos['ventas-ventas'] = true
      }
      if (location.pathname.startsWith('/ventas/cotizaciones')) {
        nuevosSubmenusAbiertos['ventas-preventa'] = true
      }
      if (location.pathname.startsWith('/clientes') ||
        location.pathname.startsWith('/ventas/pedidos-gestion') ||
        location.pathname.startsWith('/ventas/kardex') ||
        location.pathname.startsWith('/ventas/logistica') ||
        location.pathname.startsWith('/ventas/facturacion-finanzas') ||
        location.pathname.startsWith('/ventas/automatizacion')) {
        nuevosSubmenusAbiertos['ventas-comercial'] = true
      }
      if (location.pathname.startsWith('/ventas/devoluciones') ||
        location.pathname.startsWith('/ventas/garantias') ||
        location.pathname.startsWith('/ventas/reclamos') ||
        location.pathname.startsWith('/ventas/anular-devolver')) {
        nuevosSubmenusAbiertos['ventas-postventa'] = true
      }
    }
    if (location.pathname.startsWith('/reportes')) {
      nuevosMenusAbiertos.reportes = true
    }
    if (location.pathname.startsWith('/finanzas')) {
      nuevosMenusAbiertos.finanzas = true
    }
    if (location.pathname.startsWith('/crm') ||
      location.pathname.startsWith('/contactos') ||
      location.pathname.startsWith('/marketing') ||
      location.pathname.startsWith('/correo')) {
      nuevosMenusAbiertos.crm = true
    }
    if (location.pathname.startsWith('/compras')) {
      nuevosMenusAbiertos.compras = true
    }
    if (location.pathname.startsWith('/inventarios') ||
      location.pathname.startsWith('/productos')) {
      nuevosMenusAbiertos.inventarios = true
    }
    if (location.pathname.startsWith('/produccion')) {
      nuevosMenusAbiertos.produccion = true
    }
    if (location.pathname.startsWith('/rrhh')) {
      nuevosMenusAbiertos.rrhh = true
    }
    if (location.pathname.startsWith('/proyectos') ||
      location.pathname.startsWith('/tareas')) {
      nuevosMenusAbiertos.proyectos = true
    }
    if (location.pathname.startsWith('/documental')) {
      nuevosMenusAbiertos.documental = true
    }
    if (location.pathname.startsWith('/reservas')) {
      nuevosMenusAbiertos.reservas = true
    }
    if (location.pathname.startsWith('/admin')) {
      nuevosMenusAbiertos.seguridad = true
    }
    if (location.pathname.startsWith('/configuraciones')) {
      nuevosMenusAbiertos.configuraciones = true
    }

    setMenusAbiertos(nuevosMenusAbiertos)
    setSubmenusAbiertos(nuevosSubmenusAbiertos)
  }, [location.pathname])

  const isActive = (path) => {
    if (!path) return false
    if (path === '/') {
      return location.pathname === '/'
    }
    return location.pathname.startsWith(path)
  }

  // Obtener coordenadas X (mouse o touch)
  const getClientX = (e) => {
    return e.touches ? e.touches[0].clientX : e.clientX
  }

  // Manejar inicio del arrastre (mouse y touch)
  const handleStart = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setArrastrando(true)
    inicioArrastreRef.current = getClientX(e)
    document.body.style.cursor = 'grabbing'
    document.body.style.userSelect = 'none'
    document.body.style.touchAction = 'none'
    document.addEventListener('mousemove', handleMove)
    document.addEventListener('mouseup', handleEnd)
    document.addEventListener('touchmove', handleMove, { passive: false })
    document.addEventListener('touchend', handleEnd)
  }

  // Manejar movimiento del arrastre (mouse y touch)
  const handleMove = (e) => {
    if (!arrastrando || !inicioArrastreRef.current) return

    const currentX = getClientX(e)
    const deltaX = inicioArrastreRef.current - currentX

    // Si se arrastra hacia la izquierda más de 50px, ocultar el sidebar
    if (deltaX > 50 && isOpen) {
      setIsOpen(false)
      setArrastrando(false)
      inicioArrastreRef.current = null
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      document.body.style.touchAction = ''
      document.removeEventListener('mousemove', handleMove)
      document.removeEventListener('mouseup', handleEnd)
      document.removeEventListener('touchmove', handleMove)
      document.removeEventListener('touchend', handleEnd)
      return
    }
  }

  // Manejar fin del arrastre (mouse y touch)
  const handleEnd = () => {
    setArrastrando(false)
    inicioArrastreRef.current = null
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
    document.body.style.touchAction = ''
    document.removeEventListener('mousemove', handleMove)
    document.removeEventListener('mouseup', handleEnd)
    document.removeEventListener('touchmove', handleMove)
    document.removeEventListener('touchend', handleEnd)
  }

  // Limpiar event listeners al desmontar
  useEffect(() => {
    return () => {
      if (arrastrando) {
        handleEnd()
      }
    }
  }, [arrastrando])

  // Prevenir scroll del body cuando el sidebar está abierto en móvil
  useEffect(() => {
    if (isMobile && isOpen) {
      // Guardar el scroll actual
      const scrollY = window.scrollY
      // Prevenir scroll
      document.body.style.position = 'fixed'
      document.body.style.top = `-${scrollY}px`
      document.body.style.width = '100%'
      document.body.style.overflow = 'hidden'

      return () => {
        // Restaurar scroll
        document.body.style.position = ''
        document.body.style.top = ''
        document.body.style.width = ''
        document.body.style.overflow = ''
        window.scrollTo(0, scrollY)
      }
    }
  }, [isMobile, isOpen])

  const ownerAccountOption = locations.find(l => l.id === 'all') || {
    id: 'all',
    name: 'Cuenta de empresa',
    type: 'all'
  }

  const getNavStyle = (active) => {
    if (isMobile) {
      return {
        color: active ? '#6332E7' : '#1f2937',
        backgroundColor: active ? '#F3EDFF' : 'transparent'
      }
    }
    return {
      color: active ? 'var(--color-sidebar-text-active)' : 'var(--color-sidebar-text)',
      backgroundColor: active ? 'var(--color-sidebar-item-active-bg)' : 'transparent'
    }
  }

  const accountPickerOptions = [
    ...(isOwner
      ? [{
          ...ownerAccountOption,
          pickerLabel: company?.razonSocial || company?.nombre || company?.name || 'Cuenta de empresa',
          pickerSubtitle: user?.name ? `Dueño · ${user.name}` : 'Vista consolidada'
        }]
      : []),
    ...locations
      .filter(loc => loc.type !== 'all')
      .map(loc => ({
        ...loc,
        pickerLabel: loc.name,
        pickerSubtitle: 'Sucursal / tienda'
      }))
  ]

  return (
    <>
      {/* Mobile overlay */}
      {isOpen && isMobile && (
        <div
          className="sidebar-overlay fixed inset-0 bg-black bg-opacity-50 touch-manipulation"
          onClick={() => setIsOpen(false)}
          onTouchEnd={(e) => {
            e.preventDefault()
            setIsOpen(false)
          }}
          style={{
            zIndex: 999,
            left: isMobile ? '300px' : '256px'
          }}
          role="button"
          aria-label="Cerrar menú"
        />
      )}

      {/* Sidebar */}
      <aside
        ref={sidebarRef}
        className={`h-full transition-all duration-300 ease-in-out ${isOpen
          ? isMobile ? 'w-[300px]' : 'w-64'
          : 'lg:w-0 w-0'
          } ${isOpen
            ? 'translate-x-0'
            : 'lg:translate-x-0 -translate-x-full'
          } ${!isOpen ? 'lg:overflow-hidden' : ''
          } ${isMobile ? 'text-gray-900' : 'sidebar-gradient text-white'}`}
        style={{
          background: isMobile ? '#ffffff' : 'var(--color-sidebar)',
          // En móvil, siempre usar position fixed (abierto o cerrado)
          // En desktop, usar relative cuando está abierto, fixed cuando está cerrado
          position: isMobile ? 'fixed' : (isOpen ? 'relative' : 'fixed'),
          zIndex: (isMobile && isOpen) ? 1000 : (isMobile ? 30 : 'auto'),
          // Quitar todos los bordes
          border: 'none',
          borderWidth: 0,
          borderStyle: 'none',
          borderColor: 'transparent',
          borderRight: 'none',
          borderLeft: 'none',
          borderTop: 'none',
          borderBottom: 'none',
          outline: 'none',
          // Posicionamiento en móvil
          ...(isMobile ? {
            top: 0,
            left: isOpen ? 0 : '-100%',
            height: '100vh',
            transition: 'left 0.3s ease-in-out',
            boxShadow: isOpen ? '2px 0 8px rgba(0, 0, 0, 0.15)' : 'none'
          } : {}),
          ...(isOpen ? {} : {
            width: '0',
            minWidth: '0',
            maxWidth: '0',
            flexShrink: 0,
            flexGrow: 0,
            flexBasis: '0'
          })
        }}
      >
        {/* Barra de arrastre - lado derecho (solo desktop) */}
        {isOpen && (
          <div
            className="absolute right-0 top-0 bottom-0 w-4 cursor-grab active:cursor-grabbing hover:bg-black/10 transition-colors z-10 group hidden lg:block"
            onMouseDown={handleStart}
            onTouchStart={handleStart}
            title="Arrastra hacia la izquierda para ocultar el menú"
          >
            <div className="absolute right-1 top-1/2 transform -translate-y-1/2 opacity-50 group-hover:opacity-100 transition-opacity">
              <GripVertical size={20} className="text-white" />
            </div>
          </div>
        )}
        <div className={`flex flex-col h-full ${!isOpen ? 'lg:opacity-0 lg:pointer-events-none' : 'opacity-100'
          } transition-opacity duration-300`}>
          {/* Logo y hamburguesa — solo escritorio */}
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
                  style={{ transform: `rotate(${logoRotation}deg)` }}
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
          )}

          {/* Navigation */}
          <nav className={`flex-1 overflow-y-auto scrollbar-hide ${isMobile ? 'px-2 py-3 space-y-1' : 'p-4 space-y-2'}`}>
            {(() => {
              const businessType = resolveAccountBusinessType(company, currentLocation)
              const allowedModules = CATEGORY_MODULES[businessType] || CATEGORY_MODULES.total
              
              return (
                <div className="space-y-4">
                  {/* Perfil de Usuario — escritorio */}
                  {!isMobile && (
                  <div className="flex items-center gap-3 px-4 py-3 mb-2 rounded-xl mx-1 shadow-sm" 
                    style={{ 
                      backgroundColor: 'rgba(255, 255, 255, 0.1)',
                      border: '1px solid rgba(255, 255, 255, 0.2)'
                    }}>
                    <div className="w-10 h-10 rounded-full flex items-center justify-center overflow-hidden flex-shrink-0"
                      style={{ 
                        backgroundColor: 'var(--color-primary-500)',
                        boxShadow: '0 0 10px rgba(0,0,0,0.1)'
                      }}>
                      {user?.photo_url ? (
                        <img src={user.photo_url} alt={user.name} className="w-full h-full object-cover" />
                      ) : (
                        <Users size={20} className="text-white" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-bold truncate leading-tight" style={{ color: 'var(--color-sidebar-text)', opacity: 1 }}>
                          {user?.name || 'Usuario'}
                        </p>
                        <button 
                          onClick={() => {
                            setModalType('user')
                            setShowProfileModal(true)
                          }}
                          className="p-1.5 rounded-lg transition-all active:scale-95 group/edit"
                          style={{ 
                            backgroundColor: 'rgba(255, 255, 255, 0.1)',
                            color: 'var(--color-sidebar-text)'
                          }}
                          title="Editar perfil"
                        >
                          <Pencil size={12} className="opacity-60 group-hover/edit:opacity-100 transition-opacity" />
                        </button>
                      </div>
                      <p className="text-[10px] truncate uppercase tracking-widest mt-0.5 font-bold" style={{ color: 'var(--color-sidebar-text)', opacity: 0.8 }}>
                        {user?.role || 'Admin'}
                      </p>
                    </div>
                  </div>
                  )}

                  {[...menuItems]
                    .filter(item => isModuleAllowed(item.label, businessType))
                    .sort((a, b) => {
                      const mappedA = mapLabelToModuleValue(a.label)
                      const mappedB = mapLabelToModuleValue(b.label)
                      const indexA = allowedModules.indexOf(mappedA)
                      const indexB = allowedModules.indexOf(mappedB)
                      const finalIndexA = indexA === -1 ? 99 : indexA
                      const finalIndexB = indexB === -1 ? 99 : indexB
                      return finalIndexA - finalIndexB
                    })
                    .map((item) => {
                  const Icon = item.icon
                  const active = isActive(item.path)
                  const label = getModuleLabel(item.label, businessType)

                  // Si tiene submenú, renderizar como menú desplegable
                  if (item.submenu) {
                // Verificar si algún subitem o sub-subitem está activo
                const submenuActive = item.submenu.some(sub => {
                  if (sub.path) {
                    return isActive(sub.path)
                  }
                  if (sub.submenu) {
                    return sub.submenu.some(subSub => isActive(subSub.path))
                  }
                  return false
                })

                // Mapear la ruta al key del estado
                const getMenuKey = (path) => {
                  if (path === '/ventas') return 'ventas'
                  if (path === '/reportes') return 'reportes'
                  if (path === '/finanzas') return 'finanzas'
                  if (path === '/crm') return 'crm'
                  if (path === '/compras') return 'compras'
                  if (path === '/inventarios') return 'inventarios'
                  if (path === '/produccion') return 'produccion'
                  if (path === '/rrhh') return 'rrhh'
                  if (path === '/proyectos') return 'proyectos'
                  if (path === '/documental') return 'documental'
                  if (path === '/reservas') return 'reservas'
                  if (path === '/admin') return 'seguridad'
                  if (path === '/configuraciones') return 'configuraciones'
                  return ''
                }

                const menuKey = getMenuKey(item.path)
                const menuAbierto = menuKey ? menusAbiertos[menuKey] || false : false

                return (
                  <div key={item.path}>
                    <button
                      onClick={() => {
                        setMenusAbiertos(prev => ({
                          ...prev,
                          [menuKey]: !prev[menuKey]
                        }))
                      }}
                      className={`w-full flex items-center justify-between px-4 py-3 rounded-lg transition-all duration-200 touch-manipulation ${
                        isMobile
                          ? (active || submenuActive ? 'font-semibold' : 'hover:bg-gray-50')
                          : (active || submenuActive ? 'bg-white shadow-lg' : 'hover:opacity-80')
                      }`}
                      style={getNavStyle(active || submenuActive)}
                    >
                      <div className="flex items-center space-x-3">
                        <Icon size={20} />
                        <span className="font-medium">{label}</span>
                      </div>
                      <ChevronDown
                        size={18}
                        className={`transition-transform duration-200 ${menuAbierto ? 'rotate-180' : ''
                          }`}
                      />
                    </button>

                    {/* Submenú */}
                    {menuAbierto && (
                      <div className="ml-4 mt-2 space-y-1 pl-4">
                        {item.submenu
                          .filter(sub => !sub.businessOnly || sub.businessOnly.includes(businessType))
                          .map((subItem) => {
                          // Si el subitem tiene su propio submenu (nivel 3)
                          if (subItem.submenu) {
                            const subMenuKey = `${menuKey}-${subItem.label.toLowerCase().replace(/\s+/g, '-')}`
                            const subMenuAbierto = submenusAbiertos[subMenuKey] || false
                            const subSubmenuActive = subItem.submenu.some(sub => isActive(sub.path))
                            const subLabel = getModuleLabel(subItem.label, businessType)

                            return (
                              <div key={subItem.label}>
                                <button
                                  onClick={() => {
                                    setSubmenusAbiertos(prev => ({
                                      ...prev,
                                      [subMenuKey]: !prev[subMenuKey]
                                    }))
                                  }}
                                  className={`w-full flex items-center justify-between px-4 py-2 rounded-lg transition-all duration-200 touch-manipulation ${
                                    isMobile
                                      ? (subSubmenuActive ? 'font-semibold' : 'hover:bg-gray-50')
                                      : (subSubmenuActive ? 'shadow-sm' : 'hover:bg-white/10')
                                  }`}
                                  style={getNavStyle(subSubmenuActive)}
                                >
                                  <div className="flex items-center space-x-3">
                                    {subItem.icon && <subItem.icon size={18} />}
                                    <span className="text-sm font-medium">{subLabel}</span>
                                  </div>
                                  <ChevronDown
                                    size={16}
                                    className={`transition-transform duration-200 ${subMenuAbierto ? 'rotate-180' : ''
                                      }`}
                                  />
                                </button>

                                {/* Sub-submenú (nivel 3) */}
                                {subMenuAbierto && (
                                  <div className="ml-4 mt-1 space-y-1 pl-4">
                                    {subItem.submenu.map((subSubItem) => {
                                      const SubSubIcon = subSubItem.icon
                                      const subSubActive = isActive(subSubItem.path)
                                      return (
                                        <Link
                                          key={subSubItem.path}
                                          to={subSubItem.path}
                                          className={`flex items-center space-x-3 px-4 py-2 rounded-lg transition-all duration-200 touch-manipulation ${
                                            isMobile
                                              ? (subSubActive ? 'font-semibold' : 'hover:bg-gray-50')
                                              : (subSubActive ? 'shadow-sm' : 'hover:bg-white/10')
                                          }`}
                                          style={getNavStyle(subSubActive)}
                                          onClick={() => isMobile && setIsOpen(false)}
                                        >
                                          <SubSubIcon size={16} />
                                          <span className="text-xs font-medium">{getModuleLabel(subSubItem.label, businessType)}</span>
                                        </Link>
                                      )
                                    })}
                                  </div>
                                )}
                              </div>
                            )
                          }

                          // Subitem especial: Tema — desactivado (solo Modo Claro)
                          if (subItem.type === 'theme') {
                            return null
                          }

                          // Subitem especial: Moneda
                          if (subItem.type === 'currency') {
                            return (
                              <div key="currency-selector" className="px-4 py-3 mt-1">
                                <p className="text-[10px] text-primary-300 mb-3 font-bold uppercase tracking-widest opacity-80">MONEDA DEL SISTEMA</p>
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => setCurrency('USD')}
                                    className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl border transition-all duration-300 ${
                                      currency === 'USD' 
                                      ? 'bg-white text-primary-800 border-white shadow-lg scale-[1.02]' 
                                      : 'bg-primary-600/20 text-primary-100 border-primary-500/30 hover:bg-primary-600/40'
                                    }`}
                                  >
                                    <DollarSign size={14} className={currency === 'USD' ? 'text-primary-600' : ''} />
                                    <span className="text-[10px] font-bold">USD</span>
                                  </button>
                                  <button
                                    onClick={() => setCurrency('PEN')}
                                    className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl border transition-all duration-300 ${
                                      currency === 'PEN' 
                                      ? 'bg-white text-primary-800 border-white shadow-lg scale-[1.02]' 
                                      : 'bg-primary-600/20 text-primary-100 border-primary-500/30 hover:bg-primary-600/40'
                                    }`}
                                  >
                                    <span className={`text-[10px] font-bold ${currency === 'PEN' ? 'text-primary-600' : ''}`}>S/</span>
                                    <span className="text-[10px] font-bold">PEN</span>
                                  </button>
                                </div>
                              </div>
                            )
                          }

                          // Subitem normal (sin submenu)
                          const SubIcon = subItem.icon
                          const subActive = subItem.path ? isActive(subItem.path) : false
                          return (
                            <Link
                              key={subItem.path}
                              to={subItem.path || '#'}
                              className={`flex items-center space-x-3 px-4 py-2 rounded-lg transition-all duration-200 touch-manipulation ${
                                isMobile
                                  ? (subActive ? 'font-semibold' : 'hover:bg-gray-50')
                                  : (subActive ? 'shadow-sm' : 'hover:bg-white/10')
                              }`}
                              style={getNavStyle(subActive)}
                              onClick={() => isMobile && setIsOpen(false)}
                            >
                              {SubIcon && <SubIcon size={18} />}
                              <span className="text-sm font-medium">{getModuleLabel(subItem.label, businessType)}</span>
                            </Link>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              }

              // Renderizar como enlace normal si no tiene submenú
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex items-center space-x-3 px-4 py-3 rounded-lg transition-all duration-200 touch-manipulation ${
                    isMobile
                      ? (active ? 'font-semibold' : 'hover:bg-gray-50')
                      : (active ? 'bg-white shadow-lg' : 'hover:opacity-80')
                  }`}
                  style={getNavStyle(active)}
                  onClick={() => isMobile && setIsOpen(false)}
                >
                  <Icon size={20} />
                  <span className="font-medium">{label}</span>
                </Link>
                      )
                    })}
                </div>
              )
            })()}
          </nav>

          {/* Footer */}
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
                        className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors ${
                          currentLocation?.id === 'all' ? 'bg-purple-50' : 'hover:bg-white'
                        }`}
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
                          className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors ${
                            isActive ? 'bg-purple-50' : 'hover:bg-white'
                          }`}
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
          )}
        </div>
      </aside>

      {/* Modal de Perfil - Cambio de Foto */}
      {showProfileModal && (
        <div className="fixed inset-0 z-[3000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md transition-all duration-500 ease-in-out">
          <input 
            type="file" 
            ref={fileInputRef} 
            className="hidden" 
            accept="image/*" 
            onChange={handleFileUpload} 
          />
          <div className="bg-white rounded-[40px] w-full max-w-md overflow-hidden shadow-2xl transform transition-all animate-in fade-in zoom-in duration-300">
            {/* Header */}
            <div className="flex items-center justify-between p-8 pb-4">
              <h3 className="text-2xl font-black text-gray-800 tracking-tight">
                {modalType === 'user' ? 'Cambia tu foto de perfil' : 'Cambia el logo de la Tienda'}
              </h3>
              <button 
                onClick={() => {
                  stopCamera()
                  setIsCapturing(false)
                  setShowProfileModal(false)
                }}
                className="p-2.5 hover:bg-gray-100 rounded-full transition-colors group"
              >
                <X size={24} className="text-gray-400 group-hover:text-gray-600 transition-colors" />
              </button>
            </div>

            {/* Content */}
            <div className="p-8 pt-2">
              {/* Profile Preview - Estilo Screenshot */}
              <div className="relative w-40 h-40 mx-auto mb-10">
                <div className="w-full h-full rounded-full border-[6px] border-primary-50 p-1.5 bg-white shadow-xl overflow-hidden relative group">
                   {isCapturing ? (
                     <video 
                       ref={videoRef} 
                       autoPlay 
                       playsInline 
                       className="w-full h-full object-cover rounded-full scale-x-[-1]"
                     />
                   ) : modalType === 'user' ? (
                     user?.photo_url ? (
                       <img src={user.photo_url} alt="Preview" className="w-full h-full object-cover rounded-full" />
                     ) : (
                       <div className="w-full h-full bg-primary-50 rounded-full flex items-center justify-center">
                         <Users size={56} className="text-primary-300" />
                       </div>
                     )
                   ) : (
                     (currentLocation && currentLocation.id !== 'all' ? currentLocation.logo_url : company?.logo_url) ? (
                       <img src={currentLocation && currentLocation.id !== 'all' ? currentLocation.logo_url : company.logo_url} alt="Preview" className="w-full h-full object-contain rounded-full bg-white" />
                     ) : (
                       <div className="w-full h-full bg-primary-50 rounded-full flex items-center justify-center">
                         <Store size={56} className="text-primary-300" />
                       </div>
                     )
                   )}
                </div>
                
                {/* Botón Borrar (Rojo) */}
                <button 
                  onClick={deleteAvatar}
                  className="absolute -top-1 -right-1 w-10 h-10 bg-red-500 text-white rounded-full flex items-center justify-center shadow-lg border-4 border-white hover:bg-red-600 transition-all hover:scale-110 active:scale-95 z-10"
                >
                  <Trash2 size={16} />
                </button>
                
                {/* Botón Acción (Cámara o Capturar) */}
                {isCapturing ? (
                  <button 
                    onClick={async () => {
                      const photo = capturePhoto();
                      await persistAvatarUpdate(photo);
                      setIsCapturing(false);
                      setShowProfileModal(false);
                    }}
                    className="absolute -bottom-1 -right-1 w-10 h-10 bg-green-500 text-white rounded-full flex items-center justify-center shadow-lg border-4 border-white hover:bg-green-600 transition-all hover:scale-110 active:scale-95 z-10"
                  >
                    <CheckSquare size={16} />
                  </button>
                ) : (
                  <button 
                    onClick={startCamera}
                    className="absolute -bottom-1 -right-1 w-10 h-10 bg-primary-500 text-white rounded-full flex items-center justify-center shadow-lg border-4 border-white hover:bg-primary-600 transition-all hover:scale-110 active:scale-95 z-10"
                  >
                    <Camera size={16} />
                  </button>
                )}
              </div>

              {/* Options Grid - Diseño 2x1 */}
              <div className="grid grid-cols-2 gap-5">
                <button 
                  onClick={() => setShowIllustrations(true)}
                  className="flex flex-col items-center justify-center gap-4 p-7 rounded-[32px] border-2 border-gray-50 bg-gray-50/50 hover:bg-primary-50 hover:border-primary-100 transition-all group"
                >
                  <div className="w-14 h-14 rounded-2xl bg-white flex items-center justify-center text-primary-500 shadow-md group-hover:scale-110 group-hover:rotate-6 transition-all">
                    <Sparkles size={28} />
                  </div>
                  <span className="text-[11px] font-black text-gray-500 group-hover:text-primary-700 tracking-wide">Explorar ilustraciones</span>
                </button>

                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center justify-center gap-4 p-7 rounded-[32px] border-2 border-gray-50 bg-gray-50/50 hover:bg-primary-50 hover:border-primary-100 transition-all group"
                >
                  <div className="w-14 h-14 rounded-2xl bg-white flex items-center justify-center text-primary-500 shadow-md group-hover:scale-110 group-hover:-rotate-6 transition-all">
                    <Upload size={28} />
                  </div>
                  <span className="text-[11px] font-black text-gray-500 group-hover:text-primary-700 tracking-wide">Subir desde dispositivo</span>
                </button>

                <button 
                  onClick={isCapturing ? capturePhoto : startCamera}
                  className="col-span-2 flex flex-col items-center justify-center gap-4 p-8 rounded-[32px] border-2 border-gray-50 bg-gray-50/50 hover:bg-primary-50 hover:border-primary-100 transition-all group"
                >
                  <div className="w-14 h-14 rounded-2xl bg-white flex items-center justify-center text-primary-500 shadow-md group-hover:scale-110 transition-all">
                    <Camera size={28} />
                  </div>
                  <span className="text-[11px] font-black text-gray-500 group-hover:text-primary-700 tracking-wide">
                    {isCapturing ? 'Tomar ahora' : 'Toma una foto'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Secundario - Ilustraciones */}
      {showIllustrations && (
        <div className="fixed inset-0 z-[4000] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm transition-all">
          <div className="bg-white rounded-[40px] w-full max-w-2xl overflow-hidden shadow-2xl animate-in slide-in-from-bottom-10 duration-300">
            <div className="flex items-center justify-between p-8">
              <h3 className="text-2xl font-black text-gray-800">Selecciona una ilustración</h3>
              <button 
                onClick={() => setShowIllustrations(false)}
                className="p-2 hover:bg-gray-100 rounded-full"
              >
                <X size={24} className="text-gray-400" />
              </button>
            </div>
            <div className="p-8 pt-0 grid grid-cols-2 md:grid-cols-4 gap-6 overflow-y-auto max-h-[60vh]">
              {illustrations.map((ill) => (
                <button 
                  key={ill.id}
                  onClick={async () => {
                    await persistAvatarUpdate(ill.url)
                    setShowIllustrations(false)
                    setShowProfileModal(false)
                  }}
                  className="flex flex-col items-center gap-3 p-4 rounded-3xl border-2 border-gray-50 hover:border-primary-500 hover:bg-primary-50 transition-all group"
                >
                  <div className="w-20 h-20 rounded-2xl bg-white shadow-sm overflow-hidden group-hover:scale-110 transition-transform">
                    <img src={ill.url} alt={ill.name} className="w-full h-full object-contain" />
                  </div>
                  <span className="text-xs font-bold text-gray-600 group-hover:text-primary-700">{ill.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default Sidebar

