const fs = require('fs');
const SRC = 'C:/Users/Marihuana/Downloads/Apli/public/assets/pix-audio-msg.js';
const DST = 'C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js';

const raw = fs.readFileSync(SRC, 'utf8');
if (raw !== fs.readFileSync(DST, 'utf8')) throw new Error('public y dist difieren');
const crlf = raw.includes('\r\n');
let a = raw.replace(/\r\n/g, '\n');

function rep(oldStr, newStr, label) {
  const n = a.split(oldStr).length - 1;
  if (n !== 1) throw new Error(label + ': esperaba 1 coincidencia, hay ' + n);
  a = a.replace(oldStr, newStr);
}

rep(
  "if (window.__apliPixAudioMsgV46) return\n  window.__apliPixAudioMsgV46 = true\n  for (var _av = 1; _av <= 45; _av++)",
  "if (window.__apliPixAudioMsgV47) return\n  window.__apliPixAudioMsgV47 = true\n  for (var _av = 1; _av <= 46; _av++)",
  'version'
);

// Comparación tolerante: sin mayúsculas, tildes ni signos
rep(
  `  function keysMatch(a, b) {
    var ka = textKey(a)
    var kb = textKey(b)
    if (!ka || !kb) return false
    if (ka === kb) return true`,
  `  function looseKey(t) {
    var k = textKey(t).toLowerCase()
    try { k = k.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '') } catch (eN) {}
    return k.replace(/[^a-z0-9]+/g, ' ').replace(/\\s+/g, ' ').trim()
  }

  function keysMatch(a, b) {
    var ka = textKey(a)
    var kb = textKey(b)
    if (!ka || !kb) return false
    if (ka === kb) return true
    var la = looseKey(a)
    var lb = looseKey(b)
    if (la && la === lb) return true
    if (la && lb) {
      var ls = la.length < lb.length ? la : lb
      var ll = la.length < lb.length ? lb : la
      if (ls.length > 3 && ll.indexOf(ls) === 0 && ll.length - ls.length <= 12) return true
    }`,
  'keysMatch'
);

// Espejo: si otro chat ya tiene el player de este mensaje, reutilizar ese audio
rep(
  `  function restoreAudioOnRows(rows) {`,
  `  function mirrorClip(row, role, text) {
    try {
      var myScroller = row.closest('.overflow-y-auto')
      var wraps = document.querySelectorAll('[data-apli-audio-wrap^="' + role + ':"]')
      for (var i = wraps.length - 1; i >= 0; i--) {
        var w = wraps[i]
        if (w.closest('.overflow-y-auto') === myScroller) continue
        var au = w.querySelector('audio')
        var src = au && (au.getAttribute('src') || au.src)
        if (!src) continue
        var prev = w.previousElementSibling
        var tr = (prev && prev.getAttribute && prev.getAttribute('data-apli-audio-transcript')) || ''
        if (!tr) {
          var p = w.querySelector('.apli-pix-audio-tr p')
          tr = p ? String(p.textContent || '') : ''
        }
        if (!tr || !keysMatch(tr, text)) continue
        if (/^(data:|https?:)/i.test(src)) persistClip(role, tr, src)
        return { audioDataUrl: src, text: tr, key: w.getAttribute('data-apli-audio-key') || textKey(tr) }
      }
    } catch (eM) {}
    return null
  }

  function restoreAudioOnRows(rows) {`,
  'mirrorClip'
);

rep(
  `      var clip = lookupClip(role, raw)
      if (!clip || !clip.audioDataUrl) continue`,
  `      var clip = lookupClip(role, raw)
      if (!clip || !clip.audioDataUrl) clip = mirrorClip(row, role, raw)
      if (!clip || !clip.audioDataUrl) continue`,
  'restore mirror'
);

// Detección del panel flotante sin depender del <h3>
rep(
  `      return box
    }
    return null
  }

  function inPixAudioContext() {`,
  `      return box
    }
    var fx = document.querySelectorAll('div.fixed')
    for (var f = 0; f < fx.length; f++) {
      var el = fx[f]
      if (!el.querySelector('.overflow-y-auto')) continue
      if (String(el.textContent || '').indexOf('Cerebro del Sistema') === -1) continue
      if (el.closest('.apli-pix-pro-root')) continue
      var cs = window.getComputedStyle(el)
      if (cs.display === 'none' || cs.visibility === 'hidden') continue
      return el
    }
    return null
  }

  function inPixAudioContext() {`,
  'floatingPanel fallback'
);

// Diagnóstico en consola: __apliPixAudioDiag()
rep(
  `  // Solo agrega players faltantes (no reescribe Firestore ni remonta React)`,
  `  window.__apliPixAudioDiag = function () {
    var out = { v: 47, ctx: inPixAudioContext(), clips: state.storeCache.length, roots: [] }
    allRoots().forEach(function (root) {
      var info = { floating: !!root.closest('.fixed') || root.classList.contains('fixed'), rows: [] }
      messageRows(root).forEach(function (row) {
        var role = isUserRow(row) ? 'user' : 'assistant'
        var body = findBubbleTextNode(row)
        var t = stripClock((body || row).innerText || '')
        info.rows.push({
          role: role,
          text: t.slice(0, 60),
          audio: rowHasAudio(row, role),
          clip: !!lookupClip(role, t),
          mirror: !!mirrorClip(row, role, t)
        })
      })
      out.roots.push(info)
    })
    console.log(JSON.stringify(out, null, 1))
    return out
  }

  // Solo agrega players faltantes (no reescribe Firestore ni remonta React)`,
  'diag'
);

// El guardián corre aunque el caché esté vacío (el espejo no depende del caché)
rep(
  `    if (state.storeCache && state.storeCache.length) restoreAllAudioNow()
  }, 1500)`,
  `    restoreAllAudioNow()
  }, 1500)`,
  'guardian'
);

const out = crlf ? a.replace(/\n/g, '\r\n') : a;
new Function(out);
fs.writeFileSync(SRC, out);
fs.writeFileSync(DST, out);
console.log('pix-audio-msg V47 ok, syntax ok');

for (const html of [
  'C:/Users/Marihuana/Downloads/Apli/dist/index.html',
  'C:/Users/Marihuana/Downloads/Apli/public/index.html',
]) {
  let h = fs.readFileSync(html, 'utf8');
  h = h.replace(/pix-audio-msg\.js\?v=\d+/g, 'pix-audio-msg.js?v=47');
  fs.writeFileSync(html, h);
  console.log('html', h.includes('pix-audio-msg.js?v=47'));
}
