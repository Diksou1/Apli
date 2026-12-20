const fs = require('fs')
const body = fs.readFileSync('scratch_sxe_now.js', 'utf8')
const ret = body.indexOf('return a.jsx("div"')
console.log(body.substring(ret, ret + 500))
console.log('\n---FREQ START---')
const f = body.indexOf('a.jsxs("div",{className:"space-y-4",children:[a.jsxs("div",{children:[a.jsx("label",{className:Xi,children:"Cómo se cobra — frecuencia"}')
console.log('freq idx', f)
// find end of frequency block - ends before Generar button's a.jsxs("button"
const gen = body.indexOf('a.jsxs("button",{type:"button",onClick:Ae,disabled:N||g')
console.log('gen idx', gen)
console.log('\nFREQ BLOCK LEN', gen - f)
console.log(body.substring(f, f + 200))
console.log('...')
console.log(body.substring(gen - 80, gen + 100))

// What comes before freq - CXe
const cxe = body.lastIndexOf('a.jsx(CXe,', f)
console.log('\nCXe', body.substring(cxe, cxe + 80))
