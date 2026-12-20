const fs = require('fs');
const files = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js',
];
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  console.log('\n', f.includes('dist') ? 'dist' : 'public');
  console.log('Escuchando', s.indexOf('Escuchando'));
  console.log('toggleListen / Hablar', s.indexOf('Hablar'));
  console.log('lucide-mic or Mic', s.indexOf('Escuchando...'));
  // In AIChatPanel area
  const i = s.indexOf('h-[480px] w-[400px]');
  const chunk = s.slice(i, i + 5500);
  console.log('Escuchando in panel', chunk.indexOf('Escuchando'));
  console.log('Mic size in panel', chunk.indexOf('size:18'));
  // show all buttons in footer region
  const fi = chunk.indexOf('shrink-0 px-3');
  console.log(chunk.slice(fi, fi + 1500));
}

// find Mic component usage near AI chat in src was Mic from lucide
const classic = fs.readFileSync(files[0], 'utf8');
// Search for red-600 mic pattern (listening state)
const p = classic.indexOf('bg-red-600 text-white border-red-500');
console.log('\nred mic pattern', p);
if (p > 0) console.log(classic.slice(p - 300, p + 400));
