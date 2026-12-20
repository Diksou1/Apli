const fs = require('fs')
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js', 'utf8')
const i = s.indexOf('wipeFirebase:!0},{token:localStorage')
console.log('idx', i)
const chunk = s.slice(i, i + 120)
console.log(chunk)
console.log([...chunk].map(c => c + ':' + c.charCodeAt(0)).join(' | '))
const needle = '}).then(async b=>'
let p = 0
let n = 0
while ((p = s.indexOf(needle, p)) >= 0 && n < 8) {
  console.log('then at', p, JSON.stringify(s.slice(p - 30, p + 24)))
  p += 3
  n++
}
