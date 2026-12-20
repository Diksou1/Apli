import fs from 'fs'
const s = fs.readFileSync('dist/assets/index-DUTGS3zH.js', 'utf8')
const keys = ['local:formData', 'local:e.local', 'local:t.local', 'currentLocation.id', 'tiendaId', 'localNombre']
for (const k of keys) {
  let i = 0, n = 0
  while ((i = s.indexOf(k, i)) !== -1 && n < 3) {
    console.log('\n===', k, i, '===')
    console.log(s.slice(Math.max(0, i - 80), i + 120))
    i += k.length
    n++
  }
  if (n === 0) console.log('none', k)
}
const i = s.indexOf('clienteDocumento')
console.log('\nclienteDocumento', i)
if (i >= 0) console.log(s.slice(i - 400, i + 350))
