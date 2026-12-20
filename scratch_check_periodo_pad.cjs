const fs = require('fs')
const s = fs.readFileSync('dist/assets/index-apli-main.js', 'utf8')
console.log('paddingRight count', s.split('paddingRight:"2.75rem"').length - 1)
