import fs from 'fs'

const s = fs.readFileSync('dist/assets/index-DUTGS3zH.js', 'utf8')
const n = 'children:"Ver"'
let i = 0
let c = 0
while ((i = s.indexOf(n, i)) !== -1 && c < 8) {
  console.log('--- at', i)
  console.log(s.slice(i - 350, i + 80))
  console.log('\n')
  i += n.length
  c++
}
console.log('count', c)
