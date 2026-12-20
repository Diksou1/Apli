const fs = require('fs')
const s = fs.readFileSync(
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'utf8'
)
const foot = s.indexOf('apli-pix-composer-foot')
console.log('foot count', (s.match(/apli-pix-composer-foot/g) || []).length)
console.log(s.slice(foot - 100, foot + 1200))

// Check closing of return - is composer inside the main jsxs children array?
const root = s.indexOf('apli-pix-pro-root')
const afterRoot = s.slice(root, foot + 1500)
// count jsxs nesting roughly by looking at disclaimer end
const disc = afterRoot.indexOf('PIX puede cometer')
console.log('\ndisclaimer idx in chunk', disc)
console.log(afterRoot.slice(disc, disc + 400))
