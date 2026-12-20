import fs from 'fs'
const s = fs.readFileSync('dist/assets/index-DUTGS3zH.js', 'utf8')
const start = 1840000
const end = 1882000
const slice = s.slice(start, end)
const re = /,[a-zA-Z]{1,3}]=j\.useState\(0\)/g
let m
while ((m = re.exec(slice))) {
  console.log(start + m.index, m[0], slice.slice(m.index - 30, m.index + 20))
}
