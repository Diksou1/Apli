import fs from 'fs'
const s = fs.readFileSync('dist/assets/index-DUTGS3zH.js', 'utf8')
const keys = ['esEjemplo', 'Crear en Firebase', 'cotizacion_plantilla_activa']
for (const k of keys) {
  const i = s.indexOf(k)
  console.log('\n==', k, i)
  if (i < 0) continue
}
const i = s.indexOf('esEjemplo')
console.log(s.slice(i - 800, i - 400))
