import { useState, useEffect, useRef } from 'react'
import { Sparkles, Users, 
  DollarSign, 
  TrendingUp, 
  ShoppingCart,
  ArrowUpRight,
  ArrowDownRight,
  AlertCircle,
  CheckCircle,
  FileText,
  Send,
  XCircle,
  Calendar,
  Download,
  ChevronLeft,
  ChevronRight,
  Search,
  X
} from 'lucide-react'
import AIChatPanel from '../components/AIChatPanel'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell, PieChart, Pie, LineChart, Line, AreaChart, Area, ComposedChart, ErrorBar } from 'recharts'
import { useCurrency } from '../contexts/CurrencyContext'
import { getNetworkTime, getLastMonths, formatDate, getCurrentDateSync } from '../utils/dateUtils'
import { getVentas } from '../utils/firebaseUtils'
import { format, startOfMonth, endOfMonth, addMonths, subMonths, startOfWeek, endOfWeek, eachDayOfInterval, isSameMonth, isSameDay, isWithinInterval, parseISO, isAfter, isValid } from 'date-fns'
import { es } from 'date-fns/locale'

/** Convierte string YYYY-MM-DD / Date / timestamp a Date válido, o null */
const toSafeDate = (value) => {
  if (!value && value !== 0) return null
  if (value instanceof Date) return isValid(value) ? value : null
  if (typeof value === 'number') {
    const d = new Date(value)
    return isValid(d) ? d : null
  }
  if (typeof value === 'string') {
    const raw = value.trim()
    if (!raw) return null
    try {
      const d = /^\d{4}-\d{2}-\d{2}/.test(raw) ? parseISO(raw.slice(0, 10)) : new Date(raw)
      return isValid(d) ? d : null
    } catch {
      return null
    }
  }
  if (typeof value?.toDate === 'function') {
    try {
      const d = value.toDate()
      return isValid(d) ? d : null
    } catch {
      return null
    }
  }
  return null
}

const formatSafe = (value, pattern, options) => {
  const d = toSafeDate(value)
  if (!d) return ''
  try {
    return format(d, pattern, options)
  } catch {
    return ''
  }
}

