const fs=require('fs');
const files={'AjustesInventario.jsx':'Ajustes de Inventario','Categorias.jsx':'Categorías','InventariosFisicos.jsx':'Inventarios Físicos','Marcas.jsx':'Marcas','VentasHoy.jsx':'Ventas de Hoy'};
for(const[f,t]of Object.entries(files)){
  const p='c:/Users/Marihuana/Downloads/Cubic/src/pages/'+f;
  let d=fs.readFileSync(p,'utf8');
  d=d.replace(/<div>\s*<\/div>/g, '<div>\n          <h1 className="text-2xl md:text-3xl font-bold mb-4 md:mb-6" style={{ color: \'var(--color-text)\' }}>'+t+'</h1>\n        </div>');
  fs.writeFileSync(p,d);
  console.log('Fixed '+f);
}
