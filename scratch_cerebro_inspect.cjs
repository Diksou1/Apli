const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')

const needles = [
  'Ventas por Lista',
  'Arquitectura Maestra BOT CRM',
  'ASISTENTE',
  'Asistente de Deudas',
  'PIX + Memoria',
  'Consultas vía PIX',
  'lBe=()',
  'renderMap',
]

for (const n of needles) {
  console.log(n, '=>', s.indexOf(n))
}

const r = s.indexOf('Ventas por Lista')
console.log('\n--- around Ventas ---')
console.log(s.substring(r - 120, r + 350))

const a = s.indexOf('Arquitectura Maestra BOT CRM')
console.log('\n--- around Arquitectura ---')
console.log(s.substring(a - 120, a + 350))

// Find where both maps are rendered in JSX return
const m1 = s.indexOf('Ventas por Lista —')
const m2 = s.indexOf('Arquitectura Maestra BOT CRM",')
// look for pattern like C(p,v,"Ventas
const re = /C\([^)]{0,40}"Ventas por Lista[^"]*"[^)]{0,200}\)/g
let match
while ((match = re.exec(s))) {
  console.log('\nrender call ventas:', match[0].slice(0, 250))
}
const re2 = /C\([^)]{0,40}"Arquitectura Maestra[^"]*"[^)]{0,200}\)/g
while ((match = re2.exec(s))) {
  console.log('\nrender call arch:', match[0].slice(0, 250))
}

// Find flow data for ventas (sBe) and bot (nBe)
const sBe = s.indexOf('sBe=[')
const nBe = s.indexOf('nBe=[')
console.log('\nsBe', sBe, 'nBe', nBe)
console.log('sBe start', s.substring(sBe, sBe + 200))
console.log('nBe start', s.substring(nBe, nBe + 200))

// Footer section after second map
const foot = s.indexOf('PIX + Memoria')
console.log('\n--- before footer ---')
console.log(s.substring(foot - 600, foot + 150))
