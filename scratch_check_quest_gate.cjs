const fs = require('fs')
const s = fs.readFileSync('dist/assets/index-apli-main.js', 'utf8')
const needle = 'to:"/setup-business"'
console.log('setup-business nav count', s.split(needle).length - 1)
console.log('has ZY redirect', s.includes('const s=ZY(o)'))
let idx = 0
let n = 0
while ((idx = s.indexOf(needle, idx)) !== -1 && n < 5) {
  console.log('---', n, s.slice(Math.max(0, idx - 90), idx + 80))
  idx += needle.length
  n++
}
