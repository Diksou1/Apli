const fs = require('fs');

// --- 1) pix-audio-msg: bump + collapse CSS + flush ---
function patchAudio(path) {
  let a = fs.readFileSync(path, 'utf8');

  a = a.replace(
    /if \(window\.__apliPixAudioMsgV\d+\) return\n  window\.__apliPixAudioMsgV\d+ = true\n  for \(var _av = 1; _av <= \d+; _av\+\+\) window\['__apliPixAudioMsgV' \+ _av\] = true/,
    "if (window.__apliPixAudioMsgV38) return\n  window.__apliPixAudioMsgV38 = true\n  for (var _av = 1; _av <= 37; _av++) window['__apliPixAudioMsgV' + _av] = true"
  );

  // Remove prior flush if present (idempotent)
  a = a.replace(/\n  function flushFloatingChatFooter\(\) \{[\s\S]*?\n  \}\n\n  enhanceAudios\(\)/, '\n  enhanceAudios()');
  a = a.replace(/\n    flushFloatingChatFooter\(\)/g, '');

  const cssNeedle = "'.apli-pix-wa-err{position:absolute;left:12px;right:12px;bottom:64px;background:#fef2f2;color:#991b1b;',\n      'border:1px solid #fecaca;border-radius:10px;padding:8px 12px;font-size:12px;z-index:5;}'";
  const cssExtra = [
    "'.apli-pix-wa-err{position:absolute;left:12px;right:12px;bottom:64px;background:#fef2f2;color:#991b1b;',",
    "      'border:1px solid #fecaca;border-radius:10px;padding:8px 12px;font-size:12px;z-index:5;}',",
    "      /* Chat flotante COLAPSA: sin hueco blanco bajo el input */",
    "      'div.fixed.bottom-4.right-6.flex.flex-col.rounded-2xl.shadow-2xl,',",
    "      'div.fixed.bottom-6.right-6.flex.flex-col.rounded-2xl.shadow-2xl{',",
    "      'display:flex!important;flex-direction:column!important;',",
    "      'height:auto!important;max-height:min(480px,calc(100vh - 80px))!important;',",
    "      'min-height:0!important;justify-content:flex-start!important;}',",
    "      'div.fixed.bottom-4.right-6.flex.flex-col.rounded-2xl.shadow-2xl > .overflow-y-auto,',",
    "      'div.fixed.bottom-6.right-6.flex.flex-col.rounded-2xl.shadow-2xl > .overflow-y-auto,',",
    "      'div.fixed.bottom-4.right-6.flex.flex-col.rounded-2xl.shadow-2xl > .flex-1.min-h-0,',",
    "      'div.fixed.bottom-6.right-6.flex.flex-col.rounded-2xl.shadow-2xl > .flex-1.min-h-0{',",
    "      'flex:0 1 auto!important;min-height:0!important;max-height:320px!important;overflow-y:auto!important;}',",
    "      'div.fixed.bottom-4.right-6.flex.flex-col.rounded-2xl.shadow-2xl > .border-t,',",
    "      'div.fixed.bottom-6.right-6.flex.flex-col.rounded-2xl.shadow-2xl > .border-t{',",
    "      'margin-top:0!important;flex:0 0 auto!important;padding-top:8px!important;padding-bottom:8px!important;}'",
  ].join('\n');

  // Strip old collapse CSS block if re-running
  a = a.replace(
    /,\n      \/\* Chat flotante[\s\S]*?padding-bottom:8px!important;\}'/g,
    ''
  );

  if (!a.includes(cssNeedle)) {
    // try single-line variant
    const alt = "'.apli-pix-wa-err{position:absolute;left:12px;right:12px;bottom:64px;background:#fef2f2;color:#991b1b;',\r\n      'border:1px solid #fecaca;border-radius:10px;padding:8px 12px;font-size:12px;z-index:5;}'";
    if (a.includes(alt)) {
      a = a.replace(alt, cssExtra);
    } else {
      console.log('MISS css needle', path);
      // find and dump
      const i = a.indexOf('.apli-pix-wa-err{position:absolute');
      console.log('around', JSON.stringify(a.slice(i, i + 220)));
    }
  } else {
    a = a.replace(cssNeedle, cssExtra);
  }

  const flushFn = `
  function flushFloatingChatFooter() {
    try {
      var panel = floatingPanel()
      if (!panel) return
      panel.style.setProperty('height', 'auto', 'important')
      panel.style.setProperty('max-height', 'min(480px, calc(100vh - 80px))', 'important')
      panel.style.setProperty('min-height', '0', 'important')
      panel.style.setProperty('display', 'flex', 'important')
      panel.style.setProperty('flex-direction', 'column', 'important')
      var kids = panel.children
      for (var i = 0; i < kids.length; i++) {
        var el = kids[i]
        var cls = String(el.className || '')
        if (/\\bborder-t\\b/.test(cls)) {
          el.style.setProperty('margin-top', '0', 'important')
          el.style.setProperty('flex', '0 0 auto', 'important')
          el.style.setProperty('padding-top', '8px', 'important')
          el.style.setProperty('padding-bottom', '8px', 'important')
        } else if (/\\boverflow-y-auto\\b/.test(cls) || /\\bflex-1\\b/.test(cls)) {
          el.style.setProperty('flex', '0 1 auto', 'important')
          el.style.setProperty('max-height', '320px', 'important')
          el.style.setProperty('min-height', '0', 'important')
          el.style.setProperty('overflow-y', 'auto', 'important')
        }
      }
    } catch (eF) {}
  }

  enhanceAudios()`;

  if (!a.includes('function flushFloatingChatFooter')) {
    a = a.replace('  enhanceAudios()\n  healCollapsedChat()', flushFn + '\n  healCollapsedChat()');
  }

  // Hook interval
  if (a.includes('flushFloatingChatFooter()') === false || (a.match(/flushFloatingChatFooter\(\)/g) || []).length < 2) {
    a = a.replace(
      /setInterval\(function \(\) \{\n    scan\(\)\n    a2aTick\(\)\n    enhanceAudios\(\)/,
      'setInterval(function () {\n    scan()\n    a2aTick()\n    enhanceAudios()\n    flushFloatingChatFooter()'
    );
  }

  // After first enhance
  if (!a.includes('flushFloatingChatFooter()\n  function stripDisclaimers') && !a.includes('a2aTick()\n  flushFloatingChatFooter()')) {
    a = a.replace(
      '  enhanceAudios()\n  healCollapsedChat()\n  a2aTick()',
      '  enhanceAudios()\n  healCollapsedChat()\n  a2aTick()\n  flushFloatingChatFooter()'
    );
  }

  fs.writeFileSync(path, a);
  console.log('audio', path.split('/').pop(), 'V38', a.includes('__apliPixAudioMsgV38'), 'height:auto', a.includes('height:auto!important'), 'flush', a.includes('flushFloatingChatFooter'));
}

patchAudio('C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js');
fs.copyFileSync(
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/pix-audio-msg.js'
);

// --- 2) ensure classic/main still collapsed ---
for (const f of [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
]) {
  let s = fs.readFileSync(f, 'utf8');
  const before = s.includes('h-auto max-h-[480px]');
  s = s.replace(
    /fixed bottom-[46] right-6 z-\[9999\] flex flex-col bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden transition-all duration-500 ease-in-out animate-in fade-in slide-in-from-bottom-10 h-\[480px\] w-\[400px\]/g,
    'fixed bottom-4 right-6 z-[9999] flex flex-col bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden transition-all duration-300 ease-in-out animate-in fade-in slide-in-from-bottom-10 h-auto max-h-[480px] w-[400px]'
  );
  // messages near panel
  const p = s.indexOf('h-auto max-h-[480px] w-[400px]');
  if (p >= 0) {
    const oldM = 'flex-1 min-h-0 overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-gray-200';
    const newM = 'min-h-0 overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-gray-200 max-h-[320px]';
    const mi = s.indexOf(oldM, p);
    if (mi > 0 && mi < p + 5000) s = s.slice(0, mi) + newM + s.slice(mi + oldM.length);
    const oldF = 'shrink-0 mt-auto px-3 pt-2 pb-2 border-t border-gray-100 bg-gray-50/50';
    const newF = 'shrink-0 px-3 pt-2 pb-2 border-t border-gray-100 bg-gray-50/50';
    const fi = s.indexOf(oldF, p);
    if (fi > 0 && fi < p + 6000) s = s.slice(0, fi) + newF + s.slice(fi + oldF.length);
    // maxHeight style
    const oldH = 'maxHeight:"calc(100vh - 100px)"';
    const newH = 'maxHeight:"min(480px, calc(100vh - 80px))"';
    const hi = s.indexOf(oldH, p);
    if (hi > 0 && hi < p + 400) s = s.slice(0, hi) + newH + s.slice(hi + oldH.length);
  }
  fs.writeFileSync(f, s);
  console.log('bundle', f.split('/').pop(), 'collapse', s.includes('h-auto max-h-[480px]'), 'was', before);
}

// --- 3) bump cache ---
for (const html of [
  'C:/Users/Marihuana/Downloads/Apli/dist/index.html',
  'C:/Users/Marihuana/Downloads/Apli/public/index.html',
]) {
  let h = fs.readFileSync(html, 'utf8');
  h = h.replace(/index-apli-main-classic\.js\?v=erp\d+/g, 'index-apli-main-classic.js?v=erp38');
  h = h.replace(/pix-audio-msg\.js\?v=\d+/g, 'pix-audio-msg.js?v=38');
  fs.writeFileSync(html, h);
  console.log('html', html.split('/').pop(), h.includes('erp38'), h.includes('pix-audio-msg.js?v=38'));
}
