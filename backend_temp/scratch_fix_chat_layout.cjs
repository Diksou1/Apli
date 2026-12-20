const fs = require('fs');

// Restore proper floating chat: fixed height, flex messages, footer flush bottom.
// height:auto was growing UP and pushing the header off-screen ("ahora está peor").

const PANEL_BAD = [
  'fixed bottom-4 right-6 z-[9999] flex flex-col bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden transition-all duration-300 ease-in-out animate-in fade-in slide-in-from-bottom-10 h-auto max-h-[480px] w-[400px]',
  'fixed bottom-4 right-6 z-[9999] flex flex-col bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden transition-all duration-500 ease-in-out animate-in fade-in slide-in-from-bottom-10 h-auto max-h-[480px] w-[400px]',
];
const PANEL_GOOD =
  'fixed bottom-4 right-6 z-[9999] flex flex-col bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden transition-all duration-300 ease-in-out animate-in fade-in slide-in-from-bottom-10 h-[420px] w-[400px]';

const bundles = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
];

for (const f of bundles) {
  let s = fs.readFileSync(f, 'utf8');
  let n = 0;
  for (const bad of PANEL_BAD) {
    if (s.includes(bad)) {
      s = s.split(bad).join(PANEL_GOOD);
      n++;
    }
  }
  // Also catch any remaining h-auto max-h panel
  s = s.replace(
    /fixed bottom-4 right-6 z-\[9999\] flex flex-col bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden transition-all duration-\d+ ease-in-out animate-in fade-in slide-in-from-bottom-10 h-auto max-h-\[480px\] w-\[400px\]/g,
    PANEL_GOOD
  );

  const p = s.indexOf('h-[420px] w-[400px]');
  if (p < 0) {
    console.log('NO panel', f);
    continue;
  }

  // maxHeight style near panel
  const oldH = 'maxHeight:"min(480px, calc(100vh - 80px))"';
  const newH = 'maxHeight:"calc(100vh - 80px)"';
  const hi = s.indexOf(oldH, p);
  if (hi > 0 && hi < p + 400) {
    s = s.slice(0, hi) + newH + s.slice(hi + oldH.length);
    n++;
  }

  // messages: restore flex-1, remove max-h-[320px]
  const oldM = 'min-h-0 overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-gray-200 max-h-[320px]';
  const newM = 'flex-1 min-h-0 overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-gray-200';
  const mi = s.indexOf(oldM, p);
  if (mi > 0 && mi < p + 5000) {
    s = s.slice(0, mi) + newM + s.slice(mi + oldM.length);
    n++;
  }

  // footer with mt-auto to pin bottom
  const oldF = 'shrink-0 px-3 pt-2 pb-2 border-t border-gray-100 bg-gray-50/50';
  const newF = 'shrink-0 mt-auto px-3 pt-2 pb-2 border-t border-gray-100 bg-gray-50/50';
  const fi = s.indexOf(oldF, p);
  if (fi > 0 && fi < p + 6000 && !s.slice(fi - 10, fi).includes('mt-auto')) {
    s = s.slice(0, fi) + newF + s.slice(fi + oldF.length);
    n++;
  }

  fs.writeFileSync(f, s);
  console.log(f.split('/').pop(), 'ops', n, 'h420', s.includes('h-[420px] w-[400px]'), 'flex1', s.slice(p, p + 4000).includes('flex-1 min-h-0'));
}

