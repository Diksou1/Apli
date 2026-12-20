const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')

for (const icon of ['Wallet', 'CreditCard', 'DollarSign', 'Landmark', 'BadgeDollarSign']) {
  const re = new RegExp(`([A-Za-z_$][\\w$]*)=ht\\("${icon}"`)
  const m = s.match(re)
  console.log(icon, m && m[0])
}

// Also check mobile bottom nav file
const files = ['public/assets/notif-mobile.js', 'scratch_MobileBottomNav_final.jsx', 'public/assets/index-apli-main.js']
// Search MobileBottom for crm
const idx = s.indexOf('MobileBottom')
console.log('MobileBottom', idx)
const crmMobile = s.indexOf('label:"ApliChats"')
// how many times
let i = 0, c = 0
while ((i = s.indexOf('label:"ApliChats"', i)) !== -1) {
  console.log('ApliChats label', c, i)
  i += 1
  c++
}
