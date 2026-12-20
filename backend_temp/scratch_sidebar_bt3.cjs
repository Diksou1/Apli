const fs = require('fs')
const s = fs.readFileSync('dist/assets/index-apli-main-classic.js', 'utf8')
function count(n) {
  let c = 0, i = 0
  while ((i = s.indexOf(n, i)) >= 0) { c++; i += n.length }
  return c
}
console.log('QY(', count('QY('))
console.log('ij(', count('ij('))
let idx = 0, n = 0
while (n < 12) {
  const i = s.indexOf('QY(', idx)
  if (i < 0) break
  console.log('\nQY@', i, s.slice(i, i + 80))
  idx = i + 3
  n++
}
const i = s.indexOf('sj=')
console.log('\nsj=', i)
console.log(s.slice(i, i + 250))
const j = s.indexOf('Insumos y Despensa')
console.log('\nterm', s.slice(j - 80, j + 200))
