const fs = require('fs')
const s = fs.readFileSync('public/assets/index-apli-main.js', 'utf8')

// Find route definitions precisely
const route = s.indexOf('path:"/crm/aplichats"')
const route2 = s.indexOf('path:"/crm/aplichats"', route + 1)
console.log('route1', route, s.substring(route, route + 120))
console.log('route2', route2, s.substring(route2, route2 + 120))

// Extract component names from routes
const routesSlice = s.substring(route2 - 20, route2 + 400)
console.log('routes', routesSlice)
const m = routesSlice.match(/path:"\/crm\/aplichats",element:a\.jsx\((\w+)/)
const m2 = routesSlice.match(/path:"\/crm\/arp",element:a\.jsx\((\w+)/)
console.log('aplichats comp', m && m[1], 'arp', m2 && m2[1])

const aplName = m[1]
const arpName = m2[1]

// Find definition - could be ,Name= or ;Name= or Name=
function findDef(name) {
  const patterns = [
    new RegExp(`,${name}=\\(\\)=>`),
    new RegExp(`;${name}=\\(\\)=>`),
    new RegExp(`\\b${name}=\\(\\)=>`),
    new RegExp(`,${name}=\\w+=>`),
  ]
  for (const p of patterns) {
    const mm = p.exec(s)
    if (mm) return { idx: mm.index, snip: s.substring(mm.index, mm.index + 300) }
  }
  // search all
  let i = 0, hits = []
  while ((i = s.indexOf(name + '=', i)) !== -1 && hits.length < 5) {
    hits.push({ i, snip: s.substring(i, i + 80) })
    i += name.length
  }
  return hits
}

console.log('\naplichats def', findDef(aplName))
console.log('\narp def', findDef(arpName))

// Find bolsa component: the return with Bolsa de Cobros - walk back for =()=>{ that starts the component
const bolsaIdx = s.indexOf('children:"Bolsa de Cobros"')
// Find ",Xxx=()=>{" or similar before bolsa that contains walletNumber
const wallet = s.lastIndexOf('walletNumber', bolsaIdx)
console.log('\nwalletNumber before bolsa', wallet)
const compStart = s.lastIndexOf('=()=>{', wallet)
console.log('compStart=', compStart, s.substring(compStart - 40, compStart + 200))

// Name of bolsa component
const nameMatch = s.substring(compStart - 30, compStart + 10).match(/([A-Za-z_$][\w$]*)=\(\)=>\{/)
console.log('bolsa name', nameMatch && nameMatch[1])

const bolsaName = nameMatch && nameMatch[1]

// Where is bolsa used?
if (bolsaName) {
  let i = 0, c = 0
  while ((i = s.indexOf(bolsaName, i)) !== -1 && c < 15) {
    const ctx = s.substring(i - 20, i + bolsaName.length + 40)
    if (ctx.includes('jsx') || ctx.includes('element') || ctx.includes('children')) {
      console.log('use', i, ctx.replace(/\n/g, ' '))
      c++
    }
    i += bolsaName.length
  }
}

// ApliChats page structure - find end including bolsa
const apliH1 = s.indexOf('children:"ApliChats"}')
// search for bolsa component jsx near aplichats page
const pageStart = s.lastIndexOf('=()=>{', apliH1)
console.log('\napli page start', pageStart, s.substring(pageStart - 30, pageStart + 150))
const pageName = s.substring(pageStart - 30, pageStart + 10).match(/([A-Za-z_$][\w$]*)=\(\)=>\{/)
console.log('page name', pageName && pageName[1])
