const fs = require('fs');
const s = fs.readFileSync('C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js', 'utf8');
const start = s.indexOf('h-[480px] w-[400px]');
// walk back to find the jsxs opening of the panel
const panelStart = s.lastIndexOf('a.jsxs("div"', start);
console.log('panelStart', panelStart, 'h480', start);
console.log('OPEN:', s.slice(panelStart, start + 80));

// Get className of panel fully
const clsStart = s.indexOf('className:"', panelStart);
console.log('PANEL CLASS:', s.slice(clsStart, clsStart + 350));

// Check if flex flex-col present
const panelCls = s.slice(clsStart, clsStart + 350);
console.log('has flex-col', panelCls.includes('flex-col'));
console.log('has flex ', /\bflex\b/.test(panelCls));

// Check messages flex-1
const msg = s.indexOf('flex-1 min-h-0 overflow-y-auto', start);
console.log('messages flex-1 at', msg);
console.log(s.slice(msg - 30, msg + 120));
