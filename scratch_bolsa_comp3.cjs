const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')

// Find all kXe occurrences
let i = 0, c = 0
while ((i = s.indexOf('kXe', i)) !== -1 && c < 20) {
  console.log(c, i, JSON.stringify(s.substring(i - 5, i + 60)))
  i += 3
  c++
}

console.log('\n--- VXe ---')
i = 0; c = 0
while ((i = s.indexOf('VXe', i)) !== -1 && c < 15) {
  console.log(c, i, JSON.stringify(s.substring(i - 5, i + 80)))
  i += 3
  c++
}

// Find bolsa outer component by unique string walletNumber:""
const w = s.indexOf('useState({walletNumber:""')
console.log('\nwallet state', w, s.substring(w - 200, w + 100))

const w2 = s.indexOf('walletNumber:"",bankHolder')
console.log('wallet init', w2, s.substring(Math.max(0,w2-300), w2+80))

// Search for CobrosLinkBuilder or similar source names
for (const n of ['Cobros', 'cobros', 'PaymentLink', 'BolsaCobro', 'yXe=', 'fXe=', 'n4=', 'vC=']) {
  const idx = s.indexOf(n)
  console.log(n, idx)
}
