import fs from 'fs'

function bump(p) {
  let h = fs.readFileSync(p, 'utf8')
  h = h.replace(/presentacion-ventas\.js\?v=\d+/, 'presentacion-ventas.js?v=14')
  h = h.replace(/apli-orders\.js\?v=\d+/, 'apli-orders.js?v=3')
  h = h.replace(/index-apli-main\.js\?v=\d+/, 'index-apli-main.js?v=78')
  fs.writeFileSync(p, h)
  console.log('bumped', p)
  console.log('pres', (h.match(/presentacion-ventas\.js\?v=[^\"']+/) || [])[0])
  console.log('orders', (h.match(/apli-orders\.js\?v=[^\"']+/) || [])[0])
}

bump('C:/Users/Marihuana/Downloads/Apli/dist/index.html')
bump('C:/Users/Marihuana/Downloads/Apli/public/index.html')
