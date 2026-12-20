import fs from 'fs'

const p =
  'C:/Users/Marihuana/.cursor/projects/c-Users-Marihuana-Downloads-Apli/agent-transcripts/6fcfa0eb-3e7a-4644-b70d-90075063dfb9/6fcfa0eb-3e7a-4644-b70d-90075063dfb9.jsonl'
const lines = fs.readFileSync(p, 'utf8').split('\n')

const wanted = [
  'MobileStoreAccountSheet',
  'useViewportLayout',
  'isScrollingDown',
  'layout-main-mobile',
  'Cambiar cuenta',
]

for (let i = 0; i < lines.length; i++) {
  const line = lines[i]
  if (!wanted.some((w) => line.includes(w))) continue
  try {
    const j = JSON.parse(line)
    for (const c of j.message?.content || []) {
      if (c.type !== 'tool_use') continue
      const path = c.input?.path || ''
      if (c.name === 'Write' && c.input?.contents && /MobileStoreAccountSheet|useViewportLayout/.test(path)) {
        const out = 'scratch_' + path.split(/[/\\]/).pop()
        fs.writeFileSync(out, c.input.contents)
        console.log('WRITE', i + 1, path, '->', out, c.input.contents.length)
      }
      if (c.name === 'Write' && c.input?.contents && path.includes('Sidebar.jsx') && c.input.contents.includes('Cambiar cuenta')) {
        fs.writeFileSync('scratch_Sidebar_full_write.jsx', c.input.contents)
        console.log('WRITE FULL SIDEBAR', i + 1, c.input.contents.length)
      }
    }
  } catch {}
}

// Also find last Write of MobileStoreAccountSheet and subsequent StrReplace
let sheet = null
let hook = null
for (let i = 0; i < lines.length; i++) {
  try {
    const j = JSON.parse(lines[i])
    for (const c of j.message?.content || []) {
      if (c.type !== 'tool_use') continue
      const path = c.input?.path || ''
      if (path.includes('MobileStoreAccountSheet')) {
        if (c.name === 'Write' && c.input.contents) {
          sheet = c.input.contents
          console.log('sheet write', i + 1)
        } else if (c.name === 'StrReplace' && sheet) {
          if (sheet.includes(c.input.old_string)) {
            sheet = sheet.split(c.input.old_string).join(c.input.new_string)
            console.log('sheet patch ok', i + 1)
          } else console.log('sheet miss', i + 1)
        }
      }
      if (path.includes('useViewportLayout')) {
        if (c.name === 'Write' && c.input.contents) {
          hook = c.input.contents
          console.log('hook write', i + 1)
        } else if (c.name === 'StrReplace' && hook) {
          if (hook.includes(c.input.old_string)) {
            hook = hook.split(c.input.old_string).join(c.input.new_string)
            console.log('hook patch ok', i + 1)
          } else console.log('hook miss', i + 1)
        }
      }
    }
  } catch {}
}
if (sheet) fs.writeFileSync('scratch_MobileStoreAccountSheet_final.jsx', sheet)
if (hook) fs.writeFileSync('scratch_useViewportLayout_final.js', hook)
console.log({ sheet: sheet?.length, hook: hook?.length })
