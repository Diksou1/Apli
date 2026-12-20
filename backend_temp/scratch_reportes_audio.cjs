const fs = require('fs');
const a = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/pix-audio-msg.js', 'utf8');

function around(n, b = 100, aft = 600) {
  const i = a.indexOf(n);
  console.log('\n====', n, i);
  if (i >= 0) console.log(a.slice(Math.max(0, i - b), i + aft));
}

around('anclado top+bottom');
around('function floatingPanel');
around('function flushFloatingChatFooter');
around('margin-top:-4px');
around('position:absolute!important;width:1px');

// How often flush is called
console.log('\nflush calls', (a.match(/flushFloatingChatFooter\(\)/g) || []).length);
console.log('onReportes in flush?', a.slice(a.indexOf('function flushFloating'), a.indexOf('function flushFloating') + 400).includes('onReportes'));
