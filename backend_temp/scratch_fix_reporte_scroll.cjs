const fs = require('fs');

function edit(path, fn) {
  const raw = fs.readFileSync(path, 'utf8');
  const crlf = raw.includes('\r\n');
  const out = fn(raw.replace(/\r\n/g, '\n'));
  fs.writeFileSync(path, crlf ? out.replace(/\n/g, '\r\n') : out);
}

// 1) Bundles: ReporteIA auto-scroll solo dentro del contenedor de mensajes
const OLD = '(f=l.current)==null||f.scrollIntoView({behavior:h?"auto":"smooth"})';
const NEW =
  '(f=l.current)==null||(f=f.closest(".overflow-y-auto"))&&f.scrollTo({top:f.scrollHeight,behavior:h?"auto":"smooth"})';
for (const f of [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
]) {
  let s = fs.readFileSync(f, 'utf8');
  const count = s.split(OLD).length - 1;
  s = s.split(OLD).join(NEW);
  fs.writeFileSync(f, s);
  console.log(f.split('/').slice(-2).join('/'), 'replaced', count, 'hasNew', s.includes(NEW));
}

// 2) composer-fix: en /reportes/ia la página no debe quedar desplazada
edit('C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-composer-fix.js', (c) => {
  const oldFit = `  function fitRoot(root) {
    var top = Math.max(0, root.getBoundingClientRect().top)`;
  const newFit = `  function unscrollAncestors(root) {
    var el = root.parentElement
    while (el && el !== document.documentElement) {
      if (el.scrollTop > 0) el.scrollTop = 0
      el = el.parentElement
    }
    if (window.scrollY > 0) window.scrollTo(0, 0)
  }

  function fitRoot(root) {
    unscrollAncestors(root)
    var top = Math.max(0, root.getBoundingClientRect().top)`;
  if (!c.includes(oldFit)) throw new Error('fitRoot anchor missing');
  c = c.replace(oldFit, newFit);
  c = c.replace(/PIX composer-fix v\d+/, 'PIX composer-fix v22');
  return c;
});
fs.copyFileSync(
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-composer-fix.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/pix-composer-fix.js'
);
new Function(fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-composer-fix.js', 'utf8'));
console.log('composer syntax ok');

for (const html of [
  'C:/Users/Marihuana/Downloads/Apli/dist/index.html',
  'C:/Users/Marihuana/Downloads/Apli/public/index.html',
]) {
  let h = fs.readFileSync(html, 'utf8');
  h = h.replace(/index-apli-main-classic\.js\?v=erp\d+/g, 'index-apli-main-classic.js?v=erp43');
  h = h.replace(/pix-composer-fix\.js\?v=\d+/g, 'pix-composer-fix.js?v=22');
  fs.writeFileSync(html, h);
  console.log('html', h.includes('erp43'), h.includes('pix-composer-fix.js?v=22'));
}
