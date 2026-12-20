import fs from 'fs'
const p = 'dist/assets/index-DUTGS3zH.js'
let s = fs.readFileSync(p, 'utf8')

const loadNeedle = 'const[Q,Ke,bt]=await Promise.all([t1(t),di(t),ca(t)]);l(Q),d(Ke),m(bt),S(!1)'
const loadInsert = 'const[Q,Ke,bt]=await Promise.all([t1(t),di(t),ca(t)]);l(Q);window.__apliCotizaciones=Q;try{localStorage.setItem("apli_cotizaciones_idx",JSON.stringify((Q||[]).map(c=>({id:c.id,createdAt:c.createdAt,fecha:c.fecha,numero:c.numero}))))}catch(e){}d(Ke),m(bt),S(!1)'

if (!s.includes(loadNeedle)) {
  console.log('load needle missing')
} else if (s.includes('window.__apliCotizaciones=Q')) {
  console.log('load already patched')
} else {
  s = s.replace(loadNeedle, loadInsert)
  console.log('patched load index')
}

const datosNeedle = 'window.__apliDatosCotizacion=t;'
const datosInsert = 'window.__apliDatosCotizacion=t;try{var _ix=JSON.parse(localStorage.getItem("apli_cotizaciones_idx")||"[]");if(!Array.isArray(_ix))_ix=[];if(t&&t.id&&!_ix.some(function(x){return String(x.id)===String(t.id)})){_ix.push({id:t.id,createdAt:t.createdAt,fecha:t.fecha,numero:t.numero});localStorage.setItem("apli_cotizaciones_idx",JSON.stringify(_ix))}}catch(e){}'
if (!s.includes(datosNeedle)) {
  console.log('datos needle missing')
} else if (s.includes('apli_cotizaciones_idx")||"[]')) {
  console.log('datos already patched')
} else {
  s = s.replace(datosNeedle, datosInsert)
  console.log('patched datos index')
}

fs.writeFileSync(p, s)
console.log('done')
