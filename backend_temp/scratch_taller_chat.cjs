const fs = require('fs');

const bundles = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
];

for (const f of bundles) {
  let s = fs.readFileSync(f, 'utf8');
  const n1 = (s.match(/h-\[420px\] w-\[400px\]/g) || []).length;
  s = s.replace(/h-\[420px\] w-\[400px\]/g, 'h-[580px] w-[400px]');
  fs.writeFileSync(f, s);
  console.log(f.split('/').pop(), 'replaced', n1, 'now580', s.includes('h-[580px] w-[400px]'));
}

// pix-audio flush + CSS
for (const p of [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/pix-audio-msg.js',
]) {
  let a = fs.readFileSync(p, 'utf8');
  a = a.replace(
    /if \(window\.__apliPixAudioMsgV\d+\) return\n  window\.__apliPixAudioMsgV\d+ = true\n  for \(var _av = 1; _av <= \d+; _av\+\+\) window\['__apliPixAudioMsgV' \+ _av\] = true/,
    "if (window.__apliPixAudioMsgV40) return\n  window.__apliPixAudioMsgV40 = true\n  for (var _av = 1; _av <= 39; _av++) window['__apliPixAudioMsgV' + _av] = true"
  );
  a = a.replace(/height:420px/g, 'height:580px');
  a = a.replace(/'420px'/g, "'580px'");
  a = a.replace(/"420px"/g, '"580px"');
  fs.writeFileSync(p, a);
  console.log('audio', p.split('/').pop(), 'V40', a.includes('V40'), '580', a.includes('height:580px'));
}

for (const html of [
  'C:/Users/Marihuana/Downloads/Apli/dist/index.html',
  'C:/Users/Marihuana/Downloads/Apli/public/index.html',
]) {
  let h = fs.readFileSync(html, 'utf8');
  h = h.replace(/index-apli-main-classic\.js\?v=erp\d+/g, 'index-apli-main-classic.js?v=erp40');
  h = h.replace(/pix-audio-msg\.js\?v=\d+/g, 'pix-audio-msg.js?v=40');
  fs.writeFileSync(html, h);
  console.log('html', html.includes('dist') ? 'dist' : 'public', h.includes('erp40'));
}
