const fs = require('fs')

const paths = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js',
]

// Volver al layout ORIGINAL estable (pre-parches absolutos / pb-24 / flex-1 h-full)
const patches = [
  [
    'flex flex-col flex-1 min-h-0 h-full overflow-hidden max-w-5xl mx-auto relative pb-24 transition-all duration-300 apli-pix-pro-root',
    'flex flex-col h-[calc(100vh-100px)] max-w-5xl mx-auto relative transition-all duration-300 apli-pix-pro-root',
  ],
  [
    'absolute bottom-0 left-0 right-0 px-4 pb-4 pt-2 w-full z-30 apli-pix-composer-foot',
    'mt-auto px-4 pb-4 w-full flex-shrink-0 apli-pix-composer-foot',
  ],
  [
    'flex-1 overflow-y-auto px-4 pb-28 min-h-0 scrollbar-none',
    'flex-1 overflow-y-auto px-4 pb-4 min-h-0 scrollbar-none',
  ],
  // por si quedó w-full max-w-full del widen — dejar max-w-3xl original del composer
  [
    'apli-pix-composer-foot",children:a.jsxs("div",{className:"w-full max-w-full relative group"',
    'apli-pix-composer-foot",children:a.jsxs("div",{className:"max-w-3xl mx-auto relative group"',
  ],
]

for (const p of paths) {
  let s = fs.readFileSync(p, 'utf8')
  let n = 0
  for (const [a, b] of patches) {
    if (s.includes(a)) {
      s = s.split(a).join(b)
      n++
      console.log('ok', a.slice(0, 50))
    } else {
      console.log('skip missing', a.slice(0, 50))
      // show nearby
      if (a.includes('apli-pix-pro-root')) {
        const m = s.match(/flex flex-col[^"]*apli-pix-pro-root/)
        console.log('  current root:', m && m[0])
      }
      if (a.includes('composer-foot')) {
        const m = s.match(/[^"]*apli-pix-composer-foot/)
        console.log('  current foot:', m && m[0])
      }
    }
  }
  fs.writeFileSync(p, s)
  console.log('file', p.split('/').pop(), 'applied', n)
  console.log(
    'final root',
    (s.match(/className:"[^"]*apli-pix-pro-root/) || [])[0]
  )
  console.log(
    'final foot',
    (s.match(/className:"[^"]*apli-pix-composer-foot/) || [])[0]
  )
}
