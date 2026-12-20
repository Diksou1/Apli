const fs = require('fs');
const t = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js', 'utf8');

function around(needle, before = 200, after = 900) {
  let from = 0;
  let n = 0;
  while (n < 5) {
    const i = t.indexOf(needle, from);
    if (i < 0) break;
    console.log('\n====', needle, '#' + n, 'at', i);
    console.log(t.slice(Math.max(0, i - before), i + after));
    from = i + needle.length;
    n++;
  }
}

around('hideCompose');
around('floatingPanel');
around('apli-pix-composer-host');
around('injectStyle');
around('appendChild(st)');
around('pb-');
around('padding:12');
around('min-height:64');
around('height:64');
around('entrenada');
around('disclaimer');
around('border-t');
