const fs = require('fs');
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js', 'utf8');
const i = s.indexOf('interp-rama-pix');
console.log('idx', i);
console.log(s.slice(i - 400, i + 900));
