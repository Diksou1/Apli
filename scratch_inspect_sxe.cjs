const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')
const start = s.indexOf('function SXe(){')
const end = s.indexOf('function BolsaCobrosPage', start)
console.log('SXe len', end - start)
const body = s.substring(start, end)
fs.writeFileSync('scratch_sxe_extract.js', body)
console.log('written', body.length)

// key strings
for (const n of ['metodosPago', 'plan', 'cobro', 'Generar link', 'paymentFields', 'entityName', 'CREAR O ACTUALIZAR', 'TUS BOLSAS']) {
  console.log(n, body.includes(n) ? body.indexOf(n) : -1)
}

// find save payload
const save = body.indexOf('Generar link de cobro')
console.log('\naround generate', body.substring(save - 400, save + 200))
