const fs = require('fs')
const { spawnSync } = require('child_process')
const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
]
for (const p of paths) {
  let s = fs.readFileSync(p, 'utf8')
  const bad = 'content:content:(window.__apliPixBuildWelcome'
  const good = 'content:(window.__apliPixBuildWelcome'
  if (!s.includes(bad)) {
    console.log('no double content', p.split('/').pop(), 'has good', s.includes(good))
    continue
  }
  s = s.replace(bad, good)
  fs.writeFileSync(p, s)
  const r = spawnSync(process.execPath, ['--check', p], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  const msg = (r.stderr || '').split('\n').find(l => l.includes('SyntaxError')) || 'OK'
  console.log('fixed', p.split('/').pop(), r.status, msg)
}
const s = fs.readFileSync(paths[0], 'utf8')
const i = s.indexOf('__apliPixBuildWelcome')
console.log(JSON.stringify(s.slice(i - 50, i + 220)))
