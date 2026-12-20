const fs = require('fs')
const c = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js', 'utf8')
const i = c.indexOf('PIX - Cerebro')
const slice = c.slice(i, i + 12000)
for (const s of ['phone', 'Phone', 'Voz', 'live-call', 'lucide-phone', 'Microphone', 'Mic']) {
  let idx = 0, n = 0
  while ((idx = slice.indexOf(s, idx)) !== -1 && n < 4) {
    console.log(s, idx, JSON.stringify(slice.slice(Math.max(0,idx-40), idx+80)))
    idx += s.length
    n++
  }
}
