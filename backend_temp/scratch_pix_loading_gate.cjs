const fs = require('fs')
const s = fs.readFileSync(
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'utf8'
)

// Find ReporteIA / PIX page component around Cerebro title
const i = s.indexOf('PIX - El Cerebro de Apli')
console.log('idx', i)

// Look backwards for function start and loading conditions
const chunk = s.slice(i - 2500, i + 3500)

// loading patterns near this component
const patterns = [
  /d\?/,
  /loading/,
  /u\(!1\)/,
  /u\(!0\)/,
  /return a\.jsx/,
  /return a\.jsxs/,
  /if\([^)]{0,40}\)return/,
]
patterns.forEach((p) => {
  const m = chunk.match(p)
  console.log(String(p), !!m)
})

// Extract from rJ or similar - search for useState loading then return
const j = s.lastIndexOf('rJ=()=>{', i)
console.log('rJ idx', j)
if (j > 0) {
  const body = s.slice(j, j + 3500)
  // find early returns
  const early = body.match(/if\([^)]{0,80}\)return[^;]{0,200}/g)
  console.log('early returns', early)
  // find loading UI
  const loadUi = body.match(/d\?[^:]{0,150}:/g)
  console.log('d ternary', loadUi && loadUi.slice(0, 5))
}

// Is composer after a conditional that might exclude it?
const foot = s.indexOf('apli-pix-composer-foot', i)
const between = s.slice(i, foot)
console.log('between title and foot length', between.length)
console.log('has ternary in between', (between.match(/\?/g) || []).length)
console.log('composer always in same return?', foot > i)
