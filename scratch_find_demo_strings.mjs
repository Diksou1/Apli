import fs from 'fs'

const p = 'dist/assets/index-DUTGS3zH.js'
const s = fs.readFileSync(p, 'utf8')

const needles = [
  'ce.nombre==="DEMO"',
  'G.nombre==="DEMO"',
  'Vista Previa',
  'setMostrarVistaPrevia',
]
for (const n of needles) {
  let i = 0
  let c = 0
  while ((i = s.indexOf(n, i)) !== -1 && c < 6) {
    console.log('---', n, 'at', i)
    console.log(s.slice(Math.max(0, i - 40), i + 180).replace(/\n/g, ' '))
    i += n.length
    c++
  }
  if (c === 0) console.log('missing', n)
}
