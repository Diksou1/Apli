const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')
const checks = [
  'APLI_COBRO_FREQ',
  'APLI_COBRO_MODAL',
  'Cobros totales',
  'Cobros parciales',
  'Monto admitido por cobro parcial',
  'type:"checkbox"',
  'montoParcial',
  '[mP,WP]',
  'Parcial hasta S/',
]
for (const c of checks) console.log(c, s.includes(c))
// ensure old buttons gone for cobro modes
const i = s.indexOf('Cómo se cobra — frecuencia')
console.log('\nUI sample:\n', s.substring(i, i + 400))

for (const f of ['public/index.html', 'dist/index.html']) {
  let h = fs.readFileSync(f, 'utf8')
  h = h.replace(/index-apli-main\.js\?v=\d+/, 'index-apli-main.js?v=65')
  fs.writeFileSync(f, h)
}
console.log('bumped v=65')
