const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')
// find pS definition near cobros
let i = 0, c = 0
while ((i = s.indexOf('pS=', i)) !== -1 && c < 8) {
  console.log(c, i, s.substring(i, i + 120).replace(/\n/g,' '))
  i += 3
  c++
}
const pl = s.indexOf('function pl(')
console.log('pl', pl, s.substring(pl, pl + 150))
