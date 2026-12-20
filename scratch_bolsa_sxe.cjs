const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')

// SXe definition
let i = 0, c = 0
while ((i = s.indexOf('SXe', i)) !== -1 && c < 15) {
  console.log(c, i, JSON.stringify(s.substring(Math.max(0,i-8), i + 70)))
  i += 3
  c++
}

// CRM submenu full
const sub = s.indexOf('label:"ApliChats"},{path:"/crm/arp"')
console.log('\nsubmenu', s.substring(sub - 80, sub + 500))

// Icons used nearby - search Wallet CreditCard Banknote
for (const n of ['Wallet', 'CreditCard', 'Banknote', 'HandCoins', 'CircleDollarSign', 'iX=', 'Bm=']) {
  const idx = s.indexOf(n)
  console.log(n, idx, idx >= 0 ? s.substring(idx, idx + 40) : '')
}

// Mobile nav CRM?
for (const n of ['/crm/arp', 'ApliChats', 'bolsa']) {
  let j = 0, n2 = 0
  while ((j = s.indexOf(n, j)) !== -1 && n2 < 8) {
    if (j !== sub && Math.abs(j - sub) > 100) {
      const ctx = s.substring(j - 60, j + 80)
      if (/path:|to:|href|label|navigate/.test(ctx)) console.log('nav', n, j, ctx.replace(/\n/g,' '))
    }
    j += n.length
    n2++
  }
}
