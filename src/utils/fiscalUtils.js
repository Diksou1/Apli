import { TAX_REGIMES } from './taxConstants'

// Constantes fiscales Perú
export const TASA_IGV = 0.18 // 18%

/**
 * Calcula el IGV a partir de la base imponible
 * @param {number} baseImponible - Base imponible (precio sin IGV)
 * @returns {number} IGV calculado
 */
export const calcularIGV = (baseImponible) => {
  return Math.round((baseImponible * TASA_IGV) * 100) / 100
}

/**
 * Calcula la base imponible a partir del precio total (con IGV incluido)
 * @param {number} precioTotal - Precio total con IGV incluido
 * @returns {number} Base imponible (precio sin IGV)
 */
export const calcularBaseImponibleDesdeTotal = (precioTotal) => {
  return Math.round((precioTotal / (1 + TASA_IGV)) * 100) / 100
}

/**
 * Calcula el precio total a partir de la base imponible
 * @param {number} baseImponible - Base imponible (precio sin IGV)
 * @returns {number} Precio total con IGV
 */
export const calcularPrecioTotal = (baseImponible) => {
  return Math.round((baseImponible * (1 + TASA_IGV)) * 100) / 100
}

/**
 * Calcula el IGV mensual para PDT 621
 * @param {Array} ventas - Array de ventas del mes
 * @param {Array} compras - Array de compras del mes (con IGV crédito fiscal)
 * @returns {Object} Resumen del PDT 621
 */
export const calcularPDT621 = (ventas = [], compras = []) => {
  // IGV por ventas (débito fiscal)
  const igvVentas = ventas.reduce((sum, v) => {
    return sum + (v.impuesto || calcularIGV(v.baseImponible || v.subtotal || 0))
  }, 0)

  // IGV crédito fiscal (de compras)
  const igvCreditoFiscal = compras.reduce((sum, c) => {
    return sum + (c.igvCreditoFiscal || c.impuesto || 0)
  }, 0)

  // IGV a pagar
  const igvAPagar = Math.max(0, igvVentas - igvCreditoFiscal)

  // Base imponible de ventas
  const baseImponibleVentas = ventas.reduce((sum, v) => {
    return sum + (v.baseImponible || v.subtotal || 0)
  }, 0)

  // Base imponible de compras
  const baseImponibleCompras = compras.reduce((sum, c) => {
    return sum + (c.baseImponible || c.subtotal || 0)
  }, 0)

  return {
    igvVentas: Math.round(igvVentas * 100) / 100,
    igvCreditoFiscal: Math.round(igvCreditoFiscal * 100) / 100,
    igvAPagar: Math.round(igvAPagar * 100) / 100,
    baseImponibleVentas: Math.round(baseImponibleVentas * 100) / 100,
    baseImponibleCompras: Math.round(baseImponibleCompras * 100) / 100,
    totalVentas: Math.round((baseImponibleVentas + igvVentas) * 100) / 100,
    totalCompras: Math.round((baseImponibleCompras + igvCreditoFiscal) * 100) / 100
  }
}

/**
 * Calcula el pago a cuenta mensual del Impuesto a la Renta según el régimen
 * @param {number} ventasMensuales - Total de ventas del mes
 * @param {string} regimeId - ID del régimen tributario (NRUS, RER, RMT, RG)
 * @returns {number} Pago a cuenta mensual
 */
export const calcularPagoCuentaRentaMensual = (ventasMensuales, regimeId = 'RG') => {
  const regime = TAX_REGIMES[regimeId] || TAX_REGIMES.RG;

  if (regimeId === 'NRUS') {
    // El NRUS paga una cuota fija, no un porcentaje (según categoría)
    if (ventasMensuales <= 5000) return 20;
    if (ventasMensuales <= 8000) return 50;
    return 50; // Límite excedido para NRUS
  }

  if (regimeId === 'RMT') {
    // RMT: 1% si ingresos <= 300 UIT, 1.5% si > 300 UIT
    // Simplificado a 1% para este ejemplo si no tenemos UIT exacto
    return Math.round((ventasMensuales * 0.01) * 100) / 100;
  }

  const rate = regime.rentaRate || 0.015; // RER y RG suelen usar 1.5% como base o coeficiente
  return Math.round((ventasMensuales * rate) * 100) / 100
}

