const fs = require('fs')
const s = fs.readFileSync('dist/assets/index-apli-main-classic.js', 'utf8')
const needles = [
  'company?.businessType || company?.categoria || "total"',
  'businessType||n.categoria||"total"',
  'CATEGORY_MODULES',
  'getModuleLabel',
  'Insumos y Despensa',
  'Mesas y Reservas',
  'Stock y Tiendas'
]
for (const n of needles) {
  console.log(n, s.indexOf(n), s.includes(n.replace(/\?/g, '')))
}
const i = s.indexOf('||"total"')
console.log('\nfirst ||total', i)
let idx = 0, c = 0
while (c < 15) {
  const j = s.indexOf('businessType', idx)
  if (j < 0) break
  const sl = s.slice(j, j + 90)
  if (sl.includes('total') || sl.includes('categoria') || sl.includes('allowed')) {
    console.log('\n@', j, sl)
  }
  idx = j + 12
  c++
}
