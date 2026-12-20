const fs = require('fs')
const s = fs.readFileSync('dist/assets/index-DUTGS3zH.js', 'utf8')
console.log('deleteObject', s.indexOf('deleteObject'))
let idx = 0
let n = 0
while ((idx = s.indexOf('firebase/storage', idx)) !== -1 && n < 8) {
  console.log('\n---', idx)
  console.log(s.slice(Math.max(0, idx - 350), idx + 30))
  n++
  idx += 10
}
const i = s.indexOf('No se pudo borrar imagen anterior')
console.log('\nwarn idx', i)
console.log(s.slice(i - 120, i + 80))
