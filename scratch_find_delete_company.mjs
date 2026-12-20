import fs from 'fs'
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js', 'utf8')
const keys = [
  'purge-full',
  'Iniciando eliminación',
  'Purgando empresa',
  'collectionsToClean',
  'Eliminando empresa por completo',
  'saas/company/purge',
]
for (const k of keys) {
  const i = s.indexOf(k)
  console.log(k, i)
  if (i >= 0) console.log(s.slice(Math.max(0, i - 80), i + 200).replace(/\n/g, ' '))
}
