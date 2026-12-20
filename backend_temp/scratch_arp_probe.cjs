const fs = require('fs');
const js = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js', 'utf8');
const re = /\$\{ui\}\/[a-z\-\/]+/g;
console.log('ui endpoints:', [...new Set(js.match(re) || [])].slice(0, 40));
let i = js.indexOf('Authorization:`Bearer ${');
let n = 0;
while (i >= 0 && n < 6) {
  console.log('\n--', js.slice(Math.max(0, i - 250), i + 120));
  i = js.indexOf('Authorization:`Bearer ${', i + 10);
  n++;
}
const ls = [...new Set(js.match(/localStorage\.getItem\("([^"]*token[^"]*)"\)/gi) || [])];
console.log('\ntoken keys:', ls);
