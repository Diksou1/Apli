const API_PERU_TOKEN =
  import.meta.env.VITE_API_PERU_TOKEN ||
  'e0003ee21ae096ae2ba0a34b2226fd7eb7d0a3bc89b868b3ab53e16e12be9ba9'

export const normalizeRuc = (value = '') => String(value).replace(/\D/g, '').slice(0, 11)

export async function fetchRucFromApiPeru(ruc) {
  const clean = normalizeRuc(ruc)
  if (clean.length !== 11) {
    throw new Error('El RUC debe tener 11 dígitos')
  }

  const response = await fetch('https://apiperu.dev/api/ruc', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_PERU_TOKEN}`
    },
    body: JSON.stringify({ ruc: clean })
  })

  const data = await response.json()
  if (!data?.success || !data?.data) {
    throw new Error('No se encontró el RUC en SUNAT')
  }

  const d = data.data
  return {
    ruc: clean,
    razonSocial: String(d.nombre_o_razon_social || d.razon_social || '').trim(),
    direccion: String(d.direccion_completa || d.direccion || d.domicilio_fiscal || '').trim(),
    estado: String(d.estado || '').trim()
  }
}
