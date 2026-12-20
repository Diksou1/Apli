const fs = require('fs')
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js', 'utf8')
const needle = 'R(De,Ce,"Asistente de Deudas"'
const j = s.indexOf(needle)
console.log('render', j)
console.log(s.slice(j - 600, j + 180))
const k = s.lastIndexOf('apliDeudasFlow', j)
console.log('--- last apli ---')
console.log(s.slice(k, k + 500))
