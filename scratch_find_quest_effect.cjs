const fs = require('fs')
const s = fs.readFileSync('dist/assets/index-apli-main.js', 'utf8')
const needle = 'if(ZY(t))return u("/"),null'
const i = s.indexOf(needle)
console.log(s.slice(i - 200, i + 450))
