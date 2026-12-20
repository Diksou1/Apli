/**
 * Fix double-UTF-8 mojibake (única → Ãºnica, … → â€¦) in live bundles.
 */
const fs = require('fs');

const pairs = [
  ['â€¦', '…'],
  ['â€”', '—'],
  ['â€“', '–'],
  ['â€œ', '“'],
  ['â€', '”'],
  ['â€˜', '‘'],
  ['â€™', '’'],
  ['Â¿', '¿'],
  ['Â¡', '¡'],
  ['Â°', '°'],
  ['Ã¡', 'á'],
  ['Ã©', 'é'],
  ['Ã­', 'í'],
  ['Ã³', 'ó'],
  ['Ãº', 'ú'],
  ['Ã±', 'ñ'],
  ['Ã¼', 'ü'],
  ['Ã', 'Á'],
  ['Ã‰', 'É'],
  ['Ã', 'Í'],
  ['Ã“', 'Ó'],
  ['Ãš', 'Ú'],
  ['Ã‘', 'Ñ'],
  ['Ãœ', 'Ü'],
];

function fix(text) {
  let out = text;
  for (const [bad, good] of pairs) out = out.split(bad).join(good);
  return out;
}

const files = [
  'public/index.html',
  'public/assets/index-apli-main-classic.js',
  'public/assets/index-apli-main.js',
  'dist/index.html',
  'dist/assets/index-apli-main-classic.js',
  'dist/assets/index-apli-main.js',
];

for (const f of files) {
  if (!fs.existsSync(f)) {
    console.log('SKIP', f);
    continue;
  }
  const before = fs.readFileSync(f, 'utf8');
  const after = fix(before);
  if (after === before) {
    console.log('NOCHANGE', f);
    continue;
  }
  fs.writeFileSync(f, after, 'utf8');
  const markers = /Ãº|Ã³|Ã±|â€¦/g;
  const n1 = (before.match(markers) || []).length;
  const n2 = (after.match(markers) || []).length;
  console.log('FIXED', f, `markers ${n1} -> ${n2}`);
}

const classic = fs.readFileSync('public/assets/index-apli-main-classic.js', 'utf8');
const i = classic.indexOf('Centraliza todas tus conversaciones');
console.log('VERIFY:', classic.slice(i, i + 110));
const html = fs.readFileSync('public/index.html', 'utf8');
const j = html.indexOf('Cargando Apli');
console.log('BOOT:', html.slice(j, j + 22));
