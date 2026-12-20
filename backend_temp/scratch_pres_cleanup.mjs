import fs from 'fs'
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/presentacion-ventas.js', 'utf8')
const keys = ['showSiblings', 'hideSiblings', 'closePres', 'unmount', 'onPage', 'syncRoute', '__apliClose', 'apli-overlay-pres', 'removeChild', 'style.display']
for (const k of keys) {
  let idx = 0
  let n = 0
  while ((idx = s.indexOf(k, idx)) >= 0 && n < 3) {
    console.log('\n##', k, idx)
    console.log(s.slice(Math.max(0, idx - 60), idx + 180).replace(/\n/g, ' '))
    idx += k.length
    n++
  }
}
