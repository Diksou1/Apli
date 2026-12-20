import fs from 'fs'

const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-DUTGS3zH.js', 'utf8')

// All FACTURA/BOLETA filter patterns
const re = /includes\("FACTURA"\)[^;]{0,120}/g
let m
let i = 0
while ((m = re.exec(s))) {
  i++
  console.log(i, m[0])
}

console.log('\n--- around Facturación Electrónica h1 ---')
const h = s.indexOf('children:"Facturación Electrónica"')
console.log('h1 at', h)
console.log(s.slice(h - 1200, h + 200))
