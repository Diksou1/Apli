import fs from 'fs'

const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
]

const OLD_REGISTER_BODY =
  'o(null),s(!0);const x=t.ownerEmail.includes("@")&&t.ownerEmail.includes(".")?t.ownerEmail.toLowerCase().trim():`${t.ownerEmail.replace(/@/g,"_").toLowerCase().trim()}@virtual-erp.pe`;try{const S={...t,email:x,password:t.ownerPassword,name:t.ownerName,companyName:t.companyName,ruc:t.ruc,taxRegime:t.taxRegime},k=await SX(S);if(k.token){try{const E=((p=k.company)==null?void 0:p.id)||((v=k.user)==null?void 0:v.company_id);if(E){const __sn=String(t.storeName||"").trim()||"Sede Principal",__st={nombre:__sn,estado:"Activo",tipo:"tienda",responsable:t.ownerName||"Administrador",direccion:__sn,telefono:"",notas:"Tienda principal creada al registrar la empresa"},__sid=(await KY(__st,E)).id;try{await Pf(__sid,__st,E)}catch(__me){console.warn("[APLI] no se pudo espejar la tienda en almacenes:",__me)}const __uid=(k.user||{}).id||null;if(__uid){try{await pl(Vt(Be,"companies",E,"users",String(__uid)),{uid:String(__uid),userId:String(__uid),name:t.ownerName||String(x).split("@")[0],email:x,roleId:"owner",role:"owner",admin:!0,active:!0,activo:!0,tiendaId:"",companyId:E,createdAt:Ze(),updatedAt:Ze()},{merge:!0})}catch(__ue){console.error("[APLI] no se pudo registrar al dueño en Firestore:",__ue),alert("La empresa se creó, pero no se pudo registrar tu cuenta de dueño: "+((__ue==null?void 0:__ue.message)||__ue))}}try{const __ci={firstStoreId:__sid,firstStoreName:__sn,updatedAt:Ze()};t.companyName&&(__ci.name=t.companyName,__ci.nombre=t.companyName),t.ruc&&(__ci.ruc=t.ruc),t.taxRegime&&(__ci.taxRegime=t.taxRegime),await pl(Vt(Be,"companies",E,"info","main"),__ci,{merge:!0})}catch(__ce){console.warn("[APLI] no se pudo guardar la ficha de la empresa:",__ce)}console.info("[APLI] empresa aprovisionada:",E,__sid,__sn)}}catch(E){console.error("Error al guardar la tienda principal:",E),alert("La empresa se creó, pero no se pudo registrar la tienda: "+((E==null?void 0:E.message)||E)+". Puedes crearla desde Inventarios > Tiendas.")}c(k),d("/inventarios/tiendas")}}catch(S){o(S.message)}finally{s(!1)}'

const NEW_REGISTER_BODY =
  'o(null),s(!0);try{const __pend={...t,savedAt:Date.now()};sessionStorage.setItem("apli_pending_onboarding",JSON.stringify(__pend));d("/setup-business")}catch(S){o((S&&S.message)||"No se pudo continuar")}finally{s(!1)}'

const OLD_QUEST_SAVE =
  'const __qAt=new Date().toISOString(),__qLabel=(a1.find(x=>x.id===n)||{}).name||n,__aiQuest={version:1,currentStep:1,completed:!0,answers:{q1_dedicacion:{id:n,label:__qLabel,question:"¿A qué se dedica tu empresa?",answeredAt:__qAt}},updatedAt:__qAt},__aiCtx={businessType:n,businessTypeLabel:__qLabel,dedicacion:__qLabel,summary:`La empresa se dedica a: ${__qLabel}.`,updatedAt:__qAt};await vm({...t,companyId:h,businessType:n,categoria:n,ai_quest:__aiQuest,ai_business_context:__aiCtx,ai_company_brief:__aiCtx.summary}),e({businessType:n,categoria:n,ai_quest:__aiQuest,ai_business_context:__aiCtx,ai_company_brief:__aiCtx.summary,firestore_company_id:h||(t==null?void 0:t.firestore_company_id)})'

