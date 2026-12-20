import fs from 'fs'

const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js'
]

const OLD =
  'body:JSON.stringify({companyId:t,authUids:__apliAuthUids})'

const NEW =
  'body:JSON.stringify({companyId:t,authUids:__apliAuthUids,wipeFirebase:!0,extraIds:[]})'

for (const p of paths) {
  let s = fs.readFileSync(p, 'utf8')
  if (!s.includes(OLD)) {
    console.log('skip/already', p, 'has wipeFirebase', s.includes('wipeFirebase'))
    continue
  }
  s = s.replace(OLD, NEW)
  fs.writeFileSync(p, s)
  console.log('patched', p)
}
