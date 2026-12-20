const fs = require('fs')
const { spawnSync } = require('child_process')
const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
]
const OLD = 'a.jsxs("div",{className:"flex items-center gap-3",children:[a.jsx(Sc,{className:"w-5 h-5 text-indigo-300"}),a.jsx("span",{className:"font-medium text-indigo-50",children:"14 días de prueba gratis"})]}),'
for (const p of paths) {
  let s = fs.readFileSync(p, 'utf8')
  if (!s.includes(OLD)) {
    console.log('MISS', p, 'has text', s.includes('14 días de prueba gratis'))
    continue
  }
  s = s.replace(OLD, '')
  fs.writeFileSync(p, s)
  const r = spawnSync(process.execPath, ['--check', p], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  const msg = (r.stderr || '').split('\n').find(l => l.includes('SyntaxError')) || 'OK'
  console.log('patched', p.split('/').pop(), r.status, msg, 'left', s.split('14 días de prueba gratis').length - 1)
}
