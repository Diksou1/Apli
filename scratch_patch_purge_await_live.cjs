const fs = require('fs')

const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
]

function patchBundle(s) {
  const changes = []

  // 1) Slim purge fetch: wait for server, send JWT, no keepalive.
  const fetchRe = /fetch\(([^,]+)\+"\/saas\/company\/purge-full",\{method:"POST",headers:\{"Content-Type":"application\/json"\},keepalive:!0,body:JSON\.stringify\((\{[^}]*\})\)\}/g
  const nextFetch = s.replace(fetchRe, (_m, apiBase, bodyObj) => {
    changes.push('purge-fetch')
    return `fetch(${apiBase}+"/saas/company/purge-full",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+(localStorage.getItem("token")||"")},body:JSON.stringify(Object.assign(${bodyObj},{token:localStorage.getItem("token")||""}))})`
  })
  s = nextFetch

  // 2) Fire-and-forget delete -> await then hard logout
  const fireForget = /(\w+)\(([^,]+),\s*(\w+)\s*\|\|\s*(\w+)\)\.catch\(\((\w+)\)=>\{console\.error\("Purga de empresa en servidor:",\5\)\}\),\s*(\w+)\?\.\(\),\s*(\w+)\("\/login"\)/
  if (fireForget.test(s)) {
    s = s.replace(fireForget, 'await $1($2,$3||$4).catch($5=>console.error("Purga de empresa en servidor:",$5)),$6&&$6(),window.location.replace("/login")')
    changes.push('await-delete')
  }

  // Minified variant without optional chaining
  const fire2 = /(\w+)\(([^)]+)\)\.catch\((\w+)=>\{console\.error\("Purga de empresa en servidor:",\3\)\}\),(\w+)\(\),(\w+)\("\/login"\)/
  if (fire2.test(s)) {
    s = s.replace(fire2, 'await $1($2).catch($3=>console.error("Purga de empresa en servidor:",$3)),$4(),window.location.replace("/login")')
    changes.push('await-delete-2')
  }

  // Confirm handler that calls delete then logout without await
  const eeRe = /if\(!window\.confirm\(`¿Estás completamente seguro de que deseas ELIMINAR la empresa "\$\{(\w+)\}" y TODOS sus datos \(Firestore, Storage, Auth y Neon\)\? Esta acción no se puede deshacer\.`\)\)return;try\{([^}]+)\}\s*catch/
  const eeM = s.match(eeRe)
  if (eeM && !eeM[2].includes('await') && (eeM[2].includes('.catch(') || eeM[2].includes('logout') || eeM[2].includes('("/login")'))) {
    // handled by fire-forget replacements
    changes.push('confirm-block-seen')
  }

  // Inject token into any remaining purge-full JSON body missing token
  if (s.includes('purge-full') && !s.includes('token:localStorage.getItem("token")')) {
    s = s.replace(
      /body:JSON\.stringify\(\{companyId:(\w+),extraIds:([^,]+),authUids:([^,]+),wipeFirebase:!0\}\)/g,
      'body:JSON.stringify({companyId:$1,extraIds:$2,authUids:$3,wipeFirebase:!0,token:localStorage.getItem("token")||""})'
    )
    if (s.includes('token:localStorage.getItem("token")')) changes.push('body-token')
  }

  return { s, changes }
}

for (const p of paths) {
  if (!fs.existsSync(p)) {
    console.log('missing', p)
    continue
  }
  const orig = fs.readFileSync(p, 'utf8')
  const { s, changes } = patchBundle(orig)
  console.log(p.split('/').pop(), 'purge-full', orig.split('purge-full').length - 1, 'keepalive purge', (orig.match(/purge-full[\s\S]{0,180}keepalive/g) || []).length)
  console.log('  changes', changes.join(',') || 'NONE')
  const i = orig.indexOf('purge-full')
  if (i >= 0) console.log('  snippet', orig.slice(i, i + 420).replace(/\n/g, ' '))
  const j = orig.indexOf('ELIMINAR la empresa')
  if (j >= 0) console.log('  ee', orig.slice(Math.max(0, j - 200), j + 500).replace(/\n/g, ' '))
  if (changes.length && s !== orig) {
    fs.writeFileSync(p, s)
    console.log('  wrote', p)
  }
}
