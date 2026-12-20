import fs from 'fs'
const p = fs.readFileSync('public/assets/pix-live-call.js', 'utf8')
new Function(p)
console.log('ok', p.includes('V27'), p.includes('isWhisperHallucination'), p.includes('silencio — no STT'))
