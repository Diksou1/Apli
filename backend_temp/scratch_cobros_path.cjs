const fs = require('fs')
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js', 'utf8')

// Find pS = near cobros
let idx = 0, count = 0
while ((idx = s.indexOf('pS=', idx)) !== -1 && count < 20) {
  const slice = s.slice(idx, idx + 200)
  if (slice.includes('cobros') || slice.includes('settings')) {
    console.log('FOUND at', idx, slice)
  }
  idx += 3
  count++
}

// Search for doc(db with cobros
const cobrosIdxs = []
let i = 0
while ((i = s.indexOf('cobros', i)) !== -1 && cobrosIdxs.length < 15) {
  cobrosIdxs.push(i)
  i += 6
}
for (const c of cobrosIdxs) {
  console.log('\n---', c, '---')
  console.log(s.slice(c - 120, c + 80))
}
