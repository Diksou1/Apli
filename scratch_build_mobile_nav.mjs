import fs from 'fs'
import { execSync } from 'child_process'

const bakHtml = 'dist_backup_pre_react_facturacion_20260825-124329/index.html'
const exportSrc = 'dist_backup_pre_react_facturacion_20260825-124329/assets/dashboard-export.js'

execSync('npm run build', { stdio: 'inherit' })

const builtJs = fs.readdirSync('dist/assets').find((f) => /^index-[A-Za-z0-9_-]+\.js$/.test(f) && f !== 'index-apli-main.js')
if (!builtJs) throw new Error('built index-*.js not found')
fs.copyFileSync(`dist/assets/${builtJs}`, 'dist/assets/index-apli-main.js')

let html = fs.readFileSync(bakHtml, 'utf8')
for (const name of ['apli-watch.js', 'apli-orders.js', 'plantillas-factura-visual.js', 'presentacion-ventas.js', 'boleta-nav.js', 'boleta-page.js', 'factura-page.js', 'sidebar-one-active.js']) {
  html = html.replace(new RegExp(`\\s*<script src="/assets/${name.replace('.', '\\.')}[^"]*"><\\/script>`, 'g'), '')
}
html = html.replace(/src="\/assets\/index-apli-main\.js\?v=\d+"/, 'src="/assets/index-apli-main.js?v=19"')
html = html.replace(/href="\/assets\/index\.css\?[^\"]*"/, 'href="/assets/index.css?mobile-nav-1"')
fs.writeFileSync('dist/index.html', html)

for (const f of ['factura-page.js', 'boleta-page.js', 'boleta-nav.js', 'factura-solo-facturas.js']) {
  fs.writeFileSync(`dist/assets/${f}`, '/* disabled */\n(function(){})()\n')
}

fs.copyFileSync(exportSrc, 'dist/assets/dashboard-export.js')
fs.mkdirSync('public/assets', { recursive: true })
fs.copyFileSync(exportSrc, 'public/assets/dashboard-export.js')

const main = fs.readFileSync('dist/assets/index-apli-main.js', 'utf8')
console.log('ok', builtJs, {
  Cambiar: main.includes('Cambiar cuenta'),
  VentasNav: main.includes('Cotización'),
  bottomNav: main.includes('mobile-bottom-nav'),
  Viendo: main.includes('Viendo:'),
})
