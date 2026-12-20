const fs = require('fs')
const OLD = '¡Hola! Me llamo PIX. Yo soy el Cerebro, el corazón y el pulmon de este sistema, sere tu compañero en esta aventura. Yo te ayudare en todas tus funciones. Dime, cual es tu consulta??'
const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
]
for (const p of paths) {
  const s = fs.readFileSync(p, 'utf8')
  console.log(p.split('/').pop(), 'exact', s.split(OLD).length - 1)
  const i = s.indexOf('Me llamo PIX')
  if (i >= 0) {
    const q1 = s.lastIndexOf('"', i)
    const q2 = s.indexOf('"', i)
    console.log('quoted', JSON.stringify(s.slice(q1, q2 + 1)))
  }
}
