const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')

// Find nBe definition near lBe
const lBe = s.indexOf('lBe=()=>{')
console.log(s.substring(lBe, lBe + 1200))

// Search for second flow
const patterns = ['nBe={', 'nBe=', 'oBe=', 'aBe=', '$z(nBe)', '$z(iBe)']
for (const p of patterns) {
  let i = 0, c = 0
  while ((i = s.indexOf(p, i)) !== -1 && c < 5) {
    console.log(p, i, s.substring(i, i + 120).replace(/\n/g, ' '))
    i += p.length
    c++
  }
}

// Find flow for bot CRM - look for "Buffer 15s" in flow arrays
const buf = s.indexOf('Memoria PIX 24h')
console.log('\naround Memoria node def', s.substring(buf - 200, buf + 200))

// Find where S=$z appears in lBe
const sz = s.indexOf('$z(nBe)')
console.log('\n$z(nBe)', sz, s.substring(sz - 80, sz + 80))
const sz2 = s.indexOf('S=$z')
console.log('S=$z', sz2, s.substring(sz2 - 50, sz2 + 100))
