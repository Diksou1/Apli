import fs from 'fs'
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js', 'utf8')
const from = s.indexOf('pbe=async t=>{')
const endMarker = 'Empresa ${t} eliminada por completo (Firestore + Storage + Auth + Neon).`),{success:!0}}catch(e){'
const mid = s.indexOf(endMarker, from)
const after = s.indexOf('}},', mid)
console.log({ from, mid, after, len: after - from })
fs.writeFileSync('C:/Users/Marihuana/Downloads/Apli/scratch_pbe_old.txt', s.slice(from, after + 3))
console.log('wrote', after + 3 - from)
console.log('TAIL', s.slice(mid, after + 80))
