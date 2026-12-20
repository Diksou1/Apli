const fs = require('fs');
const t = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js', 'utf8');
const i = t.indexOf("createElement('style')");
console.log('style at', i);
console.log(t.slice(i - 100, i + 200));
// find start of css join
const j = t.indexOf('.apli-pix-wa-rec{');
// go back to find the array start
console.log('css nearby', t.slice(j - 500, j + 100));
