import fs from 'fs'
const p = fs.readFileSync('public/assets/pix-live-call.js', 'utf8')
try {
  new Function(p)
  console.log('SYNTAX_OK')
} catch (e) {
  console.error('SYNTAX_ERR', e.message)
  process.exit(1)
}
console.log('V26', p.includes('__apliPixLiveCallV26'))
console.log('setListenStatus', p.includes('setListenStatus'))
console.log('corte timer', p.includes('corte timer'))
console.log('bad fill', /fillLiveInput\(state\.panel,\s*'Escuchando/.test(p))
