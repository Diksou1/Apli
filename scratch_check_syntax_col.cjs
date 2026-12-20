const { spawnSync } = require('child_process')
const r = spawnSync('node', ['--check', 'dist/assets/index-apli-main.js'], {
  encoding: 'utf8',
  cwd: 'C:/Users/Marihuana/Downloads/Apli',
  maxBuffer: 20 * 1024 * 1024,
})
const err = (r.stderr || r.stdout || '').split('\n').filter(l => /SyntaxError|Error|index-apli/.test(l) && l.length < 500)
console.log('status', r.status)
console.log(err.join('\n') || (r.stderr || '').slice(0, 400))

const fs = require('fs')
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js', 'utf8')
console.log('purge-full count', s.split('purge-full').length - 1)
let idx = 0
let n = 0
while ((idx = s.indexOf('purge-full', idx)) >= 0) {
  n++
  console.log('#' + n, JSON.stringify(s.slice(idx, idx + 280)))
  idx += 10
}
