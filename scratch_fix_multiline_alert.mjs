import fs from 'fs'
import { execSync } from 'child_process'

const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
]

const replacement =
  'alert("✅ Usuario creado exitosamente en Firestore. IMPORTANTE: crea el usuario en Firebase Auth (Authentication → Add user). Email: "+C.email+" Contraseña: "+C.password)'

for (const p of paths) {
  let s = fs.readFileSync(p, 'utf8')
  const re =
    /pendingAuthCreation:!0\}\),alert\(`✅ Usuario creado exitosamente en Firestore\.[\s\S]*?4\. Una vez creado, copia el UID y actualiza el documento en Firestore\.`\)\}else throw Y/
  if (!re.test(s)) {
    console.log('pattern not found in', p)
    continue
  }
  s = s.replace(
    re,
    `pendingAuthCreation:!0}),${replacement}else throw Y`
  )
  fs.writeFileSync(p, s)
  try {
    execSync(`node --check "${p}"`, { stdio: 'pipe' })
    console.log('syntax OK', p)
  } catch (e) {
    console.error('syntax FAIL', p)
    console.error(String(e.stderr || e.message).slice(0, 400))
  }
}
