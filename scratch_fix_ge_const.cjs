const fs = require('fs')
const files = ['public/assets/index-apli-main.js', 'dist/assets/index-apli-main.js']

// Attach Ge to the same const-declaration chain as Ae/se (comma, not new statement)
const bad = 'finally{B("")}}};Ge=async()=>'
const good = 'finally{B("")}}},Ge=async()=>'

for (const f of files) {
  let s = fs.readFileSync(f, 'utf8')
  if (!s.includes(bad)) {
    const i = s.indexOf('Ge=async()=>')
    console.log('MISSING', f, JSON.stringify(s.substring(i - 40, i + 40)))
    process.exit(1)
  }
  s = s.replace(bad, good)
  fs.writeFileSync(f, s)
  console.log('OK', f)
}

for (const f of ['public/index.html', 'dist/index.html']) {
  let h = fs.readFileSync(f, 'utf8')
  h = h.replace(/index-apli-main\.js\?v=\d+/, 'index-apli-main.js?v=71')
  fs.writeFileSync(f, h)
}

const { spawnSync } = require('child_process')
const r = spawnSync(process.execPath, ['--check', 'public/assets/index-apli-main.js'], {
  encoding: 'utf8',
  maxBuffer: 20 * 1024 * 1024,
})
console.log('syntax', r.status)
console.log('v=71')
