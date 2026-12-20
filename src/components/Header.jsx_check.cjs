
const fs = require('fs');
const content = fs.readFileSync('c:\\Users\\Marihuana\\Downloads\\Cubic\\src\\components\\Header.jsx', 'utf8');

let openDivs = 0, closedDivs = 0;
content.split('\n').forEach(line => {
  (line.match(/<div/g) || []).forEach(() => openDivs++);
  (line.match(/<\/div>/g) || []).forEach(() => closedDivs++);
});

console.log(`Header Divs: ${openDivs}/${closedDivs}`);
