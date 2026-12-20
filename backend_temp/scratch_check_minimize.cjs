const fs = require('fs');
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js', 'utf8');
const keys = [
  'Contraer',
  'isMinimized',
  'slide-in-from-bottom-5',
  'w-14 h-14 bg-gradient',
  'PIX - Cerebro',
  'Minimize2',
  'ht("Minimize2"',
  'h-auto max-h-[480px]',
  'h-[480px] w-[400px]',
  'max-h-[320px]',
];
for (const k of keys) console.log(k, '=>', s.indexOf(k));

const i = s.indexOf('PIX - Cerebro');
console.log('\n--- around PIX title ---');
console.log(s.slice(i - 800, i + 400));
