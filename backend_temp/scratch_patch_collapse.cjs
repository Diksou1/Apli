const fs = require('fs');

const bundles = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
];

function patchNear(s, startNeedle, oldStr, newStr, windowEnd = 6000) {
  let start = s.indexOf(startNeedle);
  if (start < 0) {
    // try alternate panel markers
    start = s.indexOf('h-[480px] w-[400px]');
  }
  if (start < 0) return { s, ok: false, reason: 'no-panel' };
  const idx = s.indexOf(oldStr, start);
  if (idx < 0 || idx > start + windowEnd) return { s, ok: false, reason: 'no-old' };
  return { s: s.slice(0, idx) + newStr + s.slice(idx + oldStr.length), ok: true };
}

for (const f of bundles) {
  let s = fs.readFileSync(f, 'utf8');
  const ops = [];

  // 1) panel class h-[480px] or already bottom-4 h-[480px] -> h-auto max-h
  for (const oldPanel of [
    'fixed bottom-4 right-6 z-[9999] flex flex-col bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden transition-all duration-500 ease-in-out animate-in fade-in slide-in-from-bottom-10 h-[480px] w-[400px]',
    'fixed bottom-6 right-6 z-[9999] flex flex-col bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden transition-all duration-500 ease-in-out animate-in fade-in slide-in-from-bottom-10 h-[480px] w-[400px]',
  ]) {
    const neu =
      'fixed bottom-4 right-6 z-[9999] flex flex-col bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden transition-all duration-500 ease-in-out animate-in fade-in slide-in-from-bottom-10 h-auto max-h-[480px] w-[400px]';
    if (s.includes(oldPanel)) {
      s = s.replace(oldPanel, neu);
      ops.push('panel');
    }
  }
  if (s.includes('h-auto max-h-[480px] w-[400px]')) ops.push('panel-ok');

  // 2) maxHeight style only next to floating panel
  let r = patchNear(
    s,
    'h-auto max-h-[480px] w-[400px]',
    'maxHeight:"calc(100vh - 100px)"',
    'maxHeight:"min(480px, calc(100vh - 80px))"',
    400
  );
  if (r.ok) {
    s = r.s;
    ops.push('maxH');
  } else {
    r = patchNear(s, 'h-auto max-h-[480px] w-[400px]', 'maxHeight:"min(480px, calc(100vh - 80px))"', 'maxHeight:"min(480px, calc(100vh - 80px))"', 400);
    if (s.includes('h-auto max-h-[480px]') && s.slice(s.indexOf('h-auto max-h-[480px]'), s.indexOf('h-auto max-h-[480px]') + 350).includes('min(480px')) {
      ops.push('maxH-already');
    } else {
      ops.push('maxH-' + r.reason);
    }
  }

  // 3) messages flex-1 -> max-h collapse (only in panel)
  r = patchNear(
    s,
    'h-auto max-h-[480px] w-[400px]',
    'flex-1 min-h-0 overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-gray-200',
    'min-h-0 overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-gray-200 max-h-[320px]',
    5000
  );
  if (r.ok) {
    s = r.s;
    ops.push('msgs');
  } else if (
    s.slice(s.indexOf('h-auto max-h-[480px] w-[400px]'), s.indexOf('h-auto max-h-[480px] w-[400px]') + 5000).includes('max-h-[320px]')
  ) {
    ops.push('msgs-already');
  } else {
    ops.push('msgs-' + r.reason);
  }

  // 4) footer mt-auto remove near panel
  r = patchNear(
    s,
    'h-auto max-h-[480px] w-[400px]',
    'shrink-0 mt-auto px-3 pt-2 pb-2 border-t border-gray-100 bg-gray-50/50',
    'shrink-0 px-3 pt-2 pb-2 border-t border-gray-100 bg-gray-50/50',
    6000
  );
  if (r.ok) {
    s = r.s;
    ops.push('foot');
  } else {
    ops.push('foot-' + r.reason);
  }

  fs.writeFileSync(f, s);
  console.log(f.split('/').pop(), ops.join(','));
}

const v = fs.readFileSync(bundles[0], 'utf8');
const i = v.indexOf('h-auto max-h-[480px] w-[400px]');
console.log('\nVERIFY', i, v.slice(i, i + 200));
const chunk = v.slice(i, i + 5000);
console.log('msgs320', chunk.includes('max-h-[320px]'));
console.log('flex-1 left in panel msgs?', /flex-1 min-h-0 overflow-y-auto p-4/.test(chunk));
