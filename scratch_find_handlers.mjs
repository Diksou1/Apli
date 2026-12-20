import fs from 'fs'

const patches = JSON.parse(fs.readFileSync('scratch_sidebar_patches.json', 'utf8'))
for (const p of patches) {
  const hay = ['isOwner', 'showMobileAccountPicker', 'handleSelectAccount', 'handleQuickLogin', 'handleLogout']
  const hit = hay.filter((h) => p.neu.includes(h) && !p.old.includes(h))
  if (hit.length) {
    console.log('line', p.line, 'adds', hit.join(','))
    fs.writeFileSync(
      `scratch_sidebar_add_${p.line}_${hit.join('_')}.txt`,
      '=== OLD ===\n' + p.old + '\n\n=== NEW ===\n' + p.neu
    )
  }
}
