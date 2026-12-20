import fs from 'fs'
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js', 'utf8')
const i = s.indexOf('Eliminando empresa por completo. Esto puede tardar unos segundos')
console.log(s.slice(i - 400, i + 500))
console.log('\n==== LOGOUT ====')
const j = s.indexOf('removeItem("token")')
console.log('idx', j)
console.log(s.slice(j - 250, j + 400))
