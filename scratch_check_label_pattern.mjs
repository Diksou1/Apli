import fs from 'fs';
const f = 'C:/Users/Marihuana/Downloads/Apli Chat/dist/assets/index-DwFReim7-catselect.js';
const c = fs.readFileSync(f, 'utf8');
const i = c.indexOf('Estás seguro de eliminar esta etiqueta');
console.log('i', i);
if (i >= 0) {
  console.log(c.slice(i - 80, i + 280));
}
const j = c.indexOf('title:"Eliminar"');
console.log('btn i', j);
if (j >= 0) console.log(c.slice(j - 120, j + 120));
