const fs = require('fs')

const files = [
  'public/assets/index-apli-main.js',
  'dist/assets/index-apli-main.js',
]

for (const file of files) {
  let s = fs.readFileSync(file, 'utf8')

  // Our inserted flow starts uniquely with asist-entrada
  const marker = 'dBe=[{id:"asist-entrada"'
  if (!s.includes(marker)) {
    // maybe already renamed
    if (s.includes('apliDeudasFlow=[{id:"asist-entrada"')) {
      console.log('already renamed', file)
      continue
    }
    throw new Error('flow marker not found in ' + file)
  }

  s = s.replace(marker, 'apliDeudasFlow=[{id:"asist-entrada"')
  s = s.replace('uBe={flow:dBe}', 'apliDeudasBp={flow:apliDeudasFlow}')
  // in case flow: still points to old name after first replace only partially
  s = s.replace('uBe={flow:apliDeudasFlow}', 'apliDeudasBp={flow:apliDeudasFlow}')
  s = s.replace('Q=$z(uBe),De=Q.nodes,Ce=Q.connections', 'Q=$z(apliDeudasBp),De=Q.nodes,Ce=Q.connections')

  if (s.includes('dBe=[{id:"asist-entrada"') || s.includes('uBe={flow:dBe}') || s.includes('$z(uBe)')) {
    throw new Error('rename incomplete in ' + file)
  }
  if (s.includes('dBe=async')) {
    console.log('ok: original dBe async still present')
  }

  fs.writeFileSync(file, s)
  console.log('fixed', file)
  console.log('  apliDeudasFlow', s.includes('apliDeudasFlow=[{id:"asist-entrada"'))
  console.log('  apliDeudasBp', s.includes('apliDeudasBp={flow:apliDeudasFlow}'))
  console.log('  $z(apliDeudasBp)', s.includes('$z(apliDeudasBp)'))
}
