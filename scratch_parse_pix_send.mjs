import fs from 'fs'
const c = fs.readFileSync('public/assets/index-apli-main-classic.js', 'utf8')
const needle = 'placeholder:"Escribe un mensaje..."'
const idx = c.indexOf(needle)
const chunk = c.slice(Math.max(0, idx - 12000), idx)
// Find g= definitions
const re = /[,;{]g=async |[,;{]g=t=>|[,;{]g=\(\)|const g=|let g=|function g\(/g
let m
while ((m = re.exec(chunk))) {
  console.log('found at', m.index, chunk.slice(m.index, m.index + 600))
  console.log('====')
}
// Also search for "if(!l.trim()" which often starts send
const j = chunk.lastIndexOf('!l.trim()')
console.log('\n!l.trim at', j)
console.log(chunk.slice(Math.max(0, j - 100), j + 700))
