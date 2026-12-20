const fs = require('fs')
const FILE = 'dist/assets/index-DUTGS3zH.js'
let src = fs.readFileSync(FILE, 'utf8')

const edits = [
  {
    name: 'detector cuantos productos',
    from: 'u.includes("cuantos almacenes");if(o(r))return{query:r,depth:0}',
    to: 'u.includes("cuantos almacenes")||u.includes("cuantos productos")||u.includes("cuantas productos")||u.includes("productos tengo")||u.includes("total de productos");if(o(r))return{query:r,depth:0}'
  },
  {
    name: 'handler cuantos productos',
    from: 'if(n.includes("total de clientes")||n.includes("cuantos clientes"))try{return`Actualmente tienes **${(await di(e)).length}** clientes registrados en el sistema.`}',
    to: 'if(n.includes("cuantos productos")||n.includes("cuantas productos")||n.includes("total de productos")||n.includes("productos tengo")||n.includes("cuantos articulos")||n.includes("cuantos items"))try{const _ps=await ca(e),_un=_ps.reduce((a,p)=>a+(typeof su=="function"?Number(su(p))||0:Number(p.stockActual||p.stock||0)||0),0);return`Tienes **${_ps.length}** productos en el catálogo y **${_un}** unidades de stock en total.`}catch(_pe){return`Hubo un error accediendo a los productos: ${_pe.message}`}if(n.includes("total de clientes")||n.includes("cuantos clientes"))try{return`Actualmente tienes **${(await di(e)).length}** clientes registrados en el sistema.`}'
  }
]

for (const edit of edits) {
  const count = src.split(edit.from).length - 1
  if (count !== 1) {
    console.error(`ABORTADO en "${edit.name}": se esperaba 1 coincidencia, hay ${count}`)
    process.exit(1)
  }
  src = src.replace(edit.from, edit.to)
  console.log('OK -', edit.name)
}

fs.writeFileSync(FILE, src)
console.log('Bundle PIX actualizado.')