/**
 * Calcula el Impuesto a la Renta anual según el régimen
 * @param {number} ingresos - Ingresos totales del año
 * @param {number} gastosDeducibles - Gastos deducibles del año
 * @param {number} pagosMensuales - Suma de pagos a cuenta mensuales realizados
 * @param {string} regimeId - ID del régimen tributario
 * @returns {Object} Resumen del Impuesto a la Renta anual
 */
export const calcularImpuestoRentaAnual = (ingresos, gastosDeducibles, pagosMensuales = 0, regimeId = 'RG') => {
  const regime = TAX_REGIMES[regimeId] || TAX_REGIMES.RG;
  const utilidad = ingresos - gastosDeducibles
  
  let impuestoCalculado = 0;
  
  if (regimeId === 'RMT') {
    // Escala progresiva RMT
    // Hasta 15 UIT: 10%, Exceso: 29.5%
    const uitValue = 5300; // UIT 2026 proyectada
    const limit15 = 15 * uitValue;
    
    if (utilidad <= limit15) {
      impuestoCalculado = utilidad * 0.10;
    } else {
      impuestoCalculado = (limit15 * 0.10) + ((utilidad - limit15) * 0.295);
    }
  } else if (regimeId === 'RER' || regimeId === 'NRUS') {
    // Estos regímenes no tienen declaración anual / el pago mensual es definitivo
    return {
      ingresos,
      gastosDeducibles,
      utilidad,
      impuestoCalculado: 0,
      pagosMensuales,
      impuestoAPagar: 0,
      mensaje: 'Este régimen no requiere declaración anual.'
    }
  } else {
    // Régimen General
    impuestoCalculado = Math.max(0, utilidad * 0.295);
  }

  const impuestoAPagar = Math.max(0, impuestoCalculado - pagosMensuales)

  return {
    ingresos: Math.round(ingresos * 100) / 100,
    gastosDeducibles: Math.round(gastosDeducibles * 100) / 100,
    utilidad: Math.round(utilidad * 100) / 100,
    impuestoCalculado: Math.round(impuestoCalculado * 100) / 100,
    pagosMensuales: Math.round(pagosMensuales * 100) / 100,
    impuestoAPagar: Math.round(impuestoAPagar * 100) / 100
  }
}

/**
 * Genera el Registro de Ventas (RVIE) en formato SUNAT
 * @param {Array} ventas - Array de ventas
 * @returns {Array} Array de registros formateados para SUNAT
 */
export const generarRegistroVentas = (ventas) => {
  return ventas.map((venta, index) => {
    const fecha = venta.fecha || new Date().toISOString().split('T')[0]
    const tipoComprobante = venta.tipoComprobante || 'FACTURA'
    const numero = venta.numeroComprobante || venta.id || `F001-${String(index + 1).padStart(8, '0')}`
    const cliente = venta.cliente || 'Cliente'
    const rucCliente = venta.rucCliente || ''
    const baseImponible = venta.baseImponible || venta.subtotal || 0
    const igv = venta.impuesto || calcularIGV(baseImponible)
    const total = venta.total || (baseImponible + igv)

    return {
      fecha,
      tipoComprobante,
      numero,
      cliente,
      rucCliente,
      baseImponible: Math.round(baseImponible * 100) / 100,
      igv: Math.round(igv * 100) / 100,
      total: Math.round(total * 100) / 100
    }
  })
}

/**
 * Genera el Registro de Compras (RCE) en formato SUNAT
 * @param {Array} compras - Array de compras/facturas de proveedores
 * @returns {Array} Array de registros formateados para SUNAT
 */
export const generarRegistroCompras = (compras) => {
  return compras.map((compra, index) => {
    const fecha = compra.fecha || compra.fechaVencimiento || new Date().toISOString().split('T')[0]
    const tipoComprobante = compra.tipoComprobante || 'FACTURA'
    const numero = compra.numero || compra.id || `C001-${String(index + 1).padStart(8, '0')}`
    const proveedor = compra.proveedorNombre || compra.proveedor || 'Proveedor'
    const rucProveedor = compra.rucProveedor || compra.ruc || ''
    const baseImponible = compra.baseImponible || compra.subtotal || (compra.monto ? calcularBaseImponibleDesdeTotal(compra.monto) : 0)
    const igvCreditoFiscal = compra.igvCreditoFiscal || compra.impuesto || calcularIGV(baseImponible)
    const total = compra.total || compra.monto || (baseImponible + igvCreditoFiscal)

    return {
      fecha,
      tipoComprobante,
      numero,
      proveedor,
      rucProveedor,
      baseImponible: Math.round(baseImponible * 100) / 100,
      igvCreditoFiscal: Math.round(igvCreditoFiscal * 100) / 100,
      total: Math.round(total * 100) / 100
    }
  })
}

