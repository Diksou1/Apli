const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')
const needles = ['window.firebase', 'window.__firebase', 'getApps(', 'initializeApp', 'Xg=', 'Be=']
for (const n of needles) {
  const i = s.indexOf(n)
  console.log(n, i)
}
// How settings/cobros are saved - search setDoc pattern near cobros
const i = s.indexOf('settings/cobros')
console.log('settings/cobros', i, s.substring(i - 100, i + 200))
const j = s.indexOf('bolsa')
console.log('sample doc set', s.substring(s.indexOf('doc(Be,'), s.indexOf('doc(Be,') + 150))
