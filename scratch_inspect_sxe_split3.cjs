const fs = require('fs')
const body = fs.readFileSync('scratch_sxe_now.js', 'utf8')
const f = body.indexOf('a.jsxs("div",{className:"space-y-4",children:[a.jsxs("div",{children:[a.jsx("label",{className:Xi,children:"Cómo se cobra — frecuencia"}')
const gen = body.indexOf('a.jsxs("button",{type:"button",onClick:Ae,disabled:N||g')
const freq = body.substring(f, gen) // includes trailing comma? check
console.log('ends with', JSON.stringify(freq.slice(-20)))
console.log('gen starts', JSON.stringify(body.substring(gen, gen+40)))

// full return end
console.log('tail', JSON.stringify(body.slice(-120)))
