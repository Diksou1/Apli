import fs from 'fs'
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/presentacion-ventas.js', 'utf8')
console.log(s.slice(-1200))
