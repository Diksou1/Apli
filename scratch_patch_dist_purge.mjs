import fs from 'fs'

const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js'
]

const OLD_PURGE =
  'try{console.log(`Purgando empresa ${t} de PostgreSQL (Neon)...`);const b=await fetch(`https://iconos-crm-backend-678007643078.southamerica-east1.run.app/api/saas/company/purge/${t}`,{method:"DELETE"});if(b.ok){const x=await b.json();console.log("✅ Purga de PostgreSQL completada con éxito:",x)}else{const x=await b.text();console.warn(`Advertencia al purgar de PostgreSQL: ${x}`)}}catch(g){console.warn("Advertencia al purgar de PostgreSQL:",g)}'

const OLD_USERS =
  'try{const{collectionGroup:g}=await va(async()=>{const{collectionGroup:p}=await Promise.resolve().then(()=>gu);return{collectionGroup:p}},void 0),b=g(c,"users");(await n(b)).forEach(p=>{const v=p.data();(v.companyId===t||v.idEmpresa===t||v.empresaId===t||p.ref.path.includes(`companies/${t}`))&&m.push(p.ref)})}catch(g){console.warn("Advertencia al buscar usuarios globales:",g)}'

const NEW_USERS =
  'const __apliAuthUids=[];try{const{collectionGroup:g}=await va(async()=>{const{collectionGroup:p}=await Promise.resolve().then(()=>gu);return{collectionGroup:p}},void 0),b=g(c,"users");(await n(b)).forEach(p=>{const v=p.data()||{};if(v.companyId===t||v.idEmpresa===t||v.empresaId===t||p.ref.path.includes(`companies/${t}`)){m.push(p.ref);const uid=v.uid||v.userId||v.authUid||p.id;uid&&__apliAuthUids.push(String(uid))}})}catch(g){console.warn("Advertencia al buscar usuarios globales:",g)}'

const NEW_PURGE =
  'try{console.log(`Purgando empresa ${t} en Neon + Auth (${__apliAuthUids.length} UIDs)...`);const apiBase=(location.hostname==="localhost"||location.hostname==="127.0.0.1")?"/api":"https://iconos-crm-backend-678007643078.southamerica-east1.run.app/api";const b=await fetch(`${apiBase}/saas/company/purge-full`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({companyId:t,authUids:__apliAuthUids})});if(!b.ok){const x=await b.text();throw new Error("Fallo Neon/Auth purge: "+x)}const x=await b.json();console.log("✅ Purga Neon + Auth completada:",x)}catch(g){throw console.error("Error al purgar Neon/Auth:",g),g}'

for (const p of paths) {
  if (!fs.existsSync(p)) {
    console.log('skip missing', p)
    continue
  }
  let s = fs.readFileSync(p, 'utf8')
  let changed = false

  if (s.includes(OLD_USERS)) {
    s = s.replace(OLD_USERS, NEW_USERS)
    changed = true
    console.log('users pass patched', p)
  } else if (s.includes('__apliAuthUids')) {
    console.log('users pass already patched', p)
  } else {
    console.log('OLD_USERS not found', p)
  }

  if (s.includes(OLD_PURGE)) {
    s = s.replace(OLD_PURGE, NEW_PURGE)
    changed = true
    console.log('purge patched', p)
  } else if (s.includes('purge-full')) {
    console.log('purge already patched', p)
  } else {
    console.log('OLD_PURGE not found', p)
  }

  if (changed) {
    fs.writeFileSync(p, s)
    console.log('wrote', p)
  }
}
