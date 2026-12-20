const fs = require('fs')
const files = ['public/assets/index-apli-main.js', 'dist/assets/index-apli-main.js']

const old =
  'className:`px-3 py-2 rounded-xl text-sm font-semibold border transition-all ${qC.includes(mo.id)?"bg-violet-600 text-white border-violet-600 shadow-md":"bg-white text-gray-600 border-gray-200 hover:bg-gray-50"}`,children:mo.label'

const neu =
  'className:`px-3 py-2 rounded-xl text-sm font-semibold border transition-all ${qC.includes(mo.id)?"bg-violet-100 border-violet-600 shadow-md":"bg-white border-gray-200 hover:bg-gray-50"}`,style:{color:"rgb(0 0 0)"},children:mo.label'

for (const f of files) {
  let s = fs.readFileSync(f, 'utf8')
  if (!s.includes(old)) {
    console.log('MISSING', f)
    // debug
    const i = s.indexOf('APLI_COBRO_MODOS.map')
    console.log(s.substring(i, i + 450))
    process.exit(1)
  }
  s = s.replace(old, neu)
  fs.writeFileSync(f, s)
  console.log('OK', f)
}

for (const f of ['public/index.html', 'dist/index.html']) {
  let h = fs.readFileSync(f, 'utf8')
  h = h.replace(/index-apli-main\.js\?v=\d+/, 'index-apli-main.js?v=64')
  fs.writeFileSync(f, h)
  console.log('html', f)
}
