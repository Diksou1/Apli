import fs from 'fs'
const p = 'dist/assets/index-DUTGS3zH.js'
let s = fs.readFileSync(p, 'utf8')
const needle = 'let x=20;const p=hexToRgb((n==null?void 0:n.colorPrimario)||"#2563eb"),v=hexToRgb((n==null?void 0:n.colorSecundario)||"#6b7280");'
const insert = 'let x=20;const hexToRgb=(hex)=>{const result=/^#?([a-f\\d]{2})([a-f\\d]{2})([a-f\\d]{2})$/i.exec(hex);return result?[parseInt(result[1],16),parseInt(result[2],16),parseInt(result[3],16)]:[0,0,0]};const p=hexToRgb((n==null?void 0:n.colorPrimario)||"#2563eb"),v=hexToRgb((n==null?void 0:n.colorSecundario)||"#6b7280");'
if (!s.includes(needle)) {
  console.log('needle missing')
  process.exit(1)
}
if (s.includes('let x=20;const hexToRgb=(hex)=>{')) {
  console.log('already patched')
} else {
  s = s.replace(needle, insert)
  fs.writeFileSync(p, s)
  console.log('patched hexToRgb in generarPDF')
}
