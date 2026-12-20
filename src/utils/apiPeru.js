const TOKEN = 'Bearer e0003ee21ae096ae2ba0a34b2226fd7eb7d0a3bc89b868b3ab53e16e12be9ba9'

function isLocalHost() {
  return typeof location !== 'undefined' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
}

/** Rutas relativas (p.ej. "ruc", "ruc-contacto", "ruc-domicilio-fiscal") */
function urlsFor(path) {
  const p = String(path || '').replace(/^\//, '')
  const local = isLocalHost()
  // Local: proxy Vite /apiperu → apiperu.dev/api
  // Prod: api.apiperu.dev (nuevo) + legacy apiperu.dev/api
  return local
    ? [`/apiperu/${p}`, `https://api.apiperu.dev/${p}`, `https://apiperu.dev/api/${p}`]
    : [`https://api.apiperu.dev/${p}`, `https://apiperu.dev/api/${p}`, `/apiperu/${p}`]
}

export async function postApiPeru(path, body) {
  let lastError = null
  for (const url of urlsFor(path)) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: TOKEN
        },
        body: JSON.stringify(body)
      })
      const data = await response.json().catch(() => null)
      if (data && data.success && data.data) {
        return data.data
      }
      lastError = new Error((data && (data.message || data.error || data.code)) || `Sin datos (${path})`)
    } catch (err) {
      lastError = err
    }
  }
  throw lastError || new Error(`No se pudo consultar ${path}`)
}

export function tipoDocApiPeru(tipoDocumento, numero) {
  const digits = String(numero || '').replace(/\D/g, '')
  if (tipoDocumento === 'RUC' || digits.length === 11) return { endpoint: 'ruc', digits }
  if (tipoDocumento === 'DNI' || digits.length === 8) return { endpoint: 'dni', digits }
  return { endpoint: null, digits }
}

export async function consultarApiPeru(tipoDocumento, numero) {
  const { endpoint, digits } = tipoDocApiPeru(tipoDocumento, numero)
  if (!endpoint) {
    throw new Error('Ingrese un DNI de 8 dígitos o un RUC de 11 dígitos')
  }
  if (endpoint === 'dni' && digits.length !== 8) {
    throw new Error('El DNI debe tener 8 dígitos')
  }
  if (endpoint === 'ruc' && digits.length !== 11) {
    throw new Error('El RUC debe tener 11 dígitos')
  }

  const data = await postApiPeru(endpoint, { [endpoint]: digits })
  return { endpoint, digits, data }
}

/**
 * RUC completo: ficha SUNAT + domicilio fiscal + teléfonos/correos.
 * Cada endpoint consume 1 consulta; fallos parciales no bloquean el resto.
 */
