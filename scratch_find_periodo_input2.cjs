const fs = require('fs')
const s = fs.readFileSync('dist/assets/index-apli-main.js', 'utf8')
const needle = 'placeholder:"Seleccionar período"'
let idx = 0
let n = 0
while ((idx = s.indexOf(needle, idx)) !== -1 && n < 4) {
  console.log('---', n)
  console.log(s.slice(idx - 350, idx + 280))
  idx += needle.length
  n++
}
