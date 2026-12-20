const fs = require('fs')
const path = require('path')

const files = [
  'public/assets/index-apli-main.js',
  'dist/assets/index-apli-main.js',
]

function patch(file) {
  let s = fs.readFileSync(file, 'utf8')
  if (s.includes('parcialTipo') && s.includes('Porcentaje del total')) {
    console.log('SKIP', file)
    return
  }

  // State: add parcialTipo pT/wT default "monto"
  const stOld = '[qC,WC]=j.useState(["unico","totales"]),[mP,WP]=j.useState(""),L=j.useRef(null)'
  const stNew =
    '[qC,WC]=j.useState(["unico","totales"]),[mP,WP]=j.useState(""),[pT,wT]=j.useState("monto"),L=j.useRef(null)'
  if (!s.includes(stOld)) throw new Error('state missing: ' + file)
  s = s.replace(stOld, stNew)

  // Resets — currently WC(["unico","totales"]),WP("")
  if (!s.includes('WC(["unico","totales"]),WP("")')) throw new Error('reset missing')
  s = s.replaceAll('WC(["unico","totales"]),WP("")', 'WC(["unico","totales"]),WP(""),wT("monto")')

  // Validate: if porcentaje, value 0-100; if monto, >0
  const valOld =
    'if(qC.includes("parciales")&&!(Number(mP)>0))return alert("Indica cuánto se admite en cada cobro parcial");'
  const valNew =
    'if(qC.includes("parciales")){const pv=Number(mP);if(!(pv>0))return alert(pT==="porcentaje"?"Indica el porcentaje del total admitido en cada parcial":"Indica el monto admitido en cada cobro parcial");if(pT==="porcentaje"&&pv>100)return alert("El porcentaje no puede ser mayor a 100");}'
  if (!s.includes(valOld)) throw new Error('validate missing')
  s = s.replace(valOld, valNew)

  // Payload ae
  const aeOld =
    'const ae={n:n.trim(),m:r,a:c,b:h,i,f:xe.f,modosCobro:qC.slice(),montoParcial:qC.includes("parciales")?Number(mP)||0:0};'
  const aeNew =
    'const ae={n:n.trim(),m:r,a:c,b:h,i,f:xe.f,modosCobro:qC.slice(),parcialTipo:qC.includes("parciales")?pT:"monto",montoParcial:qC.includes("parciales")?Number(mP)||0:0};'
  if (!s.includes(aeOld)) throw new Error('ae missing')
  s = s.replace(aeOld, aeNew)

  // pXe call
  const pxOld =
    'await pXe({name:n.trim(),method:r,entityName:Te,businessInfo:i,avatarUrl:c,avatarDeleteUrl:u,bannerUrl:h,paymentFields:xe.f,modosCobro:qC.slice(),montoParcial:qC.includes("parciales")?Number(mP)||0:0,shortUrl:me,longUrl:le,updatedAt:ye},t)'
  const pxNew =
    'await pXe({name:n.trim(),method:r,entityName:Te,businessInfo:i,avatarUrl:c,avatarDeleteUrl:u,bannerUrl:h,paymentFields:xe.f,modosCobro:qC.slice(),parcialTipo:qC.includes("parciales")?pT:"monto",montoParcial:qC.includes("parciales")?Number(mP)||0:0,shortUrl:me,longUrl:le,updatedAt:ye},t)'
  if (!s.includes(pxOld)) throw new Error('pxe call missing')
  s = s.replace(pxOld, pxNew)

  // Load
  const loadOld =
    'WC(Array.isArray(xe.modosCobro)&&xe.modosCobro.length?xe.modosCobro.slice():["unico","totales"]),WP(xe.montoParcial!=null&&xe.montoParcial!==""?String(xe.montoParcial):"")'
  const loadNew =
    'WC(Array.isArray(xe.modosCobro)&&xe.modosCobro.length?xe.modosCobro.slice():["unico","totales"]),WP(xe.montoParcial!=null&&xe.montoParcial!==""?String(xe.montoParcial):""),wT(xe.parcialTipo==="porcentaje"?"porcentaje":"monto")'
  if (!s.includes(loadOld)) throw new Error('load missing')
  s = s.replace(loadOld, loadNew)

  // Card badge
  const cardOld =
    'xe.modosCobro&&xe.modosCobro.includes("parciales")&&Number(xe.montoParcial)>0?a.jsxs("span",{className:"px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800",style:{color:"rgb(0 0 0)"},children:["Parcial hasta S/ ",Number(xe.montoParcial).toFixed(2)]}):null'
  const cardNew =
    'xe.modosCobro&&xe.modosCobro.includes("parciales")&&Number(xe.montoParcial)>0?a.jsx("span",{className:"px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800",style:{color:"rgb(0 0 0)"},children:xe.parcialTipo==="porcentaje"?"Parcial hasta "+Number(xe.montoParcial)+" % del total":"Parcial hasta S/ "+Number(xe.montoParcial).toFixed(2)}):null'
  if (!s.includes(cardOld)) throw new Error('card missing')
  s = s.replace(cardOld, cardNew)

  // UI block for parcial amount
  const uiOld =
    'qC.includes("parciales")&&a.jsxs("div",{children:[a.jsx("label",{className:Xi,children:"Monto admitido por cobro parcial (S/)"}),a.jsx("input",{type:"number",min:"0.01",step:"0.01",value:mP,onChange:ev=>WP(ev.target.value),placeholder:"Ej. 50.00",className:Bc,style:{color:"rgb(0 0 0)"}}),a.jsx("p",{className:"text-xs text-gray-500 mt-1",children:"Tope que se admite en cada abono parcial."})]})'

  const uiNew =
    'qC.includes("parciales")&&a.jsxs("div",{className:"space-y-3",children:[a.jsx("label",{className:Xi,children:"Tope del cobro parcial"}),a.jsx("div",{className:"space-y-2",children:[{id:"monto",label:"Monto fijo (S/)"},{id:"porcentaje",label:"Porcentaje del total (%)"}].map(op=>a.jsxs("label",{className:"flex items-center gap-3 px-3 py-2 rounded-xl border border-gray-200 bg-white cursor-pointer hover:bg-gray-50",style:{color:"rgb(0 0 0)"},children:[a.jsx("input",{type:"radio",name:"apli-parcial-tipo",checked:pT===op.id,onChange:()=>wT(op.id),className:"w-4 h-4 border-gray-300 text-indigo-600"}),a.jsx("span",{className:"text-sm font-medium",children:op.label})]},op.id))}),a.jsx("input",{type:"number",min:"0.01",step:"0.01",max:pT==="porcentaje"?"100":void 0,value:mP,onChange:ev=>WP(ev.target.value),placeholder:pT==="porcentaje"?"Ej. 30":"Ej. 50.00",className:Bc,style:{color:"rgb(0 0 0)"}}),a.jsx("p",{className:"text-xs text-gray-500",children:pT==="porcentaje"?"Cada abono parcial podrá ser hasta ese % del total de la deuda/venta.":"Tope en soles que se admite en cada abono parcial."})]})'

  if (!s.includes(uiOld)) throw new Error('ui parcial missing')
  s = s.replace(uiOld, uiNew)

  // pXe link persist
  const linkOld =
    'montoParcial:t.montoParcial!=null?Number(t.montoParcial)||0:Number(s.montoParcial)||0,metPagoId:metPagoId'
  const linkNew =
    'montoParcial:t.montoParcial!=null?Number(t.montoParcial)||0:Number(s.montoParcial)||0,parcialTipo:t.parcialTipo==="porcentaje"||s.parcialTipo==="porcentaje"?"porcentaje":"monto",metPagoId:metPagoId'
  if (!s.includes(linkOld)) throw new Error('link persist missing')
  s = s.replace(linkOld, linkNew)

  const metOld = 'montoParcial:Number(v.montoParcial)||0,updatedAt:v.updatedAt||""'
  const metNew =
    'montoParcial:Number(v.montoParcial)||0,parcialTipo:v.parcialTipo==="porcentaje"?"porcentaje":"monto",updatedAt:v.updatedAt||""'
  if (s.includes(metOld)) s = s.replace(metOld, metNew)

  const n4Old = 'montoParcial:Number(o.montoParcial)||0,updatedAt:o.updatedAt||""'
  const n4New =
    'montoParcial:Number(o.montoParcial)||0,parcialTipo:o.parcialTipo==="porcentaje"?"porcentaje":"monto",updatedAt:o.updatedAt||""'
  if (s.includes(n4Old)) s = s.replace(n4Old, n4New)

  fs.writeFileSync(file, s)
  console.log('OK', file)
}

for (const f of files) patch(path.join(process.cwd(), f))

for (const f of ['public/index.html', 'dist/index.html']) {
  let h = fs.readFileSync(f, 'utf8')
  h = h.replace(/index-apli-main\.js\?v=\d+/, 'index-apli-main.js?v=66')
  fs.writeFileSync(f, h)
}
console.log('bumped v=66')
