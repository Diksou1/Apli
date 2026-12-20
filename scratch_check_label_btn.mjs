import fs from 'fs';
const f = 'C:/Users/Marihuana/Downloads/Apli Chat/dist/assets/index-DwFReim7-catselect.js';
const c = fs.readFileSync(f, 'utf8');
const needle = 'children:"Etiqueta de cliente"';
let from = 0;
let n = 0;
while (true) {
  const i = c.indexOf(needle, from);
  if (i < 0) break;
  n++;
  console.log('---', n, 'at', i);
  console.log(c.slice(i, i + 450));
  from = i + needle.length;
}