/** Fecha local YYYY-MM-DD (evita desfase de toISOString/UTC) */
const toLocalYmd = (value) => {
  const d = toSafeDate(value)
  if (!d) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const nombreVendedor = (venta) => {
  const raw =
    venta?.vendedor ||
    venta?.vendedorNombre ||
    venta?.nombreVendedor ||
    venta?.usuario ||
    venta?.userName ||
    ''
  const name = String(raw).trim()
  return name || 'Sin asignar'
}

/** Normaliza tipoComprobante → FA | BO | NV | NC | ND */
const tipoComprobanteKey = (venta) => {
  const raw = String(
    venta?.tipoComprobante ||
    venta?.tipo ||
    venta?.tipoDoc ||
    venta?.comprobanteTipo ||
    ''
  )
  const t = raw
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()

  // Convertida desde Nota de Venta en Boleta/Factura overlay
  if (venta?.convertidoABoletaEn || venta?.convertidoDesde) {
    if (t.includes('FACTURA') || String(venta?.convertidoA || '').toUpperCase().includes('FACTURA')) return 'FA'
    if (t.includes('BOLETA') || venta?.convertidoABoletaEn) return 'BO'
  }

  // Serie típica SUNAT: F### = factura, B### = boleta
  const serie = String(venta?.serie || venta?.serieComprobante || venta?.numeroComprobante || '').toUpperCase()
  if (/^F\w*/.test(serie) || serie.includes('FACTURA')) return 'FA'
  if (/^B\w*/.test(serie) || serie.includes('BOLETA')) return 'BO'

  if (!t) return 'NV'
  if (t === 'FA' || t === 'F' || t === 'FE' || t.includes('FACTURA')) return 'FA'
  if (t === 'BO' || t === 'B' || t === 'BE' || t.includes('BOLETA')) return 'BO'
  if (t === 'NC' || t.includes('CREDITO')) return 'NC'
  if (t === 'ND' || t.includes('DEBITO') || t.includes('DEVOL')) return 'ND'
  // Nota de venta: evitar que "VENTA" genérico lo atrape todo
  if (t === 'NV' || t === 'NOTA VENTA' || t.includes('NOTA DE VENTA') || t.includes('NOTA VENTA')) return 'NV'
  if (t.includes('NOTA') && t.includes('VENTA')) return 'NV'
  return 'NV'
}

const labelTipoComprobante = (key) => {
  if (key === 'FA') return 'Factura'
  if (key === 'BO') return 'Boleta'
  if (key === 'NV') return 'Nota de Venta'
  if (key === 'NC') return 'Nota de Crédito'
  if (key === 'ND') return 'Nota de Débito'
  return key
}

const ventaCoincideUbicacion = (venta, loc) => {
  if (!loc || loc.id === 'all' || loc.id === 'Todos') return true
  const pick = (v) => {
    if (v == null || v === '') return null
    if (typeof v === 'object') return v.id || v.nombre || v.name || null
    return v
  }
  const candidates = [
    venta?.local,
    venta?.localId,
    venta?.tiendaId,
    venta?.tienda_id,
    venta?.almacen,
    venta?.almacenId,
    venta?.ubicacion
  ]
    .map(pick)
    .filter(Boolean)
    .map((x) => String(x).trim().toLowerCase())
  // Sin local en la venta: no excluir (historial tampoco filtra por tienda)
  if (candidates.length === 0) return true
  const locKeys = [loc.id, loc.name, loc.nombre]
    .filter(Boolean)
    .map((x) => String(x).trim().toLowerCase())
  // "Principal" / "PRINCIPAL" ↔ nombre de tienda que contenga principal
  const fuzzy = (a, b) =>
    a === b ||
    a.includes(b) ||
    b.includes(a) ||
    (a.includes('principal') && b.includes('principal'))
  if (candidates.some((c) => locKeys.some((l) => fuzzy(c, l)))) return true
  // POS / facturación a menudo guardan local="PRINCIPAL" en vez del id real de la tienda
  const ventaEsPrincipal = candidates.some(
    (c) => c === 'principal' || c === 'almacen principal' || c === 'almacén principal'
  )
  if (ventaEsPrincipal) return true
  return false
}

/** Muestra YYYY-MM-DD como dd/MM/yyyy sin parseISO (evita -1 día en Perú) */
const ymdToDmy = (ymd) => {
  if (!ymd || typeof ymd !== 'string') return ''
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return formatSafe(ymd, 'dd/MM/yyyy') || String(ymd)
  return `${m[3]}/${m[2]}/${m[1]}`
}
import { useAuth } from '../contexts/AuthContext'
import { resolveAccountBusinessType } from '../utils/businessModules'
import { useAppLocation } from '../contexts/LocationContext'
import { TAX_REGIMES } from '../utils/taxConstants'
import { getSunatDeadline } from '../utils/fiscalUtils'
import jsPDF from 'jspdf'

const descargarArchivo = (blob, nombre) => {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const escHtml = (v) => String(v ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')

const numExcel = (n) => {
  const x = Number(n) || 0
  return x.toFixed(2).replace('.', ',')
}

const WelcomeBurst = ({ name }) => {
  const prefix = 'Bienvenidos a '
  const label = String(name || '').trim()
  const full = prefix + label
  const [shown, setShown] = useState(0)

  useEffect(() => {
    setShown(0)
    if (!full.trim()) return undefined
    let i = 0
    const id = setInterval(() => {
      i += 1
      setShown(i)
      if (i >= full.length) clearInterval(id)
    }, 40)
    return () => clearInterval(id)
  }, [full])

  return (
    <p
      id="apli-dash-welcome"
      className="apli-welcome-line text-xl md:text-2xl font-medium mb-2"
      style={{ color: 'var(--color-text-secondary)' }}
    >
      {full.slice(0, shown).split('').map((ch, idx) => (
        <span
          key={`${full}-${idx}`}
          className={'apli-welcome-letter' + (idx >= prefix.length ? ' apli-welcome-name' : '')}
        >
          {ch === ' ' ? '\u00a0' : ch}
        </span>
      ))}
    </p>
  )
}

// Componente de Calendario Mensual
const CalendarMonth = ({ month, fechaInicio, fechaFin, onDateClick, currentDate }) => {
  const monthStart = startOfMonth(month)
  const monthEnd = endOfMonth(month)
  const calendarStart = startOfWeek(monthStart, { weekStartsOn: 0 })
  const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 0 })
  const days = eachDayOfInterval({ start: calendarStart, end: calendarEnd })

  const diasSemana = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

  const isInRange = (date) => {
    const start = toSafeDate(fechaInicio)
    const end = toSafeDate(fechaFin)
    if (!start || !end) return false
    try {
      return isWithinInterval(date, { start, end })
    } catch {
      return false
    }
  }

  const isStartDate = (date) => {
    const start = toSafeDate(fechaInicio)
    if (!start) return false
    return isSameDay(date, start)
  }

  const isEndDate = (date) => {
    const end = toSafeDate(fechaFin)
    if (!end) return false
    return isSameDay(date, end)
  }

  const isFutureDate = (date) => {
    if (!currentDate) return false
    const hoy = new Date(currentDate)
    hoy.setHours(23, 59, 59, 999)
    return date > hoy
  }

  return (
    <div className="w-full">
      <div className="grid grid-cols-7 gap-1 mb-2">
        {diasSemana.map((dia) => (
          <div key={dia} className="text-center text-xs font-semibold py-2" style={{ color: 'var(--color-text-secondary)' }}>
            {dia}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((day, idx) => {
          const isCurrentMonth = isSameMonth(day, month)
          const inRange = isInRange(day)
          const isStart = isStartDate(day)
          const isEnd = isEndDate(day)
          const isFuture = isFutureDate(day)

          const getDayStyle = () => {
            if (isStart || isEnd) {
              return { backgroundColor: '#2563eb', color: '#ffffff' }
            }
            if (inRange) {
              return { backgroundColor: 'rgba(59, 130, 246, 0.2)' }
            }
            if (!isCurrentMonth || isFuture) {
              return { color: 'var(--color-text-secondary)', opacity: 0.5 }
            }
            return { color: 'var(--color-text)' }
          }

          return (
            <button
              key={idx}
              onClick={() => !isFuture && onDateClick(day)}
              disabled={isFuture}
              className={`
                h-10 text-sm rounded-lg transition-colors
                ${isStart || isEnd ? 'font-semibold' : ''}
                ${isStart && isEnd ? 'rounded-full' : ''}
                ${isFuture ? 'cursor-not-allowed' : 'cursor-pointer'}
              `}
              style={getDayStyle()}
            >
              {format(day, 'd')}
            </button>
          )
        })}
      </div>
    </div>
  )
}

const Dashboard = () => {
  const { currentLocation, locations } = useAppLocation();
  const { formatCurrency, convertValue } = useCurrency()
  const { company } = useAuth()
  const [ventas, setVentas] = useState([])
  const [loading, setLoading] = useState(true)
  const [currentDate, setCurrentDate] = useState(new Date())
  const [tipoGrafico, setTipoGrafico] = useState('Barras (Vertical / Horizontal)')
  
  // Estado para el rango de fechas seleccionado (inicializado como null hasta obtener fecha de red)
  const [fechaInicio, setFechaInicio] = useState(null)
  const [fechaFin, setFechaFin] = useState(null)
  const [fechasInicializadas, setFechasInicializadas] = useState(false)
  
  // Estado para el calendario
  const [showCalendar, setShowCalendar] = useState(false)
  const [tempFechaInicio, setTempFechaInicio] = useState(null)
  const [tempFechaFin, setTempFechaFin] = useState(null)
  const [currentMonthLeft, setCurrentMonthLeft] = useState(new Date())
  const [currentMonthRight, setCurrentMonthRight] = useState(addMonths(new Date(), 1))
  const [lastSelectedMonth, setLastSelectedMonth] = useState(null)
  const [selectingStart, setSelectingStart] = useState(true)
  const calendarRef = useRef(null)
  
  // Estado para ubicaciones
  const [ubicacionSeleccionada, setUbicacionSeleccionada] = useState('Todos')

  // Cargar ventas desde Firebase (refrescar al volver a la pestaña / cambiar tienda)
  useEffect(() => {
    let cancelled = false
    const loadVentas = async () => {
      try {
        const ventasData = await getVentas()
        if (!cancelled) setVentas(ventasData)
      } catch (error) {
        console.error('Error al cargar ventas:', error)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    loadVentas()
    const onVis = () => {
      if (document.visibilityState === 'visible') loadVentas()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [currentLocation?.id])

  // Fechas por defecto: mes en curso (día 1 → hoy local). No resetear el rango cada minuto.
  useEffect(() => {
    const initFechas = async () => {
      try {
        const networkDate = await getNetworkTime()
        setCurrentDate(networkDate)
        const primerDiaMes = new Date(networkDate.getFullYear(), networkDate.getMonth(), 1)
        setFechaInicio(toLocalYmd(primerDiaMes))
        setFechaFin(toLocalYmd(networkDate))
        setFechasInicializadas(true)
        setCurrentMonthLeft(startOfMonth(networkDate))
        setCurrentMonthRight(startOfMonth(addMonths(networkDate, 1)))
      } catch (error) {
        console.error('Error al obtener fecha de la red:', error)
        const hoy = new Date()
        const primerDiaMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1)
        setFechaInicio(toLocalYmd(primerDiaMes))
        setFechaFin(toLocalYmd(hoy))
        setFechasInicializadas(true)
      }
    }
    initFechas()
    const tick = setInterval(async () => {
      try {
        setCurrentDate(await getNetworkTime())
      } catch {
        setCurrentDate(new Date())
      }
    }, 60000)
    return () => clearInterval(tick)
  }, [])

  // No filtrar hasta que las fechas estén inicializadas
  if (!fechasInicializadas || !fechaInicio || !fechaFin) {
    console.log('⏳ Esperando inicialización de fechas...')
    // Retornar array vacío hasta que las fechas estén listas
    var ventasFiltradas = []
  } else {
    // Log inicial para ver qué fechas se están usando
    const ventasAnuladas = ventas.filter(v => v.estado === 'Anulada')
    console.log('🔍 Iniciando filtro de ventas:', {
      fechaInicio,
      fechaFin,
      totalVentas: ventas.length,
      ventasAnuladas: ventasAnuladas.length,
      ventasAnuladasDetalle: ventasAnuladas.map(v => ({
        id: v.id,
        fecha: v.fecha,
        total: v.total,
        estado: v.estado
      })),
      ventas: ventas.map(v => ({ 
        id: v.id, 
        fecha: v.fecha, 
        total: v.total,
        estado: v.estado,
        tipoFecha: typeof v.fecha
      }))
    })

    // Filtrar ventas por rango de fechas seleccionado usando el campo 'fecha' de Firestore
    // IMPORTANTE: Excluir ventas anuladas del cálculo
    var ventasFiltradas = ventas.filter(venta => {
      // Excluir ventas anuladas
      if (venta.estado === 'Anulada') {
        return false
      }
      
      // Misma regla que Historial: con "Todos" no filtrar por tienda.
      // (el header puede tener una tienda cuyo id ≠ local "PRINCIPAL" de la venta)
      if (ubicacionSeleccionada !== 'Todos') {
        const locAlias = {
          id: ubicacionSeleccionada,
          name: ubicacionSeleccionada,
          nombre: ubicacionSeleccionada
        }
        const loc = currentLocation?.id && currentLocation.id !== 'all'
          ? currentLocation
          : locAlias
        if (!ventaCoincideUbicacion(venta, loc) && !ventaCoincideUbicacion(venta, locAlias)) {
          return false
        }
      }
      
      // Usar el campo 'fecha' que se guarda en Firestore, NO createdAt ni updatedAt
      if (!venta.fecha) {
        console.warn('Venta sin campo fecha:', venta.id)
        return false
      }
      
      // Normalizar la fecha de la venta (puede venir en diferentes formatos)
      let fechaVenta = venta.fecha
      let fechaVentaNormalizada = null
      
      // Si es string, asegurarse de que esté en formato YYYY-MM-DD
      if (typeof fechaVenta === 'string') {
        // Si tiene hora (formato ISO), tomar solo la parte de la fecha
        if (fechaVenta.includes('T')) {
          fechaVenta = fechaVenta.split('T')[0]
        }
        // Si tiene espacios, tomar solo la parte antes del espacio
        if (fechaVenta.includes(' ')) {
          fechaVenta = fechaVenta.split(' ')[0]
        }
        // Validar y normalizar formato YYYY-MM-DD
        const fechaMatch = fechaVenta.match(/^(\d{4})-(\d{2})-(\d{2})/)
        if (fechaMatch) {
          const [, year, month, day] = fechaMatch
          // Asegurar formato correcto con padding de ceros
          fechaVentaNormalizada = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
        } else {
          console.warn('Formato de fecha inválido:', fechaVenta, 'en venta:', venta.id)
          return false
        }
      } else if (fechaVenta?.toDate) {
        // Si es un Timestamp de Firestore (no debería pasar si se guarda como string)
        const date = fechaVenta.toDate()
        const year = date.getFullYear()
        const month = String(date.getMonth() + 1).padStart(2, '0')
        const day = String(date.getDate()).padStart(2, '0')
        fechaVentaNormalizada = `${year}-${month}-${day}`
      } else if (fechaVenta instanceof Date) {
        // Si es un objeto Date
        const year = fechaVenta.getFullYear()
        const month = String(fechaVenta.getMonth() + 1).padStart(2, '0')
        const day = String(fechaVenta.getDate()).padStart(2, '0')
        fechaVentaNormalizada = `${year}-${month}-${day}`
      } else {
        console.warn('Tipo de fecha no reconocido:', typeof fechaVenta, 'en venta:', venta.id)
        return false
      }
      
      // Asegurar que fechaInicio y fechaFin también estén en formato YYYY-MM-DD correcto
      // Normalizar también las fechas de inicio y fin para asegurar consistencia
      let fechaInicioNormalizada = fechaInicio
      let fechaFinNormalizada = fechaFin
      
      // Validar formato de fechaInicio
      if (fechaInicioNormalizada && typeof fechaInicioNormalizada === 'string') {
        const inicioMatch = fechaInicioNormalizada.match(/^(\d{4})-(\d{2})-(\d{2})/)
        if (inicioMatch) {
          const [, year, month, day] = inicioMatch
          fechaInicioNormalizada = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
        }
      }
      
      // Validar formato de fechaFin
      if (fechaFinNormalizada && typeof fechaFinNormalizada === 'string') {
        const finMatch = fechaFinNormalizada.match(/^(\d{4})-(\d{2})-(\d{2})/)
        if (finMatch) {
          const [, year, month, day] = finMatch
          fechaFinNormalizada = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
        }
      }
      
      // Comparar fechas en formato YYYY-MM-DD (comparación lexicográfica funciona para este formato)
      // IMPORTANTE: Solo incluir si la fecha está estrictamente dentro del rango
      // Validar que todas las fechas estén normalizadas antes de comparar
      if (!fechaVentaNormalizada || !fechaInicioNormalizada || !fechaFinNormalizada) {
        console.warn('Fechas no normalizadas correctamente:', {
          fechaVenta: fechaVentaNormalizada,
          fechaInicio: fechaInicioNormalizada,
          fechaFin: fechaFinNormalizada
        })
        return false
      }
      
      // Extraer año y mes de las fechas para validación adicional
      const [ventaYear, ventaMonth] = fechaVentaNormalizada.split('-').map(Number)
      const [inicioYear, inicioMonth] = fechaInicioNormalizada.split('-').map(Number)
      const [finYear, finMonth] = fechaFinNormalizada.split('-').map(Number)
      
      // Validación estricta: la venta debe estar en el mismo mes que el rango seleccionado
      // Esto previene que ventas de meses anteriores se cuenten
      const estaEnRango = fechaVentaNormalizada >= fechaInicioNormalizada && fechaVentaNormalizada <= fechaFinNormalizada
      
      // Validación adicional: asegurar que el mes de la venta esté dentro del rango de meses del filtro
      // Si el rango abarca múltiples meses, verificar que la venta esté en alguno de esos meses
      const mesesEnRango = []
      let currentDate = new Date(inicioYear, inicioMonth - 1, 1)
      const endDate = new Date(finYear, finMonth - 1, 1)
      while (currentDate <= endDate) {
        mesesEnRango.push(`${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}`)
        currentDate = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1)
      }
      const mesVenta = `${ventaYear}-${String(ventaMonth).padStart(2, '0')}`
      const mesValido = mesesEnRango.includes(mesVenta)
      
      // Solo incluir si está en el rango Y el mes es válido
      const resultadoFinal = estaEnRango && mesValido
      
      // Log detallado para debugging
      if (resultadoFinal) {
        console.log(`✅ Venta ${venta.id} incluida:`, {
          fechaVentaOriginal: venta.fecha,
          fechaVentaNormalizada,
          mesVenta,
          fechaInicio: fechaInicioNormalizada,
          fechaFin: fechaFinNormalizada,
          mesesEnRango,
          total: venta.total
        })
      } else if (!mesValido && estaEnRango) {
        // Si está en el rango pero el mes no es válido, es un problema
        console.warn(`⚠️ Venta ${venta.id} en rango pero mes inválido:`, {
          fechaVentaOriginal: venta.fecha,
          fechaVentaNormalizada,
          mesVenta,
          mesesEnRango,
          total: venta.total
        })
      }
      
      return resultadoFinal
    })
  }

  // Calcular estadísticas de comprobantes (solo para el rango seleccionado)
  const comprobantesStats = {
    rechazados: 0,
    enviados: 0,
    noGenerados: 0,
    generados: 0,
    aceptados: ventasFiltradas.filter(v => v.estado === 'Completada').length
  }

  // Ventas por vendedor real (campo vendedor), no por cliente
  const ventasPorVendedor = ventasFiltradas.reduce((acc, venta) => {
    const vendedor = nombreVendedor(venta)
    if (!acc[vendedor]) {
      acc[vendedor] = 0
    }
    acc[vendedor] += parseFloat(venta.total) || 0
    return acc
  }, {})

  let ventasPorVendedorData = Object.entries(ventasPorVendedor)
    .map(([nombre, total]) => ({
      nombre: nombre.toUpperCase(),
      ventas: convertValue(total)
    }))
    .sort((a, b) => b.ventas - a.ventas)
    .slice(0, 5) // Top 5 vendedores

  // Ventas por tipo de comprobante (FACTURA / BOLETA / NV / etc.)
  const ventasPorTipo = {
    FA: 0,
    BO: 0,
    NV: 0,
    NC: 0,
    ND: 0
  }
  const cantidadPorTipo = {
    FA: 0,
    BO: 0,
    NV: 0,
    NC: 0,
    ND: 0
  }

  ventasFiltradas.forEach((venta) => {
    const key = tipoComprobanteKey(venta)
    ventasPorTipo[key] += parseFloat(venta.total) || 0
    cantidadPorTipo[key] += 1
  })

  let ventasPorTipoData = [
    { tipo: labelTipoComprobante('NV'), ventas: convertValue(ventasPorTipo.NV), color: '#10b981' },
    { tipo: labelTipoComprobante('FA'), ventas: convertValue(ventasPorTipo.FA), color: '#0ea5e9' },
    { tipo: labelTipoComprobante('BO'), ventas: convertValue(ventasPorTipo.BO), color: '#f59e0b' },
    { tipo: labelTipoComprobante('NC'), ventas: convertValue(ventasPorTipo.NC), color: '#ef4444' },
    { tipo: labelTipoComprobante('ND'), ventas: convertValue(ventasPorTipo.ND), color: '#8b5cf6' }
  ].filter(item => item.ventas > 0)

  const resumenComprobantes = [
    { tipo: 'Facturas', cantidad: cantidadPorTipo.FA, total: convertValue(ventasPorTipo.FA) },
    { tipo: 'Boletas', cantidad: cantidadPorTipo.BO, total: convertValue(ventasPorTipo.BO) },
    { tipo: 'Notas de Venta', cantidad: cantidadPorTipo.NV, total: convertValue(ventasPorTipo.NV) },
    { tipo: 'Notas de Créditos', cantidad: cantidadPorTipo.NC, total: convertValue(ventasPorTipo.NC) },
    { tipo: 'Notas de devolución', cantidad: cantidadPorTipo.ND, total: convertValue(ventasPorTipo.ND) }
  ]

  // Calcular ventas y compras totales (solo del rango seleccionado)
  // Usar siempre los datos reales filtrados por fecha
  const totalVentas = ventasFiltradas.reduce((sum, v) => sum + (parseFloat(v.total) || 0), 0)
  const totalCompras = 0 // Por ahora no hay compras

  // Log para debugging - mostrar información del rango y totales
  console.log('📊 Resumen de ventas filtradas:', {
    fechaInicio,
    fechaFin,
    totalVentasEnRango: ventasFiltradas.length,
    totalMonto: totalVentas,
    totalVentasEnBD: ventas.length,
    ventasFiltradas: ventasFiltradas.map(v => ({
      id: v.id,
      fecha: v.fecha,
      total: v.total
    })),
    todasLasVentas: ventas.map(v => ({
      id: v.id,
      fecha: v.fecha,
      total: v.total
    }))
  })

  const ventasComprasData = [
    { tipo: 'Ventas', monto: convertValue(totalVentas), color: '#f59e0b' },
    { tipo: 'Compras', monto: convertValue(totalCompras), color: '#0ea5e9' }
  ]

  // Obtener fecha límite oficial de SUNAT según RUC
  const getFechaLimiteReal = () => {
    if (!company?.ruc) return '---'
    
    // El periodo a declarar es el mes anterior al actual
    const mesActual = currentDate.getMonth() // 0-11
    const añoActual = currentDate.getFullYear()
    
    // Si estamos en Enero (0), el periodo es Diciembre (11) del año anterior
    let mesPeriodo = mesActual
    let añoPeriodo = añoActual
    
    if (mesActual === 0) {
      mesPeriodo = 12
      añoPeriodo = añoActual - 1
    }
    
    const deadlineStr = getSunatDeadline(company.ruc, mesPeriodo, añoPeriodo)
    if (!deadlineStr) return '---'

    const deadline = toSafeDate(deadlineStr)
    if (!deadline) return '---'
    const isPast = isAfter(new Date(), deadline)
    
    // Obtener nombre del mes del periodo
    const nombreMesPeriodo = formatSafe(new Date(añoPeriodo, mesPeriodo - 1), 'MMMM', { locale: es })

    return {
      fecha: formatSafe(deadline, "dd 'de' MMMM", { locale: es }),
      vencida: isPast,
      periodo: `${nombreMesPeriodo} ${añoPeriodo}`
    }
  }

  const deadlineInfo = getFechaLimiteReal()

  const ticketPromedio = ventasFiltradas.length > 0 ? totalVentas / ventasFiltradas.length : 0;

  const businessType = resolveAccountBusinessType(company, currentLocation)

  const isRestaurantDash = businessType === 'restaurante' || businessType === 'hotel'

  const itemsVendidos = ventasFiltradas.reduce((sum, v) => {
    if (Array.isArray(v.productos) && v.productos.length > 0) {
      return sum + v.productos.reduce((s, p) => s + (parseInt(p.cantidad, 10) || 1), 0)
    }
    return sum + (parseInt(v.totalProductos, 10) || 0)
  }, 0)

  const statCards = isRestaurantDash
    ? [
        {
          title: 'MESAS OCUPADAS',
          value: '0',
          label: 'Estado del salón',
          icon: FileText,
          bgColor: 'bg-white',
          iconColor: 'text-blue-500',
          textColor: 'text-gray-900',
          iconBg: 'bg-blue-100'
        },
        {
          title: 'MERMAS DÍA',
          value: formatCurrency(0),
          label: 'Insumos perdidos',
          icon: XCircle,
          bgColor: 'bg-white',
          iconColor: 'text-red-500',
          textColor: 'text-gray-900',
          iconBg: 'bg-red-100'
        },
        {
          title: 'TICKET PROMEDIO',
          value: formatCurrency(ticketPromedio),
          label: 'Gasto por comensal',
          icon: TrendingUp,
          bgColor: 'bg-white',
          iconColor: 'text-purple-500',
          textColor: 'text-gray-900',
          iconBg: 'bg-purple-100'
        },
        {
          title: 'VENTAS Y PLATOS',
          value: formatCurrency(totalVentas),
          label: 'Facturación total',
          icon: DollarSign,
          bgColor: 'bg-white',
          iconColor: 'text-green-500',
          textColor: 'text-gray-900',
          iconBg: 'bg-green-100'
        }
      ]
    : [
        {
          title: 'VENTAS',
          value: formatCurrency(totalVentas),
          label: 'Facturación del período',
          icon: DollarSign,
          bgColor: 'bg-white',
          iconColor: 'text-green-500',
          textColor: 'text-gray-900',
          iconBg: 'bg-green-100'
        },
        {
          title: 'N° DE VENTAS',
          value: String(ventasFiltradas.length),
          label: 'Transacciones',
          icon: ShoppingCart,
          bgColor: 'bg-white',
          iconColor: 'text-blue-500',
          textColor: 'text-gray-900',
          iconBg: 'bg-blue-100'
        },
        {
          title: 'TICKET PROMEDIO',
          value: formatCurrency(ticketPromedio),
          label: 'Promedio por venta',
          icon: TrendingUp,
          bgColor: 'bg-white',
          iconColor: 'text-purple-500',
          textColor: 'text-gray-900',
          iconBg: 'bg-purple-100'
        },
        {
          title: businessType === 'indumentaria' || businessType === 'retail' ? 'ÍTEMS VENDIDOS' : 'PRODUCTOS VENDIDOS',
          value: String(itemsVendidos),
          label: businessType === 'indumentaria' || businessType === 'retail'
            ? 'Unidades / prendas'
            : 'Unidades vendidas',
          icon: Users,
          bgColor: 'bg-white',
          iconColor: 'text-amber-500',
          textColor: 'text-gray-900',
          iconBg: 'bg-amber-100'
        }
      ]

  const productosVendidosMap = new Map();
  ventasFiltradas.forEach(v => {
    if (v.productos) {
      v.productos.forEach(p => {
        const nombre = p.nombre || 'Desconocido';
        const monto = parseFloat(p.subtotal || p.precio * p.cantidad || 0);
        if (productosVendidosMap.has(nombre)) {
          productosVendidosMap.set(nombre, productosVendidosMap.get(nombre) + monto);
        } else {
          productosVendidosMap.set(nombre, monto);
        }
      });
    }
  });
  const top10Productos = Array.from(productosVendidosMap.entries())
    .map(([name, value]) => ({ name, value: convertValue(value) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 10);

  const categoriasMap = new Map();
  ventasFiltradas.forEach(v => {
    if (v.productos) {
      v.productos.forEach(p => {
        const cat = p.categoria || 'General';
        const monto = parseFloat(p.subtotal || p.precio * p.cantidad || 0);
        if (categoriasMap.has(cat)) {
          categoriasMap.set(cat, categoriasMap.get(cat) + monto);
        } else {
          categoriasMap.set(cat, monto);
        }
      });
    }
  });
  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8'];
  const participacionCategoria = Array.from(categoriasMap.entries())
    .map(([name, value]) => ({ name, value: convertValue(value) }))
    .sort((a, b) => b.value - a.value);

  // Serie diaria tipo Cloud: del día 1 (o fechaInicio) hasta hoy (fechaFin), con 0 en días sin ventas
  const ventasPorDiaMap = new Map()
  ventasFiltradas.forEach((v) => {
    if (!v.fecha) return
    const fecha = String(v.fecha).split('T')[0]
    const monto = parseFloat(v.total || v.montoTotal || 0) || 0
    ventasPorDiaMap.set(fecha, (ventasPorDiaMap.get(fecha) || 0) + monto)
  })
  const ventasPorDiaData = []
  if (fechaInicio && fechaFin) {
    const start = toSafeDate(fechaInicio)
    const end = toSafeDate(fechaFin)
    const hoyYmd = toLocalYmd(new Date())
    if (start && end) {
      const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate())
      const last = new Date(end.getFullYear(), end.getMonth(), end.getDate())
      while (cursor <= last) {
        const ymd = toLocalYmd(cursor)
        const raw = ventasPorDiaMap.get(ymd) || 0
        ventasPorDiaData.push({
          fecha: ymd,
          total: convertValue(raw),
          esHoy: ymd === hoyYmd
        })
        cursor.setDate(cursor.getDate() + 1)
      }
    }
  }
  if (ventasPorDiaData.length === 0) {
    Array.from(ventasPorDiaMap.entries())
      .sort((a, b) => (a[0] > b[0] ? 1 : -1))
      .forEach(([fecha, total]) => {
        ventasPorDiaData.push({ fecha, total: convertValue(total), esHoy: false })
      })
  }

  const tickDiaCloud = (val) => {
    const parts = String(val || '').split('-')
    if (parts.length !== 3) return val
    const day = Number(parts[2])
    const monthIdx = Number(parts[1]) - 1
    const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
    // Etiquetas cada 2 días (como Cloud) para no saturar
    if (day === 1 || day % 2 === 1 || String(val) === toLocalYmd(new Date())) {
      return `${day} ${meses[monthIdx] || ''}`
    }
    return ''
  }

  const nombreEmpresa = currentLocation?.id && currentLocation.id !== 'all'
    ? (currentLocation.name || 'Tienda')
    : (company?.razonSocial || company?.nombre || company?.name || 'Apli')
  const periodoTexto = (fechaInicio && fechaFin)
    ? `${ymdToDmy(fechaInicio)} - ${ymdToDmy(fechaFin)}`
    : 'Período actual'
  const stamp = formatSafe(new Date(), 'yyyyMMdd-HHmm') || 'reporte'

  const armarTablasReporte = () => {
    const resumen = [
      ['Ventas', totalVentas],
      ['Pérdidas', 0],
      ['Ventas netas (Utilidad bruta)', totalVentas],
      ['Ticket promedio', ticketPromedio],
      ['Clientes atendidos', ventasFiltradas.length]
    ]
    const detalle = ventasFiltradas.map((v, i) => ([
      i + 1,
      v.fecha || '',
      v.cliente || v.razonSocial || '—',
      v.tipoComprobante || 'NOTA VENTA',
      v.vendedor || '',
      Number(v.total) || 0
    ]))
    return { resumen, detalle }
  }

  const exportarExcel = () => {
    const { resumen, detalle } = armarTablasReporte()
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
<head><meta charset="UTF-8"></head>
<body>
<h2>Dashboard Apli</h2>
<p>${escHtml(nombreEmpresa)}</p>
<p>Ubicación: ${escHtml(ubicacionSeleccionada)} | Período: ${escHtml(periodoTexto)}</p>
<h3>Resumen</h3>
<table border="1"><tr><th>Concepto</th><th>Valor</th></tr>${
      resumen.map(([k, v]) => `<tr><td>${escHtml(k)}</td><td>${typeof v === 'number' ? numExcel(v) : escHtml(v)}</td></tr>`).join('')
    }</table>
<h3>Ventas por vendedor / cliente</h3>
<table border="1"><tr><th>Nombre</th><th>Ventas</th></tr>${
      ventasPorVendedorData.map((r) => `<tr><td>${escHtml(r.nombre)}</td><td>${numExcel(r.ventas)}</td></tr>`).join('')
    }</table>
<h3>Top productos</h3>
<table border="1"><tr><th>Producto</th><th>Monto</th></tr>${
      top10Productos.map((r) => `<tr><td>${escHtml(r.name)}</td><td>${numExcel(r.value)}</td></tr>`).join('')
    }</table>
<h3>Detalle de ventas</h3>
<table border="1"><tr><th>#</th><th>Fecha</th><th>Cliente</th><th>Comprobante</th><th>Vendedor</th><th>Total</th></tr>${
      detalle.map((r) => `<tr>${r.map((c, idx) => `<td>${idx === 5 ? numExcel(c) : escHtml(c)}</td>`).join('')}</tr>`).join('')
    }</table>
</body></html>`
    descargarArchivo(new Blob(['\uFEFF' + html], { type: 'application/vnd.ms-excel' }), `dashboard-apli-${stamp}.xls`)
  }

  const exportarPDF = () => {
    const { resumen, detalle } = armarTablasReporte()
    const doc = new jsPDF({ unit: 'mm', format: 'a4' })
    const w = doc.internal.pageSize.getWidth()
    let y = 16
    const linea = (txt, size = 11, color = [17, 24, 39]) => {
      if (y > 280) { doc.addPage(); y = 16 }
      doc.setFontSize(size)
      doc.setTextColor(...color)
      doc.text(String(txt), 14, y)
      y += size * 0.5 + 3
    }
    linea('Dashboard Apli', 16)
    linea(nombreEmpresa, 12)
    linea(`Ubicación: ${ubicacionSeleccionada}   Período: ${periodoTexto}`, 10, [75, 85, 99])
    y += 2
    linea('Resumen', 13)
    resumen.forEach(([k, v]) => {
      const val = typeof v === 'number' && k !== 'Clientes atendidos' ? formatCurrency(v) : String(v)
      linea(`${k}: ${val}`, 11)
    })
    y += 2
    if (ventasPorVendedorData.length) {
      linea('Ventas por vendedor / cliente', 13)
      ventasPorVendedorData.forEach((r) => linea(`${r.nombre}: ${formatCurrency(r.ventas)}`, 10))
      y += 2
    }
    if (top10Productos.length) {
      linea('Top productos', 13)
      top10Productos.forEach((r) => linea(`${r.name}: ${formatCurrency(r.value)}`, 10))
      y += 2
    }
    linea(`Detalle (${detalle.length} venta(s))`, 13)
    detalle.slice(0, 40).forEach((r) => {
      linea(`${r[0]}. ${r[1]}  ${r[2]}  ${r[3]}  ${formatCurrency(r[5])}`, 9, [55, 65, 81])
    })
    if (detalle.length > 40) linea(`… y ${detalle.length - 40} venta(s) más`, 9, [107, 114, 128])
    doc.setDrawColor(16, 185, 129)
    doc.line(14, 10, w - 14, 10)
    doc.save(`dashboard-apli-${stamp}.pdf`)
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
            <p className="text-gray-600">Cargando dashboard...</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div 
      className="space-y-4 md:space-y-6 w-full" 
      style={{ 
        width: '100%', 
        maxWidth: '100%',
        minWidth: 0,
        boxSizing: 'border-box',
        padding: 0,
        margin: 0
      }}
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 w-full">
        <div className="flex flex-col gap-3 md:gap-4 flex-1">
          <div className="w-full">
            <WelcomeBurst
              name={
                currentLocation?.id && currentLocation.id !== 'all'
                  ? (currentLocation.name || 'la tienda')
                  : (company?.razonSocial || company?.nombre || company?.name || 'tu empresa')
              }
            />
            <h1 className="text-2xl md:text-3xl font-bold break-words" style={{ color: 'var(--color-text)' }}>Dashboard</h1>
          </div>
          <div className="flex items-center space-x-2 text-xs md:text-sm" style={{ color: 'var(--color-text-secondary)' }}>
            <Calendar size={16} className="md:w-[18px] md:h-[18px]" />
            <span className="break-words">
              {company?.ruc ? (
                <>
                  Vencimiento {deadlineInfo.periodo} (RUC ...{company.ruc.slice(-1)}): 
                  <span className={`ml-1 font-bold ${deadlineInfo.vencida ? 'text-red-500' : 'text-primary-600'}`}>
                    {deadlineInfo.fecha}
                  </span>
                </>
              ) : (
                "Configure su RUC para ver fechas de vencimiento"
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Contenido Principal */}
      <div className="space-y-4 md:space-y-6 w-full min-w-0">
      <div className="card p-4 md:p-6 w-full" style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
        <div className="flex flex-col gap-4 md:gap-6 w-full">
          {/* Filtros */}
          <div className="w-full">
            <div className="flex flex-col sm:flex-row sm:items-end gap-2 md:gap-3 w-full">
              <div className="relative flex-1 w-full min-w-0">
                <label className="block text-xs md:text-sm font-medium mb-2" style={{ color: 'var(--color-text)' }}>
                  Período
                </label>
                <div className="relative">
                <input
                  type="text"
                  readOnly
                  value={(() => {
                    // Formatear fechas exactamente como se muestran en el calendario (DD/MM/YYYY)
                    const formatFechaCalendario = (fechaStr) => {
                      if (!fechaStr) return ''
                      return ymdToDmy(fechaStr) || String(fechaStr || '')
                    }
                    return `${formatFechaCalendario(fechaInicio)} - ${formatFechaCalendario(fechaFin)}`
                  })()}
                  onClick={async () => {
                    // Obtener la fecha actual de la red para mostrar el calendario correcto
                    try {
                      const networkDate = await getNetworkTime()
                      setCurrentMonthLeft(startOfMonth(networkDate))
                      setCurrentMonthRight(startOfMonth(addMonths(networkDate, 1)))
                    } catch (error) {
                      // Si falla, usar la fecha local
                      const hoy = new Date()
                      setCurrentMonthLeft(startOfMonth(hoy))
                      setCurrentMonthRight(startOfMonth(addMonths(hoy, 1)))
                    }
                    
                    setTempFechaInicio(fechaInicio)
                    setTempFechaFin(fechaFin)
                    setSelectingStart(true)
                    setShowCalendar(true)
                  }}
                  className="w-full pl-4 pr-12 py-2 text-sm md:text-base border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent cursor-pointer bg-white"
                  placeholder="Seleccionar período"
                  style={{ width: '100%', boxSizing: 'border-box', paddingRight: '2.75rem' }}
                  title={(() => {
                    const formatFechaCalendario = (fechaStr) => {
                      if (!fechaStr) return ''
                      return ymdToDmy(fechaStr) || String(fechaStr || '')
                    }
                    return `${formatFechaCalendario(fechaInicio)} - ${formatFechaCalendario(fechaFin)}`
                  })()}
                />
                <Calendar 
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 pointer-events-none shrink-0" 
                  size={18} 
                />
                </div>
              </div>
              <div className="flex-1 w-full min-w-0">
                <label className="block text-xs md:text-sm font-medium mb-2" style={{ color: 'var(--color-text)' }}>
                  Ubicaciones
                </label>
                <select
                  value={ubicacionSeleccionada}
                  onChange={(e) => setUbicacionSeleccionada(e.target.value)}
                  className="w-full px-3 md:px-4 py-2 text-sm md:text-base border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  style={{ width: '100%', boxSizing: 'border-box' }}
                >
                  <option value="Todos">Todos</option>
                  <option value="Principal">Principal</option>
                  <option value="Secundario">Secundario</option>
                </select>
              </div>
              <div className="w-full sm:w-auto shrink-0 self-end">
                <span className="hidden sm:block text-xs md:text-sm font-medium mb-2 invisible select-none">Buscar</span>
                <button
                  onClick={() => {
                    window.location.reload()
                  }}
                  className="px-3 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors text-sm font-medium inline-flex items-center justify-center gap-1.5 w-full sm:w-auto"
                  style={{ height: 38 }}
                >
                  <Search size={16} />
                  Buscar
                </button>
              </div>
            </div>
          </div>
          {/* Resumen de ventas */}
          <div className="w-full pt-3 md:pt-0 border-t md:border-t-0 border-gray-200 md:border-0">
            <div className="text-left md:text-right">
            <p className="text-xs md:text-sm mb-1" style={{ color: 'var(--color-text-secondary)' }}>Total de ventas en el período</p>
            <p className="text-xl md:text-2xl font-bold text-primary-600 break-words">{formatCurrency(totalVentas)}</p>
            <p className="text-xs mt-1" style={{ color: 'var(--color-text-secondary)' }}>{ventasFiltradas.length} venta(s)</p>
            </div>
          </div>
        </div>
      </div>

      {/* Modal de Calendario */}
      {showCalendar && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 flex items-center justify-center z-50 p-2 md:p-4" onClick={(e) => {
          if (e.target === e.currentTarget) {
            setShowCalendar(false)
          }
        }}>
          <div className="rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto" style={{ backgroundColor: 'var(--color-surface)' }} ref={calendarRef} onClick={(e) => e.stopPropagation()}>
            <div className="p-4 md:p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold" style={{ color: 'var(--color-text)' }}>Seleccionar Período</h3>
                <button
                  onClick={() => setShowCalendar(false)}
                  className="transition-colors"
                  style={{ color: 'var(--color-text-secondary)' }}
                >
                  <X size={24} />
                </button>
              </div>
              
              <div className="flex flex-col md:flex-row gap-4 md:gap-6">
                {/* Calendario Izquierdo */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-4">
                    <button
                      onClick={() => {
                        const nuevoMesIzq = subMonths(currentMonthLeft, 1)
                        const nuevoMesDer = subMonths(currentMonthRight, 1)
                        setCurrentMonthLeft(nuevoMesIzq)
                        setCurrentMonthRight(nuevoMesDer)
                        // Reiniciar fechas temporales cuando cambia el mes
                        setTempFechaInicio(null)
                        setTempFechaFin(null)
                        setLastSelectedMonth(null)
                      }}
                      className="p-2 rounded-lg transition-colors"
                      style={{ color: 'var(--color-text)' }}
                    >
                      <ChevronLeft size={20} />
                    </button>
                    <h4 className="text-sm font-semibold capitalize" style={{ color: 'var(--color-text)' }}>
                      {format(currentMonthLeft, 'MMMM yyyy', { locale: es })}
                    </h4>
                    <button
                      onClick={() => {
                        const nuevoMesIzq = addMonths(currentMonthLeft, 1)
                        const nuevoMesDer = addMonths(currentMonthRight, 1)
                        setCurrentMonthLeft(nuevoMesIzq)
                        setCurrentMonthRight(nuevoMesDer)
                        // Reiniciar fechas temporales cuando cambia el mes
                        setTempFechaInicio(null)
                        setTempFechaFin(null)
                        setLastSelectedMonth(null)
                      }}
                      className="p-2 rounded-lg transition-colors"
                      style={{ color: 'var(--color-text)' }}
                    >
                      <ChevronRight size={20} />
                    </button>
                  </div>
                  <CalendarMonth
                    month={currentMonthLeft}
                    fechaInicio={tempFechaInicio ? new Date(tempFechaInicio + 'T00:00:00') : null}
                    fechaFin={tempFechaFin ? new Date(tempFechaFin + 'T00:00:00') : null}
                    currentDate={currentDate}
                    onDateClick={(date) => {
                      // Validar que la fecha no sea futura
                      const hoy = new Date()
                      hoy.setHours(23, 59, 59, 999) // Fin del día actual
                      if (date > hoy) {
                        return // No permitir seleccionar fechas futuras
                      }

                      const dateStr = format(date, 'yyyy-MM-dd')
                      const inicioMes = startOfMonth(date)
                      const inicioMesStr = format(inicioMes, 'yyyy-MM-dd')
                      
                      // Siempre establecer desde el inicio del mes hasta la fecha seleccionada
                      setTempFechaInicio(inicioMesStr)
                      setTempFechaFin(dateStr)
                      setSelectingStart(true)
                      
                      // Detectar cambio de mes para reiniciar valores
                      const mesSeleccionado = format(date, 'yyyy-MM')
                      if (lastSelectedMonth && lastSelectedMonth !== mesSeleccionado) {
                        // El mes cambió, los valores se reiniciarán automáticamente al aplicar
                      }
                      setLastSelectedMonth(mesSeleccionado)
                    }}
                  />
                </div>

                {/* Calendario Derecho */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-4">
                    <button
                      onClick={() => {
                        const nuevoMesIzq = subMonths(currentMonthLeft, 1)
                        const nuevoMesDer = subMonths(currentMonthRight, 1)
                        setCurrentMonthLeft(nuevoMesIzq)
                        setCurrentMonthRight(nuevoMesDer)
                        // Reiniciar fechas temporales cuando cambia el mes
                        setTempFechaInicio(null)
                        setTempFechaFin(null)
                        setLastSelectedMonth(null)
                      }}
                      className="p-2 rounded-lg transition-colors"
                      style={{ color: 'var(--color-text)' }}
                    >
                      <ChevronLeft size={20} />
                    </button>
                    <h4 className="text-sm font-semibold capitalize" style={{ color: 'var(--color-text)' }}>
                      {format(currentMonthRight, 'MMMM yyyy', { locale: es })}
                    </h4>
                    <button
                      onClick={() => {
                        const nuevoMesDer = addMonths(currentMonthRight, 1)
                        const nuevoMesIzq = addMonths(currentMonthLeft, 1)
                        setCurrentMonthRight(nuevoMesDer)
                        setCurrentMonthLeft(nuevoMesIzq)
                        // Reiniciar fechas temporales cuando cambia el mes
                        setTempFechaInicio(null)
                        setTempFechaFin(null)
                        setLastSelectedMonth(null)
                      }}
                      className="p-2 rounded-lg transition-colors"
                      style={{ color: 'var(--color-text)' }}
                    >
                      <ChevronRight size={20} />
                    </button>
                  </div>
                  <CalendarMonth
                    month={currentMonthRight}
                    fechaInicio={tempFechaInicio ? new Date(tempFechaInicio + 'T00:00:00') : null}
                    fechaFin={tempFechaFin ? new Date(tempFechaFin + 'T00:00:00') : null}
                    currentDate={currentDate}
                    onDateClick={(date) => {
                      // Validar que la fecha no sea futura
                      const hoy = new Date()
                      hoy.setHours(23, 59, 59, 999) // Fin del día actual
                      if (date > hoy) {
                        return // No permitir seleccionar fechas futuras
                      }

                      const dateStr = format(date, 'yyyy-MM-dd')
                      const inicioMes = startOfMonth(date)
                      const inicioMesStr = format(inicioMes, 'yyyy-MM-dd')
                      
                      // Siempre establecer desde el inicio del mes hasta la fecha seleccionada
                      setTempFechaInicio(inicioMesStr)
                      setTempFechaFin(dateStr)
                      setSelectingStart(true)
                      
                      // Detectar cambio de mes para reiniciar valores
                      const mesSeleccionado = format(date, 'yyyy-MM')
                      if (lastSelectedMonth && lastSelectedMonth !== mesSeleccionado) {
                        // El mes cambió, los valores se reiniciarán automáticamente al aplicar
                      }
                      setLastSelectedMonth(mesSeleccionado)
                    }}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 mt-6 pt-4" style={{ borderTop: '1px solid var(--color-border)' }}>
                <button
                  onClick={() => {
                    setTempFechaInicio(null)
                    setTempFechaFin(null)
                    setShowCalendar(false)
                  }}
                  className="px-4 py-2 rounded-lg transition-colors text-sm font-medium"
                  style={{ 
                    border: '1px solid var(--color-border)', 
                    color: 'var(--color-text)',
                    backgroundColor: 'var(--color-surface)'
                  }}
                >
                  Cancelar
                </button>
                <button
                  onClick={() => {
                    if (tempFechaInicio) {
                      setFechaInicio(tempFechaInicio)
                      if (tempFechaFin) {
                        setFechaFin(tempFechaFin)
                      } else {
                        setFechaFin(tempFechaInicio)
                      }
                      
                      // Detectar cambio de mes y reiniciar valores si es necesario
                      const mesActual = formatSafe(tempFechaInicio, 'yyyy-MM')
                      if (!mesActual) return
                      if (lastSelectedMonth && lastSelectedMonth !== mesActual) {
                        // Mes cambió, los valores se reiniciarán automáticamente porque las fechas cambiaron
                        setLastSelectedMonth(mesActual)
                      } else if (!lastSelectedMonth) {
                        setLastSelectedMonth(mesActual)
                      }
                    }
                    setShowCalendar(false)
                    setSelectingStart(true)
                  }}
                  className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors text-sm font-medium"
                >
                  Aplicar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tarjetas de Estado de Comprobantes */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 md:gap-4 w-full" style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
        {statCards.map((stat, index) => {
          const Icon = stat.icon
          return (
            <div key={index} className="card p-3 md:p-6 w-full" style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
              <div className="flex flex-col items-center space-y-2">
                <div className={`p-2 md:p-3 rounded-lg ${stat.bgColor} flex-shrink-0`}>
                  <Icon className={`${stat.iconColor} w-5 h-5 md:w-6 md:h-6`} />
                </div>
                <div className="text-center flex-1 min-w-0 w-full">
                  <p className={`text-[10px] md:text-xs font-medium ${stat.textColor} mb-1 break-words`}>{stat.title}</p>
                  <p className="text-lg md:text-2xl font-bold" style={{ color: 'var(--color-text)' }}>{stat.value}</p>
                  <p className="text-[10px] md:text-xs" style={{ color: 'var(--color-text-secondary)' }}>{stat.label}</p>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Acciones y Selector de Gráfica */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mt-6">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={exportarExcel}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg transition-colors text-sm font-medium shadow-sm"
            title="Descargar resumen del dashboard en Excel"
          >
            <Download size={16} />
            Excel
          </button>
          <button
            type="button"
            onClick={exportarPDF}
            className="flex items-center gap-2 px-4 py-2 bg-rose-500 hover:bg-rose-600 text-white rounded-lg transition-colors text-sm font-medium shadow-sm"
            title="Descargar resumen del dashboard en PDF"
          >
            <Download size={16} />
            PDF
          </button>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-sm font-medium text-gray-500">Tipo de gráfico:</label>
          <select 
            value={tipoGrafico}
            onChange={(e) => setTipoGrafico(e.target.value)}
            className="border-gray-200 rounded-lg text-sm shadow-sm focus:ring-blue-500 focus:border-blue-500 p-2 border"
          >
            <option value="Barras (Vertical / Horizontal)">Barras (Vertical / Horizontal)</option>
            <option value="Líneas (Tendencias)">Líneas (Tendencias)</option>
            <option value="Áreas (Volúmenes)">Áreas (Volúmenes)</option>
            <option value="Circular (Proporciones)">Circular (Proporciones)</option>
            <option value="Velas Japonesas (Volatilidad)">Velas Japonesas (Volatilidad)</option>
          </select>
        </div>
      </div>

      {/* Fila de Gráficos Principales */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-4">
        {/* Ventas por Vendedor */}
        <div className="card p-4 border border-gray-100 shadow-sm bg-white">
          <h3 className="text-lg font-semibold mb-4 text-gray-900">Ventas por Vendedor</h3>
          <ResponsiveContainer width="100%" height={300}>
            {tipoGrafico === 'Barras (Vertical / Horizontal)' ? (
              <BarChart data={ventasPorVendedorData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis type="number" stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} />
                <YAxis dataKey="nombre" type="category" stroke="#6b7280" width={120} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Bar dataKey="ventas" fill="#0ea5e9" radius={[0, 4, 4, 0]} />
              </BarChart>
            ) : tipoGrafico === 'Líneas (Tendencias)' ? (
              <LineChart data={ventasPorVendedorData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="nombre" stroke="#6b7280" />
                <YAxis stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Line type="monotone" dataKey="ventas" stroke="#0ea5e9" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
              </LineChart>
            ) : tipoGrafico === 'Áreas (Volúmenes)' ? (
              <AreaChart data={ventasPorVendedorData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="nombre" stroke="#6b7280" />
                <YAxis stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Area type="monotone" dataKey="ventas" stroke="#0ea5e9" fill="#0ea5e9" fillOpacity={0.3} />
              </AreaChart>
            ) : tipoGrafico === 'Circular (Proporciones)' ? (
              <PieChart>
                <Pie data={ventasPorVendedorData} dataKey="ventas" nameKey="nombre" cx="50%" cy="50%" outerRadius={100} label>
                  {ventasPorVendedorData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={['#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'][index % 5]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Legend />
              </PieChart>
            ) : (
              // Velas Japonesas (Simulated with ComposedChart + ErrorBars)
              <ComposedChart data={ventasPorVendedorData.map(v => ({ ...v, min: v.ventas * 0.8, max: v.ventas * 1.2, error: [v.ventas * 0.2, v.ventas * 0.2] }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="nombre" stroke="#6b7280" />
                <YAxis stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Bar dataKey="ventas" fill="#0ea5e9" radius={[4, 4, 4, 4]} maxBarSize={30}>
                  <ErrorBar dataKey="error" width={4} strokeWidth={2} stroke="#475569" />
                </Bar>
              </ComposedChart>
            )}
          </ResponsiveContainer>
        </div>

        {/* Ventas por Tipo de Comprobante */}
        <div className="card p-4 border border-gray-100 shadow-sm bg-white">
          <h3 className="text-lg font-semibold mb-4 text-gray-900">Ventas por Tipo de Comprobante</h3>
          <ResponsiveContainer width="100%" height={300}>
            {tipoGrafico === 'Barras (Vertical / Horizontal)' ? (
              <BarChart data={ventasPorTipoData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis type="number" stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} />
                <YAxis dataKey="tipo" type="category" stroke="#6b7280" width={120} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Bar dataKey="ventas" fill="#10b981" radius={[0, 4, 4, 0]} />
              </BarChart>
            ) : tipoGrafico === 'Líneas (Tendencias)' ? (
              <LineChart data={ventasPorTipoData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="tipo" stroke="#6b7280" />
                <YAxis stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Line type="monotone" dataKey="ventas" stroke="#10b981" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
              </LineChart>
            ) : tipoGrafico === 'Áreas (Volúmenes)' ? (
              <AreaChart data={ventasPorTipoData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="tipo" stroke="#6b7280" />
                <YAxis stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Area type="monotone" dataKey="ventas" stroke="#10b981" fill="#10b981" fillOpacity={0.3} />
              </AreaChart>
            ) : tipoGrafico === 'Circular (Proporciones)' ? (
              <PieChart>
                <Pie data={ventasPorTipoData} dataKey="ventas" nameKey="tipo" cx="50%" cy="50%" outerRadius={100} label>
                  {ventasPorTipoData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={['#10b981', '#0ea5e9', '#f59e0b', '#ef4444', '#8b5cf6'][index % 5]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Legend />
              </PieChart>
            ) : (
              // Velas Japonesas
              <ComposedChart data={ventasPorTipoData.map(v => ({ ...v, min: v.ventas * 0.8, max: v.ventas * 1.2, error: [v.ventas * 0.2, v.ventas * 0.2] }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="tipo" stroke="#6b7280" />
                <YAxis stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Bar dataKey="ventas" fill="#10b981" radius={[4, 4, 4, 4]} maxBarSize={30}>
                  <ErrorBar dataKey="error" width={4} strokeWidth={2} stroke="#475569" />
                </Bar>
              </ComposedChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

        {/* Fila 2: Ventas por día (mes actual: día 1 → hoy) */}
        <div className="card p-4 border border-gray-100 shadow-sm bg-white mt-6">
          <div className="flex flex-wrap justify-between items-center mb-2">
            <h3 className="text-base font-semibold text-gray-900">
              {fechaInicio && fechaFin
                ? `Ventas (${ymdToDmy(fechaInicio)} – ${ymdToDmy(fechaFin)})`
                : 'Ventas del período'}
            </h3>
          </div>
          <div className="flex flex-wrap justify-between items-center mb-6 border-b pb-4">
            <div>
              <div className="text-sm text-gray-500">Ventas</div>
              <div className="text-2xl font-bold">{formatCurrency(totalVentas)}</div>
            </div>
            <div className="text-gray-300 hidden md:block">—</div>
            <div>
              <div className="text-sm text-gray-500">Pérdidas</div>
              <div className="text-2xl font-bold">{formatCurrency(0)}</div>
            </div>
            <div className="text-gray-300 hidden md:block">=</div>
            <div>
              <div className="text-sm text-blue-500 font-medium">Ventas netas (Utilidad bruta)</div>
              <div className="text-2xl font-bold text-blue-600">{formatCurrency(totalVentas)}</div>
            </div>
            <div>
              <div className="text-sm text-gray-500">Ticket Promedio</div>
              <div className="text-2xl font-bold">{formatCurrency(ticketPromedio)}</div>
            </div>
            <div>
              <div className="text-sm text-gray-500">Clientes Atendidos</div>
              <div className="text-2xl font-bold">{ventasFiltradas.length}</div>
            </div>
          </div>
          
          <ResponsiveContainer width="100%" height={300}>
            {tipoGrafico === 'Barras (Vertical / Horizontal)' || tipoGrafico === 'Velas Japonesas (Volatilidad)' ? (
              <BarChart data={ventasPorDiaData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <XAxis
                  dataKey="fecha"
                  tickFormatter={tickDiaCloud}
                  interval={0}
                  minTickGap={8}
                  stroke="#6b7280"
                  tick={{ fontSize: 11 }}
                />
                <YAxis stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} width={72} />
                <Tooltip formatter={(value) => formatCurrency(value)} labelFormatter={(val) => ymdToDmy(val) || val} />
                <Bar dataKey="total" radius={[2, 2, 0, 0]} maxBarSize={28}>
                  {ventasPorDiaData.map((entry, index) => (
                    <Cell
                      key={`bar-dia-${index}`}
                      fill={entry.esHoy ? '#93c5fd' : '#3b82f6'}
                      fillOpacity={entry.total > 0 ? 1 : 0}
                    />
                  ))}
                </Bar>
              </BarChart>
            ) : tipoGrafico === 'Líneas (Tendencias)' ? (
              <LineChart data={ventasPorDiaData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <XAxis dataKey="fecha" tickFormatter={tickDiaCloud} interval={0} minTickGap={8} stroke="#6b7280" tick={{ fontSize: 11 }} />
                <YAxis stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} width={72} />
                <Tooltip formatter={(value) => formatCurrency(value)} labelFormatter={(val) => ymdToDmy(val) || val} />
                <Line type="monotone" dataKey="total" stroke="#3b82f6" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 6 }} />
              </LineChart>
            ) : tipoGrafico === 'Áreas (Volúmenes)' ? (
              <AreaChart data={ventasPorDiaData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <XAxis dataKey="fecha" tickFormatter={tickDiaCloud} interval={0} minTickGap={8} stroke="#6b7280" tick={{ fontSize: 11 }} />
                <YAxis stroke="#6b7280" tickFormatter={(value) => formatCurrency(value)} width={72} />
                <Tooltip formatter={(value) => formatCurrency(value)} labelFormatter={(val) => ymdToDmy(val) || val} />
                <Area type="monotone" dataKey="total" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.3} />
              </AreaChart>
            ) : (
              <PieChart>
                <Pie
                  data={ventasPorDiaData.filter((d) => d.total > 0)}
                  dataKey="total"
                  nameKey="fecha"
                  cx="50%"
                  cy="50%"
                  outerRadius={100}
                  label={({ fecha }) => ymdToDmy(fecha) || fecha}
                >
                  {ventasPorDiaData.filter((d) => d.total > 0).map((_, index) => (
                    <Cell key={`dia-${index}`} fill={['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'][index % 5]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Legend />
              </PieChart>
            )}
          </ResponsiveContainer>
        </div>

        {/* Fila 3: Top Productos y Participación */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
          <div className="card p-4 border border-gray-100 shadow-sm bg-white lg:col-span-2">
            <h3 className="text-lg font-semibold mb-4 text-gray-900">Top 10 Productos</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={top10Productos} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                <XAxis type="number" hide />
                <YAxis dataKey="name" type="category" width={150} tick={{fontSize: 12}} />
                <Tooltip formatter={(value) => formatCurrency(value)} />
                <Bar dataKey="value" fill="#d1d5db" radius={[0, 4, 4, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          
          <div className="flex flex-col gap-6">
            <div className="card p-4 border border-gray-100 shadow-sm bg-white flex-1">
              <h3 className="text-lg font-semibold mb-4 text-gray-900">Participación por Categoría</h3>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    data={participacionCategoria}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {participacionCategoria.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => formatCurrency(value)} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
            
            <div className="card p-4 border border-gray-100 shadow-sm bg-white flex-1">
              <h3 className="text-lg font-semibold mb-4 text-gray-900">Estado de Comprobantes</h3>
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-600">Aceptados</span>
                  <span className="font-bold text-green-600">{comprobantesStats.aceptados}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-600">Rechazados</span>
                  <span className="font-bold text-red-600">{comprobantesStats.rechazados}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-600">Enviados</span>
                  <span className="font-bold text-orange-600">{comprobantesStats.enviados}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

      {/* Panel de Chat IA Flotante */}
    </div>
  </div>
)
}

export default Dashboard
