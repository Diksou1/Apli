import fs from 'fs'

const sidebarPath = 'src/components/Sidebar.jsx'
let content = fs.readFileSync(sidebarPath, 'utf8')
const patches = JSON.parse(fs.readFileSync('scratch_sidebar_patches.json', 'utf8'))

let ok = 0
let miss = 0
for (const p of patches) {
  if (!content.includes(p.old)) {
    miss++
    console.log('MISS line', p.line, 'oldHead:', JSON.stringify(p.old.slice(0, 100)))
    continue
  }
  // replace only first occurrence to mimic StrReplace default
  content = content.replace(p.old, p.neu)
  ok++
  console.log('OK', p.line)
}
fs.writeFileSync('scratch_Sidebar_after_patches.jsx', content)
console.log({ ok, miss, len: content.length, hasCambiar: content.includes('Cambiar cuenta'), hasPicker: content.includes('openMobileAccountPicker') || content.includes('mobileAccountPicker') })
