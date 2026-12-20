import fs from 'fs'
const p = 'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-DUTGS3zH.js'
let s = fs.readFileSync(p, 'utf8')
const old = 'return w.includes("FACTURA")||w.includes("BOLETA")||w==="FE"||w==="BE"'
const neu = 'return w.includes("FACTURA")||w==="FE"'
const c = s.split(old).length - 1
console.log('matches', c)
if (c !== 1) process.exit(2)
s = s.replace(old, neu)
fs.writeFileSync(p, s)
console.log('patched ok')
const i = s.indexOf('No hay facturas electrónicas registradas')
const j = s.lastIndexOf('tipoComprobante', i)
console.log(s.slice(j, j + 220))
