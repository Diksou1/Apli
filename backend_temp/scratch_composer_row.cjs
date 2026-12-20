const fs = require('fs');
const a = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js', 'utf8');
const i = a.indexOf('function findComposerRow');
console.log(a.slice(i, i + 1200));
const j = a.indexOf('function ensureBar');
console.log('\n---ensureBar---\n', a.slice(j, j + 500));
const k = a.indexOf('function activeRoot');
console.log('\n---activeRoot---\n', a.slice(k, k + 400));
