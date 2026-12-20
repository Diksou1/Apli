const fs = require('fs')
const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js',
]
for (const p of paths) {
  const s = fs.readFileSync(p, 'utf8')
  try {
    new Function(s)
    console.log('parse OK', p.split('/').pop())
  } catch (e) {
    console.log('PARSE FAIL', p.split('/').pop(), e.message)
  }
  console.log('  pregunta', s.includes('Pregunta lo que quieras'))
  console.log('  foot', (s.match(/className:"[^"]*apli-pix-composer-foot[^"]*/)||[])[0])
  console.log('  root', (s.match(/className:"[^"]*apli-pix-pro-root[^"]*/)||[])[0])
}
