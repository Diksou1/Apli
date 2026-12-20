import fs from 'fs'

const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
]

for (const p of paths) {
  if (!fs.existsSync(p)) {
    console.log('skip', p)
    continue
  }
  let s = fs.readFileSync(p, 'utf8')
  const before = (s.match(/children:"Iconos"/g) || []).length

  // Exact register heading (Pacifico / Iconos)
  const oldH1 =
    'a.jsx("h1",{className:"text-4xl text-white tracking-wide drop-shadow-md italic",style:{fontFamily:"\'Pacifico\', cursive"},children:"Iconos"})'
  const newH1 =
    'a.jsx("h1",{className:"text-4xl text-white tracking-wide drop-shadow-md font-bold",children:"Apli"})'

  let n = 0
  if (s.includes(oldH1)) {
    s = s.split(oldH1).join(newH1)
    n++
  }

  // Fallback: Iconos immediately before Escala tus ventas
  const needle =
    'children:"Iconos"})]}),a.jsxs("h2",{className:"text-4xl font-extrabold leading-tight mb-6",children:["Escala tus ventas."'
  const repl =
    'children:"Apli"})]}),a.jsxs("h2",{className:"text-4xl font-extrabold leading-tight mb-6",children:["Escala tus ventas."'
  if (s.includes(needle)) {
    s = s.split(needle).join(repl)
    n++
  }

  s = s.replace(
    'alt:"Icono",className:"w-full h-full object-contain drop-shadow-xl"',
    'alt:"Apli",className:"w-full h-full object-contain drop-shadow-xl"'
  )

  fs.writeFileSync(p, s)
  const after = (s.match(/children:"Iconos"/g) || []).length
  const snipIdx = s.indexOf('Escala tus ventas')
  const snip = snipIdx >= 0 ? s.slice(Math.max(0, snipIdx - 120), snipIdx + 40) : ''
  console.log(p, { before, after, replacements: n, snip })
}
