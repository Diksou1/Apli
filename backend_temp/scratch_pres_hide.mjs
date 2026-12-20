import fs from 'fs'
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/presentacion-ventas.js', 'utf8')
const i = s.indexOf('function hidePage')
console.log(s.slice(i, i + 500))
const j = s.indexOf('function sync')
console.log('\n--- sync area ---')
// find route sync
const k = s.indexOf('popstate')
console.log(s.slice(k - 200, k + 400))
const m = s.indexOf('setInterval')
console.log('\n--- interval ---')
console.log(s.slice(m, m + 300))
