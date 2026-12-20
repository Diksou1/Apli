const fs = require('fs');
const t = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js', 'utf8');

// Find the CSS string block for wa-rec
const needles = [
  '.apli-pix-wa-rec{',
  '.apli-pix-wa-rec {',
  'apli-pix-wa-rec',
  'apli-pix-composer-host',
  'apli-pix-composer-foot',
  'padding:0 12px 10px',
];
for (const n of needles) {
  let from = 0;
  let c = 0;
  while (c < 3) {
    const i = t.indexOf(n, from);
    if (i < 0) break;
    console.log('\n====', n, c, i);
    console.log(t.slice(i, i + 700));
    from = i + n.length;
    c++;
  }
}

// Also check if mic button missing causes layout with absolute positioning leaving space
const classic = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js', 'utf8');
const fi = classic.indexOf('shrink-0 px-3 py-2.5 border-t border-gray-100 bg-gray-50/50');
console.log('\n\nFULL FOOTER TO PANEL END:');
console.log(classic.slice(fi, fi + 1200));
