const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')

const needles = [
  'Bolsa de Cobros',
  '/crm/arp',
  '/crm/aplichats',
  'path:"/crm/arp"',
  'label:"ARP"',
  'ApliChats',
  'Personaliza tus datos de pago',
]

for (const n of needles) {
  let i = 0, c = 0
  while ((i = s.indexOf(n, i)) !== -1 && c < 3) {
    console.log('\n==', n, '@', i)
    console.log(s.substring(i - 80, i + Math.min(n.length + 120, 200)).replace(/\n/g, ' '))
    i += n.length
    c++
  }
  if (c === 0) console.log('MISSING', n)
}
