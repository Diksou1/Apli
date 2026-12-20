const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')

// Current CRM submenu
const sub = s.indexOf('submenu:[{path:"/crm/aplichats"')
console.log(s.substring(sub, sub + 700))

// Routes for the modules
const r = s.indexOf('path:"/crm/leads",element')
console.log('\nroutes', s.substring(r - 50, r + 450))

// Current kXe
const k = s.indexOf('function kXe(){')
const end = s.indexOf('const EXe=', k)
console.log('\nkXe full:\n', s.substring(k, end))
