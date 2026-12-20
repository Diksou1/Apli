const fs = require('fs');
const files = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
];
for (const f of files) {
  if (!fs.existsSync(f)) {
    console.log('MISS', f);
    continue;
  }
  const s = fs.readFileSync(f, 'utf8');
  const i = s.indexOf('h-[480px] w-[400px]');
  console.log('\n', f.split('/').slice(-2).join('/'), 'h480', i);
  if (i < 0) continue;
  // find footer section
  const slice = s.slice(i, i + 6000);
  const foot = slice.indexOf('shrink-0');
  console.log('shrink-0 at', foot);
  console.log(slice.slice(foot, foot + 800));
  console.log('IA entrenada?', slice.includes('IA entrenada'));
  console.log('py-2.5 count', (slice.match(/py-2\.5/g) || []).length);
  console.log('py-4?', slice.includes('py-4'));
  console.log('p-4 border-t?', slice.includes('p-4 border-t'));
}
