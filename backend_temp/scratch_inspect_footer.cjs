const fs = require('fs');
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js', 'utf8');
const start = s.indexOf('h-[480px] w-[400px]');
const end = s.indexOf('}):null},Al=40', start);
const chunk = s.slice(start, end);
console.log('chunk len', chunk.length);
const re = /className:"([^"]+)"/g;
let m;
const hits = [];
while ((m = re.exec(chunk))) hits.push(m[1]);
console.log(hits.filter((c) => /flex-1|shrink|border-t|fixed|h-\[|p-4|px-3|py-|overflow-y|bg-gray-50/.test(c)));
console.log('---TAIL---');
console.log(chunk.slice(-300));

// also look for composer / rescue overlays that pad bottom
const files = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-composer-fix.js',
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js',
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/apli-ai.js',
];
for (const f of files) {
  if (!fs.existsSync(f)) continue;
  const t = fs.readFileSync(f, 'utf8');
  const pats = [
    /padding-bottom[^;]{0,40}/g,
    /pb-\d+/g,
    /bottom:\s*\d+/g,
    /safe-area/g,
    /composer.*bottom/gi,
    /footer/gi,
  ];
  console.log('\n==', f.split('/').pop());
  for (const p of pats) {
    const mm = t.match(p);
    if (mm && mm.length) console.log(p.toString(), [...new Set(mm)].slice(0, 15));
  }
}
