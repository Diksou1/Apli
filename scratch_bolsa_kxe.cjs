const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')

const kXe = s.indexOf('function kXe(){')
console.log('kXe at', kXe)
console.log(s.substring(kXe, kXe + 2500))

console.log('\n\n===== BEFORE kXe (3000 chars) =====\n')
console.log(s.substring(kXe - 3000, kXe))
