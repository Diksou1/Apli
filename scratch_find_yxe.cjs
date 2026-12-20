const fs = require('fs')
const s = fs.readFileSync('dist/assets/index-DUTGS3zH.js', 'utf8')
let idx = 0
let n = 0
while ((idx = s.indexOf('Yxe', idx)) !== -1 && n < 15) {
  console.log(idx, s.slice(idx - 40, idx + 50).replace(/\n/g, ' '))
  n++
  idx += 3
}
console.log('\n--- Zc( ---')
idx = 0
n = 0
while ((idx = s.indexOf('Zc(', idx)) !== -1 && n < 10) {
  console.log(idx, s.slice(idx - 30, idx + 40))
  n++
  idx += 3
}
