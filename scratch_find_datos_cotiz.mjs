import fs from 'fs'
const s = fs.readFileSync('dist/assets/index-DUTGS3zH.js', 'utf8')
console.log('has datos', s.includes('__apliDatosCotizacion'))
const i = s.indexOf('__apliDatosCotizacion')
console.log(s.slice(i - 80, i + 120))
