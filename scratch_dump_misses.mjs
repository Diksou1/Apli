import fs from 'fs'

const patches = JSON.parse(fs.readFileSync('scratch_sidebar_patches.json', 'utf8'))
const misses = [3965, 3968, 3977, 3978, 4000, 4010]
for (const p of patches) {
  if (!misses.includes(p.line)) continue
  const name = `scratch_sidebar_miss_${p.line}_${p.neu.length}.txt`
  fs.writeFileSync(
    name,
    '=== OLD ===\n' + p.old + '\n\n=== NEW ===\n' + p.neu
  )
  console.log(name, 'old', p.old.length, 'new', p.neu.length, 'new has Cambiar', p.neu.includes('Cambiar cuenta'))
}

const after = fs.readFileSync('scratch_Sidebar_after_patches.jsx', 'utf8')
const idx = after.indexOf('openMobileAccountPicker')
console.log('picker refs', (after.match(/openMobileAccountPicker|showMobileAccountPicker|mobileAccount/g) || []).slice(0, 20))
console.log('footer snippet around Versión:', after.includes('Versión 1.0.0'))
const v = after.indexOf('Versión 1.0.0')
console.log(after.slice(v - 800, v + 400))
