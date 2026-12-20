const fs = require('fs')
const p = 'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js'
const s = fs.readFileSync(p, 'utf8')
const i = s.indexOf('saas/company/purge-full')
console.log(JSON.stringify(s.slice(i, i + 520)))
const j = s.indexOf('await pbe(Ie)')
console.log('await pbe idx', j)
if (j >= 0) console.log(JSON.stringify(s.slice(j, j + 220)))
