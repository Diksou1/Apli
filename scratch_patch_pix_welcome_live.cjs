const fs = require('fs')
const { spawnSync } = require('child_process')

const OLD = '¡Hola! Me llamo PIX. Yo soy el Cerebro, el corazón y el pulmon de este sistema, sere tu compañero en esta aventura. Yo te ayudare en todas tus funciones. Dime, cual es tu consulta??'
const NEW = 'content:(window.__apliPixBuildWelcome&&window.__apliPixBuildWelcome()||"Soy PIX, el cerebro de tu ERP. Pregúntame stock, precios, ventas, horarios o un resumen. ¿En qué te ayudo?")'

const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
]

for (const p of paths) {
  let s = fs.readFileSync(p, 'utf8')
  const wrapped = 'content:"' + OLD + '"'
  const next = 'content:' + NEW
  if (!s.includes(wrapped)) {
    console.log('MISS wrapped', p.split('/').pop(), 'has old', s.includes(OLD))
    continue
  }
  s = s.replace(wrapped, next)
  fs.writeFileSync(p, s)
  const r = spawnSync(process.execPath, ['--check', p], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  const msg = (r.stderr || '').split('\n').find(l => l.includes('SyntaxError')) || 'OK'
  console.log('patched', p.split('/').pop(), r.status, msg, 'old left', s.includes(OLD))
}

fs.copyFileSync(
  'C:/Users/Marihuana/Downloads/Apli/public/assets/pix-welcome.js',
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-welcome.js'
)
console.log('copied pix-welcome.js')
