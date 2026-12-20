const fs = require('fs')
const file = 'dist/assets/index-apli-main.js'
let s = fs.readFileSync(file, 'utf8')
const from =
  '}const s=ZY(o);return!s&&n.pathname!=="/setup-business"?a.jsx(kb,{to:"/setup-business",replace:!0}):s&&n.pathname==="/setup-business"?a.jsx(kb,{to:"/",replace:!0}):t}'
const to = '}return t}'
const n = s.split(from).length - 1
if (n !== 1) {
  console.error('ABORT expected 1 match, got', n)
  process.exit(1)
}
s = s.replace(from, to)
fs.writeFileSync(file, s)
console.log('patched ProtectedRoute: no quest after login')
