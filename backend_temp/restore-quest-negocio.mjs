import fs from 'fs'

const p =
  'C:/Users/Marihuana/.cursor/projects/c-Users-Marihuana-Downloads-Apli/agent-transcripts/32fef8ca-aa4b-4b82-ad6c-daee945f2091/32fef8ca-aa4b-4b82-ad6c-daee945f2091.jsonl'
const lines = fs.readFileSync(p, 'utf8').split(/\n/)
let best = null
for (const line of lines) {
  if (!line.includes('quest-negocio.js')) continue
  try {
    const o = JSON.parse(line)
    const c = o?.message?.content
    if (!Array.isArray(c)) continue
    for (const part of c) {
      if (
        part?.type === 'tool_use' &&
        part?.name === 'Write' &&
        String(part?.input?.path || '').includes('quest-negocio.js') &&
        part?.input?.contents
      ) {
        const contents = part.input.contents
        if (!best || contents.length > best.length) best = contents
      }
    }
  } catch {
    /* ignore bad lines */
  }
}
if (!best) {
  console.error('NONE')
  process.exit(1)
}
const out = 'C:/Users/Marihuana/Downloads/Apli/public/assets/quest-negocio.js'
fs.writeFileSync(out, best)
console.log(
  'WROTE',
  best.length,
  'principalmente=',
  best.includes('principalmente'),
  'hours=',
  best.includes("type: 'hours'")
)
