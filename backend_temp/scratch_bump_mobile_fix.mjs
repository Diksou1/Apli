import fs from 'fs'

function bump(p) {
  let h = fs.readFileSync(p, 'utf8')
  h = h.replace('index.css?v=apli-tab-blue-1', 'index.css?v=mobile-fix-2')
  h = h.replace('apli-orders.js?v=1', 'apli-orders.js?v=2')
  h = h.replace('index-apli-main.js?v=76', 'index-apli-main.js?v=77')
  fs.writeFileSync(p, h)
  console.log('bumped', p)
}

bump('C:/Users/Marihuana/Downloads/Apli/dist/index.html')
bump('C:/Users/Marihuana/Downloads/Apli/public/index.html')

const main = 'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js'
let s = fs.readFileSync(main, 'utf8')
const old = 'max-width","100vw"'
const neu = 'max-width","100%"'
if (s.includes(old)) {
  s = s.split(old).join(neu)
  fs.writeFileSync(main, s)
  fs.copyFileSync(main, 'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js')
  console.log('patched main 100vw')
} else {
  console.log('main 100vw pattern miss', s.includes('100vw'))
}
