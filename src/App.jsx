import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { useEffect } from 'react'
import { LocationProvider } from './contexts/LocationContext'
import { CurrencyProvider } from './contexts/CurrencyContext'
import { ThemeProvider } from './contexts/ThemeContext'
import { AuthProvider } from './contexts/AuthContext'
import { NotificationProvider } from './contexts/NotificationContext'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import MobileAppPrompt from './components/MobileAppPrompt'
import Login from './pages/Login'
import Register from './pages/Register'
import Dashboard from './pages/Dashboard'
import Productos from './pages/Productos'
import Clientes from './pages/Clientes'
import Contactos from './pages/Contactos'
import Ventas from './pages/Ventas'
import VentasHoy from './pages/VentasHoy'
import RealizarVenta from './pages/RealizarVenta'
import Boletas from './pages/Boletas'
import AnularDevolverVenta from './pages/AnularDevolverVenta'
import Reclamos from './pages/Reclamos'
import Correo from './pages/Correo'
import ConfiguracionCorreo from './pages/ConfiguracionCorreo'
import Tareas from './pages/Tareas'
import Reportes from './pages/Reportes'
import Objetivos from './pages/Objetivos'
import ReporteIA from './pages/ReporteIA'
import Cerebro from './pages/Cerebro'
import Marketing from './pages/Marketing'
import ConfiguracionMarketing from './pages/ConfiguracionMarketing'
import AdminPanel from './pages/AdminPanel'
import Placeholder from './pages/Placeholder'
import MigrationDB from './pages/MigrationDB'
import ContabilidadGeneral from './pages/ContabilidadGeneral'
import CuentasPorCobrar from './pages/CuentasPorCobrar'
import CuentasPorPagar from './pages/CuentasPorPagar'
import Tesoreria from './pages/Tesoreria'
import FiscalImpuestos from './pages/FiscalImpuestos'
import FacturacionElectronica from './pages/FacturacionElectronica'
import NotasCreditoDebito from './pages/NotasCreditoDebito'
import Cotizaciones from './pages/Cotizaciones'
import PresentacionDocumentos from './pages/PresentacionDocumentos'
import ListasPrecios from './pages/ListasPrecios'
import Garantias from './pages/Garantias'
import GestionPedidos from './pages/GestionPedidos'
import LogisticaEnvios from './pages/LogisticaEnvios'
import KardexInventarios from './pages/KardexInventarios'
import ControlStock from './pages/ControlStock'
import Almacenes from './pages/Almacenes'
import Tiendas from './pages/Tiendas'
import AutomatizacionCentralizacion from './pages/AutomatizacionCentralizacion'
import Leads from './pages/Leads'
import Oportunidades from './pages/Oportunidades'
import Pipeline from './pages/Pipeline'
import Actividades from './pages/Actividades'
import AvatarBot from './pages/AvatarBot'
import Proveedores from './pages/Proveedores'
import Courriers from './pages/Courriers'
import SolicitudesCompra from './pages/SolicitudesCompra'
import OrdenesCompra from './pages/OrdenesCompra'
import RecepcionControl from './pages/RecepcionControl'
import EvaluacionProveedores from './pages/EvaluacionProveedores'
import OrdenesProduccion from './pages/OrdenesProduccion'
import CocinaPreparacion from './pages/CocinaPreparacion'
import ListasMateriales from './pages/ListasMateriales'
import RutasProcesos from './pages/RutasProcesos'
import Costeo from './pages/Costeo'
import ControlCalidad from './pages/ControlCalidad'
import GestionPersonal from './pages/GestionPersonal'
import TiempoAsistencia from './pages/TiempoAsistencia'
import Nomina from './pages/Nomina'
import TalentoHumano from './pages/TalentoHumano'
import Proyectos from './pages/Proyectos'
import AsignacionRecursos from './pages/AsignacionRecursos'
import ControlCostos from './pages/ControlCostos'
import ReportesGenerales from './pages/ReportesGenerales'
import ReportesFinancieros from './pages/ReportesFinancieros'
import ReportesOperativos from './pages/ReportesOperativos'
import ReportesComerciales from './pages/ReportesComerciales'
import Documentos from './pages/Documentos'
import FlujosAprobacion from './pages/FlujosAprobacion'
import Usuarios from './pages/Usuarios'
import RolesPermisos from './pages/RolesPermisos'
import Auditoria from './pages/Auditoria'
import ParametrosGenerales from './pages/ParametrosGenerales'
import Integraciones from './pages/Integraciones'
import OCRReader from './pages/OCRReader'
import BusinessSelection from './pages/BusinessSelection'
import Calendario from './pages/Calendario'
import Mesas from './pages/Mesas'
import Transferencias from './pages/Transferencias'
import Categorias from './pages/Categorias'
import Marcas from './pages/Marcas'
import InventariosFisicos from './pages/InventariosFisicos'
import AjustesInventario from './pages/AjustesInventario'

