const fs = require('fs')
const path = require('path')

const files = [
  'public/assets/index-apli-main.js',
  'dist/assets/index-apli-main.js',
]

const SUB_OLD =
  '{path:"/crm/aplichats",icon:Bm,label:"ApliChats"},{path:"/crm/arp",icon:iX,label:"ARP"},{path:"/crm/bolsa-cobros",icon:Y_,label:"Bolsa de Cobros"},{path:"/crm/leads",icon:dd,label:"Leads y Prospectos"},{path:"/crm/oportunidades",icon:uo,label:"Oportunidades"},{path:"/crm/pipeline",icon:nf,label:"Pipeline / Embudo"},{path:"/crm/actividades",icon:es,label:"Actividades"},{path:"/clientes",icon:yo,label:"Maestro de Clientes"},{path:"/marketing",icon:nf,label:"Estadísticas de Chats"}'

const SUB_NEW =
  '{path:"/crm/aplichats",icon:Bm,label:"ApliChats"},{path:"/crm/arp",icon:iX,label:"ARP"},{path:"/crm/bolsa-cobros",icon:Y_,label:"Bolsa de Cobros"},{path:"/crm/actividades",icon:es,label:"Actividades"}'

const KXE_OLD_START = 'function kXe(){const{currentTheme:t}=Eu();'
// We'll replace from function kXe(){ through the end before const EXe=

const NEW_KXE = `function kXe(){const{currentTheme:t}=Eu(),[o,n]=j.useState("home"),r=t==="dark",s=(i,l)=>a.jsx("button",{type:"button",onClick:()=>n(i),className:\`px-3 py-2 rounded-xl text-sm font-semibold transition-all \${o===i?"bg-indigo-600 text-white shadow-md":r?"bg-white/10 text-gray-200 border border-white/10 hover:bg-white/15":"bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"}\`,children:l},i),c=a.jsxs("div",{className:"flex flex-wrap gap-2",children:[s("home","Inicio ApliChats"),s("leads","Leads"),s("oportunidades","Oportunidades"),s("pipeline","Pipeline"),s("clientes","Maestro de Clientes"),s("stats","Estadísticas de Chats")]}),d=a.jsx("div",{className:\`p-8 rounded-2xl shadow-lg border \${r?"bg-white border-gray-700":"bg-white border-gray-100"}\`,children:a.jsxs("div",{className:"flex flex-col items-center text-center space-y-6",children:[a.jsx("img",{src:cXe,alt:"ApliChats",className:"w-24 h-24 object-contain shadow-lg rounded-2xl"}),a.jsxs("div",{className:"space-y-4 max-w-2xl",children:[a.jsx("h2",{className:"text-2xl font-bold text-[#4e1cab]",children:"Plataforma Omnicanal ApliChats"}),a.jsx("p",{className:\`text-lg leading-relaxed \${r?"text-[#a362c3]":"text-gray-600"}\`,children:"ApliChats es tu centro de comunicaciones integrado. Centraliza todas tus conversaciones digitales en una única plataforma, automatiza la atención al cliente mediante PIX y empodera a tu equipo comercial para gestionar leads y cerrar ventas de manera eficiente y escalable."})]}),a.jsxs("a",{href:"https://apli-chats.web.app/",target:"_blank",rel:"noopener noreferrer",className:"mt-4 inline-flex items-center space-x-2 px-8 py-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold transition-all duration-200 transform hover:scale-105 shadow-md hover:shadow-lg",children:[a.jsx("span",{children:"IR A ApliChats"}),a.jsx(Hc,{className:"w-5 h-5"})]}),a.jsx("p",{className:"text-sm text-gray-500 max-w-xl",children:"Usa los botones de arriba para abrir Leads, Oportunidades, Pipeline, Maestro de Clientes o Estadísticas sin salir de ApliChats."})]})}),u=o==="leads"?a.jsx(BXe,{}):o==="oportunidades"?a.jsx(eJe,{}):o==="pipeline"?a.jsx(tJe,{}):o==="clientes"?a.jsx(UVe,{}):o==="stats"?a.jsx(mBe,{}):d;return a.jsxs("div",{className:\`p-6 mx-auto space-y-6 \${o==="home"?"max-w-4xl":"max-w-7xl"} \${r?"text-gray-100":"text-gray-800"}\`,children:[a.jsxs("div",{className:"flex items-center space-x-4",children:[a.jsx("div",{className:"p-3 bg-indigo-500 bg-opacity-20 rounded-lg",children:a.jsx(Bm,{className:"w-8 h-8 text-indigo-500"})}),a.jsxs("div",{children:[a.jsx("h1",{className:"text-3xl font-bold text-[#4e1cab]",children:"ApliChats"}),a.jsx("p",{className:"text-sm text-gray-500",children:"Centro CRM · elige qué módulo mostrar"})]})]}),c,u]})}`

function patch(file) {
  let s = fs.readFileSync(file, 'utf8')
  if (s.includes('Inicio ApliChats') && s.includes('s("leads","Leads")')) {
    console.log('SKIP already', file)
    return
  }
  if (!s.includes(SUB_OLD)) throw new Error('submenu missing: ' + file)
  if (!s.includes(KXE_OLD_START)) throw new Error('kXe start missing: ' + file)

  const kStart = s.indexOf('function kXe(){')
  const kEnd = s.indexOf('const EXe=', kStart)
  if (kStart < 0 || kEnd < 0) throw new Error('kXe bounds missing: ' + file)

  s = s.slice(0, kStart) + NEW_KXE + s.slice(kEnd)
  s = s.replace(SUB_OLD, SUB_NEW)

  // sanity
  if (s.includes('path:"/crm/leads",icon:dd')) throw new Error('leads still in sidebar')
  if (!s.includes('Inicio ApliChats')) throw new Error('new kXe not inserted')
  if (!s.includes('a.jsx(BXe,{})')) throw new Error('BXe embed missing')
  if (!s.includes('a.jsx(mBe,{})')) throw new Error('mBe embed missing')

  fs.writeFileSync(file, s)
  console.log('OK', file)
}

for (const f of files) patch(path.join(process.cwd(), f))
