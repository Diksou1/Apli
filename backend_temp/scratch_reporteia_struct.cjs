const fs = require('fs');
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js', 'utf8');
const i = s.indexOf('apli-pix-pro-root');
console.log(s.slice(i - 1500, i + 600));
console.log('\n=== all refs to apli-pix-pro ===');
let k = 0, from = 0;
while ((k = s.indexOf('apli-pix-pro', from)) >= 0) { console.log(k, s.slice(k - 80, k + 60).replace(/\n/g, ' ')); from = k + 10; }
// Where is the component used / route wrapper
const main = s.indexOf('"/reportes/ia"');
console.log('\nroute', main, s.slice(main - 300, main + 300));
