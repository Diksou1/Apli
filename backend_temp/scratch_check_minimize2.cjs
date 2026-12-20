const fs = require('fs');
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js', 'utf8');
const i = s.indexOf('Contraer');
console.log(s.slice(i - 600, i + 200));
console.log('\n--- minimized branch ---');
const j = s.indexOf('slide-in-from-bottom-5');
console.log(s.slice(j - 200, j + 500));
