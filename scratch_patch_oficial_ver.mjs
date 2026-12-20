import fs from 'fs'

const p = 'dist/assets/index-DUTGS3zH.js'
let s = fs.readFileSync(p, 'utf8')

const oficialCe = '(ce.nombre==="DEMO"||ce.builtin||ce.nombre==="Factura Amarilla"||ce.nombre==="Order Form"||ce.nombre==="Factura Comercial")'
const oficialG = '(G.nombre==="DEMO"||G.builtin||G.nombre==="Factura Amarilla"||G.nombre==="Order Form"||G.nombre==="Factura Comercial")'

const reps = [
  ['if(ce.nombre==="DEMO"){alert("⚠️ La plantilla DEMO es la plantilla principal y no se puede eliminar.', `if(${oficialCe}){alert("⚠️ Las plantillas oficiales no se pueden eliminar.`],
  ['if(ce.nombre==="DEMO"){alert("⚠️ La plantilla DEMO es la plantilla principal y no se puede renombrar.', `if(${oficialCe}){alert("⚠️ Las plantillas oficiales no se pueden renombrar.`],
  ['G.nombre==="DEMO"?a.jsx("button",{onClick:Ee=>{Ee.stopPropagation(),ae(ce)},className:"p-2 rounded text-green-600 hover:bg-green-100",title:"Duplicar plantilla"',
    `${oficialG}?a.jsx("button",{onClick:Ee=>{Ee.stopPropagation(),ae(ce)},className:"p-2 rounded text-green-600 hover:bg-green-100",title:"Duplicar plantilla"`],
  ['onClick:Ee=>{Ee.stopPropagation(),p(!0),S(!1)},className:"px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium flex items-center gap-2",children:[a.jsx(gl,{size:16}),"Ver"]',
    'onClick:Ee=>{Ee.stopPropagation(),be(G),p(!0),S(!1)},className:"px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium flex items-center gap-2",children:[a.jsx(gl,{size:16}),"Ver"]']
]

for (const [a, b] of reps) {
  if (!s.includes(a)) {
    console.log('MISSING', a.slice(0, 80))
    process.exit(1)
  }
  s = s.replace(a, b)
  console.log('ok', a.slice(0, 50))
}

fs.writeFileSync(p, s)
console.log('patched gallery guards + Ver')
