const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')

// show around the load fix
const i = s.indexOf('fc.montoParcial')
console.log('load area:', JSON.stringify(s.substring(i - 80, i + 200)))

// Try to find catch issues near SXe
const a = s.indexOf('function SXe(){')
const b = s.indexOf('function BolsaCobrosPage')
const body = s.substring(a, b)

try {
  new Function(body)
  console.log('SXe Function() OK')
} catch (e) {
  console.log('SXe error:', e.message)
}

// Check Ge handler area
const g = body.indexOf('Ge=async')
console.log('\nGe area:', body.substring(g, g + 500))

// Full file check with better error
const { spawnSync } = require('child_process')
const r = spawnSync(process.execPath, ['--check', 'public/assets/index-apli-main.js'], {
  encoding: 'utf8',
  maxBuffer: 10 * 1024 * 1024,
})
const err = (r.stderr || r.stdout || '').split('\n').filter((l) => /SyntaxError|Error|BAD/.test(l) || l.includes('Unexpected'))
console.log('\ncheck lines:', err.slice(0, 10))
// position from error if any
const m = (r.stderr || '').match(/:(\d+)\n/)
console.log('exit', r.status)
