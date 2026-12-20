const fs = require('fs')
const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js',
]
const a =
  'apli-pix-composer-foot",children:a.jsxs("div",{className:"max-w-3xl mx-auto relative group"'
const b =
  'apli-pix-composer-foot",children:a.jsxs("div",{className:"w-full max-w-full relative group"'
for (const p of paths) {
  let s = fs.readFileSync(p, 'utf8')
  if (s.includes(a)) {
    fs.writeFileSync(p, s.split(a).join(b))
    console.log('patched', p)
  } else {
    const m = s.match(/apli-pix-composer-foot.{0,120}/)
    console.log('no match', p, m && m[0])
  }
}
