const fs = require('fs')
const files = ['public/assets/index-apli-main.js', 'dist/assets/index-apli-main.js']
const bad = 'finally{SF(!1)};return a.jsxs("div",{className:"max-w-xl mx-auto space-y-8 text-gray-800"'
const good = 'finally{SF(!1)}};return a.jsxs("div",{className:"max-w-xl mx-auto space-y-8 text-gray-800"'

for (const f of files) {
  let s = fs.readFileSync(f, 'utf8')
  if (!s.includes(bad)) {
    const i = s.indexOf('finally{SF(!1)}')
    console.log('MISSING', f, JSON.stringify(s.substring(i, i + 90)))
    process.exit(1)
  }
  s = s.replace(bad, good)
  fs.writeFileSync(f, s)
  console.log('fixed Ge close', f)
}

for (const f of ['public/index.html', 'dist/index.html']) {
  let h = fs.readFileSync(f, 'utf8')
  h = h.replace(/index-apli-main\.js\?v=\d+/, 'index-apli-main.js?v=70')
  fs.writeFileSync(f, h)
}

// verify SXe balance
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')
const body = s.substring(s.indexOf('function SXe(){'), s.indexOf('function BolsaCobrosPage'))
let depthB = 0,
  i = 0
while (i < body.length) {
  const c = body[i]
  if (c === '"' || c === "'" || c === '`') {
    const q = c
    i++
    while (i < body.length) {
      if (body[i] === '\\') {
        i += 2
        continue
      }
      if (body[i] === q) {
        i++
        break
      }
      i++
    }
    continue
  }
  if (c === '{') depthB++
  else if (c === '}') depthB--
  i++
}
console.log('SXe depthB', depthB)

const { spawnSync } = require('child_process')
const r = spawnSync(process.execPath, ['--check', 'public/assets/index-apli-main.js'], {
  encoding: 'utf8',
  maxBuffer: 20 * 1024 * 1024,
})
console.log('syntax', r.status)
if (r.status) console.log((r.stderr || '').split(/\r?\n/).filter((l) => /SyntaxError/.test(l))[0])
console.log('v=70')
