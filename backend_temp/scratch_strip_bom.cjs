const fs = require('fs');
for (const f of ['C:/Users/Marihuana/Downloads/Apli/dist/index.html', 'C:/Users/Marihuana/Downloads/Apli/public/index.html']) {
  const b = fs.readFileSync(f);
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) {
    fs.writeFileSync(f, b.subarray(3));
    console.log('BOM quitado', f);
  } else console.log('sin BOM', f);
}
