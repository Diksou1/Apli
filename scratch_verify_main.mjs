import fs from 'fs'
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js', 'utf8')
console.log('factura-only', s.includes('return w.includes("FACTURA")||w==="FE"'))
console.log('old boleta list filter', s.includes('w.includes("BOLETA")||w==="FE"||w==="BE"'))
console.log('exists', fs.existsSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js'), s.length)
