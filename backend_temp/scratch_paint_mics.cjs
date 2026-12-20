const fs = require('fs');
const t = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js', 'utf8');
const i = t.indexOf('function paintMics');
console.log('paintMics at', i);
console.log(t.slice(i, i + 2500));
const j = t.indexOf('function forceShowComposer');
console.log('\nforceShowComposer at', j);
console.log(t.slice(j, j + 1200));
