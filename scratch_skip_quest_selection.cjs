const fs = require('fs')
const file = 'dist/assets/index-apli-main.js'
let s = fs.readFileSync(file, 'utf8')
const from = 'if(ZY(t))return u("/"),null;try{if(!sessionStorage.getItem("apli_pending_onboarding")&&!t)return u("/register"),null}'
const to = 'if(t)return u("/"),null;try{if(!sessionStorage.getItem("apli_pending_onboarding")&&!t)return u("/register"),null}'
const n = s.split(from).length - 1
if (n !== 1) {
  console.error('ABORT matches', n)
  process.exit(1)
}
s = s.replace(from, to)
fs.writeFileSync(file, s)
console.log('patched BusinessSelection: logged-in company skips quest')
