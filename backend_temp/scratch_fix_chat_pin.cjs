const fs = require('fs');

const bundles = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
];

// Target floating panel style block — replace height/maxHeight with top+bottom pin
// Pattern after our last patch:
// w-[400px]",style:{backgroundColor:"var(--color-surface)",borderColor:"var(--color-border)",height:"min(580px, calc(100vh - 96px))",maxHeight:"calc(100vh - 96px)"}

const STYLE_OLD_VARIANTS = [
  'height:"min(580px, calc(100vh - 96px))",maxHeight:"calc(100vh - 96px)"',
  'height:"min(580px, calc(100vh - 80px))",maxHeight:"calc(100vh - 80px)"',
  'maxHeight:"calc(100vh - 96px)"',
  'maxHeight:"calc(100vh - 80px)"',
  'maxHeight:"calc(100vh - 100px)"',
];

const STYLE_NEW =
  'top:"16px",bottom:"16px",height:"auto",maxHeight:"none"';

for (const f of bundles) {
  let s = fs.readFileSync(f, 'utf8');
  let patched = false;

  // Find floating PIX panel by unique title nearby / class combo
  const re =
    /fixed (?:bottom-\d+ )?right-6 z-\[9999\] flex flex-col bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden transition-all duration-\d+ ease-in-out animate-in fade-in slide-in-from-bottom-10 (?:h-\[[^\]]+\] )?w-\[400px\]",style:\{backgroundColor:"var\(--color-surface\)",borderColor:"var\(--color-border\)",[^{}]{0,180}\}/;

  if (re.test(s)) {
    s = s.replace(
      re,
      'fixed right-6 z-[9999] flex flex-col bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden transition-all duration-300 ease-in-out animate-in fade-in slide-in-from-bottom-10 w-[400px]",style:{backgroundColor:"var(--color-surface)",borderColor:"var(--color-border)",' +
        STYLE_NEW +
        '}'
    );
    patched = true;
  }

  // Ensure messages flex-1 near panel
  const p = s.indexOf('slide-in-from-bottom-10 w-[400px]');
  if (p >= 0) {
    const chunk = s.slice(p, p + 5000);
    if (chunk.includes('max-h-[320px]')) {
      s =
        s.slice(0, p) +
        chunk.replace(
          'min-h-0 overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-gray-200 max-h-[320px]',
          'flex-1 min-h-0 overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-gray-200'
        ) +
        s.slice(p + 5000);
    }
    // footer mt-auto
    const fi = s.indexOf('shrink-0 px-3 pt-2 pb-2 border-t border-gray-100 bg-gray-50/50', p);
    if (fi > 0 && fi < p + 6000 && !s.slice(fi - 12, fi).includes('mt-auto')) {
      s =
        s.slice(0, fi) +
        'shrink-0 mt-auto px-3 pt-2 pb-2 border-t border-gray-100 bg-gray-50/50' +
        s.slice(fi + 'shrink-0 px-3 pt-2 pb-2 border-t border-gray-100 bg-gray-50/50'.length);
    }
  }

  fs.writeFileSync(f, s);
  const check = s.indexOf('slide-in-from-bottom-10 w-[400px]');
  console.log(
    f.split('/').pop(),
    'patched',
    patched,
    'top16',
    check >= 0 && s.slice(check, check + 250).includes('top:"16px"'),
    'bottom16',
    check >= 0 && s.slice(check, check + 250).includes('bottom:"16px"')
  );
}

// --- pix-audio: rewrite flush + CSS to top/bottom pin ---
function patchAudio(path) {
  let a = fs.readFileSync(path, 'utf8');
  a = a.replace(
    /if \(window\.__apliPixAudioMsgV\d+\) return\n  window\.__apliPixAudioMsgV\d+ = true\n  for \(var _av = 1; _av <= \d+; _av\+\+\) window\['__apliPixAudioMsgV' \+ _av\] = true/,
    "if (window.__apliPixAudioMsgV42) return\n  window.__apliPixAudioMsgV42 = true\n  for (var _av = 1; _av <= 41; _av++) window['__apliPixAudioMsgV' + _av] = true"
  );

  // Strip old floating chat CSS blocks
  a = a.replace(
    /,\n      \/\* Chat flotante[\s\S]*?padding-bottom:8px!important;\}'/g,
    ''
  );

  const pinCss = [
    "      /* Chat flotante: anclado top+bottom — nunca se corta ni deja hueco */",
    "      'div.fixed.right-6.flex.flex-col.rounded-2xl.shadow-2xl{',",
    "      'top:16px!important;bottom:16px!important;height:auto!important;max-height:none!important;',",
    "      'display:flex!important;flex-direction:column!important;}',",
    "      'div.fixed.right-6.flex.flex-col.rounded-2xl.shadow-2xl > .overflow-y-auto,',",
    "      'div.fixed.right-6.flex.flex-col.rounded-2xl.shadow-2xl > .flex-1{',",
    "      'flex:1 1 0%!important;min-height:0!important;max-height:none!important;overflow-y:auto!important;}',",
    "      'div.fixed.right-6.flex.flex-col.rounded-2xl.shadow-2xl > .border-t{',",
    "      'margin-top:auto!important;flex:0 0 auto!important;padding-top:8px!important;padding-bottom:8px!important;}'",
  ].join('\n');

  const errNeedle =
    "'border:1px solid #fecaca;border-radius:10px;padding:8px 12px;font-size:12px;z-index:5;}'";
  if (a.includes(errNeedle) && !a.includes('anclado top+bottom')) {
    a = a.replace(errNeedle, errNeedle.slice(0, -1) + "',\n" + pinCss);
  }

  const flushSafe = `function flushFloatingChatFooter() {
    try {
      var panel = floatingPanel()
      if (!panel) return
      // Anclar entre top y bottom: cabe en pantalla y el input queda abajo
      panel.style.setProperty('top', '16px', 'important')
      panel.style.setProperty('bottom', '16px', 'important')
      panel.style.setProperty('height', 'auto', 'important')
      panel.style.setProperty('max-height', 'none', 'important')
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
  }

  // Prevent forceShowComposer from nuking floating panel height
  if (!a.includes('/* skip float panel height */')) {
    a = a.replace(
      "el.style.setProperty('height', 'auto', 'important')\n          el.style.setProperty('min-height', '48px', 'important')",
      "/* skip float panel height */\n          if (!(el.classList && el.classList.contains('fixed') && /\\bbottom-/.test(String(el.className||'')))) {\n            el.style.setProperty('height', 'auto', 'important')\n            el.style.setProperty('min-height', '48px', 'important')\n          }"
    );
  }

  fs.writeFileSync(path, a);
  console.log(
    'audio',
    path.split('/').pop(),
    'V42',
    a.includes('V42'),
    'top+bottom',
    a.includes('anclado top+bottom'),
    'flush top',
    a.includes("setProperty('top', '16px'")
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
  h = h.replace(/index-apli-main-classic\.js\?v=erp\d+/g, 'index-apli-main-classic.js?v=erp42');
  h = h.replace(/pix-audio-msg\.js\?v=\d+/g, 'pix-audio-msg.js?v=42');
  fs.writeFileSync(html, h);
  console.log('html', h.includes('erp42'));
}
