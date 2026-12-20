const fs = require('fs');
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js', 'utf8');
const panel = s.indexOf('slide-in-from-bottom-10 w-[400px]');
console.log('panel', panel);
// look backwards up to 6000 chars for scrollIntoView in the component
const from = panel - 6000;
let k = from;
while ((k = s.indexOf('scrollIntoView', k)) >= 0 && k < panel + 6000) {
  console.log(k, s.slice(k - 120, k + 80));
  k++;
}