// NOTE: wrapped in async IIFE so comma-chain in minified try{} stays valid (if/else is a statement, not an expression).
const NEW_QUEST_SAVE =
  'const __qAt=new Date().toISOString(),__qLabel=(a1.find(x=>x.id===n)||{}).name||n,__aiQuest={version:1,currentStep:1,completed:!0,answers:{q1_dedicacion:{id:n,label:__qLabel,question:"¿A qué se dedica tu empresa?",answeredAt:__qAt}},updatedAt:__qAt},__aiCtx={businessType:n,businessTypeLabel:__qLabel,dedicacion:__qLabel,summary:"La empresa se dedica a: "+__qLabel+".",updatedAt:__qAt};await (async()=>{let __pend=null;try{__pend=JSON.parse(sessionStorage.getItem("apli_pending_onboarding")||"null")}catch{}' +
  'if(__pend&&(__pend.ownerEmail||__pend.email)){const __em=String(__pend.ownerEmail||__pend.email||"");const x=__em.includes("@")&&__em.includes(".")?__em.toLowerCase().trim():(__em.replace(/@/g,"_").toLowerCase().trim()+"@virtual-erp.pe");const S={...__pend,email:x,password:__pend.ownerPassword||__pend.password,name:__pend.ownerName||__pend.name,companyName:__pend.companyName,ruc:__pend.ruc,taxRegime:__pend.taxRegime,storeName:__pend.storeName};const k=await SX(S);if(!k.token)throw new Error("No se pudo crear la cuenta");const E=((k.company||{}).id)||((k.user||{}).company_id);if(E){const __sn=String(__pend.storeName||"").trim()||"Sede Principal",__st={nombre:__sn,estado:"Activo",tipo:"tienda",responsable:__pend.ownerName||"Administrador",direccion:__sn,telefono:"",notas:"Tienda principal creada al registrar la empresa"},__sid=(await KY(__st,E)).id;try{await Pf(__sid,__st,E)}catch{}const __uid=(k.user||{}).id||null;if(__uid){try{await pl(Vt(Be,"companies",E,"users",String(__uid)),{uid:String(__uid),userId:String(__uid),name:__pend.ownerName||String(x).split("@")[0],email:x,roleId:"owner",role:"owner",admin:!0,active:!0,activo:!0,tiendaId:"",companyId:E,createdAt:Ze(),updatedAt:Ze()},{merge:!0})}catch{}}try{await pl(Vt(Be,"companies",E,"info","main"),{firstStoreId:__sid,firstStoreName:__sn,name:__pend.companyName,nombre:__pend.companyName,ruc:__pend.ruc,taxRegime:__pend.taxRegime,businessType:n,categoria:n,ai_quest:__aiQuest,ai_business_context:__aiCtx,ai_company_brief:__aiCtx.summary,updatedAt:Ze()},{merge:!0})}catch{}await vm({companyId:E,businessType:n,categoria:n,ai_quest:__aiQuest,ai_business_context:__aiCtx,ai_company_brief:__aiCtx.summary,nombre:__pend.companyName,name:__pend.companyName,ruc:__pend.ruc,taxRegime:__pend.taxRegime});try{sessionStorage.removeItem("apli_pending_onboarding")}catch{}const __co={...(k.company||{}),id:E,companyId:E,nombre:__pend.companyName,name:__pend.companyName,businessType:n,categoria:n,ai_quest:__aiQuest,ai_business_context:__aiCtx,ai_company_brief:__aiCtx.summary};typeof __login==="function"&&__login({...k,company:__co});e({...__co,firestore_company_id:E});return}typeof __login==="function"&&__login(k);return}await vm({...t,companyId:h,businessType:n,categoria:n,ai_quest:__aiQuest,ai_business_context:__aiCtx,ai_company_brief:__aiCtx.summary}),e({businessType:n,categoria:n,ai_quest:__aiQuest,ai_business_context:__aiCtx,ai_company_brief:__aiCtx.summary,firestore_company_id:h||(t==null?void 0:t.firestore_company_id)})})()'

const replacements = [
  [
    'a.jsx(Ht,{path:"/setup-business",element:a.jsx(s8,{children:a.jsx(OJe,{})})})',
    'a.jsx(Ht,{path:"/setup-business",element:a.jsx(OJe,{})})',
  ],
  [
    'if(!e)return a.jsx(kb,{to:"/login",replace:!0});',
    'if(!e){try{if(sessionStorage.getItem("apli_pending_onboarding")&&n.pathname!=="/setup-business")return a.jsx(kb,{to:"/setup-business",replace:!0})}catch{}return a.jsx(kb,{to:"/login",replace:!0})}',
  ],
  [
    'function OJe(){const{company:t,updateCompany:e,firestoreCompanyId:r,erpCompanyId:o}=Qt()',
    'function OJe(){const{company:t,updateCompany:e,firestoreCompanyId:r,erpCompanyId:o,login:__login}=Qt()',
  ],
  [
    'login:__login}=Qt(),[n,s]=j.useState(null),[i,l]=j.useState(!1),[c,d]=j.useState(!1),u=Fs();if(ZY(t))return u("/"),null;const m=async',
    'login:__login}=Qt(),[n,s]=j.useState(null),[i,l]=j.useState(!1),[c,d]=j.useState(!1),u=Fs();if(ZY(t))return u("/"),null;try{if(!sessionStorage.getItem("apli_pending_onboarding")&&!t)return u("/register"),null}catch{if(!t)return u("/register"),null}const m=async',
  ],
  [OLD_REGISTER_BODY, NEW_REGISTER_BODY],
  [OLD_QUEST_SAVE, NEW_QUEST_SAVE],
  ['Crear Cuenta', 'Continuar al quest'],
  [
    'Crea tu espacio de trabajo en segundos.',
    'Completa tus datos y el quest. Sin terminarlo, no se crea nada.',
  ],
  [
    'Confirmar y continuar',
    'Crear empresa y continuar',
  ],
]

for (const p of paths) {
  let s = fs.readFileSync(p, 'utf8')
  let n = 0
  for (const [from, to] of replacements) {
    if (!s.includes(from)) {
      console.log('MISS', p.split('/').slice(-1)[0], from.slice(0, 80).replace(/\n/g, ' '))
      continue
    }
    // replace only first occurrence for button texts that may repeat
    s = s.replace(from, to)
    n++
  }
  fs.writeFileSync(p, s)
  console.log('OK', p, 'hits', n)
  console.log('  pending gate', s.includes('apli_pending_onboarding'))
  console.log('  setup public', s.includes('path:"/setup-business",element:a.jsx(OJe,{})'))
  console.log('  __login', s.includes('login:__login'))
}
