import fs from 'fs'
const dir = 'C:/Users/Marihuana/Downloads/Apli/dist/assets/'
for (const f of ['presentacion-ventas.js', 'factura-page.js', 'boleta-page.js']) {
  const s = fs.readFileSync(dir + f, 'utf8')
  console.log(f, {
    hidden: s.includes('data-apli-hidden'),
    overlay: s.includes('apli-overlay'),
    displayNone: s.includes("display = 'none'") || s.includes('display="none"') || s.includes("style.display='none'") || s.includes('style.display = "none"'),
  })
  const i = s.indexOf('data-apli-hidden')
  if (i >= 0) console.log(s.slice(i - 80, i + 200))
}
