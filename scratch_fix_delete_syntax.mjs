import fs from 'fs'
import { execSync } from 'child_process'

const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
]

const BROKEN =
  'extraIds:Array.from(new Set([...__extraIds,...__allIds].filter(x=>x!==t))})'

const FIXED =
  'extraIds:Array.from(new Set([...__extraIds,...Array.from(__allIds)].filter(x=>x!==t)))})'

for (const p of paths) {
  if (!fs.existsSync(p)) {
    console.log('skip', p)
    continue
  }
  let s = fs.readFileSync(p, 'utf8')
  if (!s.includes(BROKEN)) {
    console.log('MISSING broken pattern in', p)
    if (s.includes(FIXED)) console.log('  already fixed')
    continue
  }
  s = s.replace(BROKEN, FIXED)
  fs.writeFileSync(p, s)
  execSync(`node --check "${p}"`, { stdio: 'pipe' })
  console.log('syntax OK', p.split('/').pop())
}

for (const htmlPath of [
  'C:/Users/Marihuana/Downloads/Apli/dist/index.html',
  'C:/Users/Marihuana/Downloads/Apli/public/index.html',
]) {
  if (!fs.existsSync(htmlPath)) continue
  let h = fs.readFileSync(htmlPath, 'utf8')
  h = h.replace(/index-apli-main\.js\?v=\d+/, 'index-apli-main.js?v=44')
  fs.writeFileSync(htmlPath, h)
  console.log('cache v44', htmlPath.split('/').pop())
}
