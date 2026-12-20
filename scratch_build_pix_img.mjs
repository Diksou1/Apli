import fs from 'fs'
import { execSync } from 'child_process'

const bakHtml = 'dist_backup_pre_react_facturacion_20260825-124329/index.html'
const exportSrc = 'dist_backup_pre_react_facturacion_20260825-124329/assets/dashboard-export.js'
const pixSrc = 'dist_backup_pre_react_facturacion_20260825-124329/assets'

execSync('npm run build', { stdio: 'inherit' })

const builtJs = fs.readdirSync('dist/assets').find((f) => /^index-[A-Za-z0-9_-]+\.js$/.test(f) && f !== 'index-apli-main.js')
if (!builtJs) throw new Error('built index-*.js not found')
fs.copyFileSync(`dist/assets/${builtJs}`, 'dist/assets/index-apli-main.js')

let html = fs.readFileSync(bakHtml, 'utf8')
for (const name of ['apli-watch.js', 'apli-orders.js', 'plantillas-factura-visual.js', 'presentacion-ventas.js', 'boleta-nav.js', 'boleta-page.js', 'factura-page.js', 'sidebar-one-active.js']) {
  html = html.replace(new RegExp(`\\s*<script src="/assets/${name.replace('.', '\\.')}[^"]*"><\\/script>`, 'g'), '')
}
html = html.replace(/src="\/assets\/index-apli-main\.js\?v=\d+"/, 'src="/assets/index-apli-main.js?v=23"')
html = html.replace(/href="\/assets\/index\.css\?[^\"]*"/, 'href="/assets/index.css?pix-img-1"')
fs.writeFileSync('dist/index.html', html)

for (const f of ['factura-page.js', 'boleta-page.js', 'boleta-nav.js', 'factura-solo-facturas.js']) {
  fs.writeFileSync(`dist/assets/${f}`, '/* disabled */\n(function(){})()\n')
}
fs.copyFileSync(exportSrc, 'dist/assets/dashboard-export.js')

for (const f of ['PIX-FELIZ.png', 'PIX-GUINO.png', 'PIX-CARGANDO.png', 'PIX-SORPRENDIDO.png', 'PIX-CANSADO.png', 'PIX-SUENO.png', 'PIX-A_LA_ORDEN.png', 'aplichat_icon.png']) {
  fs.copyFileSync(`${pixSrc}/${f}`, `dist/assets/${f}`)
  fs.mkdirSync('public/assets', { recursive: true })
  fs.copyFileSync(`${pixSrc}/${f}`, `public/assets/${f}`)
}

const main = fs.readFileSync('dist/assets/index-apli-main.js', 'utf8')
const hasPixAsset = fs.readdirSync('dist/assets').some((f) => f.includes('PIX-FELIZ') || f.startsWith('PIX-'))
console.log('ok', builtJs, { hasPixAsset, mentionsPix: main.includes('PIX-FELIZ') || /PIX-FELIZ/.test(main) })
