const fs = require('fs')

const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js',
]

const from =
  'flex flex-col h-[calc(100vh-140px)] max-h-[calc(100vh-140px)] max-w-5xl mx-auto relative transition-all duration-300 apli-pix-pro-root'
const to =
  'flex flex-col min-h-0 max-w-5xl mx-auto relative transition-all duration-300 apli-pix-pro-root'

for (const p of paths) {
  let s = fs.readFileSync(p, 'utf8')
  try {
    new Function(s)
    console.log('parse OK', p.split('/').pop())
  } catch (e) {
    console.log('PARSE FAIL', e.message)
  }
  if (s.includes(from)) {
    s = s.split(from).join(to)
    fs.writeFileSync(p, s)
    console.log('patched calc140 -> min-h-0')
  } else {
    const m = s.match(/className:"[^"]*apli-pix-pro-root/)
    console.log('current root:', m && m[0])
    // try 100px variant
    const from2 =
      'flex flex-col h-[calc(100vh-100px)] max-w-5xl mx-auto relative transition-all duration-300 apli-pix-pro-root'
    if (s.includes(from2)) {
      s = s.split(from2).join(to)
      fs.writeFileSync(p, s)
      console.log('patched calc100 -> min-h-0')
    }
  }
  console.log('pregunta', s.includes('Pregunta lo que quieras'))
  console.log('foot', (s.match(/className:"[^"]*apli-pix-composer-foot[^"]*/)||[])[0])
}

new Function(fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/public/assets/pix-composer-fix.js', 'utf8'))
console.log('fix syntax ok')
