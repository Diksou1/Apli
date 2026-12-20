import fs from 'fs'
import path from 'path'
import { execSync } from 'child_process'

const root = 'C:/Users/Marihuana/Downloads/Apli'
const distAssets = path.join(root, 'dist/assets')
const publicAssets = path.join(root, 'public/assets')

// Main bundle from fresh build → production name
const built = fs.readdirSync(distAssets).find((f) => /^index-[A-Za-z0-9]+\.js$/.test(f) && f !== 'index-apli-main.js')
if (!built) throw new Error('No hashed index bundle in dist/assets')
fs.copyFileSync(path.join(distAssets, built), path.join(distAssets, 'index-apli-main.js'))
console.log('bundle', built, '→ index-apli-main.js')

// Auxiliary live scripts from public/
for (const f of fs.readdirSync(publicAssets)) {
  if (f === 'index-apli-main.js') continue
  fs.copyFileSync(path.join(publicAssets, f), path.join(distAssets, f))
}
console.log('synced public/assets helpers')

// index.html: public shell + quest bundle v45
let html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8')
html = html.replace(/index-apli-main\.js\?v=\d+/, 'index-apli-main.js?v=45')
if (!html.includes('index-apli-main.js?v=45')) {
  html = html.replace(/index-apli-main\.js/, 'index-apli-main.js?v=45')
}
fs.writeFileSync(path.join(root, 'dist/index.html'), html)
const pubHtml = html
fs.writeFileSync(path.join(root, 'public/index.html'), pubHtml)
console.log('index.html → v=45')

execSync(`node --check "${path.join(distAssets, 'index-apli-main.js')}"`, { stdio: 'pipe' })
console.log('syntax OK')
