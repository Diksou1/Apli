const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')
const start = s.indexOf('function SXe(){')
const end = s.indexOf('function BolsaCobrosPage', start)
const body = s.substring(start, end)
fs.writeFileSync('scratch_sxe_now.js', body)
console.log('len', body.length)

// locate frequency UI and return structure markers
for (const n of [
  'Cómo se cobra — frecuencia',
  'Modalidad de cobro',
  'Crear o actualizar bolsa de cobro',
  'children:"Bolsa de Cobros"',
  'Generar link de cobro',
  'Frecuencia de Cobros',
]) {
  console.log(n, body.indexOf(n))
}
