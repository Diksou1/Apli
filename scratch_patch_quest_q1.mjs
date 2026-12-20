import fs from 'fs'

const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
]

const replacements = [
  [
    'children:[a.jsx(Sc,{className:"w-3 h-3"}),"Configuración Inicial"]}),a.jsx("h1",{className:"text-4xl md:text-5xl lg:text-6xl font-black tracking-tight mb-6 bg-clip-text text-transparent bg-gradient-to-b from-white to-white/50",children:"Personaliza tu ERP"}),a.jsx("p",{className:"text-zinc-400 text-lg md:text-xl leading-relaxed",children:"Selecciona la categoría que mejor describa tu negocio. Configuraremos las herramientas ideales para optimizar tu flujo de trabajo."}),a.jsx("div",{className:"mt-4 p-2 inline-block bg-yellow-500/10 border border-yellow-500/20 rounded-lg",children:a.jsx("p",{className:"text-yellow-400 text-sm font-medium",children:"Nota: Esta selección es única y no se podrá cambiar después."})})',
    'children:[a.jsx(Sc,{className:"w-3 h-3"}),"Misión 1 · Quest de negocio"]}),a.jsx("h1",{className:"text-4xl md:text-5xl lg:text-6xl font-black tracking-tight mb-6 bg-clip-text text-transparent bg-gradient-to-b from-white to-white/50",children:"¿A qué se dedica tu empresa?"}),a.jsx("p",{className:"text-zinc-400 text-lg md:text-xl leading-relaxed",children:"Elige el rubro. PIX y la IA de redes usarán esto en Firebase para entender tu negocio."}),a.jsx("div",{className:"mt-4 p-2 inline-block bg-indigo-500/10 border border-indigo-500/20 rounded-lg",children:a.jsx("p",{className:"text-indigo-300 text-sm font-medium",children:"Entrenando a tu asistente virtual · Paso 1"})})',
  ],
  [
    'Selecciona una categoría para continuar al panel de control.',
    'Elige una opción para desbloquear el siguiente paso del quest.',
  ],
  [
    'Confirmar Selección',
    'Confirmar y continuar',
  ],
  [
    '¡Todo listo!',
    '¡Misión completada!',
  ],
  [
    'await vm({...t,companyId:h,businessType:n,categoria:n}),e({businessType:n,categoria:n,firestore_company_id:h||(t==null?void 0:t.firestore_company_id)})',
    'const __qAt=new Date().toISOString(),__qLabel=(a1.find(x=>x.id===n)||{}).name||n,__aiQuest={version:1,currentStep:1,completed:!0,answers:{q1_dedicacion:{id:n,label:__qLabel,question:"¿A qué se dedica tu empresa?",answeredAt:__qAt}},updatedAt:__qAt},__aiCtx={businessType:n,businessTypeLabel:__qLabel,dedicacion:__qLabel,summary:`La empresa se dedica a: ${__qLabel}.`,updatedAt:__qAt};await vm({...t,companyId:h,businessType:n,categoria:n,ai_quest:__aiQuest,ai_business_context:__aiCtx,ai_company_brief:__aiCtx.summary}),e({businessType:n,categoria:n,ai_quest:__aiQuest,ai_business_context:__aiCtx,ai_company_brief:__aiCtx.summary,firestore_company_id:h||(t==null?void 0:t.firestore_company_id)})',
  ],
]

for (const p of paths) {
  if (!fs.existsSync(p)) {
    console.log('missing', p)
    continue
  }
  let s = fs.readFileSync(p, 'utf8')
  let n = 0
  for (const [from, to] of replacements) {
    if (!s.includes(from)) {
      console.log('NOT FOUND in', p, '→', from.slice(0, 60))
      continue
    }
    s = s.replace(from, to)
    n++
  }
  fs.writeFileSync(p, s)
  console.log('patched', p, 'replacements', n)
}
