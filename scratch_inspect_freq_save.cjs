const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')

// pS path for cobros settings
const i = s.indexOf('function pS(')
console.log(s.substring(i, i + 200))

const j = s.indexOf('async function pXe')
console.log('\npXe head', s.substring(j, j + 350))

// Frecuencia card end - look for Modalidad / Guardar
const a = s.indexOf('function SXe(){')
const b = s.indexOf('function BolsaCobrosPage')
const body = s.substring(a, b)
const f = body.indexOf('children:"Frecuencia de Cobros"')
console.log('\nfreq card', body.substring(f, f + 400))
console.log('\n--- near end of card2 ---')
// find after frecuencia section closes before BolsaCobrosPage
const endCard = body.lastIndexOf(']})}')
console.log(JSON.stringify(body.slice(-400)))

// load effect - re=
const re = body.indexOf('re=j.useCallback')
console.log('\nre load', body.substring(re, re + 450))
