const fs = require('fs')
const path = require('path')
const file = path.join('dist', 'assets', 'index-DUTGS3zH.js')
let s = fs.readFileSync(file, 'utf8')

const emptyModal = 'L&&a.jsx(wte,{onClose:()=>V(!1),onProcess:Ne=>V(!1)})'
const stubModal = 'L&&a.jsx(wte,{onClose:()=>V(!1),onProcess:Ne=>{if(console.log("Datos extraídos del OCR:",Ne),Ne.cliente){const xt=k.find(lt=>{var dt,Tt,Jt;return((dt=lt.nombre)==null?void 0:dt.toLowerCase().includes(Ne.cliente.toLowerCase()))||((Tt=lt.nombres)==null?void 0:Tt.toLowerCase().includes(Ne.cliente.toLowerCase()))||((Jt=lt.razonSocial)==null?void 0:Jt.toLowerCase().includes(Ne.cliente.toLowerCase()))});xt&&ot(xt)}Ne.productos&&Ne.productos.length>0&&alert("✅ Datos extraídos. Los productos se agregarán próximamente."),V(!1)}})'

const handler = `L&&a.jsx(wte,{onClose:()=>V(!1),onProcess:Ne=>{try{if(!Ne){alert("No hay datos extraídos para usar en la venta.");return}const xt=String(Ne.razonSocial||Ne.cliente||Ne.nombreCliente||"").trim(),lt=String(Ne.ruc||Ne.numeroDocumento||"").replace(/\\D/g,""),dt=f=>{if(!f)return aa();const t=String(f).trim();let m=t.match(/^(\\d{1,2})[\\/\\-.](\\d{1,2})[\\/\\-.](\\d{4})$/);if(m)return m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0");m=t.match(/^(\\d{4})[\\/\\-.](\\d{1,2})[\\/\\-.](\\d{1,2})/);return m?m[1]+"-"+m[2].padStart(2,"0")+"-"+m[3].padStart(2,"0"):aa()},Tt=dt(Ne.fecha),Jt=String(Ne.formaPago||Ne.condicion||"").toLowerCase().includes("cred")?"Credito":"Contado",nr=lt.length===11?"FACTURA":lt.length===8?"BOLETA":"NOTA VENTA";if(xt||lt){const q=xt.toLowerCase(),found=k.find(c=>{const full=\`\${c.nombres||c.nombre||""} \${c.apellidos||""}\`.trim().toLowerCase(),rz=(c.razonSocial||"").toLowerCase(),doc=String(c.numeroDocumento||c.documento||"").replace(/\\D/g,"");return lt&&doc===lt||q&&(rz===q||full===q)||q&&(rz.includes(q)||full.includes(q))});found?ot(found):ot({id:"temp_"+Date.now(),nombres:xt||lt,nombre:xt||lt,razonSocial:xt,numeroDocumento:lt,tipoDocumento:lt.length===11?"RUC":lt.length===8?"DNI":"",direccionPrincipal:Ne.direccion||Ne.direccionCliente||""})}const items=(Ne.productos||[]).map((p,idx)=>{const desc=String(p.descripcion||p.nombre||p.producto||"").trim();if(!desc)return null;const precio=Number(p.precioUnitario??p.precio??p.pUnitario??0)||0,cant=Number(p.cantidad??p.cant??1)||1,sin=precio-precio*.1525;return{id:"ocr_"+(idx+1)+"_"+Date.now(),nombre:desc,cantidad:cant,precio,precioSinImpuesto:sin,subtotal:Math.max(0,sin*cant),descuento:0,descuentoPorcentaje:0,presentacion:"Unidad",variante:null,productoOriginal:{nombre:desc,codigoInterno:"OCR-ITEM",precio,precioVenta:precio,unidad:"UNIDAD",precioCompra:0}}}).filter(Boolean);items.length&&b(items),ma(prev=>({...prev,fecha:Tt,fechaEntrega:Tt,formaPago:Jt,tipoComprobante:nr,numeroOrdenCompra:Ne.numeroFactura||prev.numeroOrdenCompra||"",anotacion:"Datos extraídos automáticamente mediante OCR.",cliente:xt||prev.cliente})),V(!1),alert("✅ Datos de OCR cargados en la venta.")}catch(err){console.error(err),alert("No se pudieron cargar los datos del OCR."),V(!1)}}})`

if (!s.includes(stubModal)) {
  console.error('STUB not found')
  process.exit(1)
}

let emptyCount = 0
if (s.includes(emptyModal)) {
  s = s.replace(emptyModal, '!1&&a.jsx(wte,{onClose:()=>V(!1),onProcess:Ne=>V(!1)})')
  emptyCount = 1
}

s = s.replace(stubModal, handler)
fs.writeFileSync(file, s)
console.log('patched stub=1 emptyDisabled=' + emptyCount)
console.log('still has proximamente?', s.includes('Los productos se agregarán próximamente'))
console.log('has new alert?', s.includes('Datos de OCR cargados en la venta'))
