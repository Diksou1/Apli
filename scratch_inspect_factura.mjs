import fs from 'fs'

const local = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-DUTGS3zH.js', 'utf8')
const needle = 'No hay facturas electrónicas registradas'
let from = 0
let n = 0
while ((from = local.indexOf(needle, from)) !== -1) {
  n++
  const start = Math.max(0, from - 900)
  const chunk = local.slice(start, from)
  const m = chunk.match(/return w\.includes\("[^"]+"\)[^}]+}/)
  console.log('--- occurrence', n, 'filter:', m ? m[0] : 'NO FILTER FOUND NEAR')
  from += needle.length
}

const allBoletaFilters = []
const re = /includes\("BOLETA"\)/g
let m
while ((m = re.exec(local))) {
  allBoletaFilters.push(local.slice(Math.max(0, m.index - 80), m.index + 80))
}
console.log('includes("BOLETA") count', allBoletaFilters.length)
allBoletaFilters.slice(0, 8).forEach((s, i) => console.log(i, s))

const idx = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/index.html', 'utf8')
const scripts = [...idx.matchAll(/src="(\/assets\/[^"]+)"/g)].map(x => x[1])
console.log('scripts', scripts.filter(s => /factura|boleta|sidebar|index-DUTG/.test(s)))
