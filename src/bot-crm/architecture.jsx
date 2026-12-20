import { MessageSquare, Database, Activity, Zap, Sparkles, Network, Brain, Send } from 'lucide-react'

// Función para mapear iconos según el tipo de módulo de Make/Integromat
const getModuleIcon = (moduleType) => {
  const type = moduleType.toLowerCase();
  if (type.includes('webhook')) return <Zap size={20} className="text-amber-500" />
  if (type.includes('airtable')) return <Database size={20} className="text-blue-500" />
  if (type.includes('variable')) return <Activity size={20} className="text-green-500" />
  if (type.includes('router')) return <Network size={20} className="text-purple-500" />
  if (type.includes('sendpulse') || type.includes('message')) return <MessageSquare size={20} className="text-primary-500" />
  if (type.includes('openai') || type.includes('groq')) return <Brain size={20} className="text-pink-500" />
  return <Sparkles size={20} />
}

// UNIFICACIÓN: Función que transforma el Blueprint JSON en nodos visuales
export const parseBlueprintToNodes = (blueprint) => {
  if (!blueprint || !blueprint.flow) return { nodes: [], connections: [] }

  const nodes = blueprint.flow.map(module => {
    // Normalización de coordenadas para que quepan en nuestro SVG (900x600)
    // El blueprint suele venir con coordenadas negativas o muy grandes
    const rawX = module.metadata?.designer?.x || 0
    const rawY = module.metadata?.designer?.y || 0
    
    return {
      id: String(module.id),
      // NUEVA LÓGICA: (0,0) en el JSON es el centro del mapa (450, 300)
      x: rawX + 450, 
      y: rawY + 300,
      label: module.metadata?.designer?.name || module.module.split(':')[1],
      icon: getModuleIcon(module.module),
      description: module.metadata?.description || `Módulo ID: ${module.id} (${module.module}). Configuración activa en el Blueprint.`,
      moduleType: module.module
    }
  })

  // EXTRAER CONEXIONES (Soporte Jerárquico Total)
  const connections = []
  
  blueprint.flow.forEach(module => {
    if (module.parentId) {
      connections.push({ from: String(module.parentId), to: String(module.id) })
    }
  })

  // Fallback: Si no hay parentIds definidos, intentar conexión lineal para no romper nada
  if (connections.length === 0 && nodes.length > 1) {
    for (let i = 0; i < nodes.length - 1; i++) {
      connections.push({ from: nodes[i].id, to: nodes[i+1].id })
    }
  }

  return { nodes, connections }
}

// Mantenemos las exportaciones para no romper Cerebro.jsx
export const BOT_CRM_NODES = []
export const BOT_CRM_CONNECTIONS = []

