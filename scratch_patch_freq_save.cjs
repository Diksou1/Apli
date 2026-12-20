const fs = require('fs')
const path = require('path')

const files = [
  'public/assets/index-apli-main.js',
  'dist/assets/index-apli-main.js',
]

function patch(file) {
  let s = fs.readFileSync(file, 'utf8')
  if (s.includes('Guardar frecuencia') && s.includes('frecuenciaCobros')) {
    console.log('SKIP', file)
    return
  }

  // 1) state for save UI
  const stOld =
    '[qC,WC]=j.useState(["unico","totales"]),[mP,WP]=j.useState(""),[pT,wT]=j.useState("monto"),L=j.useRef(null)'
  const stNew =
    '[qC,WC]=j.useState(["unico","totales"]),[mP,WP]=j.useState(""),[pT,wT]=j.useState("monto"),[gF,SF]=j.useState(!1),[yF,wF]=j.useState(!1),L=j.useRef(null)'
  if (!s.includes(stOld)) throw new Error('state missing')
  s = s.replace(stOld, stNew)

  // 2) load frecuencia after bags load
  const loadOld =
    'ae!=null&&ae.updatedAt&&(w(ae.updatedAt),A(i3(ae)))}catch(ae){console.warn("No se pudo cargar bolsa de cobros guardada",ae)}'
  const loadNew =
    'if(ae!=null){ae.updatedAt&&(w(ae.updatedAt),A(i3(ae)));const fc=ae.frecuenciaCobros||ae;Array.isArray(fc.modosCobro)&&fc.modosCobro.length&&WC(fc.modosCobro.slice());fc.parcialTipo&&wT(fc.parcialTipo==="porcentaje"?"porcentaje":"monto");fc.montoParcial!=null&&fc.montoParcial!==""&&WP(String(fc.montoParcial))}catch(ae){console.warn("No se pudo cargar bolsa de cobros guardada",ae)}'
  if (!s.includes(loadOld)) throw new Error('load missing')
  s = s.replace(loadOld, loadNew)

  // 3) save handler before return of SXe
  const retOld = 'return a.jsxs("div",{className:"max-w-xl mx-auto space-y-8 text-gray-800",children:['
  const handler =
    'Ge=async()=>{if(!t)return alert("No hay empresa activa");if(!qC.some(x=>["diario","mensual","anual","unico"].includes(x)))return alert("Selecciona la frecuencia (diario, mensual, anual o pago único)");if(!qC.some(x=>x==="totales"||x==="parciales"))return alert("Selecciona cobros totales y/o parciales");if(qC.includes("parciales")){const pv=Number(mP);if(!(pv>0))return alert(pT==="porcentaje"?"Indica el porcentaje del total admitido en cada parcial":"Indica el monto admitido en cada cobro parcial");if(pT==="porcentaje"&&pv>100)return alert("El porcentaje no puede ser mayor a 100")}SF(!0);try{const ye=new Date().toISOString(),fc={modosCobro:qC.slice(),parcialTipo:qC.includes("parciales")?pT:"monto",montoParcial:qC.includes("parciales")?Number(mP)||0:0,updatedAt:ye};await pl(pS(t),{frecuenciaCobros:fc,modosCobro:fc.modosCobro,parcialTipo:fc.parcialTipo,montoParcial:fc.montoParcial,updatedAt:ye},{merge:!0}),wF(!0),setTimeout(()=>wF(!1),2500)}catch(err){console.error(err),alert(err.message||"No se pudo guardar la frecuencia de cobros")}finally{SF(!1)}},'
  if (!s.includes(retOld)) throw new Error('return missing')
  s = s.replace(retOld, handler + retOld)

  // 4) button at end of Frecuencia card
  const endOld =
    'Tope en soles que se admite en cada abono parcial."})]})]})]})]})}'
  const endNew =
    'Tope en soles que se admite en cada abono parcial."})]})]}),a.jsx("button",{type:"button",onClick:Ge,disabled:gF,className:"w-full flex items-center justify-center gap-2 px-6 py-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl font-semibold transition-all shadow-md",children:gF?"Guardando...":"Guardar frecuencia"}),yF&&a.jsx("p",{className:"text-sm text-emerald-700 font-medium text-center",children:"✓ Frecuencia de cobros guardada."})]})]})}'
  if (!s.includes(endOld)) {
    const i = s.indexOf('Tope en soles que se admite')
    console.log(JSON.stringify(s.substring(i, i + 160)))
    throw new Error('end missing')
  }
  s = s.replace(endOld, endNew)

  fs.writeFileSync(file, s)
  console.log('OK', file)
}

for (const f of files) patch(path.join(process.cwd(), f))

for (const f of ['public/index.html', 'dist/index.html']) {
  let h = fs.readFileSync(f, 'utf8')
  h = h.replace(/index-apli-main\.js\?v=\d+/, 'index-apli-main.js?v=68')
  fs.writeFileSync(f, h)
}
console.log('v=68')
