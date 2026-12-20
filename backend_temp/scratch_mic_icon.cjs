const fs = require('fs');
// Find Mic icon symbol used elsewhere in classic bundle
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js', 'utf8');
// lucide mic path snippet
const micPath = 'M12 2a3 3 0 0 0-3 3v7a3 3';
const i = s.indexOf('M12 2a3');
console.log('mic path', i);
if (i > 0) {
  // find component that contains this - look backwards for =y( or similar
  console.log(s.slice(i - 200, i + 100));
}
// In AIChatPanel source Mic is imported - in bundle send is $y
// Search for Hablar title which was on mic
console.log('title Hablar', s.indexOf('Hablar'));
console.log('title Detener', s.indexOf('Detener'));
