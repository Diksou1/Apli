const fs = require('fs')

const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
]

const OLD_EE = 'try{pbe(Ie).catch(Bt=>console.error("Purga de empresa en servidor:",Bt));c();t("/login")}'
const NEW_EE = 'try{await pbe(Ie).catch(Bt=>console.error("Purga de empresa en servidor:",Bt));try{c()}catch{}window.location.replace("/login")}'

for (const p of paths) {
  let s = fs.readFileSync(p, 'utf8')
  const before = {
    keepalive: s.includes('purge-full",{method:"POST",headers:{"Content-Type":"application/json"},keepalive:!0'),
    token: s.includes('token:localStorage.getItem("token")') || s.includes('Authorization:"Bearer "'),
    fire: s.includes(OLD_EE),
    awaitPbe: s.includes('await pbe(Ie)'),
  }
  console.log('BEFORE', p.split('/').pop(), before)
  const i = s.indexOf('saas/company/purge-full')
  if (i >= 0) console.log(' fetch', s.slice(i, i + 380))

  if (s.includes(OLD_EE)) {
    s = s.replace(OLD_EE, NEW_EE)
    fs.writeFileSync(p, s)
    console.log(' patched EE')
  } else if (s.includes(NEW_EE)) {
    console.log(' EE already patched')
  } else {
    const j = s.indexOf('pbe(Ie).catch')
    console.log(' EE miss, pbe catch at', j, j >= 0 ? s.slice(j, j + 180) : '')
  }
}
