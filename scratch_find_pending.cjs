const fs = require('fs')
const s = fs.readFileSync('dist/assets/index-apli-main.js', 'utf8')
const hits = []
let idx = 0
const needle = 'navigate' // too broad
const n1 = 'd("/")'
console.log('d("/") count', s.split('d("/")').length - 1)
const n2 = 'apli_pending_onboarding'
console.log('pending refs', s.split(n2).length - 1)
idx = 0
let n = 0
while ((idx = s.indexOf(n2, idx)) !== -1 && n < 8) {
  console.log(n, s.slice(idx - 60, idx + 140).replace(/\n/g, ' '))
  idx += n2.length
  n++
}
