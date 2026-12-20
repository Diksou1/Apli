import { completeChat } from './aiKeyPool'

const PIX_VARS = `Comandos canónicos de PIX:
- hora
- horarios
- cuantos productos
- lista productos
- resumen
- marcas
- categorias
- generos
- tallas
- colores
- stock de [producto]
- precio de [producto]
- costo total
- ganancia stock
- imagen de [producto]
- kardex
- dinero acumulado
- ventas de hoy
- ventas del mes
- facturas
- cuantos clientes
- cuantos proveedores
- cuantas tiendas
- cuantos almacenes
- transferencias
- materias primas
- cotizaciones
- pedidos
- personal
- citas de hoy
- reservas del mes
- mesas
- mi empresa
- web-search`

const foldPix = (text) =>
  String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

export const interpretPixCommand = async (text) => {
  const q = String(text || '').trim()
  if (!q) return null
  const n = foldPix(q)
  if (/\bhorarios?\b/.test(n) && !/\b(que\s+hora\s+es|hora\s+es)\b/.test(n)) return 'horarios'
  if (/\b(que\s+hora|hora\s+es|fecha\s+de\s+hoy|que\s+dia\s+es)\b/.test(n) || n === 'hora' || n === 'fecha') {
    return 'hora'
  }
  if (/^(hola+|buenas?|que tal|como estas)\b/.test(n) && n.length < 40) return 'saludo'
  if (/\b(resumen|estado del (erp|sistema)|dame todo)\b/.test(n)) return 'resumen'
  if (/\bganancias?\b/.test(n) || /\butilidad(es)?\b/.test(n)) return 'ganancia stock'
  if (/\bcostos?\b/.test(n) && !/\bmas costoso\b/.test(n)) return 'costo total'
  if (/\bcuesta mas\b/.test(n) || /\bmas caro\b/.test(n) || /\bmayor precio\b/.test(n)) return 'el mas caro'
  if (/\bcuesta menos\b/.test(n) || /\bmas barato\b/.test(n) || /\bmenor precio\b/.test(n)) return 'el mas barato'
  if (/\bmas (stock|unidades|inventario)\b/.test(n)) return 'mas stock'
  if (!/\bstock\b/.test(n) && !/\bprecio\b/.test(n) && !/\bvender\b/.test(n)) {
    if (/\bmarcas?\b/.test(n)) return 'marcas'
    if (/\bcategorias?\b/.test(n)) return 'categorias'
    if (/\bgeneros?\b/.test(n)) return 'generos'
    if (/\btallas?\b/.test(n)) return 'tallas'
    if (/\bcolores?\b/.test(n)) return 'colores'
  }
  if (/\bkardex\b/.test(n)) return 'kardex'
  if (/\bdinero\s+acumulado\b/.test(n) || /\btotal\s+vendido\b/.test(n) || /\bcuanto\s+dinero\b/.test(n)) return 'dinero acumulado'
  if (/\b(convertir|transformar|se puede convertir|de boletas? a facturas?|de facturas? a boletas?)\b/.test(n)) {
    return null
  }
  if (/\b(ley|leyes|decreto|congreso|gobierno|inflacion|tipo de cambio|economia|politica|noticias?)\b/.test(n)) {
    return 'web-search'
  }
  if (/\bfacturas?\b/.test(n) && !/\bboletas?\b/.test(n)) return 'facturas'
  if (/\bboletas?\b/.test(n) && !/\b(emitir|700|regla|convert|nota de venta)\b/.test(n)) return 'facturas'
  if (/\bcuant[oa]s\s+productos\b/.test(n) || /\bproductos\s+tengo\b/.test(n) || /\btotal\s+de\s+productos\b/.test(n)) {
    return 'cuantos productos'
  }
  const { text: out } = await completeChat({
    messages: [
      {
        role: 'system',
        content: `Eres el traductor de Apli Assistent, bot admin del ERP Apli. Devuelve SOLO un comando canónico, o NONE.\n${PIX_VARS}`
      },
      { role: 'user', content: q }
    ],
    temperature: 0,
    max_tokens: 80
  })
  const cmd = String(out || '').replace(/^["'`]+|["'`]+$/g, '').trim()
  if (!cmd || /^none$/i.test(cmd)) return null
  return cmd
}

export const polishPixReply = async (raw, userText) => {
  const text = String(raw || '').trim()
  if (!text) return raw
  const { text: out } = await completeChat({
    messages: [
      {
        role: 'system',
        content: 'Eres Apli Assistent, asistente admin del ERP Apli. Reescribe la respuesta cruda en un mensaje breve, natural y profesional en español. No inventes datos. Conserva cifras, nombres, marcas, tallas, colores y totales exactos. Nunca digas que no tienes marcas si la cruda las menciona. No afirmes que se puede convertir boleta a factura ni factura a boleta: solo nota de venta a boleta.'
      },
      {
        role: 'user',
        content: `Mensaje del usuario:\n${userText || ''}\n\nRespuesta cruda:\n${text}`
      }
    ],
    temperature: 0.4,
    max_tokens: 700
  })
  return String(out || '').trim() || raw
}
