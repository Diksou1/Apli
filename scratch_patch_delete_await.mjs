import fs from 'fs'
import { execSync } from 'child_process'

const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
]

const OLD_EE =
  'Ee=async(Ie,Zt)=>{if(!o()){alert("Solo los administradores pueden eliminar empresas.");return}window.confirm(`¿Estás completamente seguro de que deseas ELIMINAR la empresa "${Zt}" y todos sus datos asociados? Esta acción no se puede deshacer.`)&&(pbe(Ie).catch(Bt=>{console.error("Error en eliminación en segundo plano:",Bt)}),alert("Empresa eliminada exitosamente. Se están limpiando los datos en segundo plano."),Ie===e?(c(),t("/login")):h(Bt=>Bt.filter(Or=>Or.companyId!==Ie)))}'

const NEW_EE =
  'Ee=async(Ie,Zt)=>{if(!o()){alert("Solo los administradores pueden eliminar empresas.");return}if(!Ie)return;if(!window.confirm(`¿Estás completamente seguro de que deseas ELIMINAR la empresa "${Zt}" y TODOS sus datos (Firestore, Storage, Auth y Neon)? Esta acción no se puede deshacer.`))return;try{alert("Eliminando empresa por completo. Esto puede tardar unos segundos...");await pbe(Ie);alert("✅ Empresa eliminada por completo (Firestore + Storage + Auth + Neon).");Ie===e?(c(),t("/login")):(h(Bt=>Bt.filter(Or=>Or.companyId!==Ie)),fe())}catch(Bt){console.error("Error al eliminar empresa:",Bt),alert("Error al eliminar empresa: "+((Bt==null?void 0:Bt.message)||Bt))}}'

const OLD_IMPORT =
  'const{doc:e,deleteDoc:r,collection:o,getDocs:n,writeBatch:s,query:i,where:l}=await va(async()=>{const{doc:g,deleteDoc:b,collection:x,getDocs:p,writeBatch:v,query:S,where:k}=await Promise.resolve().then(()=>gu);return{doc:g,deleteDoc:b,collection:x,getDocs:p,writeBatch:v,query:S,where:k}},void 0)'

const NEW_IMPORT =
  'const{doc:e,deleteDoc:r,getDoc:__getDoc,collection:o,getDocs:n,writeBatch:s,query:i,where:l}=await va(async()=>{const{doc:g,deleteDoc:b,getDoc:_,collection:x,getDocs:p,writeBatch:v,query:S,where:k}=await Promise.resolve().then(()=>gu);return{doc:g,deleteDoc:b,getDoc:_,collection:x,getDocs:p,writeBatch:v,query:S,where:k}},void 0)'

const OLD_TAIL =
  'const f=Array.from(h.values());console.log(`Se encontraron ${f.length} documentos en total para eliminar de Firestore.`);for(let g=0;g<f.length;g+=400){const b=s(c),x=f.slice(g,g+400);x.forEach(p=>b.delete(p)),await b.commit(),console.log(`Lote eliminado: ${g+x.length} de ${f.length}`)}try{console.log(`Purgando empresa ${t} en Neon + Auth (${__apliAuthUids.length} UIDs)...`);const apiBase=(location.hostname==="localhost"||location.hostname==="127.0.0.1")?"/api":"https://iconos-crm-backend-678007643078.southamerica-east1.run.app/api";const b=await fetch(`${apiBase}/saas/company/purge-full`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({companyId:t,authUids:__apliAuthUids,wipeFirebase:!0,extraIds:[]})});if(!b.ok){const x=await b.text();throw new Error("Fallo Neon/Auth purge: "+x)}const x=await b.json();console.log("✅ Purga Neon + Auth completada:",x)}catch(g){throw console.error("Error al purgar Neon/Auth:",g),g}return console.log(`✅ Empresa ${t} y toda su data histórica fue eliminada permanentemente.`),{success:!0}'

const NEW_TAIL =
  'const f=Array.from(h.values());console.log(`Se encontraron ${f.length} documentos en total para eliminar de Firestore.`);const __extraIds=[];try{const __cs=await __getDoc(e(c,"companies",t));if(__cs.exists()){const __cd=__cs.data()||{};for(const __k of ["crmCompanyId","neonCompanyId","iconosCompanyId","saasCompanyId","neonId","crm_id","iconos_company_id"])__cd[__k]&&__extraIds.push(String(__cd[__k]))}const __is=await __getDoc(e(c,"companies",t,"info","main"));if(__is.exists()){const __id=__is.data()||{};for(const __k of ["crmCompanyId","neonCompanyId","iconosCompanyId","saasCompanyId","neonId"])__id[__k]&&__extraIds.push(String(__id[__k]))}}catch{}try{console.log(`Purgando empresa ${t} en Neon + Auth + Firebase (${__apliAuthUids.length} UIDs)...`);const apiBase=(location.hostname==="localhost"||location.hostname==="127.0.0.1")?"/api":"https://iconos-crm-backend-678007643078.southamerica-east1.run.app/api";const b=await fetch(`${apiBase}/saas/company/purge-full`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({companyId:t,authUids:__apliAuthUids,wipeFirebase:!0,extraIds:Array.from(new Set(__extraIds))})});if(!b.ok){const x=await b.text();throw new Error("Fallo al purgar Neon/Auth/Firebase: "+x)}const x=await b.json();console.log("✅ Purga total completada:",x)}catch(g){throw console.error("Error al purgar Neon/Auth/Firebase:",g),g}for(let g=0;g<f.length;g+=400){const b=s(c),x=f.slice(g,g+400);x.forEach(p=>b.delete(p)),await b.commit(),console.log(`Lote eliminado: ${g+x.length} de ${f.length}`)}return console.log(`✅ Empresa ${t} eliminada por completo (Firestore + Storage + Auth + Neon).`),{success:!0}'

for (const p of paths) {
  if (!fs.existsSync(p)) {
    console.log('skip', p)
    continue
  }
  let s = fs.readFileSync(p, 'utf8')
  let n = 0
  for (const [from, to, label] of [
    [OLD_EE, NEW_EE, 'Ee await'],
    [OLD_IMPORT, NEW_IMPORT, 'getDoc import'],
    [OLD_TAIL, NEW_TAIL, 'purge-first + extraIds'],
  ]) {
    if (!s.includes(from)) {
      console.log('MISS', label, p.split('/').pop())
      continue
    }
    s = s.replace(from, to)
    n++
    console.log('OK', label, p.split('/').pop())
  }
  fs.writeFileSync(p, s)
  execSync(`node --check "${p}"`, { stdio: 'pipe' })
  console.log('syntax OK', p.split('/').pop(), 'hits', n)
}
