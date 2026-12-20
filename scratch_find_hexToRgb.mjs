import fs from 'fs'
const s = fs.readFileSync('dist/assets/index-DUTGS3zH.js', 'utf8')
const i = s.indexOf('hexToRgb is not defined')
console.log('msg', i)
let n = 0, pos = 0
while ((pos = s.indexOf('hexToRgb', pos)) !== -1 && n < 15) {
  console.log('\n---', n, pos)
  console.log(s.slice(Math.max(0, pos - 80), pos + 120))
  pos += 8
  n++
}
console.log('count', n)
