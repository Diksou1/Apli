const fs = require('fs')
const path = require('path')
const file = path.join(__dirname, 'dist/assets/index-DUTGS3zH.js')
let s = fs.readFileSync(file, 'utf8')
const from = 'Array.isArray(ue.stockVariantesTienda)&&ue.stockVariantesTienda.length>0?a.jsxs("span",{className:"text-xs text-teal-600 mt-0.5",title:ue.stockVariantesTienda.map(Q=>{const lab=[Q.talla,Q.color,Q.presentacion].filter(Boolean).join(" / ");return`${lab||Q.variantId||"UNICO"}: ${Q.cantidad}`}).join(" · "),children:[ue.stockVariantesTienda.length," variante",ue.stockVariantesTienda.length!==1?"s":""]}):null'
const to = '(()=>{const ts=(ue.tallas||[]).filter(Q=>typeof Q==="string"||Q&&Q.seleccionado);const cs=(ue.colores||[]).filter(Q=>typeof Q==="string"||Q&&Q.seleccionado);const cfg=ts.length&&cs.length?ts.length*cs.length:(ts.length||cs.length||0);const split=(ue.stockVariantesTienda||[]).filter(Q=>(parseFloat(Q.cantidad)||0)>0&&(Q.talla||Q.color));const n=split.length>1?split.length:cfg;if(!n)return null;const tN=ts.map(Q=>typeof Q==="string"?Q:Q.nombre).filter(Boolean).join(", ");const cN=cs.map(Q=>typeof Q==="string"?Q:Q.nombre).filter(Boolean).join(", ");return a.jsxs("span",{className:"text-xs text-teal-600 mt-0.5",title:[tN,cN].filter(Boolean).join(" × "),children:[n," variante",n!==1?"s":""]})})()'
if (!s.includes(from)) {
  console.error('anchor missing')
  process.exit(1)
}
s = s.replace(from, to)
fs.writeFileSync(file, s)
console.log('patched')
