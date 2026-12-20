const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')
const k = s.indexOf('function kXe(){')
const after = s.indexOf('function BolsaCobrosPage')
const eXe = s.indexOf('const EXe=', k)
console.log('BolsaCobrosPage', after, 'relative to kXe', after - k)
console.log('kXe region end -> EXe:', s.substring(eXe - 120, eXe + 40))
console.log('\nwrapper+kXe start:', s.substring(s.indexOf('function BolsaCobrosPage'), s.indexOf('function BolsaCobrosPage') + 200))

// bracket balance rough check on kXe
const start = s.indexOf('function kXe(){')
const end = s.indexOf('const EXe=', start)
const body = s.substring(start, end)
console.log('kXe length', body.length)
console.log('SXe in kXe', body.includes('SXe'))
console.log('ends with', JSON.stringify(body.slice(-80)))

// menu + route
console.log('submenu snippet', s.substring(s.indexOf('label:"ARP"')-20, s.indexOf('label:"ARP"')+120))
console.log('route snippet', s.substring(s.indexOf('path:"/crm/bolsa-cobros"')-30, s.indexOf('path:"/crm/bolsa-cobros"')+100))
