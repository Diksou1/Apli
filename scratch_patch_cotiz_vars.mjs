import fs from 'fs'

const p = 'dist/assets/index-DUTGS3zH.js'
let s = fs.readFileSync(p, 'utf8')

const reps = [
  [
    'costoUnitario:((Bo=Ir.productoOriginal)==null?void 0:Bo.precioCompra)||0,descuentoPorcentaje:Ir.descuentoPorcentaje||0,descuentoMonto:parseFloat(Ir.descuento)||0,subtotal:parseFloat(Ir.subtotal)||0,presentacion:Ir.presentacion||"Unidad",unidad:((za=Ir.productoOriginal)==null?void 0:za.unidad)||"UNIDAD",...Ir.variante?{talla:Ir.variante.talla,color:Ir.variante.color,variante:Ir.variante}:{}',
    'costoUnitario:Ir.costoUnitario??((Bo=Ir.productoOriginal)==null?void 0:Bo.costoUnitario)??((Bo==null?void 0:Bo.precioCompra)||0),descuentoPorcentaje:Ir.descuentoPorcentaje||0,descuentoMonto:parseFloat(Ir.descuento)||0,subtotal:parseFloat(Ir.subtotal)||0,presentacion:Ir.presentacion||"Unidad",unidad:((za=Ir.productoOriginal)==null?void 0:za.unidad)||"UNIDAD",...Ir.variante||Ir.talla||Ir.color?{talla:Ir.talla||(Ir.variante==null?void 0:Ir.variante.talla)||null,color:Ir.color||(Ir.variante==null?void 0:Ir.variante.color)||null,variante:Ir.variante||{talla:Ir.talla,color:Ir.color}}:{}'
  ],
  [
    'cliente:we.nombres||we.nombre||"",clienteId:we.id,observaciones:ot.observaciones||"",createdAt:new Date().toISOString()',
    'cliente:(we.nombres||we.nombre||"")+" "+(we.apellidos||"").trim(),clienteId:we.id,clienteTelefono:we.telefono||"",clienteEmail:we.correoElectronico||we.email||"",clienteDireccion:we.direccion||we.direccionFiscal||"",clienteDocumento:we.numeroDocumento||we.documento||"",observaciones:ot.observaciones||"",plantillaPdf:localStorage.getItem("cotizacion_plantilla_activa")||"",estiloVisual:(function(){try{var n=localStorage.getItem("cotizacion_plantilla_activa");return n==="Factura Amarilla"?"factura-amarilla":n==="Order Form"?"order-form":n==="Factura Comercial"?"factura-comercial":null}catch(e){return null}})(),createdAt:new Date().toISOString()'
  ],
  [
    'variante:Xe||null,productoOriginal:Le}',
    'variante:Xe||null,talla:Xe&&Xe.talla||null,color:Xe&&Xe.color||null,costoUnitario:Le.costoUnitario??Le.precioCompra??0,productoOriginal:Le}'
  ],
  [
    'c=()=>{var u;try{const m=l(),h=`Cotizacion_${((u=t.cliente)==null?void 0:u.replace(/\\s+/g,"_"))||"SinCliente"}_${o(t.fecha).replace(/\\//g,"-")}.pdf`;m.save(h),alert("✅ Cotización descargada como PDF exitosamente")}',
    'c=async()=>{var u;try{const m=window.__apliGenPdfCotiz?await window.__apliGenPdfCotiz(t,n,l):l(),h=`Cotizacion_${((u=t.cliente)==null?void 0:u.replace(/\\s+/g,"_"))||"SinCliente"}_${o(t.fecha).replace(/\\//g,"-")}.pdf`;m.save(h),alert("✅ Cotización descargada como PDF exitosamente")}'
  ]
]

for (const [a, b] of reps) {
  if (!s.includes(a)) {
    console.log('MISSING', a.slice(0, 90))
    process.exit(1)
  }
  s = s.replace(a, b)
  console.log('ok', a.slice(0, 55))
}

fs.writeFileSync(p, s)
console.log('patched cotizacion mapping')
