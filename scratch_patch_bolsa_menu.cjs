const fs = require('fs')
const path = require('path')

const files = [
  'public/assets/index-apli-main.js',
  'dist/assets/index-apli-main.js',
]

const SUB_OLD =
  '{path:"/crm/aplichats",icon:Bm,label:"ApliChats"},{path:"/crm/arp",icon:iX,label:"ARP"},{path:"/crm/leads",icon:dd,label:"Leads y Prospectos"}'

const SUB_NEW =
  '{path:"/crm/aplichats",icon:Bm,label:"ApliChats"},{path:"/crm/arp",icon:iX,label:"ARP"},{path:"/crm/bolsa-cobros",icon:Y_,label:"Bolsa de Cobros"},{path:"/crm/leads",icon:dd,label:"Leads y Prospectos"}'

const ROUTE_OLD =
  'a.jsx(Ht,{path:"/crm/aplichats",element:a.jsx(kXe,{})}),a.jsx(Ht,{path:"/crm/arp",element:a.jsx(VXe,{})}),a.jsx(Ht,{path:"/crm/leads",element:a.jsx(BXe,{})})'

const ROUTE_NEW =
  'a.jsx(Ht,{path:"/crm/aplichats",element:a.jsx(kXe,{})}),a.jsx(Ht,{path:"/crm/arp",element:a.jsx(VXe,{})}),a.jsx(Ht,{path:"/crm/bolsa-cobros",element:a.jsx(BolsaCobrosPage,{})}),a.jsx(Ht,{path:"/crm/leads",element:a.jsx(BXe,{})})'

// Remove bolsa from ApliChats page
const KXE_OLD = '})]})}),a.jsx(SXe,{})]})}'
const KXE_NEW = '})]})})]})}'

// Wrapper page before kXe (or after SXe / before kXe)
const WRAPPER =
  'function BolsaCobrosPage(){return a.jsx("div",{className:"p-6 max-w-4xl mx-auto",children:a.jsx(SXe,{})})}'

function patch(file) {
  let s = fs.readFileSync(file, 'utf8')
  if (s.includes('/crm/bolsa-cobros')) {
    console.log('SKIP already', file)
    return
  }
  if (!s.includes(SUB_OLD)) throw new Error('submenu anchor missing: ' + file)
  if (!s.includes(ROUTE_OLD)) throw new Error('route anchor missing: ' + file)
  if (!s.includes(KXE_OLD)) throw new Error('kXe bolsa embed missing: ' + file)
  if (!s.includes('function kXe(){')) throw new Error('kXe missing: ' + file)
  if (!s.includes('Y_=ht("Wallet"')) throw new Error('Wallet icon Y_ missing: ' + file)

  s = s.replace(SUB_OLD, SUB_NEW)
  s = s.replace(ROUTE_OLD, ROUTE_NEW)
  s = s.replace(KXE_OLD, KXE_NEW)

  // Insert wrapper just before function kXe
  s = s.replace('function kXe(){', WRAPPER + 'function kXe(){')

  // sanity
  if (!s.includes('/crm/bolsa-cobros')) throw new Error('route not inserted')
  if (s.includes('a.jsx(SXe,{})]})}') && s.includes('function kXe(){const{currentTheme')) {
    // check kXe no longer has SXe
    const kStart = s.indexOf('function kXe(){')
    const kEnd = s.indexOf('function VXe(){', kStart)
    const kBody = s.substring(kStart, kEnd)
    if (kBody.includes('SXe')) throw new Error('SXe still in kXe')
  }

  fs.writeFileSync(file, s)
  console.log('OK', file)
}

for (const f of files) {
  patch(path.join(process.cwd(), f))
}
