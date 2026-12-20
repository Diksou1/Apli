const fs = require('fs');

function edit(path, fn) {
  const raw = fs.readFileSync(path, 'utf8');
  const crlf = raw.includes('\r\n');
  const out = fn(raw.replace(/\r\n/g, '\n'));
  fs.writeFileSync(path, crlf ? out.replace(/\n/g, '\r\n') : out);
}

// 1) Bundles: auto-scroll del chat chico solo dentro de la lista de mensajes
const OLD = '(x=m.current)==null||x.scrollIntoView({behavior:b?"auto":"smooth"})';
const NEW =
  '(x=m.current)==null||(x=x.closest(".overflow-y-auto"))&&x.scrollTo({top:x.scrollHeight,behavior:b?"auto":"smooth"})';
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
  console.log(f.split('/').slice(-3).join('/'), 'replaced', count);
}

// 2) pix-audio-msg: si el panel quedó desplazado por dentro, volverlo a 0
edit('C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js', (a) => {
  a = a.replace(
    /if \(window\.__apliPixAudioMsgV\d+\) return\n  window\.__apliPixAudioMsgV\d+ = true\n  for \(var _av = 1; _av <= \d+; _av\+\+\) window\['__apliPixAudioMsgV' \+ _av\] = true/,
    "if (window.__apliPixAudioMsgV45) return\n  window.__apliPixAudioMsgV45 = true\n  for (var _av = 1; _av <= 44; _av++) window['__apliPixAudioMsgV' + _av] = true"
  );
  const anchor = "      panel.classList.add('apli-pix-float-panel')\n";
  if (!a.includes(anchor)) throw new Error('flush anchor missing');
  a = a.replace(anchor, anchor + "      if (panel.scrollTop > 0) panel.scrollTop = 0\n");
  return a;
});
fs.copyFileSync(
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/pix-audio-msg.js'
);
new Function(fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js', 'utf8'));
console.log('audio syntax ok');

for (const html of [
  'C:/Users/Marihuana/Downloads/Apli/dist/index.html',
  'C:/Users/Marihuana/Downloads/Apli/public/index.html',
]) {
  let h = fs.readFileSync(html, 'utf8');
  h = h.replace(/index-apli-main-classic\.js\?v=erp\d+/g, 'index-apli-main-classic.js?v=erp44');
  h = h.replace(/pix-audio-msg\.js\?v=\d+/g, 'pix-audio-msg.js?v=45');
  fs.writeFileSync(html, h);
  console.log('html', h.includes('erp44'), h.includes('pix-audio-msg.js?v=45'));
}
