const fs = require('fs')
const files = ['public/assets/index-apli-main.js', 'dist/assets/index-apli-main.js']
const bad =
  'WP(String(fc.montoParcial))}catch(ae){console.warn("No se pudo cargar bolsa de cobros guardada",ae)}'
const good =
  'WP(String(fc.montoParcial))}}catch(ae){console.warn("No se pudo cargar bolsa de cobros guardada",ae)}'

for (const f of files) {
  let s = fs.readFileSync(f, 'utf8')
  if (!s.includes(bad)) {
    const i = s.indexOf('fc.montoParcial')
    console.log('MISSING', f)
    console.log(JSON.stringify(s.substring(i, i + 160)))
    process.exit(1)
  }
  s = s.replace(bad, good)
  fs.writeFileSync(f, s)
  console.log('OK', f)
}

for (const f of ['public/index.html', 'dist/index.html']) {
  let h = fs.readFileSync(f, 'utf8')
  h = h.replace(/index-apli-main\.js\?v=\d+/, 'index-apli-main.js?v=69')
  fs.writeFileSync(f, h)
}
console.log('v=69')
