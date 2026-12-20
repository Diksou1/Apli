const fs = require('fs')
const path = require('path')
const file = path.join(__dirname, 'dist/assets/index-DUTGS3zH.js')
let s = fs.readFileSync(file, 'utf8')
let n = 0
const swap = (from, to, label) => {
  if (!s.includes(from)) {
    console.error('MISSING', label)
    process.exitCode = 1
    return
  }
  s = s.replace(from, to)
  n++
  console.log('ok', label)
}

swap(
  'tallas:[...Ue.tallas,{nombre:ue,seleccionado:!1}],nuevaTalla:""',
  'tallas:[...Ue.tallas,{nombre:ue,seleccionado:!0}],nuevaTalla:""',
  'add talla selected'
)
swap(
  'colores:[...Q.colores,{nombre:ue,hex:Ue,seleccionado:!1}],nuevoColor:""',
  'colores:[...Q.colores,{nombre:ue,hex:Ue,seleccionado:!0}],nuevoColor:""',
  'add color selected'
)
swap(
  'tallas:(!Tu(o)&&o&&o.id)?(listSnap.find(Q=>Q.id===ie0)||{}).tallas||fe0.tallas||[]:fe0.tallas||[],colores:(!Tu(o)&&o&&o.id)?(listSnap.find(Q=>Q.id===ie0)||{}).colores||fe0.colores||[]:fe0.colores||[]',
  'tallas:fe0.tallas||[],colores:fe0.colores||[]',
  'save form variants to catalog'
)
swap(
  'return(src||[]).map(Q=>typeof Q=="string"?{nombre:String(Q).toUpperCase(),seleccionado:!0}:{...Q,nombre:String(Q.nombre||"").toUpperCase(),seleccionado:!!Q.seleccionado})})(),colores:(()=>{',
  'return(()=>{const a=(src||[]).map(Q=>typeof Q=="string"?{nombre:String(Q).toUpperCase(),seleccionado:!0}:{...Q,nombre:String(Q.nombre||"").toUpperCase(),seleccionado:!!Q.seleccionado});return a.length&&!a.some(Q=>Q.seleccionado)?a.map(Q=>({...Q,seleccionado:!0})):a})()})(),colores:(()=>{',
  'edit load tallas activate'
)
swap(
  'return(src||[]).map(Q=>typeof Q=="string"?{nombre:String(Q).toUpperCase(),hex:"#808080",seleccionado:!0}:{...Q,nombre:String(Q.nombre||"").toUpperCase(),seleccionado:!!Q.seleccionado})})(),nuevaTalla:""',
  'return(()=>{const a=(src||[]).map(Q=>typeof Q=="string"?{nombre:String(Q).toUpperCase(),hex:"#808080",seleccionado:!0}:{...Q,nombre:String(Q.nombre||"").toUpperCase(),seleccionado:!!Q.seleccionado});return a.length&&!a.some(Q=>Q.seleccionado)?a.map(Q=>({...Q,seleccionado:!0})):a})()})(),nuevaTalla:""',
  'edit load colores activate'
)
swap(
  'Marca con el checkbox las tallas y colores activos. Al guardar o actualizar, deberás repartir el stock total entre esas variantes.',
  'Al pulsar Guardar, la talla o color queda activa (checkbox marcado). Desmáscala solo si no la usas. Al actualizar se registran las variantes activas.',
  'banner'
)

fs.writeFileSync(file, s)
console.log('patched', n)