export async function consultarRucCompleto(rucDigits) {
  const ruc = String(rucDigits || '').replace(/\D/g, '')
  if (ruc.length !== 11) {
    throw new Error('El RUC debe tener 11 dígitos')
  }

  const [baseRes, domicilioRes, contactoRes] = await Promise.allSettled([
    postApiPeru('ruc', { ruc }),
    postApiPeru('ruc-domicilio-fiscal', { ruc }),
    postApiPeru('ruc-contacto', { ruc })
  ])

  const base = baseRes.status === 'fulfilled' ? baseRes.value : null
  const domicilio = domicilioRes.status === 'fulfilled' ? domicilioRes.value : null
  const contacto = contactoRes.status === 'fulfilled' ? contactoRes.value : null

  if (!base && !domicilio && !contacto) {
    const err =
      (baseRes.status === 'rejected' && baseRes.reason) ||
      (domicilioRes.status === 'rejected' && domicilioRes.reason) ||
      (contactoRes.status === 'rejected' && contactoRes.reason)
    throw err || new Error('No se encontraron datos para este RUC')
  }

  const correos = Array.isArray(contacto?.correos) ? contacto.correos.filter(Boolean) : []
  const telefonos = Array.isArray(contacto?.telefonos) ? contacto.telefonos.filter(Boolean) : []

  const mapped = mapearDatosApiPeru('ruc', {
    ...(base || {}),
    ...(domicilio || {}),
    email: correos[0] || '',
    correo: correos[0] || '',
    telefono: telefonos[0] || '',
    correos,
    telefonos
  })

  // Preferir domicilio fiscal si vino
  if (domicilio) {
    mapped.direccionPrincipal =
      domicilio.direccion_completa || domicilio.direccion || mapped.direccionPrincipal || ''
    mapped.departamento = domicilio.departamento || mapped.departamento || ''
    mapped.provincia = domicilio.provincia || mapped.provincia || ''
    mapped.distrito = domicilio.distrito || mapped.distrito || ''
    mapped.ubigeo =
      domicilio.ubigeo_sunat ||
      (Array.isArray(domicilio.ubigeo) ? domicilio.ubigeo[domicilio.ubigeo.length - 1] : domicilio.ubigeo) ||
      mapped.ubigeo ||
      ''
    mapped.actividadEconomica = domicilio.actividad_economica || ''
  }

  mapped.correoElectronico = correos[0] || mapped.correoElectronico || ''
  mapped.telefono = telefonos[0] || mapped.telefono || ''
  mapped.correos = correos
  mapped.telefonos = telefonos
  mapped._fuentes = {
    ruc: !!base,
    domicilio: !!domicilio,
    contacto: !!contacto
  }

  if (!mapped.razonSocial && base) {
    mapped.razonSocial = base.nombre_o_razon_social || base.razon_social || ''
  }

  return { ruc, data: { base, domicilio, contacto }, mapped }
}

export function mapearDatosApiPeru(endpoint, d) {
  if (endpoint === 'dni') {
    return {
      nombres: d.nombres || '',
      apellidos: `${d.apellido_paterno || d.apellidoPaterno || ''} ${d.apellido_materno || d.apellidoMaterno || ''}`.trim(),
      direccionPrincipal: d.direccion_completa || d.direccion || d.domicilio_fiscal || '',
      ubigeo: d.ubigeo_sunat || d.ubigeo_reniec || (Array.isArray(d.ubigeo) ? d.ubigeo[d.ubigeo.length - 1] : d.ubigeo) || ''
    }
  }
  const apiRegimen = String(d.regimen || d.regimen_tributario || d.ple_regimen_tributario || '').toUpperCase()
  let regimen = ''
  if (apiRegimen.includes('MYPE')) regimen = 'RMT (Régimen MYPE Tributario)'
  else if (apiRegimen.includes('ESPECIAL')) regimen = 'RER (Régimen Especial de Renta)'
  else if (apiRegimen.includes('RUS')) regimen = 'Nuevo RUS (Régimen Único Simplificado)'
  else if (apiRegimen.includes('GENERAL')) regimen = 'Régimen General'

  const correos = Array.isArray(d.correos) ? d.correos.filter(Boolean) : []
  const telefonos = Array.isArray(d.telefonos) ? d.telefonos.filter(Boolean) : []

  return {
    razonSocial: d.nombre_o_razon_social || d.razon_social || '',
    direccionPrincipal: d.direccion_completa || d.direccion || d.domicilio_fiscal || '',
    ubigeo: d.ubigeo_sunat || (Array.isArray(d.ubigeo) ? d.ubigeo[d.ubigeo.length - 1] : d.ubigeo) || '',
    departamento: d.departamento || '',
    provincia: d.provincia || '',
    distrito: d.distrito || '',
    estadoSunat: d.estado || '',
    condicionSunat: d.condicion || d.condicion_domicilio || '',
    estadoSistema: d.estado === 'ACTIVO' ? 'ACTIVO' : (d.estado || ''),
    correoElectronico: correos[0] || d.email || d.correo || d.correo_electronico || '',
    telefono: telefonos[0] || d.telefono || d.telefono_fijo || d.celular || '',
    correos,
    telefonos,
    actividadEconomica: d.actividad_economica || '',
    regimen
  }
}
