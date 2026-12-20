import fs from 'fs'

const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
]
const a = '"aiInsights","documentVersions"'
const b = '"aiInsights","ai_chats","documentVersions"'

for (const p of paths) {
  let s = fs.readFileSync(p, 'utf8')
  if (s.includes(b)) {
    console.log('already', p)
    continue
  }
  if (!s.includes(a)) {
    console.log('marker missing', p)
    continue
  }
  fs.writeFileSync(p, s.replace(a, b))
  console.log('patched', p)
}
