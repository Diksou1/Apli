import fs from 'fs'
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js', 'utf8')
const i = s.indexOf('Misión 1 · Quest de negocio')
console.log('idx', i)
console.log(s.slice(i - 2800, i - 2000))
console.log('====SAVE====')
const j = s.indexOf('__aiQuest=')
console.log(s.slice(j - 400, j + 200))
