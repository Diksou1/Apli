const fs = require('fs')
const files = ['public/assets/index-apli-main.js', 'dist/assets/index-apli-main.js']
const bad =
  'finally{SF(!1)}},return a.jsxs("div",{className:"max-w-xl mx-auto space-y-8 text-gray-800"'
const good =
  'finally{SF(!1)};return a.jsxs("div",{className:"max-w-xl mx-auto space-y-8 text-gray-800"'

for (const f of files) {
  let s = fs.readFileSync(f, 'utf8')
  if (!s.includes(bad)) {
    const i = s.indexOf('finally{SF(!1)}')
    console.log('MISSING', f, JSON.stringify(s.substring(i, i + 100)))
    process.exit(1)
  }
  s = s.replace(bad, good)
  fs.writeFileSync(f, s)
  console.log('OK', f)
}

for (const f of ['public/index.html', 'dist/index.html']) {
  let h = fs.readFileSync(f, 'utf8')
  h = h.replace(/index-apli-main\.js\?v=\d+/, 'index-apli-main.js?v=69')
  fs.writeFileSync(f, h)
}

const { spawnSync } = require('child_process')
const r = spawnSync(process.execPath, ['--check', 'public/assets/index-apli-main.js'], {
  encoding: 'utf8',
  maxBuffer: 20 * 1024 * 1024,
})
console.log('syntax exit', r.status)
if (r.status !== 0) {
  const lines = (r.stderr || '').trim().split(/\r?\n/)
  console.log(lines.filter((l) => /SyntaxError|Unexpected/.test(l)).join('\n'))
}
console.log('v=69')
