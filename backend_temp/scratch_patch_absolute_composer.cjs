const fs = require('fs')

const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js',
]

const patches = [
  // Root: relative + padding-bottom so absolute composer has room; keep overflow hidden on messages not needed on root if composer absolute
  [
    'flex flex-col flex-1 min-h-0 h-full overflow-hidden max-w-5xl mx-auto relative transition-all duration-300 apli-pix-pro-root',
    'flex flex-col flex-1 min-h-0 h-full overflow-hidden max-w-5xl mx-auto relative pb-24 transition-all duration-300 apli-pix-pro-root',
  ],
  // Composer: absolute al fondo del panel — IMPOSIBLE que overflow lo recorte "hacia abajo"
  [
    'mt-auto px-4 pb-4 w-full flex-shrink-0 apli-pix-composer-foot',
    'absolute bottom-0 left-0 right-0 px-4 pb-4 pt-2 w-full z-30 apli-pix-composer-foot',
  ],
  // Messages: padding bottom so content no queda bajo la barra
  [
    'flex-1 overflow-y-auto px-4 pb-4 min-h-0 scrollbar-none',
    'flex-1 overflow-y-auto px-4 pb-28 min-h-0 scrollbar-none',
  ],
]

for (const p of paths) {
  let s = fs.readFileSync(p, 'utf8')
  let n = 0
  for (const [a, b] of patches) {
    if (!s.includes(a)) {
      console.log('MISSING', p.split('/').pop(), a.slice(0, 60))
      continue
    }
    s = s.split(a).join(b)
    n++
  }
  fs.writeFileSync(p, s)
  console.log('patched', p.split('/').pop(), n, '/3')
  console.log(
    'check',
    s.includes('absolute bottom-0 left-0 right-0'),
    s.includes('pb-28 min-h-0'),
    s.includes('pb-24 transition-all')
  )
}
