/**
 * Patch Cerebro: add Asistente de Deudas as 3rd architecture map.
 */
const fs = require('fs')
const path = require('path')

const files = [
  'public/assets/index-apli-main.js',
  'dist/assets/index-apli-main.js',
]

const FLOW = `dBe=[{id:"asist-entrada",module:"gateway:CustomWebHook",version:1,metadata:{designer:{x:0,y:0,name:"Registro"},description:"📥 Alta de deuda: manual, venta a crédito o mensaje WhatsApp."}},{id:"asist-deudor",parentId:"asist-entrada",module:"airtable:CreateRecord",version:1,metadata:{designer:{x:160,y:0,name:"Deudor"},description:"👤 Guarda la persona/negocio: nombre, teléfono y nota."}},{id:"asist-monto",parentId:"asist-deudor",module:"builtin:SetVariable",version:1,metadata:{designer:{x:320,y:0,name:"Deuda total"},description:"💵 Monto adeudado inicial de la cuenta."}},{id:"asist-router",parentId:"asist-monto",module:"builtin:BasicRouter",version:1,metadata:{designer:{x:480,y:0,name:"Plan de cobro"},description:"🔀 Elige cómo se cobra: diario, parcial o mensual."}},{id:"asist-diario",parentId:"asist-router",module:"builtin:Filter",version:1,metadata:{designer:{x:660,y:-140,name:"Cobros diarios"},description:"📅 Cuota cada día hasta liquidar el saldo."}},{id:"asist-parcial",parentId:"asist-router",module:"builtin:Filter",version:1,metadata:{designer:{x:660,y:0,name:"Pagos parciales"},description:"➗ Abonos libres; cada pago reduce lo que falta."}},{id:"asist-mensual",parentId:"asist-router",module:"builtin:Filter",version:1,metadata:{designer:{x:660,y:140,name:"Cobros mensuales"},description:"📆 Cuota fija cada mes (ej. fin de mes)."}},{id:"asist-pagado",parentId:"asist-parcial",module:"builtin:SetVariable",version:1,metadata:{designer:{x:840,y:0,name:"Pagado"},description:"✅ Suma de todos los abonos registrados."}},{id:"asist-falta",parentId:"asist-pagado",module:"builtin:SetVariable",version:1,metadata:{designer:{x:1000,y:0,name:"Falta pagar"},description:"📉 total − pagado = saldo pendiente."}},{id:"asist-alerta",parentId:"asist-falta",module:"crm:SendMessage",version:1,metadata:{designer:{x:1160,y:0,name:"Recordatorio"},description:"🔔 PIX / WhatsApp avisa cuotas o saldos vencidos."}},{id:"asist-cierre",parentId:"asist-alerta",module:"builtin:Filter",version:1,metadata:{designer:{x:1320,y:0,name:"Deuda cerrada"},description:"🏁 Saldo en 0 → archiva la ficha del deudor."}}],uBe={flow:dBe}`

const ANCHOR_IBE = 'iBe={flow:sBe}'
const ANCHOR_STATE = 'S=$z(nBe),k=S.nodes,E=S.connections'
const STATE_NEW = 'S=$z(nBe),k=S.nodes,E=S.connections,Q=$z(uBe),De=Q.nodes,Ce=Q.connections'

const ANCHOR_MAP2 = 'R(k,E,"Arquitectura Maestra BOT CRM","Buffer 15s → PIX Firebase → Memoria PIX 24h (RAW) → Pulidor → Splitter → WhatsApp")'

const MAP3 = `R(k,E,"Arquitectura Maestra BOT CRM","Buffer 15s → PIX Firebase → Memoria PIX 24h (RAW) → Pulidor → Splitter → WhatsApp"),a.jsxs("div",{className:"relative py-4",children:[a.jsx("div",{className:"absolute inset-0 flex items-center","aria-hidden":"true",children:a.jsx("div",{className:"w-full border-t border-gray-200 dark:border-gray-800"})}),a.jsx("div",{className:"relative flex justify-center",children:a.jsx("span",{className:"bg-white px-4 text-sm font-medium text-gray-400 dark:bg-[#0f172a]",style:{backgroundColor:"var(--color-bg)"},children:"Cobranza inteligente"})})]}),R(De,Ce,"Asistente de Deudas","Deudores · pagado / falta · cobros diarios, parciales y mensuales")`

function patch(file) {
  let s = fs.readFileSync(file, 'utf8')
  if (s.includes('Asistente de Deudas')) {
    console.log('SKIP already patched:', file)
    return false
  }
  if (!s.includes(ANCHOR_IBE)) throw new Error('missing iBe in ' + file)
  if (!s.includes(ANCHOR_STATE)) throw new Error('missing state in ' + file)
  if (!s.includes(ANCHOR_MAP2)) throw new Error('missing map2 in ' + file)

  s = s.replace(ANCHOR_IBE, ANCHOR_IBE + ',' + FLOW)
  s = s.replace(ANCHOR_STATE, STATE_NEW)
  s = s.replace(ANCHOR_MAP2, MAP3)

  fs.writeFileSync(file, s)
  console.log('OK', file)
  return true
}

for (const f of files) {
  const full = path.join(process.cwd(), f)
  if (!fs.existsSync(full)) {
    console.log('missing', f)
    continue
  }
  patch(full)
}
