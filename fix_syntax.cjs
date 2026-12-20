const fs=require('fs');
const path=require('path');
const dir='c:/Users/Marihuana/Downloads/Cubic/src/pages';
const files=fs.readdirSync(dir);
let c=0;
files.forEach(f=>{
  if(f.endsWith('.jsx')){
    const p=path.join(dir,f);
    let d=fs.readFileSync(p,'utf8');
    const o=d;
    d = d.replace(/\{[^{}]*&&\s*\(\s*\)\s*\}/g, '');
    if(d!==o){
      fs.writeFileSync(p,d);
      c++;
      console.log('Fixed empty && in '+f);
    }
  }
});