/** Flujo visual: Asistente de Deudas (Cerebro PIX — 3.er mapa) */
export const ASISTENTE_DEUDAS_FLOW = [
  { id: 'asist-entrada', module: 'gateway:CustomWebHook', version: 1, metadata: { designer: { x: 0, y: 0, name: 'Registro' }, description: '📥 Alta de deuda: manual, venta a crédito o mensaje WhatsApp.' } },
  { id: 'asist-deudor', parentId: 'asist-entrada', module: 'airtable:CreateRecord', version: 1, metadata: { designer: { x: 160, y: 0, name: 'Deudor' }, description: '👤 Guarda la persona/negocio: nombre, teléfono y nota.' } },
  { id: 'asist-monto', parentId: 'asist-deudor', module: 'builtin:SetVariable', version: 1, metadata: { designer: { x: 320, y: 0, name: 'Deuda total' }, description: '💵 Monto adeudado inicial de la cuenta.' } },
  { id: 'asist-router', parentId: 'asist-monto', module: 'builtin:BasicRouter', version: 1, metadata: { designer: { x: 480, y: 0, name: 'Plan de cobro' }, description: '🔀 Elige cómo se cobra: diario, parcial o mensual.' } },
  { id: 'asist-diario', parentId: 'asist-router', module: 'builtin:Filter', version: 1, metadata: { designer: { x: 660, y: -140, name: 'Cobros diarios' }, description: '📅 Cuota cada día hasta liquidar el saldo.' } },
  { id: 'asist-parcial', parentId: 'asist-router', module: 'builtin:Filter', version: 1, metadata: { designer: { x: 660, y: 0, name: 'Pagos parciales' }, description: '➗ Abonos libres; cada pago reduce lo que falta.' } },
  { id: 'asist-mensual', parentId: 'asist-router', module: 'builtin:Filter', version: 1, metadata: { designer: { x: 660, y: 140, name: 'Cobros mensuales' }, description: '📆 Cuota fija cada mes (ej. fin de mes).' } },
  { id: 'asist-pagado', parentId: 'asist-parcial', module: 'builtin:SetVariable', version: 1, metadata: { designer: { x: 840, y: 0, name: 'Pagado' }, description: '✅ Suma de todos los abonos registrados.' } },
  { id: 'asist-falta', parentId: 'asist-pagado', module: 'builtin:SetVariable', version: 1, metadata: { designer: { x: 1000, y: 0, name: 'Falta pagar' }, description: '📉 total − pagado = saldo pendiente.' } },
  { id: 'asist-alerta', parentId: 'asist-falta', module: 'crm:SendMessage', version: 1, metadata: { designer: { x: 1160, y: 0, name: 'Recordatorio' }, description: '🔔 PIX / WhatsApp avisa cuotas o saldos vencidos.' } },
  { id: 'asist-cierre', parentId: 'asist-alerta', module: 'builtin:Filter', version: 1, metadata: { designer: { x: 1320, y: 0, name: 'Deuda cerrada' }, description: '🏁 Saldo en 0 → archiva la ficha del deudor.' } },
]

const asistenteParsed = parseBlueprintToNodes({ flow: ASISTENTE_DEUDAS_FLOW })
export const ASISTENTE_NODES = asistenteParsed.nodes
export const ASISTENTE_CONNECTIONS = asistenteParsed.connections

