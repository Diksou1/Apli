const fs = require('fs')
const s = fs.readFileSync('dist/assets/index-DUTGS3zH.js', 'utf8')
console.log('OCR-ITEM count', s.split('OCR-ITEM').length - 1)
let i = 0
let n = 0
while ((i = s.indexOf('OCR-ITEM', i)) !== -1 && n < 6) {
  console.log('\n---', n, i, '---')
  console.log(s.slice(i - 180, i + 80))
  i += 8
  n++
}
const hook = 'p=()=>{c&&((window.__apliFillVentaFromOCR&&window.__apliFillVentaFromOCR(c)),e(c),t())}'
console.log('\nhook present', s.includes(hook))
console.log('fill call count', s.split('__apliFillVentaFromOCR').length - 1)
