import fs from 'fs'
const c = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js', 'utf8')
const keys = [
  'saveReserva:',
  'saveVenta:',
  'Wbe(',
  'tJ(',
  'Ube(',
  'answerFromErp',
  'crear producto',
  'nuevo producto',
  'Agendar cita',
  'getMateriasPrimas',
  'cocina',
  'comanda',
  'emitir boleta',
  'No puedo crear citas',
  'No puedo convertir cotizaciones',
  'Creada por PIX',
]
for (const k of keys) {
  let idx = 0
  let n = 0
  while ((idx = c.indexOf(k, idx)) !== -1 && n < 2) {
    console.log('\n===', k, '@', idx)
    console.log(c.substring(idx, Math.min(c.length, idx + 320)).replace(/\n/g, '\\n'))
    idx++
    n++
  }
  if (n === 0) console.log('\n===', k, 'NOT FOUND')
}

// Find how chatWithAI / motor wires actions
const anchors = ['saveReserva:zT', 'saveReserva:', 'getReservas:', 'listenToMesas', 'Wbe(n,', 'await Wbe', 'await tJ']
for (const a of anchors) {
  const i = c.indexOf(a)
  console.log('\n## anchor', a, i)
  if (i >= 0) console.log(c.substring(Math.max(0, i - 120), i + 400).replace(/\n/g, '\\n'))
}
