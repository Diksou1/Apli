import fs from 'fs'

const p = 'dist/assets/index-DUTGS3zH.js'
let s = fs.readFileSync(p, 'utf8')
const a = 'if(!e.some(o=>o.nombre==="DEMO"))e=[mC(),...e]'
const b = 'if(!1)e=[mC(),...e]'
const c = 'else return[mC(),...t]'
const d = 'else return t'
if (!s.includes(a)) {
  console.log('missing A')
  process.exit(1)
}
if (!s.includes(c)) {
  console.log('missing C')
  process.exit(1)
}
s = s.replace(a, b).replace(c, d)
fs.writeFileSync(p, s)
console.log('patched DEMO inject')
