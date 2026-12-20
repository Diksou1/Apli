const fs = require('fs');
const t = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js', 'utf8');
const i = t.indexOf('function findMicButtons');
console.log(t.slice(i, i + 1800));
const j = t.indexOf('ensureMic');
console.log('\nensureMic-ish', j);
// search createElement mic
const k = t.indexOf('Grabar audio');
console.log('\naround Grabar', t.slice(k - 500, k + 400));
