const fs = require('fs')
const file = 'dist/assets/index-DUTGS3zH.js'
let s = fs.readFileSync(file, 'utf8')
const old = 'p=()=>{c&&((window.__apliFillVentaFromOCR&&window.__apliFillVentaFromOCR(c)),e(c),t())}'
const neu = 'p=()=>{c&&((window.__apliFillVentaFromOCR&&window.__apliFillVentaFromOCR(c))||e(c),t())}'
if (!s.includes(old)) {
  console.error('hook not found')
  process.exit(1)
}
s = s.split(old).join(neu)
const marker = 'productoOriginal:{nombre:desc,codigoInterno:"OCR-ITEM"'
if (!s.includes(marker)) {
  console.error('venta OCR-ITEM marker not found')
  process.exit(1)
}
s = s.replace(marker, 'productoOriginal:{nombre:desc,codigoInterno:""')
fs.writeFileSync(file, s)
console.log('ok hook', s.includes(neu), 'venta OCR-ITEM', s.includes(marker), 'left', s.split('OCR-ITEM').length - 1)
