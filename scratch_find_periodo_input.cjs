const fs = require('fs')
const s = fs.readFileSync('dist/assets/index-apli-main.js', 'utf8')
const needles = ['pr-10 py-2', 'Seleccionar período', 'Seleccionar periodo', 'right-3 top-1/2 transform -translate-y-1/2 text-gray-400']
for (const n of needles) {
  const c = s.split(n).length - 1
  console.log(c, n)
  if (c) {
    const i = s.indexOf(n)
    console.log(s.slice(i - 80, i + 160).replace(/\n/g, ' '))
  }
}
