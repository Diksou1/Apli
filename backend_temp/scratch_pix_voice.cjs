const fs = require('fs');
const t = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/public/assets/pix-voice.js', 'utf8');
const keys = ['data-apli-pix-mic', 'insertBefore', 'appendChild', 'Escribe un mensaje', 'padding', 'mic', 'composer'];
for (const k of keys) {
  let n = 0, from = 0;
  while (n < 2) {
    const i = t.indexOf(k, from);
    if (i < 0) break;
    if (n === 0) console.log('\n====', k);
    console.log(t.slice(Math.max(0, i - 80), i + 200).replace(/\n/g, ' '));
    from = i + k.length;
    n++;
  }
}
console.log('\nlen', t.length);
