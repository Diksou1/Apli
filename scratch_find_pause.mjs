import fs from 'fs';
const f = 'C:/Users/Marihuana/Downloads/Apli Chat/dist/assets/index-DwFReim7-catselect.js';
const c = fs.readFileSync(f, 'utf8');
const i = c.indexOf('Pausar Flujo');
console.log('i', i);
console.log(c.slice(Math.max(0, i - 600), i + 200));
