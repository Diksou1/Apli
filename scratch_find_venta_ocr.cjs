const fs = require('fs')
const s = fs.readFileSync('dist/assets/index-DUTGS3zH.js', 'utf8')

function show(label, idx, before = 120, after = 400) {
  console.log('\n====', label, idx, '====')
  if (idx < 0) return
  console.log(s.slice(Math.max(0, idx - before), idx + after))
}

const i = s.indexOf('Cliente frecuente')

// handleSeleccionarCliente definition - look for setBusquedaCliente pattern
// src: const nombreCompleto = `${cliente.nombres || cliente.nombre || ''} ${cliente.apellidos || ''}`.trim()
const nc = s.lastIndexOf('apellidos||""', i)
show('apellidos trim', nc, 250, 400)

// also search setClienteSeleccionado-ish near U
const sel = s.indexOf('Cliente seleccionado')
show('Cliente seleccionado UI', sel, 80, 250)

// find const ot= or ot=t=>{ near venta (between 1870000 and 1914000)
const start = 1872000
const chunk = s.slice(start, 1914500)
const re = /(?:const |,)ot=/g
let m
while ((m = re.exec(chunk))) {
  console.log('\n==== ot= at', start + m.index, '====')
  console.log(chunk.slice(m.index, m.index + 350))
}

console.log('\n==== handleSeleccionarCliente search direccionPrincipal ====')
let idx = start
let n = 0
while ((idx = s.indexOf('direccionPrincipal', idx)) !== -1 && idx < 1914500 && n < 8) {
  show('direccionPrincipal', idx, 200, 180)
  idx += 10
  n++
}

// start of RealizarVenta
const rv = s.lastIndexOf('=()=>{const{formatCurrency', i)
show('RV start', rv, 30, 1500)
