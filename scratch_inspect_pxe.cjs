const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')

// Find pXe definition
let i = s.indexOf('async function pXe')
if (i < 0) i = s.indexOf('pXe=async')
if (i < 0) i = s.indexOf('function pXe')
console.log('pXe', i, s.substring(i, i + 900))

// n4
i = s.indexOf('function n4(')
if (i < 0) i = s.indexOf('n4=t=>')
console.log('\nn4', i, s.substring(i, i + 500))

// vC load
i = s.indexOf('function vC(')
if (i < 0) i = s.indexOf('vC=async')
console.log('\nvC', i, s.substring(i, i + 400))
