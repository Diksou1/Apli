/**
 * Definición de módulos permitidos por tipo de negocio
 * Basado en la arquitectura multifuncional del ERP.
 */

export const BUSINESS_CATEGORIES = [
  { id: 'automotor', name: 'Servicio automotor' },
  { id: 'indumentaria', name: 'Indumentaria y accesorios' },
  { id: 'arte', name: 'Arte y entretenimiento' },
  { id: 'belleza', name: 'Belleza, cosmética y cuidado personal' },
  { id: 'educacion', name: 'Educación' },
  { id: 'eventos', name: 'Organización de eventos' },
  { id: 'finanzas', name: 'Finanzas' },
  { id: 'comestibles', name: 'Tienda de comestibles' },
  { id: 'hotel', name: 'Hotel' },
  { id: 'salud', name: 'Medicina y salud' },
  { id: 'ong', name: 'Organización sin fines de lucro' },
  { id: 'restaurante', name: 'Restaurante' },
  { id: 'retail', name: 'Compras y ventas minoristas' },
  { id: 'transporte', name: 'Viajes y transporte' },
  { id: 'legal', name: 'Abogados / Despacho Jurídico' },
  { id: 'total', name: 'Otra categoría (Modo Total)' }
]

export const normalizeBusinessType = (raw) => {
  const value = String(raw || '').trim()
  if (!value) return null
  const lower = value.toLowerCase()
  const byId = BUSINESS_CATEGORIES.find((c) => c.id === lower)
  if (byId) return byId.id
  const byName = BUSINESS_CATEGORIES.find((c) => String(c.name || '').toLowerCase() === lower)
  if (byName) return byName.id
  return lower
}

const isTotalType = (type) => {
  const t = String(type || '').trim().toLowerCase()
  return !t || t === 'total' || t === 'completo' || t.includes('modo total')
}

/** Oficio de la cuenta: el de registro manda en web, móvil y cada tienda. */
export const resolveAccountBusinessType = (company, location) => {
  const companyType = normalizeBusinessType(
    company?.businessType ||
    company?.categoria ||
    company?.tipo_negocio ||
    company?.ai_business_context?.businessType ||
    company?.ai_quest?.resolved?.categoryId
  )
  if (companyType && !isTotalType(companyType)) return companyType
  const locType = normalizeBusinessType(
    location?.tipo_negocio || location?.categoria || location?.businessType
  )
  if (locType && !isTotalType(locType)) return locType
  return (!isTotalType(companyType) && companyType) || (!isTotalType(locType) && locType) || 'total'
}

const MODULES = {
  DASHBOARD: 'Dashboard',
  FINANZAS: 'Finanzas y Contabilidad',
  VENTAS: 'Ventas y Facturación',
  CRM: 'CRM',
  COMPRAS: 'Compras y Abastecimiento',
  INVENTARIOS: 'Stock y Tiendas',
  PRODUCCION: 'Producción y Operaciones',
  RRHH: 'Recursos Humanos',
  PROYECTOS: 'Proyectos y Servicios',
  BI: 'Business Intelligence',
  DOCUMENTAL: 'Gestión Documental',
  RESERVAS: 'Reservas y Citas',
  SEGURIDAD: 'Seguridad y Administración',
  CONFIGURACIONES: 'Configuraciones Generales'
}

