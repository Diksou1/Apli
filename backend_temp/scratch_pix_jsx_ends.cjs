const fs = require('fs')
const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js',
]

for (const p of paths) {
  let s = fs.readFileSync(p, 'utf8')
  const marker = 'apli-pix-pro-root'
  const i = s.indexOf(marker)
  if (i < 0) {
    console.log('no root', p)
    continue
  }
  // Find the return jsxs opening for this component - search backwards for className with apli-pix-pro-root
  const start = s.lastIndexOf('return a.jsxs("div",{className:', i)
  console.log('---', p.split('/').pop())
  console.log('start', start)
  console.log(s.slice(i - 90, i + 200))
  // Find foot and what comes after foot closing - show the end of the return
  const foot = s.indexOf('apli-pix-composer-foot', i)
  console.log('foot', foot)
  // from foot, find the disclaimer and closing of component
  console.log(s.slice(foot, foot + 900))
}
