import fs from 'fs'

const p =
  'C:/Users/Marihuana/.cursor/projects/c-Users-Marihuana-Downloads-Apli/agent-transcripts/6fcfa0eb-3e7a-4644-b70d-90075063dfb9/6fcfa0eb-3e7a-4644-b70d-90075063dfb9.jsonl'
const lines = fs.readFileSync(p, 'utf8').split('\n')

function toolUses(lineNo) {
  const j = JSON.parse(lines[lineNo - 1])
  return (j.message?.content || []).filter((c) => c.type === 'tool_use')
}

// Replay MobileBottomNav
let content = null
const patchLines = [4009, 4039, 4045, 4145, 4150, 4151, 4161, 4163]
for (const n of patchLines) {
  for (const c of toolUses(n)) {
    const path = c.input?.path || ''
    if (!path.includes('MobileBottomNav')) continue
    if (c.name === 'Write' && c.input.contents) {
      content = c.input.contents
      console.log(n, 'WRITE')
    }
    if (c.name === 'StrReplace' && content != null) {
      if (!content.includes(c.input.old_string)) {
        console.log(n, 'MISS', c.input.new_string.slice(0, 60))
      } else {
        content = content.split(c.input.old_string).join(c.input.new_string)
        console.log(n, 'OK')
      }
    }
  }
}
fs.writeFileSync('scratch_MobileBottomNav_final.jsx', content)
console.log('bottomnav final', content.length)

// Layout patches
const layout = []
for (let i = 3960; i < 4200; i++) {
  try {
    for (const c of toolUses(i + 1)) {
      if (c.name !== 'StrReplace') continue
      if (!(c.input?.path || '').includes('Layout.jsx')) continue
      layout.push({ line: i + 1, old: c.input.old_string, neu: c.input.new_string })
    }
  } catch {}
}
fs.writeFileSync('scratch_layout_patches.json', JSON.stringify(layout, null, 2))
console.log('layout patches', layout.length)

// Sidebar patches around Roblox mobile
const sidebar = []
for (let i = 3960; i < 4050; i++) {
  try {
    for (const c of toolUses(i + 1)) {
      if (c.name !== 'StrReplace') continue
      if (!(c.input?.path || '').includes('Sidebar.jsx')) continue
      sidebar.push({ line: i + 1, old: c.input.old_string, neu: c.input.new_string })
    }
  } catch {}
}
fs.writeFileSync('scratch_sidebar_patches.json', JSON.stringify(sidebar))
console.log('sidebar patches', sidebar.length)
