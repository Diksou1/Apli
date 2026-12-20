import fs from 'fs'
import { execSync } from 'child_process'

const oldBg = 'bg-primary-600 text-white rounded-tr-none shadow-lg shadow-primary-500/10'
const newBg = 'apli-pix-user-bubble bg-primary-600 text-white rounded-tr-none'

for (const path of [
  'public/assets/index-apli-main-classic.js',
  'dist/assets/index-apli-main-classic.js'
]) {
  if (!fs.existsSync(path)) continue
  let c = fs.readFileSync(path, 'utf8')
  if (!c.includes(oldBg)) {
    // maybe already patched partially
    if (c.includes('apli-pix-user-bubble')) console.log('already has class', path)
    else console.log('miss bubble', path)
    continue
  }
  // Only replace in large chat context: near Pregunta lo que quieras
  const idx = c.indexOf('Pregunta lo que quieras')
  if (idx < 0) {
    console.log('no large chat', path)
    continue
  }
  // search backwards and forwards limited for the user bubble class in that component
  const start = Math.max(0, idx - 12000)
  const end = Math.min(c.length, idx + 2000)
  const chunk = c.slice(start, end)
  if (!chunk.includes(oldBg)) {
    console.log('bubble class not near large chat', path)
    continue
  }
  const patched = chunk.replace(oldBg, newBg)
  c = c.slice(0, start) + patched + c.slice(end)
  fs.writeFileSync(path, c)
  console.log('patched bubble', path)
}

const pix = fs.readFileSync('public/assets/pix-live-call.js', 'utf8')
new Function(pix)
fs.copyFileSync('public/assets/pix-live-call.js', 'dist/assets/pix-live-call.js')
console.log('pix ok', pix.includes('V33'), pix.includes('34,197,94'))

for (const html of ['public/index.html', 'dist/index.html']) {
  let t = fs.readFileSync(html, 'utf8')
  t = t.replace(/pix-live-call\.js\?v=\d+/g, 'pix-live-call.js?v=33')
  t = t.replace(/index-apli-main-classic\.js\?v=[^'"]+/g, 'index-apli-main-classic.js?v=erp8')
  fs.writeFileSync(html, t)
}

execSync('firebase deploy --only hosting:crm --project cubic-9dfb1', { stdio: 'inherit' })
