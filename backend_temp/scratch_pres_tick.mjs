import fs from 'fs'
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/presentacion-ventas.js', 'utf8')
const i = s.indexOf('function tick')
console.log(s.slice(i, i + 800))
const j = s.indexOf('function showPage')
console.log('\n--- showPage ---')
console.log(s.slice(j, j + 600))
