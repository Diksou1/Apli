import fs from 'fs'
const p = 'dist/assets/index-DUTGS3zH.js'
let s = fs.readFileSync(p, 'utf8')
const needle = ',local:ot.local,almacen:ot.almacen,'
const insert = ',local:ot.local,localNombre:(function(){try{var c=JSON.parse(localStorage.getItem("current_location")||"null");if(c&&(c.id===ot.local||!ot.local)&&(c.id&&c.id!=="all"))return c.name||c.nombre||"";var L=JSON.parse(localStorage.getItem("apli_locations")||"[]")||[];var h=L.find(function(x){return x&&x.id===ot.local});return(h&&(h.name||h.nombre))||""}catch(e){return""}})(),almacen:ot.almacen,'
if (!s.includes(needle)) {
  console.log('needle missing')
  process.exit(1)
}
if (s.includes('localNombre:(function(){try{var c=JSON.parse(localStorage.getItem("current_location")')) {
  console.log('already patched')
} else {
  s = s.replace(needle, insert)
  fs.writeFileSync(p, s)
  console.log('patched localNombre')
}
