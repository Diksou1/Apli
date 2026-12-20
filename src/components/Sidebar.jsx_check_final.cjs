
const fs = require('fs');
const content = fs.readFileSync('c:\\Users\\Marihuana\\Downloads\\Cubic\\src\\components\\Sidebar.jsx', 'utf8');

let openDivs = 0, closedDivs = 0;
let openAsides = 0, closedAsides = 0;
let openFrags = 0, closedFrags = 0;

content.split('\n').forEach(line => {
  (line.match(/<div/g) || []).forEach(() => openDivs++);
  (line.match(/<\/div>/g) || []).forEach(() => closedDivs++);
  (line.match(/<aside/g) || []).forEach(() => openAsides++);
  (line.match(/<\/aside>/g) || []).forEach(() => closedAsides++);
  (line.match(/<>/g) || []).forEach(() => openFrags++);
  (line.match(/<\/>/g) || []).forEach(() => closedFrags++);
});

console.log(`Divs: ${openDivs}/${closedDivs}`);
console.log(`Asides: ${openAsides}/${closedAsides}`);
console.log(`Frags: ${openFrags}/${closedFrags}`);
