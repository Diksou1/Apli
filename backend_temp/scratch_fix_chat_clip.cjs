const fs = require('fs');

const bundles = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
];

// Replace fixed h-[580px] panel with height via style min()
const OLD_PANEL =
  'fixed bottom-4 right-6 z-[9999] flex flex-col bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden transition-all duration-300 ease-in-out animate-in fade-in slide-in-from-bottom-10 h-[580px] w-[400px]",style:{backgroundColor:"var(--color-surface)",borderColor:"var(--color-border)",maxHeight:"calc(100vh - 80px)"}';
const NEW_PANEL =
  'fixed bottom-4 right-6 z-[9999] flex flex-col bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden transition-all duration-300 ease-in-out animate-in fade-in slide-in-from-bottom-10 w-[400px]",style:{backgroundColor:"var(--color-surface)",borderColor:"var(--color-border)",height:"min(580px, calc(100vh - 96px))",maxHeight:"calc(100vh - 96px)"}';

// Also match duration-500 variants / older maxHeight
const OLD_PANEL2 =
  'fixed bottom-4 right-6 z-[9999] flex flex-col bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden transition-all duration-500 ease-in-out animate-in fade-in slide-in-from-bottom-10 h-[580px] w-[400px]",style:{backgroundColor:"var(--color-surface)",borderColor:"var(--color-border)",maxHeight:"calc(100vh - 80px)"}';

for (const f of bundles) {
  let s = fs.readFileSync(f, 'utf8');
  let ok = false;
  if (s.includes(OLD_PANEL)) {
    s = s.split(OLD_PANEL).join(NEW_PANEL);
    ok = true;
  }
  if (s.includes(OLD_PANEL2)) {
    s = s.split(OLD_PANEL2).join(NEW_PANEL);
    ok = true;
  }
  // fallback: any h-[580px] w-[400px] near floating chat
  if (s.includes('h-[580px] w-[400px]')) {
    s = s.replace(/h-\[580px\] w-\[400px\]/g, 'w-[400px]');
    // fix style block after panel if still old maxHeight only
    const marker = 'slide-in-from-bottom-10 w-[400px]",style:{backgroundColor:"var(--color-surface)",borderColor:"var(--color-border)",';
    const i = s.indexOf(marker);
    if (i >= 0) {
      const after = s.slice(i + marker.length, i + marker.length + 80);
      if (after.startsWith('maxHeight:"calc(100vh - 80px)"')) {
        s =
          s.slice(0, i + marker.length) +
          'height:"min(580px, calc(100vh - 96px))",maxHeight:"calc(100vh - 96px)"' +
          s.slice(i + marker.length + 'maxHeight:"calc(100vh - 80px)"'.length);
        ok = true;
      } else if (after.startsWith('height:"min(580px')) {
        ok = true;
      }
    }
  }
  fs.writeFileSync(f, s);
  console.log(
    f.split('/').pop(),
    'ok',
    ok,
    'no580class',
    !s.includes('h-[580px] w-[400px]'),
    'hasMin',
    s.includes('min(580px, calc(100vh - 96px))')
  );
}

function patchAudio(path) {
  let a = fs.readFileSync(path, 'utf8');
  a = a.replace(
    /if \(window\.__apliPixAudioMsgV\d+\) return\n  window\.__apliPixAudioMsgV\d+ = true\n  for \(var _av = 1; _av <= \d+; _av\+\+\) window\['__apliPixAudioMsgV' \+ _av\] = true/,
    "if (window.__apliPixAudioMsgV41) return\n  window.__apliPixAudioMsgV41 = true\n  for (var _av = 1; _av <= 40; _av++) window['__apliPixAudioMsgV' + _av] = true"
  );

  // CSS: never force 580px past viewport
  a = a.replace(/height:580px!important/g, 'height:min(580px,calc(100vh - 96px))!important');
  a = a.replace(/max-height:calc\(100vh - 80px\)!important/g, 'max-height:calc(100vh - 96px)!important');

  // flush JS
  a = a.replace(
    /panel\.style\.setProperty\('height', '580px', 'important'\)/g,
    "panel.style.setProperty('height', 'min(580px, calc(100vh - 96px))', 'important')"
  );
  a = a.replace(
    /panel\.style\.setProperty\('max-height', 'calc\(100vh - 80px\)', 'important'\)/g,
    "panel.style.setProperty('max-height', 'calc(100vh - 96px)', 'important')"
  );
  a = a.replace(
    /panel\.style\.setProperty\('height', '420px', 'important'\)/g,
    "panel.style.setProperty('height', 'min(580px, calc(100vh - 96px))', 'important')"
  );

  fs.writeFileSync(path, a);
  console.log(
    'audio',
    path.split('/').pop(),
    'V41',
    a.includes('V41'),
    'minH',
    a.includes('min(580px,calc(100vh - 96px))') || a.includes('min(580px, calc(100vh - 96px))')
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
  h = h.replace(/index-apli-main-classic\.js\?v=erp\d+/g, 'index-apli-main-classic.js?v=erp41');
  h = h.replace(/pix-audio-msg\.js\?v=\d+/g, 'pix-audio-msg.js?v=41');
  fs.writeFileSync(html, h);
  console.log('html', h.includes('erp41'));
}
