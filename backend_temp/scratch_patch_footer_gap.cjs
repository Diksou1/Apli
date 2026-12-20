const fs = require('fs');

const FOOTER_OLD = 'shrink-0 px-3 py-2.5 border-t border-gray-100 bg-gray-50/50';
const FOOTER_NEW = 'shrink-0 mt-auto px-3 pt-2 pb-2 border-t border-gray-100 bg-gray-50/50';
const INPUT_OLD = 'flex-1 px-4 py-2.5 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent text-sm transition-all shadow-sm';
const INPUT_NEW = 'flex-1 px-4 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent text-sm transition-all shadow-sm';
const SEND_OLD = 'p-2.5 bg-primary-600 text-white rounded-xl hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md active:scale-95';
const SEND_NEW = 'p-2 bg-primary-600 text-white rounded-xl hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md active:scale-95';
// Also tighten panel bottom offset
const PANEL_OLD = 'fixed bottom-6 right-6 z-[9999] flex flex-col bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden transition-all duration-500 ease-in-out animate-in fade-in slide-in-from-bottom-10 h-[480px] w-[400px]';
const PANEL_NEW = 'fixed bottom-4 right-6 z-[9999] flex flex-col bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden transition-all duration-500 ease-in-out animate-in fade-in slide-in-from-bottom-10 h-[480px] w-[400px]';

const bundles = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
];

for (const f of bundles) {
  let s = fs.readFileSync(f, 'utf8');
  let n = 0;
  if (!s.includes(FOOTER_OLD)) {
    console.log('MISS footer', f);
  } else {
    // Only replace within the floating chat panel region (first occurrence after h-[480px] is the footer)
    const panelIdx = s.indexOf('h-[480px] w-[400px]');
    if (panelIdx < 0) {
      console.log('MISS panel', f);
    } else {
      const footIdx = s.indexOf(FOOTER_OLD, panelIdx);
      if (footIdx < 0 || footIdx > panelIdx + 8000) {
        console.log('MISS footer near panel', f, footIdx);
      } else {
        s = s.slice(0, footIdx) + FOOTER_NEW + s.slice(footIdx + FOOTER_OLD.length);
        n++;
        // input py near footer
        const inIdx = s.indexOf(INPUT_OLD, footIdx);
        if (inIdx > 0 && inIdx < footIdx + 1500) {
          s = s.slice(0, inIdx) + INPUT_NEW + s.slice(inIdx + INPUT_OLD.length);
          n++;
        }
        const sendIdx = s.indexOf(SEND_OLD, footIdx);
        if (sendIdx > 0 && sendIdx < footIdx + 2000) {
          s = s.slice(0, sendIdx) + SEND_NEW + s.slice(sendIdx + SEND_OLD.length);
          n++;
        }
      }
    }
  }
  if (s.includes(PANEL_OLD)) {
    s = s.replace(PANEL_OLD, PANEL_NEW);
    n++;
  } else if (s.includes('fixed bottom-4 right-6 z-[9999] flex flex-col') && s.includes('h-[480px] w-[400px]')) {
    console.log('panel already bottom-4', f);
  } else {
    console.log('MISS panel class', f);
  }
  fs.writeFileSync(f, s);
  console.log('patched', f, 'changes', n);
}

// Verify
const v = fs.readFileSync(bundles[0], 'utf8');
const i = v.indexOf('h-[480px] w-[400px]');
console.log('\nVERIFY:', v.slice(i - 80, i + 20));
const j = v.indexOf('shrink-0 mt-auto px-3 pt-2 pb-2', i);
console.log('footer ok', j > 0, v.slice(j, j + 80));
