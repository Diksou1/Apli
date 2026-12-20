const fs = require('fs')
const s = fs.readFileSync('dist/assets/index-apli-main.js', 'utf8')
const needles = [
  'purge-full',
  'Eliminar Empresa',
  'deleteCompany',
  'Purgando empresa',
  'ELIMINAR la empresa',
  'wipeFirebase',
]
for (const n of needles) {
  console.log(s.split(n).length - 1, n)
  const i = s.indexOf(n)
  if (i >= 0) console.log(' ', s.slice(Math.max(0, i - 80), i + 120).replace(/\n/g, ' '))
}