/**
 * Exporta datos a formato TXT para SUNAT (PLE)
 * @param {Array} registros - Array de registros
 * @param {string} tipo - Tipo de registro ('ventas' o 'compras')
 * @returns {string} Contenido del archivo TXT
 */
export const exportarATXT = (registros, tipo = 'ventas') => {
  let contenido = ''
  
  if (tipo === 'ventas') {
    // Encabezado para Registro de Ventas
    contenido += 'FECHA|TIPO_COMPROBANTE|NUMERO|CLIENTE|RUC|BASE_IMPONIBLE|IGV|TOTAL\n'
    registros.forEach(reg => {
      contenido += `${reg.fecha}|${reg.tipoComprobante}|${reg.numero}|${reg.cliente}|${reg.rucCliente}|${reg.baseImponible.toFixed(2)}|${reg.igv.toFixed(2)}|${reg.total.toFixed(2)}\n`
    })
  } else if (tipo === 'compras') {
    // Encabezado para Registro de Compras
    contenido += 'FECHA|TIPO_COMPROBANTE|NUMERO|PROVEEDOR|RUC|BASE_IMPONIBLE|IGV_CREDITO_FISCAL|TOTAL\n'
    registros.forEach(reg => {
      contenido += `${reg.fecha}|${reg.tipoComprobante}|${reg.numero}|${reg.proveedor}|${reg.rucProveedor}|${reg.baseImponible.toFixed(2)}|${reg.igvCreditoFiscal.toFixed(2)}|${reg.total.toFixed(2)}\n`
    })
  }
  
  return contenido
}

/**
 * Descarga un archivo de texto
 * @param {string} contenido - Contenido del archivo
 * @param {string} nombreArchivo - Nombre del archivo
 */
