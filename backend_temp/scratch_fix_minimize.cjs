const fs = require('fs');

const bundles = [
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main-classic.js',
  'C:/Users/Marihuana/Downloads/Apli/dist/assets/index-apli-main.js',
  'C:/Users/Marihuana/Downloads/Apli/public/assets/index-apli-main.js',
];

// Old minimize: onClick:()=>u(!0)
// New: stopPropagation so overlays don't steal the click
const oldBtn =
  'a.jsx("button",{onClick:()=>u(!0),className:"p-1.5 hover:bg-white/10 rounded-lg transition-colors text-white/80 hover:text-white",title:"Contraer"';
const newBtn =
  'a.jsx("button",{type:"button",onClick:b=>{b.preventDefault(),b.stopPropagation(),u(!0)},className:"relative z-10 p-1.5 hover:bg-white/10 rounded-lg transition-colors text-white/80 hover:text-white",title:"Contraer"';

const oldClose =
  'a.jsx("button",{onClick:e,className:"p-1.5 hover:bg-white/10 rounded-lg transition-colors",children:a.jsx(Dt,{size:20})}';
const newClose =
  'a.jsx("button",{type:"button",onClick:b=>{b.preventDefault(),b.stopPropagation(),e()},className:"relative z-10 p-1.5 hover:bg-white/10 rounded-lg transition-colors",title:"Cerrar",children:a.jsx(Dt,{size:20})}';

for (const f of bundles) {
  let s = fs.readFileSync(f, 'utf8');
  let n = 0;
  if (s.includes(oldBtn)) {
    s = s.replace(oldBtn, newBtn);
    n++;
  } else if (s.includes('title:"Contraer"') && s.includes('stopPropagation(),u(!0)')) {
    console.log('minimize already', f.split('/').pop());
  } else {
    // try find Contraer variant
    const i = s.indexOf('title:"Contraer"');
    console.log('MISS minimize', f.split('/').pop(), s.slice(i - 120, i + 40));
  }
  if (s.includes(oldClose)) {
    // only near Contraer to avoid wrong close buttons
    const c = s.indexOf('title:"Contraer"');
    const ci = s.indexOf(oldClose, c);
    if (ci > 0 && ci < c + 400) {
      s = s.slice(0, ci) + newClose + s.slice(ci + oldClose.length);
      n++;
    }
  }
  fs.writeFileSync(f, s);
  console.log('patched', f.split('/').pop(), n);
}
