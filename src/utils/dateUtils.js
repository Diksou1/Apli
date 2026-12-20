/**
 * Utilidades para formatear fechas y horas
 */

// Cache para la hora de la red
let networkTimeCache = null
let networkTimeLastFetch = null
const CACHE_DURATION = 60000 // 1 minuto

/**
 * Obtener la hora actual desde la red (API pública)
 * Usa World Time API para obtener la hora de Perú
 */
export const getNetworkTime = async () => {
  // La API worldtimeapi.org ya no está disponible (410 Gone)
  // Se usa la hora local del sistema como fallback confiable
  return new Date()
}

/**
 * Obtener la fecha actual en formato YYYY-MM-DD
 * Usa hora de la red si está disponible
 */
export const getCurrentDate = async () => {
  try {
    const date = await getNetworkTime()
    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  } catch {
    const d = new Date()
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  }
}

/**
 * Obtener la fecha y hora actual en formato ISO
 * Usa hora de la red si está disponible
 */
export const getCurrentDateTime = async () => {
  try {
    const date = await getNetworkTime()
    return date.toISOString()
  } catch {
    return new Date().toISOString()
  }
}

/**
 * Obtener la fecha actual de forma síncrona (para compatibilidad)
 * Usa hora local como fallback
 */
export const getCurrentDateSync = () => {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * Formatear fecha en formato español (DD/MM/YYYY)
 * Maneja correctamente fechas en formato YYYY-MM-DD sin problemas de zona horaria
 */
export const formatDate = (dateString) => {
  if (!dateString) return ''

  // Si la fecha ya está en formato YYYY-MM-DD, formatearla directamente sin usar Date
  // para evitar problemas de zona horaria
  if (typeof dateString === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dateString)) {
    const [year, month, day] = dateString.split('-')
    return `${day}/${month}/${year}`
  }

  // Manejar Timestamps de Firestore, objetos Date o strings
  const date = dateString?.toDate 
    ? dateString.toDate() 
    : (typeof dateString === 'string' ? new Date(dateString) : dateString)

  if (!(date instanceof Date) || isNaN(date.getTime())) return String(dateString)

  return date.toLocaleDateString('es-PE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  })
}

/**
 * Formatear fecha y hora en formato español (DD/MM/YYYY HH:MM)
 */
export const formatDateTime = (dateString) => {
  if (!dateString) return ''

  const date = dateString?.toDate 
    ? dateString.toDate() 
    : (typeof dateString === 'string' ? new Date(dateString) : dateString)

  if (!(date instanceof Date) || isNaN(date.getTime())) return String(dateString)

  return date.toLocaleString('es-PE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

/**
 * Formatear solo la hora (HH:MM)
 */
export const formatTime = (dateString) => {
  if (!dateString) return ''

  // Manejar Timestamps de Firestore, objetos Date o strings
  const date = dateString?.toDate 
    ? dateString.toDate() 
    : (typeof dateString === 'string' ? new Date(dateString) : dateString)

  if (!(date instanceof Date) || isNaN(date.getTime())) return ''

  return date.toLocaleTimeString('es-PE', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  })
}

/**
 * Obtener el nombre del mes en español
 */
export const getMonthName = (monthIndex) => {
  const months = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ]
  return months[monthIndex] || ''
}

/**
 * Obtener el nombre del día en español
 */
export const getDayName = (dayIndex) => {
  const days = [
    'Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'
  ]
  return days[dayIndex] || ''
}

/**
 * Obtener fecha relativa (hoy, ayer, hace X días)
 */
export const getRelativeDate = (dateString) => {
  if (!dateString) return ''

  const date = dateString?.toDate 
    ? dateString.toDate() 
    : (typeof dateString === 'string' ? new Date(dateString) : dateString)
    
  if (!(date instanceof Date) || isNaN(date.getTime())) return ''

  const now = new Date()
  const diffTime = Math.abs(now - date)
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))

  if (diffDays === 0) return 'Hoy'
  if (diffDays === 1) return 'Ayer'
  if (diffDays < 7) return `Hace ${diffDays} días`

  return formatDate(date)
}

/**
 * Obtener los últimos N meses desde la fecha actual
 * Retorna array con abreviaturas de meses en español
 */
export const getLastMonths = (count = 6, startDate = null) => {
  const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
  const date = startDate || new Date()
  const result = []

  for (let i = count - 1; i >= 0; i--) {
    const monthDate = new Date(date.getFullYear(), date.getMonth() - i, 1)
    result.push({
      mes: months[monthDate.getMonth()],
      mesCompleto: getMonthName(monthDate.getMonth()),
      fecha: monthDate,
      año: monthDate.getFullYear(),
      mesNumero: monthDate.getMonth() + 1
    })
  }

  return result
}

/**
 * Obtener el mes actual
 */
export const getCurrentMonth = async () => {
  try {
    const date = await getNetworkTime()
    return {
      mes: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'][date.getMonth()],
      mesCompleto: getMonthName(date.getMonth()),
      año: date.getFullYear(),
      mesNumero: date.getMonth() + 1
    }
  } catch {
    const date = new Date()
    return {
      mes: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'][date.getMonth()],
      mesCompleto: getMonthName(date.getMonth()),
      año: date.getFullYear(),
      mesNumero: date.getMonth() + 1
    }
  }
}

/**
 * Obtener el mes actual de forma síncrona
 */
export const getCurrentMonthSync = () => {
  const date = new Date()
  return {
    mes: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'][date.getMonth()],
    mesCompleto: getMonthName(date.getMonth()),
    año: date.getFullYear(),
    mesNumero: date.getMonth() + 1
  }
}

