import fs from 'fs'

const p = 'dist/assets/index-DUTGS3zH.js'
let s = fs.readFileSync(p, 'utf8')

const a = 'gGe=({cotizacion:t,onClose:e,formatCurrency:r,formatDate:o,configuracionPDF:n})=>{const s=t.productos||[]'
const b = 'gGe=({cotizacion:t,onClose:e,formatCurrency:r,formatDate:o,configuracionPDF:n})=>{window.__apliDatosCotizacion=t;const s=t.productos||[]'
if (!s.includes(a)) {
  console.log('missing gGe')
  process.exit(1)
}
s = s.replace(a, b)

const c = 'd=async()=>{var u;try{const m=l(),h=m.output("blob")'
const d = 'd=async()=>{var u;try{const m=window.__apliGenPdfCotiz?await window.__apliGenPdfCotiz(t,n,l):l(),h=m.output("blob")'
if (!s.includes(c)) {
  console.log('missing whatsapp')
  process.exit(1)
}
s = s.replace(c, d)

fs.writeFileSync(p, s)
console.log('patched details + whatsapp pdf')