export const CATEGORY_MODULES = {
  automotor: [
    MODULES.DASHBOARD,
    MODULES.RESERVAS,
    MODULES.INVENTARIOS,
    MODULES.PROYECTOS,
    MODULES.VENTAS,
    MODULES.CRM,
    MODULES.FINANZAS,
    MODULES.RRHH,
    MODULES.BI,
    MODULES.DOCUMENTAL,
    MODULES.COMPRAS,
    MODULES.PRODUCCION,
    MODULES.SEGURIDAD,
    MODULES.CONFIGURACIONES
  ],
  indumentaria: [
    MODULES.DASHBOARD,
    MODULES.INVENTARIOS,
    MODULES.VENTAS,
    MODULES.COMPRAS,
    MODULES.CRM,
    MODULES.FINANZAS,
    MODULES.BI,
    MODULES.RRHH,
    MODULES.PROYECTOS,
    MODULES.DOCUMENTAL,
    MODULES.RESERVAS,
    MODULES.PRODUCCION,
    MODULES.SEGURIDAD,
    MODULES.CONFIGURACIONES
  ],
  arte: [
    MODULES.DASHBOARD,
    MODULES.INVENTARIOS,
    MODULES.VENTAS,
    MODULES.COMPRAS,
    MODULES.RESERVAS,
    MODULES.PROYECTOS,
    MODULES.DOCUMENTAL,
    MODULES.CRM,
    MODULES.FINANZAS,
    MODULES.RRHH,
    MODULES.BI,
    MODULES.PRODUCCION,
    MODULES.SEGURIDAD,
    MODULES.CONFIGURACIONES
  ],
  belleza: [
    MODULES.DASHBOARD,
    MODULES.INVENTARIOS,
    MODULES.VENTAS,
    MODULES.RESERVAS,
    MODULES.CRM,
    MODULES.PROYECTOS,
    MODULES.RRHH,
    MODULES.FINANZAS,
    MODULES.COMPRAS,
    MODULES.BI,
    MODULES.DOCUMENTAL,
    MODULES.PRODUCCION,
    MODULES.SEGURIDAD,
    MODULES.CONFIGURACIONES
  ],
  educacion: [
    MODULES.DASHBOARD,
    MODULES.INVENTARIOS,
    MODULES.VENTAS,
    MODULES.RESERVAS,
    MODULES.PROYECTOS,
    MODULES.DOCUMENTAL,
    MODULES.FINANZAS,
    MODULES.CRM,
    MODULES.COMPRAS,
    MODULES.RRHH,
    MODULES.BI,
    MODULES.PRODUCCION,
    MODULES.SEGURIDAD,
    MODULES.CONFIGURACIONES
  ],
  eventos: [
    MODULES.DASHBOARD,
    MODULES.INVENTARIOS,
    MODULES.VENTAS,
    MODULES.RESERVAS,
    MODULES.PROYECTOS,
    MODULES.COMPRAS,
    MODULES.DOCUMENTAL,
    MODULES.CRM,
    MODULES.FINANZAS,
    MODULES.RRHH,
    MODULES.BI,
    MODULES.PRODUCCION,
    MODULES.SEGURIDAD,
    MODULES.CONFIGURACIONES
  ],
  finanzas: [
    MODULES.DASHBOARD,
    MODULES.INVENTARIOS,
    MODULES.FINANZAS,
    MODULES.VENTAS,
    MODULES.RESERVAS,
    MODULES.DOCUMENTAL,
    MODULES.SEGURIDAD,
    MODULES.CRM,
    MODULES.PROYECTOS,
    MODULES.COMPRAS,
    MODULES.RRHH,
    MODULES.BI,
    MODULES.PRODUCCION,
    MODULES.CONFIGURACIONES
  ],
  comestibles: [
    MODULES.DASHBOARD,
    MODULES.INVENTARIOS,
    MODULES.VENTAS,
    MODULES.COMPRAS,
    MODULES.CRM,
    MODULES.FINANZAS,
    MODULES.BI,
    MODULES.DOCUMENTAL,
    MODULES.RRHH,
    MODULES.RESERVAS,
    MODULES.PRODUCCION,
    MODULES.SEGURIDAD,
    MODULES.CONFIGURACIONES
  ],
  hotel: [
    MODULES.DASHBOARD,
    MODULES.INVENTARIOS,
    MODULES.VENTAS,
    MODULES.RESERVAS,
    MODULES.PROYECTOS,
    MODULES.CRM,
    MODULES.COMPRAS,
    MODULES.RRHH,
    MODULES.FINANZAS,
    MODULES.BI,
    MODULES.DOCUMENTAL,
    MODULES.PRODUCCION,
    MODULES.SEGURIDAD,
    MODULES.CONFIGURACIONES
  ],
  salud: [
    MODULES.DASHBOARD,
    MODULES.INVENTARIOS,
    MODULES.VENTAS,
    MODULES.RESERVAS,
    MODULES.CRM,
    MODULES.PROYECTOS,
    MODULES.DOCUMENTAL,
    MODULES.RRHH,
    MODULES.FINANZAS,
    MODULES.COMPRAS,
    MODULES.BI,
    MODULES.PRODUCCION,
    MODULES.SEGURIDAD,
    MODULES.CONFIGURACIONES
  ],
  ong: [
    MODULES.DASHBOARD,
    MODULES.INVENTARIOS,
    MODULES.VENTAS,
    MODULES.PROYECTOS,
    MODULES.FINANZAS,
    MODULES.CRM,
    MODULES.DOCUMENTAL,
    MODULES.COMPRAS,
    MODULES.RRHH,
    MODULES.BI,
    MODULES.RESERVAS,
    MODULES.PRODUCCION,
    MODULES.SEGURIDAD,
    MODULES.CONFIGURACIONES
  ],
  restaurante: [
    MODULES.DASHBOARD,
    MODULES.RESERVAS,
    MODULES.INVENTARIOS,
    MODULES.PRODUCCION,
    MODULES.VENTAS,
    MODULES.COMPRAS,
    MODULES.CRM,
    MODULES.FINANZAS,
    MODULES.PROYECTOS,
    MODULES.RRHH,
    MODULES.BI,
    MODULES.DOCUMENTAL,
    MODULES.CONFIGURACIONES
  ],
  retail: [
    MODULES.DASHBOARD,
    MODULES.RESERVAS,
    MODULES.INVENTARIOS,
    MODULES.VENTAS,
    MODULES.COMPRAS,
    MODULES.BI,
    MODULES.CRM,
    MODULES.FINANZAS,
    MODULES.RRHH,
    MODULES.DOCUMENTAL,
    MODULES.CONFIGURACIONES
  ],
  transporte: [
    MODULES.DASHBOARD,
    MODULES.INVENTARIOS,
    MODULES.VENTAS,
    MODULES.RESERVAS,
    MODULES.PROYECTOS,
    MODULES.COMPRAS,
    MODULES.BI,
    MODULES.DOCUMENTAL,
    MODULES.FINANZAS,
    MODULES.RRHH,
    MODULES.CRM,
    MODULES.PRODUCCION,
    MODULES.SEGURIDAD,
    MODULES.CONFIGURACIONES
  ],
  legal: [
    MODULES.DASHBOARD,
    MODULES.CRM,
    MODULES.RESERVAS,
    MODULES.PROYECTOS,
    MODULES.VENTAS,
    MODULES.DOCUMENTAL,
    MODULES.SEGURIDAD,
    MODULES.CONFIGURACIONES
  ],
  total: Object.values(MODULES)
}

