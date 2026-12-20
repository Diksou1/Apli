/**
 * Update Encargado Cerebro descriptions (knowledge of company).
 */
const fs = require('fs')

const OLD_INTERP =
  'description:"🧑‍💼 Responde con calma, pide respeto y producto/precio/reclamo. Marca kanban urgente/crítico."'
const NEW_INTERP =
  'description:"🧑‍💼 Conoce de pies a cabeza la empresa: rubro, garantías por producto, horarios y dirección de tienda física. Resuelve reclamos con datos reales; pide respeto si el tono es agresivo. Marca kanban urgente/crítico."'

const OLD_SBE =
  'description:"🧑‍💼 Pausa PIX y responde con calma. Pide consulta real (producto/precio/reclamo)."'
const NEW_SBE =
  'description:"🧑‍💼 Conoce la empresa, garantías, horarios y dirección de tienda. Pausa PIX y resuelve con datos reales."'

const files = [
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
]

for (const f of files) {
  if (!fs.existsSync(f)) {
    console.log('skip', f)
    continue
  }
  let s = fs.readFileSync(f, 'utf8')
  let n = 0
  if (s.includes(OLD_INTERP)) {
    s = s.split(OLD_INTERP).join(NEW_INTERP)
    n++
  } else if (s.includes(NEW_INTERP)) {
    console.log('interp already new', f)
  } else {
    console.log('WARN interp desc not found', f)
  }
  if (s.includes(OLD_SBE)) {
    s = s.split(OLD_SBE).join(NEW_SBE)
    n++
  } else if (s.includes(NEW_SBE)) {
    console.log('sbe already new', f)
  } else {
    console.log('WARN sbe desc not found', f)
  }
  if (n) {
    fs.writeFileSync(f, s)
    console.log('OK', f, 'replacements', n)
  }
}
