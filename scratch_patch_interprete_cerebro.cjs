/**
 * Patch Cerebro live bundles: EL INTERPRETE + Encargado map + sBe nodes.
 */
const fs = require('fs')

const INTERPRETE_FLOW = `apliInterpreteFlow=[{id:"interp-entrada",module:"gateway:CustomWebHook",version:1,metadata:{designer:{x:0,y:0,name:"Mensaje entrante"},description:"📩 Todo texto/media del CRM llega aquí antes de que PIX hable."}},{id:"interp-interprete",parentId:"interp-entrada",module:"pix:Interpreter",version:1,metadata:{designer:{x:200,y:0,name:"EL INTERPRETE"},description:"🎭 Orquestador. Compra/consulta/reclamo → PIX. Maleducado o spam sin sentido → Encargado. Detiene a PIX cuando toca."}},{id:"interp-router",parentId:"interp-interprete",module:"builtin:BasicRouter",version:1,metadata:{designer:{x:400,y:0,name:"¿Quién responde?"},description:"🔀 Rama PIX (ventas) o Encargado de Atención (insultos / mensajes vacíos)."}},{id:"interp-rama-pix",parentId:"interp-router",module:"builtin:Filter",version:1,metadata:{designer:{x:600,y:-120,name:"Rama PIX"},description:"✅ Intención comercial o saludo normal. PIX Catálogo / memoria / cobros siguen."}},{id:"interp-pix-ok",parentId:"interp-rama-pix",module:"openai:ChatGPT",version:1,metadata:{designer:{x:800,y:-120,name:"PIX responde"},description:"🤖 PIX atiende productos, precios, stock, pedidos y pagos."}},{id:"interp-rama-encargado",parentId:"interp-router",module:"builtin:Filter",version:1,metadata:{designer:{x:600,y:140,name:"Rama Encargado"},description:"⛔ Insultos, “webada”, ráfagas de basura (., D, oe) sin relación a comprar/preguntar/reclamar."}},{id:"interp-pausa-pix",parentId:"interp-rama-encargado",module:"builtin:SetVariable",version:1,metadata:{designer:{x:800,y:140,name:"Pausa PIX"},description:"⏸️ is_bot_enabled=false. PIX deja de contestar ese chat hasta que el cliente vuelva en serio."}},{id:"interp-encargado",parentId:"interp-pausa-pix",module:"crm:SendMessage",version:1,metadata:{designer:{x:1000,y:140,name:"ENCARGADO DE ATENCIÓN"},description:"🧑‍💼 Responde con calma, pide respeto y producto/precio/reclamo. Marca kanban urgente/crítico."}}];apliInterpreteBp={flow:apliInterpreteFlow}`

const SBE_INSERT = `{id:"el-interprete",parentId:"entrada-whatsapp",module:"pix:Interpreter",version:1,metadata:{designer:{x:70,y:0,name:"EL INTERPRETE"},description:"🎭 Orquestador: decide si responde PIX o el Encargado de Atención."}},{id:"filtro-encargado",parentId:"el-interprete",module:"builtin:Filter",version:1,metadata:{designer:{x:200,y:260,name:"Cliente tóxico"},description:"⛔ Insultos o spam sin sentido → no pasa a ventas."}},{id:"encargado-atencion",parentId:"filtro-encargado",module:"crm:SendMessage",version:1,metadata:{designer:{x:360,y:260,name:"ENCARGADO DE ATENCIÓN"},description:"🧑‍💼 Pausa PIX y responde con calma. Pide consulta real (producto/precio/reclamo)."}},{id:"router-tipo-entrada"`

function patchFile(file) {
  let s = fs.readFileSync(file, 'utf8')
  let changed = false

  if (!s.includes('apliInterpreteFlow=')) {
    const anchor = 'apliDeudasFlow='
    const idx = s.indexOf(anchor)
    if (idx < 0) throw new Error('apliDeudasFlow not found in ' + file)
    // insert AFTER apliDeudasBp={flow:apliDeudasFlow}
    const bp = 'apliDeudasBp={flow:apliDeudasFlow}'
    const bpi = s.indexOf(bp, idx)
    if (bpi < 0) throw new Error('apliDeudasBp not found in ' + file)
    s = s.slice(0, bpi + bp.length) + ';' + INTERPRETE_FLOW + s.slice(bpi + bp.length)
    changed = true
    console.log('inserted interprete flow', file)
  }

  if (!s.includes('apliInterpreteBp')) {
    throw new Error('apliInterpreteBp missing after insert')
  }

  // Wire parse: Q=$z(apliDeudasBp),De=Q.nodes,Ce=Q.connections
  const wireOld = 'Q=$z(apliDeudasBp),De=Q.nodes,Ce=Q.connections'
  const wireNew = 'Q=$z(apliDeudasBp),De=Q.nodes,Ce=Q.connections,Ie=$z(apliInterpreteBp),Ne=Ie.nodes,Re=Ie.connections'
  if (s.includes(wireOld) && !s.includes('apliInterpreteBp),Ne=')) {
    s = s.replace(wireOld, wireNew)
    changed = true
    console.log('wired nodes', file)
  }

  // Insert map render before Cobranza / Asistente
  const renderOld =
    'children:"Cobranza inteligente"})})]}),R(De,Ce,"Asistente de Deudas","Deudores · pagado / falta · cobros diarios, parciales y mensuales")'
  const renderNew =
    'children:"Orquestación de respuestas"})})]}),R(Ne,Re,"EL INTERPRETE","Orquestador: cuándo responde PIX y cuándo el Encargado de Atención"),a.jsxs("div",{className:"relative py-4",children:[a.jsx("div",{className:"absolute inset-0 flex items-center","aria-hidden":"true",children:a.jsx("div",{className:"w-full border-t border-gray-200 dark:border-gray-800"})}),a.jsx("div",{className:"relative flex justify-center",children:a.jsx("span",{className:"bg-white px-4 text-sm font-medium text-gray-400 dark:bg-[#0f172a]",style:{backgroundColor:"var(--color-bg)"},children:"Cobranza inteligente"})})]}),R(De,Ce,"Asistente de Deudas","Deudores · pagado / falta · cobros diarios, parciales y mensuales")'
  if (s.includes(renderOld) && !s.includes('R(Ne,Re,"EL INTERPRETE"')) {
    s = s.replace(renderOld, renderNew)
    changed = true
    console.log('inserted map render', file)
  }

  // sBe: put INTERPRETE after WhatsApp entry; reparent router-tipo-entrada
  if (!s.includes('id:"el-interprete"')) {
    const oldRouter =
      '{id:"router-tipo-entrada",parentId:"entrada-whatsapp",module:"builtin:BasicRouter"'
    const newRouter =
      SBE_INSERT + ',parentId:"el-interprete",module:"builtin:BasicRouter"'
    if (!s.includes(oldRouter)) throw new Error('sBe router-tipo-entrada anchor missing in ' + file)
    s = s.replace(oldRouter, newRouter)
    changed = true
    console.log('patched sBe interprete', file)
  }

  if (changed) {
    fs.writeFileSync(file, s)
    console.log('OK wrote', file)
  } else {
    console.log('unchanged', file)
  }
}

for (const f of [
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
]) {
  if (fs.existsSync(f)) patchFile(f)
  else console.log('skip missing', f)
}