export const descargarArchivo = (contenido, nombreArchivo) => {
  const blob = new Blob([contenido], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = nombreArchivo
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/**
 * Obtiene las ventas de un período específico
 * @param {Array} ventas - Array de todas las ventas
 * @param {Date} fechaInicio - Fecha de inicio
 * @param {Date} fechaFin - Fecha de fin
 * @returns {Array} Ventas filtradas por período
 */
export const filtrarPorPeriodo = (ventas, fechaInicio, fechaFin) => {
  return ventas.filter(venta => {
    const fechaVenta = new Date(venta.fecha)
    return fechaVenta >= fechaInicio && fechaVenta <= fechaFin
  })
}

/**
 * Obtiene las compras de un período específico desde asientos contables
 * @param {Array} asientos - Array de asientos contables
 * @param {Date} fechaInicio - Fecha de inicio
 * @param {Date} fechaFin - Fecha de fin
 * @returns {Array} Compras extraídas de los asientos
 */
export const obtenerComprasDesdeAsientos = (asientos, fechaInicio, fechaFin) => {
  const compras = []
  const asientosCompras = asientos.filter(a => 
    a.origen === 'compra_manual' || 
    a.cuenta?.includes('Mercaderías') ||
    a.cuenta?.includes('IGV Crédito Fiscal')
  )

  // Agrupar asientos por referencia (misma compra)
  const comprasAgrupadas = {}
  
  asientosCompras.forEach(asiento => {
    const fecha = new Date(asiento.fecha)
    if (fecha >= fechaInicio && fecha <= fechaFin) {
      const ref = asiento.referencia || asiento.id
      if (!comprasAgrupadas[ref]) {
        comprasAgrupadas[ref] = {
          fecha: asiento.fecha,
          proveedor: asiento.descripcion?.replace('Compra a ', '').replace('Cuentas por Pagar - ', '') || 'Proveedor',
          baseImponible: 0,
          igvCreditoFiscal: 0,
          total: 0
        }
      }

      if (asiento.cuenta?.includes('Mercaderías')) {
        comprasAgrupadas[ref].baseImponible += asiento.debe || 0
      } else if (asiento.cuenta?.includes('IGV Crédito Fiscal')) {
        comprasAgrupadas[ref].igvCreditoFiscal += asiento.debe || 0
      } else if (asiento.cuenta?.includes('Cuentas por Pagar')) {
        comprasAgrupadas[ref].total += asiento.haber || 0
      }
    }
  })

  return Object.values(comprasAgrupadas)
}


/**
 * Cronograma SUNAT 2026 por último dígito del RUC
 */
export const CRONOGRAMA_SUNAT_2026 = {
  0: { // Ene, Feb, Mar, Abr, May, Jun, Jul, Ago, Set, Oct, Nov, Dic
    days: ['2026-02-16', '2026-03-16', '2026-04-17', '2026-05-18', '2026-06-15', '2026-07-15', '2026-08-18', '2026-09-15', '2026-10-16', '2026-11-16', '2026-12-17', '2027-01-18']
  },
  1: {
    days: ['2026-02-17', '2026-03-17', '2026-04-20', '2026-05-19', '2026-06-16', '2026-07-16', '2026-08-19', '2026-09-16', '2026-10-19', '2026-11-17', '2026-12-18', '2027-01-19']
  },
  2: {
    days: ['2026-02-18', '2026-03-18', '2026-04-21', '2026-05-20', '2026-06-17', '2026-07-17', '2026-08-20', '2026-09-17', '2026-10-20', '2026-11-18', '2026-12-21', '2027-01-20']
  },
  3: {
    days: ['2026-02-18', '2026-03-18', '2026-04-21', '2026-05-20', '2026-06-17', '2026-07-17', '2026-08-20', '2026-09-17', '2026-10-20', '2026-11-18', '2026-12-21', '2027-01-20']
  },
  4: {
    days: ['2026-02-19', '2026-03-19', '2026-04-22', '2026-05-21', '2026-06-18', '2026-07-20', '2026-08-21', '2026-09-18', '2026-10-21', '2026-11-19', '2026-12-22', '2027-01-21']
  },
  5: {
    days: ['2026-02-19', '2026-03-19', '2026-04-22', '2026-05-21', '2026-06-18', '2026-07-20', '2026-08-21', '2026-09-18', '2026-10-21', '2026-11-19', '2026-12-22', '2027-01-21']
  },
  6: {
    days: ['2026-02-20', '2026-03-20', '2026-04-23', '2026-05-22', '2026-06-19', '2026-07-21', '2026-08-24', '2026-09-21', '2026-10-22', '2026-11-20', '2026-12-23', '2027-01-22']
  },
  7: {
    days: ['2026-02-20', '2026-03-20', '2026-04-23', '2026-05-22', '2026-06-19', '2026-07-21', '2026-08-24', '2026-09-21', '2026-10-22', '2026-11-20', '2026-12-23', '2027-01-22']
  },
  8: {
    days: ['2026-02-23', '2026-03-23', '2026-04-24', '2026-05-25', '2026-06-22', '2026-07-22', '2026-08-25', '2026-09-22', '2026-10-23', '2026-11-23', '2026-12-24', '2027-01-25']
  },
  9: {
    days: ['2026-02-23', '2026-03-23', '2026-04-24', '2026-05-25', '2026-06-22', '2026-07-22', '2026-08-25', '2026-09-22', '2026-10-23', '2026-11-23', '2026-12-24', '2027-01-25']
  },
  'bueno': {
    days: ['2026-02-24', '2026-03-24', '2026-04-27', '2026-05-26', '2026-06-23', '2026-07-24', '2026-08-26', '2026-09-23', '2026-10-26', '2026-11-24', '2026-12-28', '2027-01-26']
  }
}

/**
 * Obtiene la fecha de vencimiento de SUNAT basada en el RUC y el periodo
 * @param {string} ruc - RUC de la empresa
 * @param {number} mes - Mes del periodo (1-12)
 * @param {number} anio - Año del periodo (ej. 2026)
 * @returns {string|null} Fecha de vencimiento en formato YYYY-MM-DD
 */
export const getSunatDeadline = (ruc, mes, anio = 2026) => {
  if (!ruc || ruc.length < 11) return null
  if (anio !== 2026) return null // Por ahora solo soportamos 2026

  const lastDigit = parseInt(ruc.slice(-1))
  const schedule = CRONOGRAMA_SUNAT_2026[lastDigit]
  
  if (!schedule) return null
  
  return schedule.days[mes - 1] || null
}