/**
 * Terminología dinámica por categoría
 * Permite que el ERP cambie sus etiquetas según el rubro
 */
export const TERMINOLOGY = {
  automotor: {
    [MODULES.PROYECTOS]: 'Órdenes de Servicio',
    [MODULES.INVENTARIOS]: 'Repuestos e Insumos',
    [MODULES.VENTAS]: 'Ventas y Taller',
    [MODULES.RESERVAS]: 'Reservas y Citas',
    'Productos': 'Repuestos e Insumos',
    'Servicios': 'Mano de Obra',
    'Clientes': 'Clientes y Vehículos'
  },
  indumentaria: {
    [MODULES.INVENTARIOS]: 'Stock y Variantes',
    [MODULES.VENTAS]: 'Ventas POS / Online',
    [MODULES.COMPRAS]: 'Abastecimiento / Temporada',
    [MODULES.PROYECTOS]: 'Colecciones y Diseño',
    [MODULES.RESERVAS]: 'Citas de Prueba',
    'Clientes': 'Clientes y Fidelización'
  },
  arte: {
    [MODULES.PROYECTOS]: 'Obras y Eventos',
    [MODULES.DOCUMENTAL]: 'Contratos y Licencias',
    [MODULES.INVENTARIOS]: 'Equipos y Activos',
    [MODULES.RESERVAS]: 'Citas y Sesiones',
    'Productos': 'Servicios y Derechos',
    'Clientes': 'Sponsors y Audiencia'
  },
  belleza: {
    [MODULES.PROYECTOS]: 'Agenda y Citas',
    [MODULES.RESERVAS]: 'Citas y Turnos',
    [MODULES.INVENTARIOS]: 'Insumos y Cosméticos',
    [MODULES.VENTAS]: 'Facturación y Servicios',
    'Productos': 'Productos y Tratamientos',
    'Clientes': 'Ficha de Clientes'
  },
  educacion: {
    [MODULES.PROYECTOS]: 'Gestión Académica',
    [MODULES.VENTAS]: 'Matrículas y Pensiones',
    [MODULES.FINANZAS]: 'Caja y Morosidad',
    [MODULES.RESERVAS]: 'Agenda Académica',
    'Productos': 'Cursos y Programas',
    'Clientes': 'Alumnos / Estudiantes'
  },
  eventos: {
    [MODULES.PROYECTOS]: 'Gestión de Eventos',
    [MODULES.COMPRAS]: 'Proveedores y Servicios',
    [MODULES.DOCUMENTAL]: 'Contratos y Permisos',
    [MODULES.RESERVAS]: 'Agenda de Eventos',
    'Productos': 'Paquetes y Servicios',
    'Clientes': 'Organizadores y Novios'
  },
  finanzas: {
    [MODULES.FINANZAS]: 'Core Financiero',
    [MODULES.PROYECTOS]: 'Cartera de Créditos',
    [MODULES.DOCUMENTAL]: 'Expedientes y Contratos',
    [MODULES.RESERVAS]: 'Citas y Asesorías',
    'Productos': 'Productos Financieros',
    'Clientes': 'Prestatarios / Inversionistas'
  },
  hotel: {
    [MODULES.PROYECTOS]: 'Gestión de Reservas',
    [MODULES.RESERVAS]: 'Reserva',
    [MODULES.INVENTARIOS]: 'Amenities e Insumos',
    [MODULES.VENTAS]: 'Check-out y Facturación',
    [MODULES.PRODUCCION]: 'Cocina / Preparación',
    'Productos': 'Habitaciones y Servicios',
    'Clientes': 'Huéspedes',
    'Gestión de Cuartos': 'Gestión de Cuartos',
    'Gestión de Mesas': 'Gestión de Mesas (Restaurante)',
    'Calendario de Reservas': 'Calendario de Reservas',
    'Mesas': 'Gestión de Mesas (Restaurante)',
    'Cuartos': 'Gestión de Cuartos'
  },
  salud: {
    [MODULES.CRM]: 'Gestión de Pacientes',
    [MODULES.RESERVAS]: 'Agenda Médica',
    [MODULES.PROYECTOS]: 'Tratamientos y Procedimientos',
    [MODULES.DOCUMENTAL]: 'Historias y Consentimientos',
    'Productos': 'Consultas y Servicios',
    'Clientes': 'Pacientes'
  },
  restaurante: {
    [MODULES.PRODUCCION]: 'Cocina / Preparación',
    [MODULES.RESERVAS]: 'Mesas y Reservas',
    [MODULES.INVENTARIOS]: 'Insumos y Despensa',
    [MODULES.PROYECTOS]: 'Operación de Mesas',
    'Productos': 'Platos y Bebidas',
    'Clientes': 'Comensales',
    'Mesas': 'Gestión de Mesas',
    'Calendario': 'Reservas'
  },
  retail: {
    [MODULES.INVENTARIOS]: 'Stock y Tiendas',
    [MODULES.VENTAS]: 'Punto de Venta (POS)',
    [MODULES.COMPRAS]: 'Reposición y Compras',
    [MODULES.RESERVAS]: 'Separado/Recojo',
    'Reservas y Citas': 'Separado/Recojo',
    'Citas y Reservas': 'Separado/Recojo',
    'Clientes': 'Clientes Retail'
  },
  transporte: {
    [MODULES.PROYECTOS]: 'Rutas y Viajes',
    [MODULES.INVENTARIOS]: 'Flota y Logística',
    [MODULES.DOCUMENTAL]: 'Documentación y Seguros',
    [MODULES.RESERVAS]: 'Reservas de Viaje',
    'Productos': 'Servicios de Transporte',
    'Clientes': 'Clientes / Remitentes'
  },
}

