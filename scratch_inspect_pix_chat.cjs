const fs = require('fs')
const c = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js', 'utf8')
// find rJ= or function rJ / sendMessage chat
const patterns = ['rJ=', 'sendMessage:', 'chatWithAI', 'ai_chat', 'PIX_CHAT', 'usePix', 'cerebro']
for (const p of patterns) {
  let i = 0, n = 0
  while ((i = c.indexOf(p, i)) !== -1 && n < 3) {
    console.log('\n==', p, 'at', i)
    console.log(c.slice(i, i + 350))
    i += p.length
    n++
  }
}
