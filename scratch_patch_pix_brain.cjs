/**
 * Envuelve el motor PIX del ERP: la IA traduce el mensaje a una variable
 * canónica, PIX responde en crudo, la IA pule el texto.
 */
const fs = require('fs')
const FILE = 'dist/assets/index-DUTGS3zH.js'
let src = fs.readFileSync(FILE, 'utf8')

if (src.includes('__apliPixDone')) {
  console.log('Ya estaba envuelto. Nada que hacer.')
  process.exit(0)
}

const from = 'wye=async(t,e,r=n=>`$${Number(n).toFixed(2)}`,o=null)=>{try{const{query:n,depth:s}=gye(t);'
const to = 'wye=async(t,e,r=n=>`$${Number(n).toFixed(2)}`,o=null)=>{'
  + 'if(!(t&&t.__apliPixDone)){'
  + 'let _m=t;'
  + 'try{_m=await(window.__apliPix&&window.__apliPix.rewriteMsgs?window.__apliPix.rewriteMsgs(t):t)}catch(_e){_m=t}'
  + 'if(_m&&typeof _m==="object")_m.__apliPixDone=!0;'
  + 'const _raw=await wye(_m,e,r,o);'
  + 'try{return window.__apliPix&&window.__apliPix.polish?await window.__apliPix.polish(_raw,t):_raw}catch(_e){return _raw}'
  + '}'
  + 'try{const{query:n,depth:s}=gye(t);'

const count = src.split(from).length - 1
if (count !== 1) {
  console.error('ABORTADO: se esperaba 1 coincidencia de wye, hay ' + count)
  process.exit(1)
}

src = src.replace(from, to)
fs.writeFileSync(FILE, src)
console.log('OK - PIX envuelto con interpret + polish')