/**
 * Mapea las etiquetas del menú de la barra lateral a los valores estandarizados de MODULES
 */
export const mapLabelToModuleValue = (label) => {
  if (label === 'Punto de Venta (POS)') return MODULES.VENTAS; // 'Ventas y Facturación'
  if (label === 'Reposición y Compras') return MODULES.COMPRAS; // 'Compras y Abastecimiento'
  if (label === 'Producción') return MODULES.PRODUCCION; // 'Producción y Operaciones'
  if (label === 'Administración') return MODULES.SEGURIDAD; // 'Seguridad y Administración'
  if (label === 'Configuraciones') return MODULES.CONFIGURACIONES; // 'Configuraciones Generales'
  return label;
}

/**
 * Obtiene la etiqueta personalizada para un módulo según la categoría
 */
export const getModuleLabel = (defaultLabel, categoryId) => {
  const category = categoryId || 'total'
  if (!TERMINOLOGY[category]) return defaultLabel

  // Primero intentar buscar por la etiqueta original
  if (TERMINOLOGY[category][defaultLabel]) {
    return TERMINOLOGY[category][defaultLabel]
  }

  // Si no se encuentra, buscar por la etiqueta mapeada al módulo estándar
  const mappedLabel = mapLabelToModuleValue(defaultLabel)
  if (TERMINOLOGY[category][mappedLabel]) {
    return TERMINOLOGY[category][mappedLabel]
  }

  return defaultLabel
}

/**
 * Función para verificar si un módulo está permitido para una categoría
 * INVENTARIOS (Stock y Tiendas), DASHBOARD y CONFIGURACIONES son siempre visibles
 */
export const isModuleAllowed = (moduleLabel, categoryId) => {
  const category = categoryId || 'total'
  if (isTotalType(category)) return true
  const allowed = CATEGORY_MODULES[category]
  if (!allowed || !allowed.length) return true
  const mapped = mapLabelToModuleValue(moduleLabel)
  if (
    mapped === MODULES.DASHBOARD ||
    mapped === MODULES.CONFIGURACIONES ||
    mapped === MODULES.INVENTARIOS
  ) {
    return true
  }
  return allowed.includes(mapped) || allowed.includes(moduleLabel)
}

