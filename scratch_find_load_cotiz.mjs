import fs from 'fs'
const s = fs.readFileSync('dist/assets/index-DUTGS3zH.js', 'utf8')
const i = s.indexOf('Nueva Cotización')
console.log('nueva', i)
console.log(s.slice(i - 2500, i - 2200))
const j = s.indexOf('mostrarEjemplosEnMemoria')
console.log('ej', j)
const k = s.indexOf('Ver Ejemplos')
console.log('ver', k)
// find load pattern near Cotizaciones component start
const m = s.indexOf('cotizacionEditando')
console.log('editando', m, s.slice(m - 200, m + 80))
