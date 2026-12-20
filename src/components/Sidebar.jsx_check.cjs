
const fs = require('fs');
const content = fs.readFileSync('c:\\Users\\Marihuana\\Downloads\\Cubic\\src\\components\\Sidebar.jsx', 'utf8');

const lines = content.split('\n');
let level = 0;
lines.forEach((line, i) => {
  const matches = line.match(/<div|<\/div>/g);
  if (matches) {
    matches.forEach(m => {
      if (m === '<div') level++;
      else level--;
      console.log(`Line ${i+1}: ${m} (level ${level})`);
    });
  }
});
