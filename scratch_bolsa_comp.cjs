const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')

const bolsaIdx = s.indexOf('children:"Bolsa de Cobros"')
console.log('bolsaIdx', bolsaIdx)

// walk backwards to find component start: Xxx=()=>{ or Xxx=t=>{
let start = bolsaIdx
for (let i = 0; i < 30; i++) {
  const slice = s.substring(Math.max(0, start - 8000), start)
  const m = [...slice.matchAll(/([A-Za-z_$][\w$]*)=(\(\)|[A-Za-z])=>\{/g)].pop()
  if (!m) break
  const abs = start - 8000 + m.index
  console.log('candidate', m[0], 'at', abs, 'dist', bolsaIdx - abs)
  start = abs
  if (bolsaIdx - abs < 15000) {
    // show from this candidate to bolsa
    console.log('PREVIEW START', s.substring(abs, abs + 400))
    break
  }
}

// Find return of bolsa component - look for function name containing bolsa return
const ret = s.lastIndexOf('return a.jsx("div"', bolsaIdx)
console.log('return near', ret, s.substring(ret, ret + 200))

// Search for references to bolsa component - find assignment ending just before bolsa UI
// Pattern: look for ,yXe= or similar before bolsa
const before = s.substring(bolsaIdx - 500, bolsaIdx)
console.log('\nBEFORE bolsa title:\n', before)

// How ApliChats uses bolsa
const apli = s.indexOf('children:"ApliChats"}')
console.log('\nApliChats h1 at', apli)
console.log(s.substring(apli - 200, apli + 800))

// find kXe=
const kXe = s.indexOf('kXe=')
console.log('\nkXe=', kXe, s.substring(kXe, kXe + 500))

// Search embedding of bolsa component in aplichats - "Bolsa" near kXe body
const kXeEnd = s.indexOf(',VXe=', kXe)
console.log('kXe to VXe length', kXeEnd - kXe)
const kBody = s.substring(kXe, kXeEnd)
console.log('Bolsa in kXe?', kBody.includes('Bolsa'))
console.log('yXe in kXe?', /[A-Za-z]Xe/.test(kBody))
const refs = [...kBody.matchAll(/a\.jsx\(([A-Za-z_$][\w$]*)/g)].map(m => m[1])
console.log('jsx refs in kXe', [...new Set(refs)].slice(0, 40))