function App() {
  const getBasePath = () => {
    if (import.meta.env.VITE_BASE_PATH) {
      return import.meta.env.VITE_BASE_PATH
    }
    if (window.location.hostname.includes('vercel.app') ||
      window.location.hostname.includes('netlify.app') ||
      window.location.hostname.includes('vercel.com')) {
      return '/'
    }
    if (window.location.hostname.includes('github.io')) {
      const pathParts = window.location.pathname.split('/').filter(p => p)
      if (pathParts.length > 0 && pathParts[0] !== '') {
        return `/${pathParts[0]}/`
      }
    }
    return '/'
  }

  const basePath = getBasePath()

  useEffect(() => {
    const saveCurrentPath = () => {
      if (window.location.hostname.includes('github.io')) {
        const currentPath = window.location.pathname
        if (currentPath && !currentPath.includes('index.html') && !currentPath.includes('404.html')) {
          sessionStorage.setItem('ghp_404_redirect', currentPath)
        }
      }
    }
    saveCurrentPath()
    window.addEventListener('popstate', saveCurrentPath)
    return () => {
      window.removeEventListener('popstate', saveCurrentPath)
    }
  }, [])

  useEffect(() => {
    const setViewport = () => {
      const viewport = document.querySelector('meta[name="viewport"]')
      if (viewport) {
        viewport.setAttribute('content', 'width=device-width, initial-scale=1.0, maximum-scale=5.0, user-scalable=yes, viewport-fit=cover, shrink-to-fit=no')
      }
      const isMobile = window.innerWidth <= 768 || /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)
      if (isMobile) {
        document.documentElement.style.setProperty('width', '100%', 'important')
        document.documentElement.style.setProperty('max-width', '100%', 'important')
        document.documentElement.style.setProperty('overflow-x', 'hidden', 'important')
        document.body.style.setProperty('width', '100%', 'important')
        document.body.style.setProperty('max-width', '100%', 'important')
        document.body.style.setProperty('overflow-x', 'hidden', 'important')
      }
    }
    setViewport()
    window.addEventListener('resize', setViewport)
    return () => window.removeEventListener('resize', setViewport)
  }, [])

  return (
    <AuthProvider>
      <ThemeProvider>
        <LocationProvider>
          <CurrencyProvider>
            <NotificationProvider>
              <Router basename={basePath}>
                <Routes>
                  <Route path="/login" element={<Login />} />
                  <Route path="/register" element={<Register />} />
                  <Route path="/setup-business" element={<BusinessSelection />} />
                  <Route
                    path="/*"
                    element={
                      <ProtectedRoute>
                        <Layout>
                          <Routes>
                            <Route path="/" element={<Dashboard />} />
                            <Route path="/finanzas/contabilidad" element={<ContabilidadGeneral />} />
                            <Route path="/finanzas/cuentas-cobrar" element={<CuentasPorCobrar />} />
                            <Route path="/finanzas/cuentas-pagar" element={<CuentasPorPagar />} />
                            <Route path="/finanzas/tesoreria" element={<Tesoreria />} />
                            <Route path="/finanzas/fiscal" element={<FiscalImpuestos />} />
                            <Route path="/ventas/pedidos" element={<Ventas />} />
                            <Route path="/ventas/facturacion" element={<FacturacionElectronica />} />
                            <Route path="/ventas/presentacion" element={<PresentacionDocumentos />} />
                            <Route path="/ventas/notas" element={<NotasCreditoDebito />} />
                            <Route path="/ventas/cotizaciones" element={<Cotizaciones />} />
                            <Route path="/ventas/aprobaciones" element={<Cotizaciones />} />
                            <Route path="/ventas/pedidos-gestion" element={<GestionPedidos />} />
                            <Route path="/ventas/kardex" element={<KardexInventarios />} />
                            <Route path="/ventas/logistica" element={<LogisticaEnvios />} />
                            <Route path="/ventas/facturacion-finanzas" element={<FacturacionElectronica />} />
                            <Route path="/ventas/automatizacion" element={<AutomatizacionCentralizacion />} />
                            <Route path="/ventas/devoluciones" element={<AnularDevolverVenta />} />
                            <Route path="/ventas/garantias" element={<Garantias />} />
                            <Route path="/ventas/reclamos" element={<Reclamos />} />
                            <Route path="/ventas" element={<Ventas />} />
                            <Route path="/ventas/realizar" element={<RealizarVenta />} />
                            <Route path="/ventas/boleta" element={<Boletas />} />
                            <Route path="/ventas/anular-devolver" element={<AnularDevolverVenta />} />
                            <Route path="/crm/leads" element={<Leads />} />
                            <Route path="/crm/oportunidades" element={<Oportunidades />} />
                            <Route path="/crm/pipeline" element={<Pipeline />} />
                            <Route path="/crm/actividades" element={<Actividades />} />
                            <Route path="/crm/avatar-bot" element={<AvatarBot />} />
                            <Route path="/clientes" element={<Clientes />} />
                            <Route path="/contactos" element={<Contactos />} />
                            <Route path="/marketing" element={<Marketing />} />
                            <Route path="/marketing/configuracion" element={<ConfiguracionMarketing />} />
                            <Route path="/marketing/callback" element={<ConfiguracionMarketing />} />
                            <Route path="/correo" element={<Correo />} />
                            <Route path="/correo/configuracion" element={<ConfiguracionCorreo />} />
                            <Route path="/compras/proveedores" element={<Proveedores />} />
                            <Route path="/compras/courriers" element={<Courriers />} />
                            <Route path="/compras/solicitudes" element={<SolicitudesCompra />} />
                            <Route path="/compras/ordenes" element={<OrdenesCompra />} />
                            <Route path="/compras/recepcion" element={<RecepcionControl />} />
                            <Route path="/compras/evaluacion" element={<EvaluacionProveedores />} />
                            <Route path="/productos" element={<Productos />} />
                            <Route path="/inventarios/stock" element={<ControlStock />} />
                            <Route path="/inventarios/almacenes" element={<Almacenes />} />
                            <Route path="/inventarios/tiendas" element={<Tiendas />} />
                            <Route path="/inventarios/logistica" element={<LogisticaEnvios />} />
                            <Route path="/inventarios/transferencias" element={<Transferencias />} />
                            <Route path="/inventarios/categorias" element={<Categorias />} />
                            <Route path="/inventarios/marcas" element={<Marcas />} />
                            <Route path="/inventarios/kardex" element={<KardexInventarios />} />
                            <Route path="/inventarios/fisicos" element={<InventariosFisicos />} />
                            <Route path="/inventarios/ajustes" element={<AjustesInventario />} />
                            <Route path="/produccion/cocina" element={<CocinaPreparacion />} />
                            <Route path="/produccion/ordenes" element={<OrdenesProduccion />} />
                            <Route path="/produccion/bom" element={<ListasMateriales />} />
                            <Route path="/produccion/rutas" element={<RutasProcesos />} />
                            <Route path="/produccion/costeo" element={<Costeo />} />
                            <Route path="/produccion/calidad" element={<ControlCalidad />} />
                            <Route path="/rrhh/personal" element={<GestionPersonal />} />
                            <Route path="/rrhh/asistencia" element={<TiempoAsistencia />} />
                            <Route path="/rrhh/nomina" element={<Nomina />} />
                            <Route path="/rrhh/talento" element={<TalentoHumano />} />
                            <Route path="/tareas" element={<Tareas />} />
                            <Route path="/proyectos/proyectos" element={<Proyectos />} />
                            <Route path="/proyectos/recursos" element={<AsignacionRecursos />} />
                            <Route path="/proyectos/rentabilidad" element={<ControlCostos />} />
                            <Route path="/reportes" element={<Reportes />} />
                            <Route path="/reportes/generales" element={<ReportesGenerales />} />
                            <Route path="/reportes/financieros" element={<ReportesFinancieros />} />
                            <Route path="/reportes/operativos" element={<ReportesOperativos />} />
                            <Route path="/reportes/comerciales" element={<ReportesComerciales />} />
                            <Route path="/reportes/objetivos" element={<Objetivos />} />
                            <Route path="/reportes/ia" element={<ReporteIA />} />
                            <Route path="/configuraciones/cerebro" element={<Cerebro />} />
                            <Route path="/documental/documentos" element={<Documentos />} />
                            <Route path="/documental/versionado" element={<Documentos />} />
                            <Route path="/documental/aprobaciones" element={<FlujosAprobacion />} />
                            <Route path="/admin" element={<AdminPanel />} />
                            <Route path="/admin/usuarios" element={<Usuarios />} />
                            <Route path="/admin/permisos" element={<RolesPermisos />} />
                            <Route path="/admin/auditoria" element={<Auditoria />} />
                            <Route path="/admin/parametros" element={<ParametrosGenerales />} />
                            <Route path="/admin/integraciones" element={<Integraciones />} />
                            <Route path="/admin/migration" element={<MigrationDB />} />
                            <Route path="/reservas/ventas-hoy" element={<VentasHoy />} />
                            <Route path="/reservas/cuartos" element={<Mesas mode="cuartos" />} />
                            <Route path="/reservas/mesas" element={<Mesas mode="mesas" />} />
                            <Route path="/reservas/agendar" element={<Calendario openModalOnLoad={true} />} />
                            <Route path="/reservas/calendario" element={<Calendario />} />
                            <Route path="/herramientas/ocr" element={<OCRReader />} />
                            <Route path="*" element={<Navigate to="/" replace />} />
                          </Routes>
                        </Layout>
                      </ProtectedRoute>
                    }
                  />
                </Routes>
                <MobileAppPrompt />
              </Router>
            </NotificationProvider>
          </CurrencyProvider>
        </LocationProvider>
      </ThemeProvider>
    </AuthProvider>
  )
}

export default App
