import fs from 'fs'
const s = fs.readFileSync('dist/assets/index-DUTGS3zH.js', 'utf8')
const needle = 'Costo unitario'
let p = 0
let c = 0
while ((p = s.indexOf(needle, p)) !== -1 && c < 12) {
  if (p > 1860000 && p < 1900000) {
    console.log('---', p)
    console.log(s.slice(p - 60, p + 280))
  }
  p += needle.length
  c++
}
console.log('scanned', c)
