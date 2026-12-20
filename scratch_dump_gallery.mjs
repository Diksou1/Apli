import fs from 'fs'

const s = fs.readFileSync('dist/assets/index-DUTGS3zH.js', 'utf8')
const start = 2789000
console.log(s.slice(start, start + 2500))
