const fs = require('fs');
const SRC = 'C:/Users/Marihuana/Downloads/Apli/public/assets/pix-audio-msg.js';
const DST = 'C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js';

const raw = fs.readFileSync(SRC, 'utf8');
if (raw !== fs.readFileSync(DST, 'utf8')) throw new Error('public y dist difieren; revisar antes de parchear');
const crlf = raw.includes('\r\n');
let a = raw.replace(/\r\n/g, '\n');

function rep(oldStr, newStr, label) {
  const n = a.split(oldStr).length - 1;
  if (n !== 1) throw new Error(label + ': esperaba 1 coincidencia, hay ' + n);
  a = a.replace(oldStr, newStr);
}

a = a.replace(
  /if \(window\.__apliPixAudioMsgV\d+\) return\n  window\.__apliPixAudioMsgV\d+ = true\n  for \(var _av = 1; _av <= \d+; _av\+\+\) window\['__apliPixAudioMsgV' \+ _av\] = true/,
  "if (window.__apliPixAudioMsgV46) return\n  window.__apliPixAudioMsgV46 = true\n  for (var _av = 1; _av <= 45; _av++) window['__apliPixAudioMsgV' + _av] = true"
);

// 1) IDs de wrap separados por chat (flotante vs pantalla completa)
rep(
  `  function activeRoot() {`,
  `  function wrapIdFor(role, key, row) {
    var scope = row && row.closest && row.closest('.fixed') ? 'f' : 'p'
    return 'apli-aud-wrap-' + scope + '-' + role + '-' + String(key || '').slice(0, 24)
  }

  /** Todos los chats PIX visibles: pantalla completa y flotante pueden coexistir */
  function allRoots() {
    var roots = []
    if (onReportesIa()) {
      var pro = document.querySelector('.apli-pix-pro-root')
      if (pro) roots.push(pro)
    }
    var fp = floatingPanel()
    if (fp && roots.indexOf(fp) < 0) roots.push(fp)
    return roots
  }

  function activeRoot() {`,
  'activeRoot'
);

rep(
  `      var byId = document.getElementById('apli-aud-wrap-' + role + '-' + key.slice(0, 24))`,
  `      var byId = document.getElementById(wrapIdFor(role, key, row))`,
  'rowHasAudio id'
);
rep(
  `      var wrap = document.getElementById('apli-aud-wrap-' + role + '-' + key.slice(0, 24))`,
  `      var wrap = document.getElementById(wrapIdFor(role, key, row))`,
  'rehome id'
);
rep(
  `    var wrapId = 'apli-aud-wrap-' + wantRole + '-' + key.slice(0, 24)`,
  `    var wrapId = wrapIdFor(wantRole, key, row)`,
  'attach id'
);
rep(
  `    var wrapId = 'apli-aud-wrap-assistant-' + key.slice(0, 24)`,
  `    var wrapId = wrapIdFor('assistant', key, bot)`,
  'synth id'
);

// Un wrap existente solo se reutiliza si pertenece al mismo chat que la fila
rep(
  `    var existing = document.getElementById(wrapId)
    if (!existing && row.nextElementSibling`,
  `    var existing = document.getElementById(wrapId)
    if (existing && existing.closest('.overflow-y-auto') !== row.closest('.overflow-y-auto')) existing = null
    if (!existing && row.nextElementSibling`,
  'attach existing scope'
);

// 2) Restaurar en TODOS los chats
rep(
  `    try {
      var root = activeRoot()
      if (!root) return
      var rows = messageRows(root)
      if (!rows.length) return
      restoreAudioOnRows(rows)
    } catch (eR) {`,
  `    try {
      allRoots().forEach(function (root) {
        var rows = messageRows(root)
        if (rows.length) restoreAudioOnRows(rows)
      })
    } catch (eR) {`,
  'restoreAll roots'
);

rep(
  `  function syncAudioBubbles() {
    if (!inPixAudioContext()) return
    var root = activeRoot()
    if (!root) return
    var rows = messageRows(root)

    restoreAudioOnRows(rows)
`,
  `  function syncAudioBubbles() {
    if (!inPixAudioContext()) return
    allRoots().forEach(function (r0) {
      if (r0 !== activeRoot()) restoreAudioOnRows(messageRows(r0))
    })
    var root = activeRoot()
    if (!root) return
    var rows = messageRows(root)

    restoreAudioOnRows(rows)
`,
  'sync roots'
);

// 3) Guardián: cada 1.5 s, todo mensaje con audio guardado debe tener su player
rep(
  `  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { scan(); a2aTick() })`,
  `  // Solo agrega players faltantes (no reescribe Firestore ni remonta React)
  setInterval(function () {
    if (state.storeCache && state.storeCache.length) restoreAllAudioNow()
  }, 1500)

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { scan(); a2aTick() })`,
  'guardian interval'
);

const out = crlf ? a.replace(/\n/g, '\r\n') : a;
new Function(out);
fs.writeFileSync(SRC, out);
fs.writeFileSync(DST, out);
console.log('pix-audio-msg V46 ok, syntax ok');

for (const html of [
  'C:/Users/Marihuana/Downloads/Apli/dist/index.html',
  'C:/Users/Marihuana/Downloads/Apli/public/index.html',
]) {
  let h = fs.readFileSync(html, 'utf8');
  h = h.replace(/pix-audio-msg\.js\?v=\d+/g, 'pix-audio-msg.js?v=46');
  fs.writeFileSync(html, h);
  console.log('html', h.includes('pix-audio-msg.js?v=46'));
}
