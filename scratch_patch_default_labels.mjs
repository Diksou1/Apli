/**
 * Hide delete for system/default Kanban labels in Apli Chat Etiquetas modal.
 */
import fs from 'fs';

const DEFAULT_NAMES = [
  'NUEVO PEDIDO',
  'PEDIDO FINALIZADO',
  'CERRADO',
  'MODERADA',
  'URGENTE',
  'CRITICO',
  'PAGO PENDIENTE',
  'PAGADO',
  'DEUDOR',
  'MOROSO',
  'NUEVOS CLIENTES',
  'CLIENTES',
  'ANTIGUOS CLIENTES',
  'CANTIDAD BAJA',
  'CANTIDAD MODERADA',
  'CANTIDAD ALTA',
];

const files = [
  'C:/Users/Marihuana/Downloads/Apli Chat/dist/assets/index-DwFReim7-catselect.js',
  'C:/Users/Marihuana/Downloads/Apli Chat/dist/assets/index-DwFReim7.js',
];

const helper =
  'window.__apliIsDefaultLabel=function(n){n=String(n||"").trim().toUpperCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"");var L=' +
  JSON.stringify(DEFAULT_NAMES) +
  ';return L.some(function(x){return String(x).toUpperCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"")===n})};';

const oldDeleteFn =
  'P=async Q=>{if(window.confirm("¿Estás seguro de eliminar esta etiqueta? se quitará de todos los chats."))try{(await fetch(`${Bt}/labels/${Q}`,{method:"DELETE",headers:l()})).ok&&(O(),t==null||t())}catch(q){console.error("Error deleting label:",q)}}';

const newDeleteFn =
  'P=async Q=>{const __lab=(o||[]).find(z=>z.id===Q);if(__lab&&window.__apliIsDefaultLabel&&window.__apliIsDefaultLabel(__lab.name)){window.alert("Las etiquetas del sistema no se pueden eliminar.");return}if(window.confirm("¿Estás seguro de eliminar esta etiqueta? se quitará de todos los chats."))try{const __res=await fetch(`${Bt}/labels/${Q}`,{method:"DELETE",headers:l()});if(__res.ok)(O(),t==null||t());else{const __j=await __res.json().catch(()=>({}));window.alert(__j.error||"No se pudo eliminar la etiqueta")}}catch(q){console.error("Error deleting label:",q)}}';

const oldBtn =
  'n.jsx("button",{onClick:()=>P(Q.id),className:"p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-full transition-all",title:"Eliminar",children:n.jsx(qr,{className:"w-4 h-4"})})';

const newBtn =
  '!(window.__apliIsDefaultLabel&&window.__apliIsDefaultLabel(Q.name))&&n.jsx("button",{onClick:()=>P(Q.id),className:"p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-full transition-all",title:"Eliminar",children:n.jsx(qr,{className:"w-4 h-4"})})';

for (const file of files) {
  if (!fs.existsSync(file)) {
    console.log('skip missing', file);
    continue;
  }
  let src = fs.readFileSync(file, 'utf8');
  let changed = false;

  if (!src.includes('window.__apliIsDefaultLabel')) {
    // Inject helper early in the bundle (after first "use strict" or at start of module)
    if (src.startsWith('var ') || src.startsWith('(function') || src.includes('from"')) {
      src = helper + '\n' + src;
    } else {
      src = helper + src;
    }
    changed = true;
  }

  if (src.includes(oldDeleteFn)) {
    src = src.split(oldDeleteFn).join(newDeleteFn);
    changed = true;
    console.log('patched delete fn', file);
  } else if (src.includes('__apliIsDefaultLabel(__lab.name)')) {
    console.log('delete fn already patched', file);
  } else {
    console.log('WARN: delete fn pattern not found', file);
  }

  if (src.includes(oldBtn)) {
    src = src.split(oldBtn).join(newBtn);
    changed = true;
    console.log('patched delete btn', file);
  } else if (src.includes('__apliIsDefaultLabel(Q.name))&&n.jsx("button",{onClick:()=>P(Q.id)')) {
    console.log('delete btn already patched', file);
  } else {
    console.log('WARN: delete btn pattern not found', file);
  }

  if (changed) {
    fs.writeFileSync(file, src);
    console.log('wrote', file);
  }
}

console.log('done');
