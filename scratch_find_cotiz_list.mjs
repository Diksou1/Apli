import fs from 'fs'
const s = fs.readFileSync('dist/assets/index-DUTGS3zH.js', 'utf8')
const needles = ['getCotizaciones', 'cotizacionesData', '__apliDatosCotizacion=t', 'setCotizaciones']
for (const k of needles) {
  const i = s.indexOf(k)
  console.log(k, i)
  if (i >= 0) console.log(s.slice(Math.max(0, i - 60), i + 180), '\n')
}
