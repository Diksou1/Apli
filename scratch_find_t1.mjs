import fs from 'fs'
const s = fs.readFileSync('dist/assets/index-DUTGS3zH.js', 'utf8')
let i = 0, n = 0
while ((i = s.indexOf('t1(', i)) !== -1 && n < 8) {
  const slice = s.slice(i, i + 40)
  if (/t1\([A-Za-z]/.test(slice) || slice.startsWith('t1(te') || slice.startsWith('t1(e') || slice.startsWith('t1(t') || slice.startsWith('t1(n')) {
    console.log('---', i)
    console.log(s.slice(i - 100, i + 250))
    n++
  }
  i += 3
}
console.log('count t1(', n)
const j = s.indexOf('Error al obtener cotizaciones')
console.log('err', j)
const k = s.indexOf('cargar cotizacion')
console.log('cargar', s.indexOf('cotizaciones'), s.slice(s.indexOf('getCotizaciones:t1')-20, s.indexOf('getCotizaciones:t1')+40))
