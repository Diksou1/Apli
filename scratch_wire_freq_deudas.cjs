const fs = require('fs')
const path = require('path')

// 1) Mirror frecuencia to localStorage when saving in Bolsa
const files = ['public/assets/index-apli-main.js', 'dist/assets/index-apli-main.js']
const bad =
  'await pl(pS(t),{frecuenciaCobros:fc,modosCobro:fc.modosCobro,parcialTipo:fc.parcialTipo,montoParcial:fc.montoParcial,updatedAt:ye},{merge:!0}),wF(!0),setTimeout(()=>wF(!1),2500)'
const good =
  'await pl(pS(t),{frecuenciaCobros:fc,modosCobro:fc.modosCobro,parcialTipo:fc.parcialTipo,montoParcial:fc.montoParcial,updatedAt:ye},{merge:!0});try{localStorage.setItem("apli_frecuencia_cobros_"+String(t||""),JSON.stringify(fc))}catch(lsE){}wF(!0),setTimeout(()=>wF(!1),2500)'

for (const f of files) {
  let s = fs.readFileSync(f, 'utf8')
  if (!s.includes(bad)) {
    if (s.includes('apli_frecuencia_cobros_')) {
      console.log('already mirrored', f)
      continue
    }
    throw new Error('Ge save anchor missing in ' + f)
  }
  s = s.replace(bad, good)
  fs.writeFileSync(f, s)
  console.log('OK mirror', f)
}

// 2) sync asistente-deudas.js
fs.copyFileSync('public/assets/asistente-deudas.js', 'dist/assets/asistente-deudas.js')

// 3) bump caches
for (const f of ['public/index.html', 'dist/index.html']) {
  let h = fs.readFileSync(f, 'utf8')
  h = h.replace(/asistente-deudas\.js\?v=\d+/, 'asistente-deudas.js?v=2')
  h = h.replace(/index-apli-main\.js\?v=\d+/, 'index-apli-main.js?v=72')
  fs.writeFileSync(f, h)
}
console.log('bumped v=72 / asistente v=2')
