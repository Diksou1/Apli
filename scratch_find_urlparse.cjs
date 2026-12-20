const fs = require('fs')
const s = fs.readFileSync('dist/assets/index-DUTGS3zH.js', 'utf8')
for (const name of ['cj=', 'dj=']) {
  const i = s.indexOf(name)
  console.log('\n', name, i)
  console.log(s.slice(i, i + 350))
}
console.log('\n--- sidebar upload ---')
const i = s.indexOf('_sidebar.png')
console.log(s.slice(i - 500, i + 400))
console.log('\n--- avatar upload ---')
const j = s.indexOf('_avatar.png')
console.log(s.slice(j - 400, j + 250))
