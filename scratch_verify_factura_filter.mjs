import fs from 'fs'
const local = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-DUTGS3zH.js', 'utf8')
const old = 'w.includes("BOLETA")||w==="FE"||w==="BE"'
const neu = 'return w.includes("FACTURA")||w==="FE"'
console.log('local still old boleta clause:', local.includes(old))
console.log('local has factura-only:', local.includes(neu))
const res = await fetch('https://apli-app.com/assets/index-DUTGS3zH.js?factura-no-boleta-2')
const live = await res.text()
console.log('live status', res.status, 'len', live.length)
console.log('live still old boleta clause:', live.includes(old))
console.log('live has factura-only:', live.includes(neu))
const i = live.indexOf(neu)
console.log('snippet', live.slice(i, i + 90))
