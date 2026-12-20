const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')
const i = s.indexOf('path:"/crm/bolsa-cobros",element')
console.log('route', i, s.substring(i - 80, i + 120))
const j = s.indexOf('BolsaCobrosPage')
console.log('all BolsaCobrosPage', [...s.matchAll(/BolsaCobrosPage/g)].map(m => m.index))

// Fix if route missing - search routes area
const r = s.indexOf('path:"/crm/arp",element')
console.log('arp route', s.substring(r, r + 200))
