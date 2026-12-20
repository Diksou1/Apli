const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')
const a = s.indexOf('function SXe(){')
const b = s.indexOf('function BolsaCobrosPage')
console.log('SXe..Bolsa', a, b, 'len', b - a)
console.log('end SXe:', JSON.stringify(s.substring(b - 250, b + 40)))

// wrap SXe in function and eval
const body = s.substring(a, b)
try {
  new Function(body)
  console.log('SXe OK')
} catch (e) {
  console.log('SXe err', e.message)
}

// Try acorn-free: count braces in SXe
let depth = 0
let min = 0
for (let i = 0; i < body.length; i++) {
  const ch = body[i]
  if (ch === '{') depth++
  if (ch === '}') {
    depth--
    if (depth < min) min = depth
    if (depth < 0) {
      console.log('went negative at', i, JSON.stringify(body.substring(i - 60, i + 60)))
      break
    }
  }
}
console.log('final depth', depth, 'min', min)

// Find Guardar frecuencia area end
const g = body.indexOf('Guardar frecuencia')
console.log('guardar area end', JSON.stringify(body.substring(g, g + 200)))
