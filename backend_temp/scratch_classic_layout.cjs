const fs = require('fs')
const s = fs.readFileSync(
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'utf8'
)

// Layout main
let idx = s.indexOf('overflow-y-auto overflow-x-hidden w-full px-2')
console.log('layout main idx', idx)
if (idx > 0) console.log(s.slice(idx - 80, idx + 200))

// PIX root + foot
const k = s.indexOf('apli-pix-composer-foot')
console.log('\nfoot context:\n', s.slice(k - 120, k + 180))

const r = s.indexOf('apli-pix-pro-root')
console.log('\nroot context:\n', s.slice(r - 100, r + 120))

// Is there pointer-events-none on a parent wrapping composer?
console.log('\npointer-events-none count near PIX', (s.slice(r - 500, r + 3000).match(/pointer-events-none/g) || []).length)

// Search stripDisclaimers / anything that removes mt-auto
console.log('\nhas hideComposer in classic?', s.includes('data-apli-wa-hide'))
