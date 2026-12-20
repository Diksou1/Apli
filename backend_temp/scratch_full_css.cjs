const fs = require('fs');
const t = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js', 'utf8');
// dump the full injected CSS block
const i = t.indexOf("st.id = 'apli-pix-audio-css");
const j = t.indexOf("document.head.appendChild(st)", i);
console.log(t.slice(i, j + 40));
