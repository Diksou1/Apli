const fs = require('fs');
const files = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/src/components/AIChatPanel.jsx',
];
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  const needle = 'shrink-0 px-3 py-2.5 border-t';
  const i = s.indexOf(needle);
  console.log('\n', f.replace(/.*Apli\//, ''), 'foot', i);
  if (i >= 0) console.log(s.slice(i, i + 500));
  // also old patterns
  for (const n of ['p-4 border-t border-gray-100 bg-gray-50', 'IA entrenada', 'h-[520px]', 'h-[500px]', 'h-[450px]', 'pb-4', 'pb-6', 'mb-2 text']) {
    const j = s.indexOf(n);
    if (j >= 0) console.log('  found', n, 'at', j);
  }
}

// Extract exact panel children structure near h-[480px]
const s = fs.readFileSync(files[0], 'utf8');
const start = s.indexOf('h-[480px] w-[400px]');
const end = s.indexOf('}):null},Al=40', start);
const chunk = s.slice(start, end);
// Count jsx/jsxs nesting roughly by finding footer
const fi = chunk.indexOf('shrink-0 px-3 py-2.5');
console.log('\nFOOTER CONTEXT:');
console.log(chunk.slice(fi - 100, fi + 700));
