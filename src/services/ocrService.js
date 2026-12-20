import { completeVision } from '../utils/aiKeyPool'

const INVOICE_PROMPT = `Analiza esta imagen de factura, boleta o cotización y extrae los datos en JSON.

Campos requeridos:
- ruc (string o null)
- razonSocial (Nombre del emisor o cliente principal)
- fecha (DD/MM/YYYY o YYYY-MM-DD)
- numeroFactura (string o null)
- subtotal (number)
- igv (number)
- total (number)
- productos (array de objetos con: descripcion, cantidad, precioUnitario, total)

Reglas:
1. Sé extremadamente preciso con los números y precios.
2. Si hay una tabla, extrae cada fila como un producto.
3. Devuelve SOLO el JSON, sin explicaciones ni markdown.`

const GENERAL_PROMPT = 'Transcribe todo el texto visible en esta imagen. Si hay tablas, consérvalas.'

const toDataUrl = (imageBase64) => {
  if (!imageBase64) return ''
  return String(imageBase64).startsWith('data:image')
    ? imageBase64
    : `data:image/jpeg;base64,${imageBase64}`
}

const fileToDataUrl = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onloadend = () => resolve(reader.result)
  reader.onerror = () => reject(new Error('No se pudo leer el archivo'))
  reader.readAsDataURL(file)
})

export async function cargarPdfJs() {
  if (typeof window === 'undefined') throw new Error('PDF solo en el navegador')
  if (window.pdfjsLib) return window.pdfjsLib
  await new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'
    s.onload = resolve
    s.onerror = () => reject(new Error('No se pudo cargar el lector de PDF'))
    document.head.appendChild(s)
  })
  window.pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
  return window.pdfjsLib
}

export async function pdfADataUrl(file, maxPages = 2) {
  const pdfjsLib = await cargarPdfJs()
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise
  const pages = Math.min(pdf.numPages || 1, maxPages)
  const canvases = []
  for (let i = 1; i <= pages; i++) {
    const page = await pdf.getPage(i)
    const viewport = page.getViewport({ scale: 2 })
    const canvas = document.createElement('canvas')
    canvas.width = viewport.width
    canvas.height = viewport.height
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise
    canvases.push(canvas)
  }
  if (canvases.length === 1) return canvases[0].toDataURL('image/jpeg', 0.92)
  const width = Math.max(...canvases.map((c) => c.width))
  const height = canvases.reduce((sum, c) => sum + c.height, 0)
  const out = document.createElement('canvas')
  out.width = width
  out.height = height
  const ctx = out.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  let y = 0
  canvases.forEach((c) => {
    ctx.drawImage(c, 0, y)
    y += c.height
  })
  return out.toDataURL('image/jpeg', 0.9)
}

export function dataUrlAArchivoJpeg(dataUrl, name = 'documento.jpg') {
  const raw = String(dataUrl).split(',')[1] || ''
  const bin = atob(raw)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new File([bytes], name, { type: 'image/jpeg' })
}

export async function archivoAImagenOcr(file) {
  if (!file) throw new Error('No hay archivo')
  if (file.type.startsWith('image/')) return fileToDataUrl(file)
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '')) {
    return pdfADataUrl(file, 2)
  }
  throw new Error('Selecciona una imagen (JPG, PNG) o un PDF')
}

const parseJsonFromText = (text) => {
  if (!text) return null
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) return null
  try {
    return JSON.parse(match[0])
  } catch {
    return null
  }
}

export const extractInvoiceFromImage = async (imageBase64) => {
  const { text, model } = await completeVision({
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: INVOICE_PROMPT },
          { type: 'image_url', image_url: { url: toDataUrl(imageBase64) } }
        ]
      }
    ],
    temperature: 0.1,
    max_tokens: 2000
  })
  const invoice = parseJsonFromText(text)
  if (!invoice) {
    throw new Error('La IA no devolvió un JSON de factura válido. Prueba con una imagen más nítida.')
  }
  return { success: true, invoice, rawText: text, model }
}

export const extractTextFromImage = async (imageBase64, prompt) => {
  const { text, model } = await completeVision({
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: prompt || GENERAL_PROMPT },
          { type: 'image_url', image_url: { url: toDataUrl(imageBase64) } }
        ]
      }
    ],
    temperature: 0.1,
    max_tokens: 2000
  })
  return { success: true, text, data: parseJsonFromText(text), model }
}
