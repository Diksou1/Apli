const fs = require('fs');
const path = 'C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js';
const t = fs.readFileSync(path, 'utf8');

function around(needle, before = 400, after = 600) {
  const i = t.indexOf(needle);
  console.log('\n====', needle, 'idx', i);
  if (i >= 0) console.log(t.slice(Math.max(0, i - before), i + after));
}

around('stripDisclaimers');
around('healCollapsedChat');
around('padding-bottom');
around('min-height');
around('findComposerRow');
around('attachAudioToRow');
around('apli-pix-audio-wrap');

// also check if CSS targets floating panel / fixed bottom
const cssBits = [];
const re = /'[.^']{0,200}fixed[^']{0,200}'/g;
let m;
while ((m = re.exec(t)) && cssBits.length < 15) cssBits.push(m[0].slice(0, 180));
console.log('\ncss fixed bits', cssBits);

const re2 = /\.fixed[^'"\n]{0,120}/g;
while ((m = re2.exec(t)) && cssBits.length < 40) cssBits.push(m[0]);
console.log('more', [...new Set(cssBits)].slice(0, 25));
