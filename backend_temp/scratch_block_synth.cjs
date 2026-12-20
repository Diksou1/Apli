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
  "if (window.__apliPixAudioMsgV47) return\n  window.__apliPixAudioMsgV47 = true\n  for (var _av = 1; _av <= 46; _av++) window['__apliPixAudioMsgV' + _av] = true\n",
  `if (window.__apliPixAudioMsgV48) return
  window.__apliPixAudioMsgV48 = true
  for (var _av = 1; _av <= 47; _av++) window['__apliPixAudioMsgV' + _av] = true

  // Voz del navegador bloqueada en el chat: PIX solo habla con su MP3 (EVVA).
  // Permitida solo en llamada en vivo o al pulsar el botón de respaldo.
  try {
    if (window.speechSynthesis && !window.speechSynthesis.__apliGuarded) {
      var _ss = window.speechSynthesis
      var _speak = _ss.speak.bind(_ss)
      _ss.speak = function (u) {
        if (window.__apliPixLiveCallActive || window.__apliPixAllowSynth) return _speak(u)
      }
      _ss.__apliGuarded = true
    }
  } catch (eGuard) {}
`,
  'version + guard'
);

rep(
  `        window.speechSynthesis.cancel()
        var u = new SpeechSynthesisUtterance(cleanTtsText(txt))
        u.lang = 'es-PE'
        u.rate = 1.05
        window.speechSynthesis.speak(u)`,
  `        window.speechSynthesis.cancel()
        var u = new SpeechSynthesisUtterance(cleanTtsText(txt))
        u.lang = 'es-PE'
        u.rate = 1.05
        window.__apliPixAllowSynth = true
        try { window.speechSynthesis.speak(u) } finally { window.__apliPixAllowSynth = false }`,
  'fallback button'
);

const out = crlf ? a.replace(/\n/g, '\r\n') : a;
new Function(out);
fs.writeFileSync(SRC, out);
fs.writeFileSync(DST, out);
console.log('pix-audio-msg V48 ok, syntax ok');

for (const html of [
  'C:/Users/Marihuana/Downloads/Apli/dist/index.html',
  'C:/Users/Marihuana/Downloads/Apli/public/index.html',
]) {
  let h = fs.readFileSync(html, 'utf8');
  h = h.replace(/pix-audio-msg\.js\?v=\d+/g, 'pix-audio-msg.js?v=48');
  fs.writeFileSync(html, h);
  console.log('html', h.includes('pix-audio-msg.js?v=48'));
}