// --- pix-audio: remove height:auto collapse CSS, keep light footer pin ---
function patchAudio(path) {
  let a = fs.readFileSync(path, 'utf8');
  a = a.replace(
    /if \(window\.__apliPixAudioMsgV\d+\) return\n  window\.__apliPixAudioMsgV\d+ = true\n  for \(var _av = 1; _av <= \d+; _av\+\+\) window\['__apliPixAudioMsgV' \+ _av\] = true/,
    "if (window.__apliPixAudioMsgV39) return\n  window.__apliPixAudioMsgV39 = true\n  for (var _av = 1; _av <= 38; _av++) window['__apliPixAudioMsgV' + _av] = true"
  );

  // Strip collapse CSS block
  a = a.replace(
    /,\n      \/\* Chat flotante COLAPSA:[\s\S]*?padding-bottom:8px!important;\}'/g,
    ''
  );
  a = a.replace(
    /,\n      \/\* Chat flotante: COLAPSA[\s\S]*?padding-bottom:8px!important;\}'/g,
    ''
  );
  a = a.replace(
    /,\n      \/\* Chat flotante: pie pegado[\s\S]*?padding-bottom:8px!important;\}'/g,
    ''
  );

  // Replace flush with safe version: pin footer, NEVER height:auto
  const flushSafe = `function flushFloatingChatFooter() {
    try {
      var panel = floatingPanel()
      if (!panel) return
      // Altura FIJA — height:auto empujaba el header fuera de pantalla
      panel.style.setProperty('height', '420px', 'important')
      panel.style.setProperty('max-height', 'calc(100vh - 80px)', 'important')
      panel.style.setProperty('min-height', '0', 'important')
      panel.style.setProperty('display', 'flex', 'important')
      panel.style.setProperty('flex-direction', 'column', 'important')
      var kids = panel.children
      for (var i = 0; i < kids.length; i++) {
        var el = kids[i]
        var cls = String(el.className || '')
        if (/\\bborder-t\\b/.test(cls)) {
          el.style.setProperty('margin-top', 'auto', 'important')
          el.style.setProperty('flex', '0 0 auto', 'important')
          el.style.setProperty('padding-top', '8px', 'important')
          el.style.setProperty('padding-bottom', '8px', 'important')
        } else if (/\\boverflow-y-auto\\b/.test(cls) || /\\bflex-1\\b/.test(cls)) {
          el.style.setProperty('flex', '1 1 0%', 'important')
          el.style.setProperty('min-height', '0', 'important')
          el.style.setProperty('max-height', 'none', 'important')
          el.style.setProperty('overflow-y', 'auto', 'important')
        }
      }
    } catch (eF) {}
  }`;

  if (a.includes('function flushFloatingChatFooter')) {
    a = a.replace(/function flushFloatingChatFooter\(\) \{[\s\S]*?\n  \}/, flushSafe);
  } else {
    a = a.replace('  enhanceAudios()\n  healCollapsedChat()', '  ' + flushSafe + '\n\n  enhanceAudios()\n  healCollapsedChat()');
  }

  // Ensure CSS pin (no height auto)
  const pinCss = [
    "      /* Chat flotante: altura fija, input abajo, sin hueco */",
    "      'div.fixed.bottom-4.right-6.flex.flex-col.rounded-2xl.shadow-2xl,',",
    "      'div.fixed.bottom-6.right-6.flex.flex-col.rounded-2xl.shadow-2xl{',",
    "      'display:flex!important;flex-direction:column!important;',",
    "      'height:420px!important;max-height:calc(100vh - 80px)!important;}',",
    "      'div.fixed.bottom-4.right-6.flex.flex-col.rounded-2xl.shadow-2xl > .overflow-y-auto,',",
    "      'div.fixed.bottom-6.right-6.flex.flex-col.rounded-2xl.shadow-2xl > .overflow-y-auto,',",
    "      'div.fixed.bottom-4.right-6.flex.flex-col.rounded-2xl.shadow-2xl > .flex-1.min-h-0,',",
    "      'div.fixed.bottom-6.right-6.flex.flex-col.rounded-2xl.shadow-2xl > .flex-1.min-h-0{',",
    "      'flex:1 1 0%!important;min-height:0!important;max-height:none!important;overflow-y:auto!important;}',",
    "      'div.fixed.bottom-4.right-6.flex.flex-col.rounded-2xl.shadow-2xl > .border-t,',",
    "      'div.fixed.bottom-6.right-6.flex.flex-col.rounded-2xl.shadow-2xl > .border-t{',",
    "      'margin-top:auto!important;flex:0 0 auto!important;padding-top:8px!important;padding-bottom:8px!important;}'",
  ].join('\n');

  const errLine =
    "'.apli-pix-wa-err{position:absolute;left:12px;right:12px;bottom:64px;background:#fef2f2;color:#991b1b;',\n      'border:1px solid #fecaca;border-radius:10px;padding:8px 12px;font-size:12px;z-index:5;}'";
  if (a.includes(errLine) && !a.includes('height:420px!important')) {
    a = a.replace(
      errLine,
      errLine.replace("z-index:5;}'", "z-index:5;}',\n" + pinCss)
    );
  }

  fs.writeFileSync(path, a);
  console.log(
    'audio',
    path.split('/').pop(),
    'V39',
    a.includes('V39'),
    'h420css',
    a.includes('height:420px!important'),
    'no auto',
    !a.includes('height:auto!important')
  );
}

patchAudio('C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js');
fs.copyFileSync(
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/pix-audio-msg.js'
);

for (const html of [
  'C:/Users/Marihuana/Downloads/Apli/dist/index.html',
  'C:/Users/Marihuana/Downloads/Apli/public/index.html',
]) {
  let h = fs.readFileSync(html, 'utf8');
  h = h.replace(/index-apli-main-classic\.js\?v=erp\d+/g, 'index-apli-main-classic.js?v=erp39');
  h = h.replace(/pix-audio-msg\.js\?v=\d+/g, 'pix-audio-msg.js?v=39');
  fs.writeFileSync(html, h);
  console.log('html', h.includes('erp39'), h.includes('v=39'));
}
