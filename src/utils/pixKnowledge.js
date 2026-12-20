const fold = (text) =>
  String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

export const PIX_KNOWLEDGE_LIBRARY = [
  {
    id: 'boleta-datos',
    title: 'Boleta de venta electrónica — datos según el monto',
    tags: ['boleta', 'emitir', '700', 'clientes varios', 'anonimo', 'dni', 'sunat'],
    content: `Para emitir una boleta de venta electrónica, los datos requeridos dependen del monto total.

Datos obligatorios para cualquier monto:
- Descripción detallada del bien, servicio o contrato.
- Cantidad y unidad de medida.
- Precios unitarios e importe total.
- Fecha de emisión.

Datos del cliente según el monto:
- Menos de S/ 700: no es obligatorio identificar al comprador. Se puede emitir como "Clientes Varios" o "Anónimo".
- S/ 700 o más: es obligatorio identificar al comprador con tipo de documento (DNI, Carné de Extranjería, Pasaporte o Cédula Diplomática), número de documento, y apellidos y nombres completos.

En Apli, Boleta (Ventas POS / Online) convierte solo notas de venta (o ventas sin cliente) a boleta. No convierte facturas a boletas ni boletas a facturas.`
  },
  {
    id: 'conversion-comprobantes',
    title: 'Conversión entre nota de venta, boleta y factura',
    tags: ['convertir', 'boleta', 'factura', 'nota de venta', 'nota de credito'],
    content: `En Apli solo se puede convertir una NOTA DE VENTA (o una venta sin cliente registrado) a BOLETA.

No se puede convertir de FACTURA a BOLETA.
No se puede convertir de BOLETA a FACTURA.

No se puede transformar de manera directa una boleta de venta electrónica ya emitida en una factura. Las normas tributarias exigen anular primero:
1. Emitir una nota de crédito que anule por completo la boleta original.
2. Generar y emitir una factura nueva con el RUC y los datos correctos del comprador.

Si el usuario pregunta por una boleta concreta, pide la fecha de la boleta y si emitió desde Apli o desde el portal SUNAT.`
  }
]

export function pixKnowledgeSystemBlock() {
  return [
    'Librería de conocimientos PIX (normas del ERP Apli y SUNAT). Úsala por defecto. No inventes conversiones de comprobantes que aquí se prohíben.',
    ...PIX_KNOWLEDGE_LIBRARY.map((e) => `### ${e.title}\n${e.content}`)
  ].join('\n\n')
}

export function answerFromPixKnowledge(question) {
  const n = fold(question)
  if (!n) return null

  const preguntaConversion =
    /se puede convertir/.test(n) ||
    /convertir/.test(n) ||
    /transformar/.test(n) ||
    /pasar de boleta/.test(n) ||
    /pasar de factura/.test(n) ||
    /de boletas? a facturas?/.test(n) ||
    /de facturas? a boletas?/.test(n)

  const boletaAFactura = /boletas?/.test(n) && /facturas?/.test(n) && (preguntaConversion || /cambiar tipo/.test(n))
  const facturaABoleta = /facturas?/.test(n) && /boletas?/.test(n) && /factura.*boleta|de factura/.test(n)
  const notaABoleta = /nota/.test(n) && /boleta/.test(n)
  const reglasBoleta =
    (/boleta/.test(n) && (/700/.test(n) || /clientes varios/.test(n) || /anonimo/.test(n) || /emitir/.test(n) || /datos/.test(n) || /obligator/.test(n)))

  if (boletaAFactura && !notaABoleta) {
    return PIX_KNOWLEDGE_LIBRARY.find((e) => e.id === 'conversion-comprobantes').content
  }
  if (facturaABoleta || (preguntaConversion && /factura/.test(n) && /boleta/.test(n))) {
    return PIX_KNOWLEDGE_LIBRARY.find((e) => e.id === 'conversion-comprobantes').content
  }
  if (notaABoleta || reglasBoleta || (/boleta/.test(n) && preguntaConversion)) {
    if (preguntaConversion && /factura/.test(n)) {
      return PIX_KNOWLEDGE_LIBRARY.find((e) => e.id === 'conversion-comprobantes').content
    }
    return PIX_KNOWLEDGE_LIBRARY.find((e) => e.id === 'boleta-datos').content
  }
  return null
}
