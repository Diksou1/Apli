const fs = require('fs')
const path = require('path')

const files = [
  'public/assets/index-apli-main.js',
  'dist/assets/index-apli-main.js',
]

function patch(file) {
  let s = fs.readFileSync(file, 'utf8')
  if (s.includes('APLI_COBRO_MODOS') && s.includes('modosCobro')) {
    console.log('SKIP already', file)
    return
  }

  // 1) Constant before SXe
  if (!s.includes('function SXe(){')) throw new Error('SXe missing')
  s = s.replace(
    'function SXe(){',
    'const APLI_COBRO_MODOS=[{id:"diario",label:"Diario"},{id:"mensual",label:"Mensual"},{id:"anual",label:"Anual"},{id:"unico",label:"Pago único"},{id:"parcial",label:"Parciales"}];function apliCobroModoLabel(id){const m=APLI_COBRO_MODOS.find(x=>x.id===id);return(m&&m.label)||id}function SXe(){'
  )

  // 2) State after wallet state
  const stateAnchor =
    '[Y,$]=j.useState({walletNumber:"",bankHolder:"",bankAccount:"",bankCci:"",customEntity:""}),L=j.useRef(null)'
  if (!s.includes(stateAnchor)) throw new Error('state anchor missing')
  s = s.replace(
    stateAnchor,
    '[Y,$]=j.useState({walletNumber:"",bankHolder:"",bankAccount:"",bankCci:"",customEntity:""}),[qC,WC]=j.useState(["unico"]),L=j.useRef(null)'
  )

  // 3) Reset helpers K and J — add WC(["unico"])
  s = s.replace(
    'K=()=>{s(""),l(""),d(null),m(null),f(null),p(""),S(!1),w(null),A(""),$({walletNumber:"",bankHolder:"",bankAccount:"",bankCci:"",customEntity:""})}',
    'K=()=>{s(""),l(""),d(null),m(null),f(null),p(""),S(!1),w(null),A(""),$({walletNumber:"",bankHolder:"",bankAccount:"",bankCci:"",customEntity:""}),WC(["unico"])}'
  )
  s = s.replace(
    'J=()=>{s(""),l(""),d(null),m(null),f(null),p(""),S(!1),E(!1),$({walletNumber:"",bankHolder:"",bankAccount:"",bankCci:"",customEntity:""})}',
    'J=()=>{s(""),l(""),d(null),m(null),f(null),p(""),S(!1),E(!1),$({walletNumber:"",bankHolder:"",bankAccount:"",bankCci:"",customEntity:""}),WC(["unico"])}'
  )

  // 4) Save: validate + pass modosCobro
  const saveOld =
    'Ae=async()=>{if(!n.trim())return alert("Ingresa tu nombre");const xe=hXe(r,Y);if(xe!=null&&xe.error)return alert(xe.error);const ae={n:n.trim(),m:r,a:c,b:h,i,f:xe.f};'
  const saveNew =
    'Ae=async()=>{if(!n.trim())return alert("Ingresa tu nombre");if(!qC.length)return alert("Selecciona cómo se cobra (diario, mensual, anual, único o parcial)");const xe=hXe(r,Y);if(xe!=null&&xe.error)return alert(xe.error);const ae={n:n.trim(),m:r,a:c,b:h,i,f:xe.f,modosCobro:qC.slice()};'
  if (!s.includes(saveOld)) throw new Error('Ae save anchor missing')
  s = s.replace(saveOld, saveNew)

  const pXeCallOld =
    'await pXe({name:n.trim(),method:r,entityName:Te,businessInfo:i,avatarUrl:c,avatarDeleteUrl:u,bannerUrl:h,paymentFields:xe.f,shortUrl:me,longUrl:le,updatedAt:ye},t)'
  const pXeCallNew =
    'await pXe({name:n.trim(),method:r,entityName:Te,businessInfo:i,avatarUrl:c,avatarDeleteUrl:u,bannerUrl:h,paymentFields:xe.f,modosCobro:qC.slice(),shortUrl:me,longUrl:le,updatedAt:ye},t)'
  if (!s.includes(pXeCallOld)) throw new Error('pXe call missing')
  s = s.replace(pXeCallOld, pXeCallNew)

  // 5) Load into form (Usar en formulario)
  const leOld =
    'Z&&(Z.entityName===xe.entityName||Z.method===xe.method||i3(Z)===xe.entityName)&&(Z.name&&s(Z.name),Z.businessInfo&&l(Z.businessInfo),Z.bannerUrl&&f(Z.bannerUrl),$(xXe(Z)))'
  const leNew =
    'Z&&(Z.entityName===xe.entityName||Z.method===xe.method||i3(Z)===xe.entityName)&&(Z.name&&s(Z.name),Z.businessInfo&&l(Z.businessInfo),Z.bannerUrl&&f(Z.bannerUrl),$(xXe(Z))),WC(Array.isArray(xe.modosCobro)&&xe.modosCobro.length?xe.modosCobro.slice():["unico"])'
  if (!s.includes(leOld)) throw new Error('Le load anchor missing')
  s = s.replace(leOld, leNew)

  // 6) UI: show modos on bag cards (after entity name block)
  const cardOld =
    'a.jsx("p",{className:"font-bold text-gray-900",children:xe.entityName.toUpperCase()}),xe.updatedAt&&a.jsxs("p",{className:"text-xs text-gray-500",children:["Actualizado: ",gXe(xe.updatedAt)]})'
  const cardNew =
    'a.jsx("p",{className:"font-bold text-gray-900",children:xe.entityName.toUpperCase()}),a.jsx("div",{className:"flex flex-wrap gap-1 mt-1",children:(Array.isArray(xe.modosCobro)&&xe.modosCobro.length?xe.modosCobro:["unico"]).map(mo=>a.jsx("span",{className:"px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-violet-50 text-violet-700",children:apliCobroModoLabel(mo)},mo))}),xe.updatedAt&&a.jsxs("p",{className:"text-xs text-gray-500",children:["Actualizado: ",gXe(xe.updatedAt)]})'
  if (!s.includes(cardOld)) throw new Error('card anchor missing')
  s = s.replace(cardOld, cardNew)

  // 7) UI: selector section before Generar button
  const genOld =
    'a.jsx(CXe,{method:r,values:Y,onChange:ee}),a.jsxs("button",{type:"button",onClick:Ae,disabled:N||g'
  const genNew =
    'a.jsx(CXe,{method:r,values:Y,onChange:ee}),a.jsxs("div",{children:[a.jsx("label",{className:Xi,children:"Cómo se cobra"}),a.jsx("p",{className:"text-xs text-gray-500 mb-2",children:"Elige una o varias formas: diario, mensual, anual, pagos únicos o parciales."}),a.jsx("div",{className:"flex flex-wrap gap-2",children:APLI_COBRO_MODOS.map(mo=>a.jsx("button",{type:"button",onClick:()=>WC(cur=>{const has=cur.includes(mo.id);if(has){const next=cur.filter(x=>x!==mo.id);return next.length?next:cur}return cur.concat([mo.id])}),className:`px-3 py-2 rounded-xl text-sm font-semibold border transition-all ${qC.includes(mo.id)?"bg-violet-600 text-white border-violet-600 shadow-md":"bg-white text-gray-600 border-gray-200 hover:bg-gray-50"}`,children:mo.label},mo.id))})]}),a.jsxs("button",{type:"button",onClick:Ae,disabled:N||g'
  if (!s.includes(genOld)) throw new Error('generate button anchor missing')
  s = s.replace(genOld, genNew)

  // 8) pXe persist modosCobro on link entry + metodosPago
  const linkObjOld =
    'n[o]={shortUrl:t.shortUrl,longUrl:t.longUrl||"",method:t.method||"",avatarUrl:t.avatarUrl??s.avatarUrl??null,avatarDeleteUrl:t.avatarDeleteUrl??s.avatarDeleteUrl??null,metPagoId:metPagoId,id:metPagoId,updatedAt:t.updatedAt||new Date().toISOString()}'
  const linkObjNew =
    'n[o]={shortUrl:t.shortUrl,longUrl:t.longUrl||"",method:t.method||"",avatarUrl:t.avatarUrl??s.avatarUrl??null,avatarDeleteUrl:t.avatarDeleteUrl??s.avatarDeleteUrl??null,modosCobro:Array.isArray(t.modosCobro)&&t.modosCobro.length?t.modosCobro.slice():Array.isArray(s.modosCobro)?s.modosCobro.slice():["unico"],metPagoId:metPagoId,id:metPagoId,updatedAt:t.updatedAt||new Date().toISOString()}'
  if (!s.includes(linkObjOld)) throw new Error('pXe link obj missing')
  s = s.replace(linkObjOld, linkObjNew)

  const metOld =
    '({id:v.metPagoId||v.id,entityName:entityName,method:v.method||"",shortUrl:v.shortUrl||"",longUrl:v.longUrl||"",updatedAt:v.updatedAt||""})'
  const metNew =
    '({id:v.metPagoId||v.id,entityName:entityName,method:v.method||"",shortUrl:v.shortUrl||"",longUrl:v.longUrl||"",modosCobro:Array.isArray(v.modosCobro)?v.modosCobro:[],updatedAt:v.updatedAt||""})'
  if (!s.includes(metOld)) throw new Error('metodosPago map missing')
  s = s.replace(metOld, metNew)

  // 9) n4 include modosCobro
  const n4Old =
    'map(([r,o])=>({entityName:r,shortUrl:o.shortUrl,longUrl:o.longUrl||"",method:o.method||"",avatarUrl:o.avatarUrl||"",avatarDeleteUrl:o.avatarDeleteUrl||"",updatedAt:o.updatedAt||"",metPagoId:o.metPagoId||o.id||"",id:o.metPagoId||o.id||""}))'
  const n4New =
    'map(([r,o])=>({entityName:r,shortUrl:o.shortUrl,longUrl:o.longUrl||"",method:o.method||"",avatarUrl:o.avatarUrl||"",avatarDeleteUrl:o.avatarDeleteUrl||"",modosCobro:Array.isArray(o.modosCobro)?o.modosCobro.slice():[],updatedAt:o.updatedAt||"",metPagoId:o.metPagoId||o.id||"",id:o.metPagoId||o.id||""}))'
  if (!s.includes(n4Old)) throw new Error('n4 map missing')
  s = s.replace(n4Old, n4New)

  fs.writeFileSync(file, s)
  console.log('OK', file)
}

for (const f of files) patch(path.join(process.cwd(), f))