/** Flujo visual: EL INTERPRETE + Encargado de Atención (orquestador) */
export const INTERPRETE_FLOW = [
  {
    id: 'interp-entrada',
    module: 'gateway:CustomWebHook',
    version: 1,
    metadata: {
      designer: { x: 0, y: 0, name: 'Mensaje entrante' },
      description: '📩 Todo texto/media del CRM llega aquí antes de que PIX hable.',
    },
  },
  {
    id: 'interp-interprete',
    parentId: 'interp-entrada',
    module: 'pix:Interpreter',
    version: 1,
    metadata: {
      designer: { x: 200, y: 0, name: 'EL INTERPRETE' },
      description:
        '🎭 Orquestador. Consulta → PIX. Pagos → VEOPAGO. Venta cobrada → VENDEDOR. Boleta, factura o cotización → FACTURADOR. Urgencia humana → Encargado.',
    },
  },
  {
    id: 'interp-router',
    parentId: 'interp-interprete',
    module: 'builtin:BasicRouter',
    version: 1,
    metadata: {
      designer: { x: 400, y: 0, name: '¿Quién responde?' },
      description: '🔀 Rama PIX, VEOPAGO, VENDEDOR, FACTURADOR (boleta, factura, cotización) o Encargado.',
    },
  },
  {
    id: 'interp-rama-pix',
    parentId: 'interp-router',
    module: 'builtin:Filter',
    version: 1,
    metadata: {
      designer: { x: 600, y: -120, name: 'Rama PIX' },
      description: '✅ Intención comercial o saludo normal. PIX sigue con catálogo y pedidos. Los cobros los toma VEOPAGO.',
    },
  },
  {
    id: 'interp-pix-ok',
    parentId: 'interp-rama-pix',
    module: 'openai:ChatGPT',
    version: 1,
    metadata: {
      designer: { x: 800, y: -120, name: 'PIX responde' },
      description: '🤖 PIX atiende productos, precios y pedidos. No cierra la venta: eso lo ordena el intérprete al VENDEDOR.',
    },
  },
  {
    id: 'interp-rama-veopago',
    parentId: 'interp-router',
    module: 'builtin:Filter',
    version: 1,
    metadata: {
      designer: { x: 600, y: 20, name: 'VEOPAGO' },
      description:
        '💚 La captura debe mostrar el nombre de tu bolsa. Fecha y hora se cruzan con la notificación. El comprador se confirma con el DNI de quien yapeó o con el código de 3 números. Con luz verde, el intérprete ordena al VENDEDOR.',
    },
  },
  {
    id: 'interp-veopago-match',
    parentId: 'interp-rama-veopago',
    module: 'builtin:BasicRouter',
    version: 1,
    metadata: {
      designer: { x: 800, y: 20, name: 'Compara ARP' },
      description:
        '🔍 Cruza código, monto y nombre de la captura contra las notificaciones ARP. Sin coincidencia, el pago sigue en verificación.',
    },
  },
  {
    id: 'interp-veopago-sale',
    parentId: 'interp-veopago-match',
    module: 'openai:ChatGPT',
    version: 1,
    metadata: {
      designer: { x: 1000, y: 20, name: 'VENDEDOR' },
      description:
        '🧾 El intérprete le ordena registrar la venta: nombre y apellidos, producto, monto, y descuenta el stock en el inventario de la empresa.',
    },
  },
  {
    id: 'interp-rama-facturador',
    parentId: 'interp-router',
    module: 'builtin:Filter',
    version: 1,
    metadata: {
      designer: { x: 600, y: 140, name: 'FACTURADOR' },
      description:
        '🧾 Hace boletas, facturas y cotizaciones. Pide solo lo que cada documento exige. No convierte una boleta en factura ni una factura en boleta.',
    },
  },
  {
    id: 'interp-facturador-docs',
    parentId: 'interp-rama-facturador',
    module: 'builtin:SetVariable',
    version: 1,
    metadata: {
      designer: { x: 820, y: 140, name: 'Pide los datos' },
      description:
        'Boleta: ítems, cantidad, precio y total. Bajo S/ 700 puede ser Clientes Varios; desde S/ 700 pide DNI (8 dígitos), CE, pasaporte o cédula, más apellidos y nombres. Factura: RUC de 11 dígitos y razón social. Cotización: cliente, productos con cantidad y precio, y la vigencia. La cotización no descuenta stock.',
    },
  },
  {
    id: 'interp-rama-encargado',
    parentId: 'interp-router',
    module: 'builtin:Filter',
    version: 1,
    metadata: {
      designer: { x: 600, y: 260, name: 'Rama Encargado' },
      description: '⛔ Insultos, spam, garantías/horarios/dirección/reclamos → Encargado conoce la empresa de pies a cabeza.',
    },
  },
  {
    id: 'interp-pausa-pix',
    parentId: 'interp-rama-encargado',
    module: 'builtin:SetVariable',
    version: 1,
    metadata: {
      designer: { x: 800, y: 260, name: 'Pausa PIX' },
      description: '⏸️ is_bot_enabled = false. PIX deja de contestar ese chat hasta que el cliente vuelva en serio.',
    },
  },
  {
    id: 'interp-encargado',
    parentId: 'interp-pausa-pix',
    module: 'crm:SendMessage',
    version: 1,
    metadata: {
      designer: { x: 1000, y: 260, name: 'ENCARGADO DE ATENCIÓN' },
      description:
        '🧑‍💼 Conoce de pies a cabeza la empresa: rubro, garantías por producto, horarios y dirección de tienda física. Resuelve reclamos con datos reales; pide respeto si el tono es agresivo. Marca kanban urgente/crítico.',
    },
  },
]

const interpreteParsed = parseBlueprintToNodes({ flow: INTERPRETE_FLOW })
export const INTERPRETE_NODES = interpreteParsed.nodes
export const INTERPRETE_CONNECTIONS = interpreteParsed.connections

// Configuración de la "Construcción" (Arquitectura de procesamiento)
export const BOT_CRM_CONFIG = {
  name: 'Bot CRM Unificado (Live Blueprint)',
  version: '3.0.0-dynamic',
  specialization: 'Gestión de Inventarios y Precios Automatizada',
  models: {
    primary: 'gpt-oss-120b',
    extraction: 'llama-3-api'
  },
  logic: {
    priceCalculation: {
      enableUnit: true,
      enableDozen: true,
      enableHundred: true,
      customPricing: true
    },
    inventorySync: {
      realtime: true,
      buffer: 0.05 // 5% de margen de seguridad
    }
  }
}

