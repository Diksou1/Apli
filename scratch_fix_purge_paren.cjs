const fs = require('fs')
const { spawnSync } = require('child_process')
const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
]
const marker = 'wipeFirebase:!0},{token:localStorage.getItem("token")||""}'
const want = [')', ')', '}', ')', '.then'].join('')

for (const p of paths) {
  let s = fs.readFileSync(p, 'utf8')
  const i = s.indexOf(marker)
  const rest = s.slice(i + marker.length)
  const cur = rest.match(/^[\)}]{1,10}\.then/)
  console.log('before', JSON.stringify(cur && cur[0]), 'want', JSON.stringify(want))
  s = s.slice(0, i + marker.length) + want + rest.slice(cur[0].length)
  fs.writeFileSync(p, s)
}

for (const file of ['dist/assets/index-apli-main.js', 'public/assets/index-apli-main.js']) {
  const r = spawnSync(process.execPath, ['--check', file], {
    cwd: 'C:/Users/Marihuana/Downloads/Apli',
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const msg = (r.stderr || '').split('\n').find(l => l.includes('SyntaxError')) || 'OK'
  console.log(file, r.status, msg)
}
