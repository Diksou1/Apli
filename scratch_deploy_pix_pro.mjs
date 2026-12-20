import fs from 'fs'
import { execSync } from 'child_process'

const paths = [
  'public/assets/index-apli-main-classic.js',
  'dist/assets/index-apli-main-classic.js'
]
const needle = 'className:"flex flex-col h-[calc(100vh-100px)] max-w-5xl mx-auto relative transition-all duration-300"'
const repl = 'className:"flex flex-col h-[calc(100vh-88px)] max-w-3xl mx-auto relative apli-pix-pro-root"'
const n2 = 'className:"flex items-center gap-2 p-3 bg-white border-2 border-primary-100 rounded-[28px] shadow-2xl transition-all group-focus-within:border-primary-500 group-focus-within:ring-4 group-focus-within:ring-primary-500/10"'
const r2 = 'className:"flex items-center gap-2 p-2.5 pl-3 bg-white border border-slate-200 rounded-2xl shadow-sm transition-all group-focus-within:border-slate-400 group-focus-within:ring-2 group-focus-within:ring-slate-900/5"'

for (const path of paths) {
  if (!fs.existsSync(path)) continue
  let c = fs.readFileSync(path, 'utf8')
  if (c.includes(needle)) {
    c = c.replace(needle, repl)
    console.log('patched root', path)
  } else console.log('root miss', path)
  if (c.includes(n2)) {
    c = c.replace(n2, r2)
    console.log('patched input', path)
  } else console.log('input miss', path)
  fs.writeFileSync(path, c)
}

const pix = fs.readFileSync('public/assets/pix-live-call.js', 'utf8')
new Function(pix)
console.log('pix syntax ok', pix.includes('V31'))
fs.copyFileSync('public/assets/pix-live-call.js', 'dist/assets/pix-live-call.js')

for (const html of ['public/index.html', 'dist/index.html']) {
  let t = fs.readFileSync(html, 'utf8')
  t = t.replace(/pix-live-call\.js\?v=\d+/g, 'pix-live-call.js?v=31')
  t = t.replace(/index-apli-main-classic\.js\?v=[^'"]+/g, 'index-apli-main-classic.js?v=erp7')
  fs.writeFileSync(html, t)
  console.log('html bumped', html)
}

execSync('firebase deploy --only hosting:crm --project cubic-9dfb1', { stdio: 'inherit' })
