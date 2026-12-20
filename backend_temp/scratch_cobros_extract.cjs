const fs = require('fs')
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js', 'utf8')

const anchors = [
  'async function vC(',
  'async function pXe(',
  'function n4(',
  'function Dg(',
  'settings',
  'cobros',
]
for (const a of anchors) {
  console.log(a, s.indexOf(a))
}

const vC = s.indexOf('async function vC(')
console.log('\n=== vC ===\n', s.slice(vC, vC + 350))

const pXe = s.indexOf('async function pXe(')
console.log('\n=== pXe ===\n', s.slice(pXe, pXe + 900))

const n4 = s.indexOf('function n4(')
console.log('\n=== n4 ===\n', s.slice(n4, n4 + 700))

// find doc path helper near vC
const before = s.slice(Math.max(0, vC - 800), vC)
console.log('\n=== before vC ===\n', before)
