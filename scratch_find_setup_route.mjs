import fs from 'fs'

const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js', 'utf8')
const markers = ['/setup-business', 'setup-business']
for (const m of markers) {
  let i = 0
  let c = 0
  while ((i = s.indexOf(m, i)) >= 0 && c < 4) {
    console.log('---', m, i)
    console.log(s.slice(Math.max(0, i - 120), i + 180))
    console.log('')
    i += m.length
    c++
  }
}
