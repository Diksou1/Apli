/**
 * IMPORTANTE: no reemplazar dist/assets/index-apli-main.js con un `npm run build`
 * crudo — el bundle Vite de src pierde el motor PIX (variables / __apliPixDone) y el tab IDST.
 *
 * Flujo seguro:
 * 1) npm run build  → genera UI nueva en dist/assets/index-XXXX.js
 * 2) NO copiar ese archivo encima de index-apli-main.js hasta re-inyectar PIX
 * 3) Preferir partir de public/assets/index-apli-main.js (tiene PIX+IDST) y aplicar
 *    parches quirúrgicos, O restaurar desde public después del build.
 *
 * Este script restaura PIX+IDST desde public y deja listo el HTML en ?v=24+.
 */
import fs from 'fs'

const src = 'public/assets/index-apli-main.js'
const dst = 'dist/assets/index-apli-main.js'
if (!fs.existsSync(src)) throw new Error('missing ' + src)
fs.copyFileSync(src, dst)
const html = fs.readFileSync('dist/index.html', 'utf8')
const next = html
  .replace(/index-apli-main\.js\?v=\d+/, 'index-apli-main.js?v=24')
  .replace(/pix-voice\.js\?v=\d+/, 'pix-voice.js?v=4')
if (!next.includes('pix-welcome.js')) {
  console.warn('Add pix-welcome.js script tag manually if missing')
}
fs.writeFileSync('dist/index.html', next.includes('pix-welcome') ? next : html)
const body = fs.readFileSync(dst, 'utf8')
console.log({
  pixEngine: body.includes('__apliPixDone'),
  idst: body.includes('IDST'),
  size: body.length
})
