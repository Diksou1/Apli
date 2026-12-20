const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')

// Extract oBe flow end and iBe
const oBeStart = s.indexOf('oBe=[')
const sBeStart = s.indexOf('sBe=[')
const nBeStart = s.indexOf('nBe={flow:oBe}')
const iBeStart = s.indexOf('iBe={flow:sBe}')
console.log({oBeStart, sBeStart, nBeStart, iBeStart})

// Find end of oBe array - it's before nBe={flow:oBe}
console.log('oBe length chars', nBeStart - oBeStart)
console.log('oBe first 500:\n', s.substring(oBeStart, oBeStart + 500))
console.log('\n--- oBe last 400 ---\n', s.substring(nBeStart - 400, nBeStart + 80))

// Find $z / parseBlueprint function name
const pz = s.indexOf('$z=')
console.log('\n$z def', s.substring(pz, pz + 400))

// Exact insertion point for third map
const insertMarker = 'R(k,E,"Arquitectura Maestra BOT CRM","Buffer 15s → PIX Firebase → Memoria PIX 24h (RAW) → Pulidor → Splitter → WhatsApp")'
const im = s.indexOf(insertMarker)
console.log('\ninsert at', im)
console.log(s.substring(im, im + insertMarker.length + 200))

// Check index.html cache bust for main bundle
const html = fs.readFileSync('public/index.html', 'utf8')
const m = html.match(/index-apli-main\.js[^"']*/)
console.log('\nbundle ref', m && m[0])
