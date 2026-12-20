const fs = require('fs')
const path = require('path')

const files = [
  'public/assets/index-apli-main.js',
  'dist/assets/index-apli-main.js',
]

function patch(file) {
  let s = fs.readFileSync(file, 'utf8')

  // Replace APLI_COBRO_MODOS definition + label helper (keep ids used in save)
  const oldConst =
    'const APLI_COBRO_MODOS=[{id:"diario",label:"Diario"},{id:"mensual",label:"Mensual"},{id:"anual",label:"Anual"},{id:"unico",label:"Pago único"},{id:"parcial",label:"Parciales"}];function apliCobroModoLabel(id){const m=APLI_COBRO_MODOS.find(x=>x.id===id);return(m&&m.label)||id}'

  const newConst =
    'const APLI_COBRO_FREQ=[{id:"diario",label:"Diario"},{id:"mensual",label:"Mensual"},{id:"anual",label:"Anual"},{id:"unico",label:"Pago único"}];const APLI_COBRO_MODAL=[{id:"totales",label:"Cobros totales"},{id:"parciales",label:"Cobros parciales"}];function apliCobroModoLabel(id){const m=[...APLI_COBRO_FREQ,...APLI_COBRO_MODAL].find(x=>x.id===id);return(m&&m.label)||id}'

  if (!s.includes(oldConst) && !s.includes('APLI_COBRO_FREQ')) {
    // maybe already partially updated - try find current
    const i = s.indexOf('const APLI_COBRO_MODOS=')
    console.log('const at', i, s.substring(i, i + 280))
    throw new Error('const missing: ' + file)
  }
  if (s.includes(oldConst)) s = s.replace(oldConst, newConst)

  // State: qC modes + mP parcial amount
  // Current default ["unico"] — change to ["unico","totales"] and add monto state
  if (s.includes('[qC,WC]=j.useState(["unico"]),L=j.useRef(null)')) {
    s = s.replace(
      '[qC,WC]=j.useState(["unico"]),L=j.useRef(null)',
      '[qC,WC]=j.useState(["unico","totales"]),[mP,WP]=j.useState(""),L=j.useRef(null)'
    )
  } else if (!s.includes('[mP,WP]=j.useState')) {
    throw new Error('qC state missing: ' + file)
  }

  // Resets
  s = s.replaceAll('WC(["unico"])', 'WC(["unico","totales"]),WP("")')

  // Validate save: need frequency + at least one modalidad; if parciales need monto
  const valOld =
    'if(!qC.length)return alert("Selecciona cómo se cobra (diario, mensual, anual, único o parcial)");'
  const valNew =
    'if(!qC.some(x=>["diario","mensual","anual","unico"].includes(x)))return alert("Selecciona la frecuencia (diario, mensual, anual o pago único)");if(!qC.some(x=>x==="totales"||x==="parciales"))return alert("Selecciona cobros totales y/o parciales");if(qC.includes("parciales")&&!(Number(mP)>0))return alert("Indica cuánto se admite en cada cobro parcial");'

  if (s.includes(valOld)) s = s.replace(valOld, valNew)
  else if (!s.includes('Indica cuánto se admite')) throw new Error('validate missing')

  // Include monto in compressed link payload + pXe
  const aeOld = 'const ae={n:n.trim(),m:r,a:c,b:h,i,f:xe.f,modosCobro:qC.slice()};'
  const aeNew =
    'const ae={n:n.trim(),m:r,a:c,b:h,i,f:xe.f,modosCobro:qC.slice(),montoParcial:qC.includes("parciales")?Number(mP)||0:0};'
  if (s.includes(aeOld)) s = s.replace(aeOld, aeNew)

  const pXeOld =
    'await pXe({name:n.trim(),method:r,entityName:Te,businessInfo:i,avatarUrl:c,avatarDeleteUrl:u,bannerUrl:h,paymentFields:xe.f,modosCobro:qC.slice(),shortUrl:me,longUrl:le,updatedAt:ye},t)'
  const pXeNew =
    'await pXe({name:n.trim(),method:r,entityName:Te,businessInfo:i,avatarUrl:c,avatarDeleteUrl:u,bannerUrl:h,paymentFields:xe.f,modosCobro:qC.slice(),montoParcial:qC.includes("parciales")?Number(mP)||0:0,shortUrl:me,longUrl:le,updatedAt:ye},t)'
  if (s.includes(pXeOld)) s = s.replace(pXeOld, pXeNew)
  else if (!s.includes('montoParcial:qC.includes')) throw new Error('pXe call missing')

  // Load form
  const loadOld =
    'WC(Array.isArray(xe.modosCobro)&&xe.modosCobro.length?xe.modosCobro.slice():["unico"])'
  const loadNew =
    'WC(Array.isArray(xe.modosCobro)&&xe.modosCobro.length?xe.modosCobro.slice():["unico","totales"]),WP(xe.montoParcial!=null&&xe.montoParcial!==""?String(xe.montoParcial):"")'
  if (s.includes(loadOld)) s = s.replace(loadOld, loadNew)

  // Card badges: also show monto if parciales
  const cardOld =
    'a.jsx("div",{className:"flex flex-wrap gap-1 mt-1",children:(Array.isArray(xe.modosCobro)&&xe.modosCobro.length?xe.modosCobro:["unico"]).map(mo=>a.jsx("span",{className:"px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-violet-50 text-violet-700",children:apliCobroModoLabel(mo)},mo))})'
  const cardNew =
    'a.jsxs("div",{className:"flex flex-wrap gap-1 mt-1",children:[(Array.isArray(xe.modosCobro)&&xe.modosCobro.length?xe.modosCobro:["unico","totales"]).map(mo=>a.jsx("span",{className:"px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-violet-50 text-violet-700",style:{color:"rgb(0 0 0)"},children:apliCobroModoLabel(mo)},mo)),xe.modosCobro&&xe.modosCobro.includes("parciales")&&Number(xe.montoParcial)>0?a.jsxs("span",{className:"px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800",style:{color:"rgb(0 0 0)"},children:["Parcial hasta S/ ",Number(xe.montoParcial).toFixed(2)]}):null]})'
  if (s.includes(cardOld)) s = s.replace(cardOld, cardNew)
  else if (!s.includes('Parcial hasta S/')) throw new Error('card badges missing')

  // Replace the button UI block with checkboxes + monto
  const uiOldStart = 'a.jsxs("div",{children:[a.jsx("label",{className:Xi,children:"Cómo se cobra"}),a.jsx("p",{className:"text-xs text-gray-500 mb-2",children:"Elige una o varias formas: diario, mensual, anual, pagos únicos o parciales."}),a.jsx("div",{className:"flex flex-wrap gap-2",children:APLI_COBRO_MODOS.map(mo=>a.jsx("button",{type:"button",onClick:()=>WC(cur=>{const has=cur.includes(mo.id);if(has){const next=cur.filter(x=>x!==mo.id);return next.length?next:cur}return cur.concat([mo.id])}),className:`px-3 py-2 rounded-xl text-sm font-semibold border transition-all ${qC.includes(mo.id)?"bg-violet-100 border-violet-600 shadow-md":"bg-white border-gray-200 hover:bg-gray-50"}`,style:{color:"rgb(0 0 0)"},children:mo.label},mo.id))})]})'

  // Also handle if still old violet-600 text version or APLI_COBRO_MODOS without style
  const uiVariants = [
    uiOldStart,
    // version before color fix
    'a.jsxs("div",{children:[a.jsx("label",{className:Xi,children:"Cómo se cobra"}),a.jsx("p",{className:"text-xs text-gray-500 mb-2",children:"Elige una o varias formas: diario, mensual, anual, pagos únicos o parciales."}),a.jsx("div",{className:"flex flex-wrap gap-2",children:APLI_COBRO_MODOS.map(mo=>a.jsx("button",{type:"button",onClick:()=>WC(cur=>{const has=cur.includes(mo.id);if(has){const next=cur.filter(x=>x!==mo.id);return next.length?next:cur}return cur.concat([mo.id])}),className:`px-3 py-2 rounded-xl text-sm font-semibold border transition-all ${qC.includes(mo.id)?"bg-violet-600 text-white border-violet-600 shadow-md":"bg-white text-gray-600 border-gray-200 hover:bg-gray-50"}`,children:mo.label},mo.id))})]})',
  ]

  const uiNew = `a.jsxs("div",{className:"space-y-4",children:[a.jsxs("div",{children:[a.jsx("label",{className:Xi,children:"Cómo se cobra — frecuencia"}),a.jsx("p",{className:"text-xs text-gray-500 mb-2",children:"Marca una o varias (no son botones)."}),a.jsx("div",{className:"space-y-2",children:APLI_COBRO_FREQ.map(mo=>a.jsxs("label",{className:"flex items-center gap-3 px-3 py-2 rounded-xl border border-gray-200 bg-white cursor-pointer hover:bg-gray-50",style:{color:"rgb(0 0 0)"},children:[a.jsx("input",{type:"checkbox",checked:qC.includes(mo.id),onChange:()=>WC(cur=>{const has=cur.includes(mo.id);if(has){const next=cur.filter(x=>x!==mo.id);return next.length?next:cur}return cur.concat([mo.id])}),className:"w-4 h-4 rounded border-gray-300 text-indigo-600"}),a.jsx("span",{className:"text-sm font-medium",children:mo.label})]},mo.id))})]}),a.jsxs("div",{children:[a.jsx("label",{className:Xi,children:"Modalidad de cobro"}),a.jsx("p",{className:"text-xs text-gray-500 mb-2",children:"Puedes usar cobros totales y parciales a la vez."}),a.jsx("div",{className:"space-y-2",children:APLI_COBRO_MODAL.map(mo=>a.jsxs("label",{className:"flex items-center gap-3 px-3 py-2 rounded-xl border border-gray-200 bg-white cursor-pointer hover:bg-gray-50",style:{color:"rgb(0 0 0)"},children:[a.jsx("input",{type:"checkbox",checked:qC.includes(mo.id),onChange:()=>WC(cur=>{const has=cur.includes(mo.id);if(has){const next=cur.filter(x=>x!==mo.id);return next.some(x=>x==="totales"||x==="parciales")?next:cur}return cur.concat([mo.id])}),className:"w-4 h-4 rounded border-gray-300 text-indigo-600"}),a.jsx("span",{className:"text-sm font-medium",children:mo.label})]},mo.id))})]}),qC.includes("parciales")&&a.jsxs("div",{children:[a.jsx("label",{className:Xi,children:"Monto admitido por cobro parcial (S/)"}),a.jsx("input",{type:"number",min:"0.01",step:"0.01",value:mP,onChange:ev=>WP(ev.target.value),placeholder:"Ej. 50.00",className:Bc,style:{color:"rgb(0 0 0)"}}),a.jsx("p",{className:"text-xs text-gray-500 mt-1",children:"Tope que se admite en cada abono parcial."})]})]})`

  let replaced = false
  for (const v of uiVariants) {
    if (s.includes(v)) {
      s = s.replace(v, uiNew)
      replaced = true
      break
    }
  }
  if (!replaced) {
    // fuzzy: find Cómo se cobra block
    const i = s.indexOf('children:"Cómo se cobra"')
    console.log('UI snippet', s.substring(i - 40, i + 500))
    throw new Error('UI block missing: ' + file)
  }

  // pXe persist montoParcial on link
  const linkOld =
    'modosCobro:Array.isArray(t.modosCobro)&&t.modosCobro.length?t.modosCobro.slice():Array.isArray(s.modosCobro)?s.modosCobro.slice():["unico"],metPagoId:metPagoId'
  const linkNew =
    'modosCobro:Array.isArray(t.modosCobro)&&t.modosCobro.length?t.modosCobro.slice():Array.isArray(s.modosCobro)?s.modosCobro.slice():["unico","totales"],montoParcial:t.montoParcial!=null?Number(t.montoParcial)||0:Number(s.montoParcial)||0,metPagoId:metPagoId'
  if (s.includes(linkOld)) s = s.replace(linkOld, linkNew)

  const metOld =
    'modosCobro:Array.isArray(v.modosCobro)?v.modosCobro:[],updatedAt:v.updatedAt||""'
  const metNew =
    'modosCobro:Array.isArray(v.modosCobro)?v.modosCobro:[],montoParcial:Number(v.montoParcial)||0,updatedAt:v.updatedAt||""'
  if (s.includes(metOld)) s = s.replace(metOld, metNew)

  // n4
  const n4Old =
    'modosCobro:Array.isArray(o.modosCobro)?o.modosCobro.slice():[],updatedAt:o.updatedAt||""'
  const n4New =
    'modosCobro:Array.isArray(o.modosCobro)?o.modosCobro.slice():[],montoParcial:Number(o.montoParcial)||0,updatedAt:o.updatedAt||""'
  if (s.includes(n4Old)) s = s.replace(n4Old, n4New)

  fs.writeFileSync(file, s)
  console.log('OK', file)
}

for (const f of files) patch(path.join(process.cwd(), f))
