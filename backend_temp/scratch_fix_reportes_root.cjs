const fs = require('fs');

function edit(path, fn) {
  const raw = fs.readFileSync(path, 'utf8');
  const crlf = raw.includes('\r\n');
  const out = fn(raw.replace(/\r\n/g, '\n'));
  fs.writeFileSync(path, crlf ? out.replace(/\n/g, '\r\n') : out);
}

// 1) pix-audio-msg: nunca limpiar estilos del root del chat ni del panel flotante
edit('C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js', (a) => {
  a = a.replace(
    /if \(window\.__apliPixAudioMsgV\d+\) return\n  window\.__apliPixAudioMsgV\d+ = true\n  for \(var _av = 1; _av <= \d+; _av\+\+\) window\['__apliPixAudioMsgV' \+ _av\] = true/,
    "if (window.__apliPixAudioMsgV44) return\n  window.__apliPixAudioMsgV44 = true\n  for (var _av = 1; _av <= 43; _av++) window['__apliPixAudioMsgV' + _av] = true"
  );
  const old = `    ;[row, host, host && host.parentElement].forEach(function (el) {
      if (!el) return
      restoreCollapsedEl(el)`;
  const neu = `    ;[row, host, host && host.parentElement].forEach(function (el) {
      if (!el) return
      if (isChatContainer(el)) return
      restoreCollapsedEl(el)`;
  if (!a.includes(old)) throw new Error('forceShowComposer anchor missing');
  a = a.replace(old, neu);

  const fnAnchor = '  function forceShowComposer() {';
  a = a.replace(
    fnAnchor,
    `  function isChatContainer(el) {
    if (!el || !el.classList) return false
    if (el.classList.contains('apli-pix-pro-root')) return true
    if (el.querySelector && el.querySelector('.apli-pix-pro-root')) return true
    if (el.classList.contains('fixed')) return true
    return false
  }

` + fnAnchor
  );
  return a;
});
fs.copyFileSync(
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/pix-audio-msg.js'
);

// 2) composer-fix: recalcular altura del root siempre (no solo al cargar)
edit('C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-composer-fix.js', (c) => {
  const oldFit = `  function fitRoot(root) {
    var top = root.getBoundingClientRect().top
    var h = Math.floor(window.innerHeight - top - 8)
    if (h < 280) h = 280
    var cap = Math.floor(window.innerHeight * 0.92)
    if (h > cap) h = cap
    if (Math.abs(h - lastH) < 2 && root.style.height === h + 'px') return`;
  const newFit = `  function fitRoot(root) {
    var top = Math.max(0, root.getBoundingClientRect().top)
    var h = Math.floor(window.innerHeight - top - 8)
    if (h < 280) h = 280
    if (Math.abs(h - lastH) < 2 && root.style.height === h + 'px' && root.style.maxHeight === h + 'px') return`;
  if (!c.includes(oldFit)) throw new Error('fitRoot anchor missing');
  c = c.replace(oldFit, newFit);

  const oldKeep = `    var el = document.getElementById('apli-pix-rescue-composer')
    if (!el || el.parentElement !== root || el.style.display === 'none') {
      tick()
    }
    syncChatUserAvatars()
  }, 1200)`;
  const newKeep = `    var el = document.getElementById('apli-pix-rescue-composer')
    if (!el || el.parentElement !== root || el.style.display === 'none') {
      tick()
    } else {
      fitRoot(root)
    }
    syncChatUserAvatars()
  }, 500)`;
  if (!c.includes(oldKeep)) throw new Error('keepalive anchor missing');
  c = c.replace(oldKeep, newKeep);
  c = c.replace(/PIX composer-fix v\d+/, 'PIX composer-fix v21');
  return c;
});
fs.copyFileSync(
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-composer-fix.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/pix-composer-fix.js'
);

for (const html of [
  'C:/Users/Marihuana/Downloads/Apli/dist/index.html',
  'C:/Users/Marihuana/Downloads/Apli/public/index.html',
]) {
  let h = fs.readFileSync(html, 'utf8');
  h = h.replace(/pix-audio-msg\.js\?v=\d+/g, 'pix-audio-msg.js?v=44');
  h = h.replace(/pix-composer-fix\.js\?v=\d+/g, 'pix-composer-fix.js?v=21');
  fs.writeFileSync(html, h);
  console.log('html', h.includes('pix-audio-msg.js?v=44'), h.includes('pix-composer-fix.js?v=21'));
}

// syntax check
for (const f of ['pix-audio-msg.js', 'pix-composer-fix.js']) {
  new Function(fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/' + f, 'utf8'));
  console.log('syntax ok', f);
}
