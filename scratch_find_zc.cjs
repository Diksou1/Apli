const fs = require('fs')
const s = fs.readFileSync('dist/assets/index-DUTGS3zH.js', 'utf8')
console.log('--- around deleteObject ---')
console.log(s.slice(729400, 729550))
console.log('\n--- Zc= near T ---')
const tIdx = s.indexOf('T=async(H,{deleteOldLogo')
const slice = s.slice(tIdx - 2500, tIdx)
let pos = 0
let n = 0
while ((pos = slice.indexOf('Zc=', pos)) !== -1 && n < 5) {
  console.log('in prelude', pos, slice.slice(pos, pos + 80))
  n++
  pos += 3
}
console.log('\n--- last 800 chars before T ---')
console.log(slice.slice(-800))
console.log('\n--- Yg gT bT ---')
for (const name of ['Yg=', 'gT=', 'bT=', 'Zc=', 'rp=']) {
  const i = s.lastIndexOf(name, tIdx)
  console.log(name, i, i > 0 ? s.slice(i, i + 60) : '')
}
