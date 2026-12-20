import fs from 'fs'
const c = fs.readFileSync('public/assets/index-apli-main-classic.js', 'utf8')
const i = c.indexOf('eBe=()=>{const{user:t}=Qt()')
const chunk = c.slice(i, i + 12000)
// find avatar in this component
const j = chunk.indexOf('h.role==="user"?a.jsx(nh,{size:18})')
console.log('avatar in eBe', j)
console.log(chunk.slice(j - 300, j + 200))
// also check photo_url usages elsewhere for pattern
const k = c.indexOf('photo_url')
console.log('first photo_url', k)
console.log(c.slice(k - 80, k + 120))
