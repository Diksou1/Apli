const fs = require('fs')
const path = require('path')

const bundle = path.join(__dirname, 'dist/assets/index-DUTGS3zH.js')
let s = fs.readFileSync(bundle, 'utf8')
const from = 'if(!e)return"Falta el identificador de tu empresa (companyId). No puedo acceder a la base de datos.";const i=(f,g)=>{'
if (!s.includes(from)) {
  if (s.includes('window.__apliPix.answerFromErp')) {
    console.log('already patched')
    process.exit(0)
  }
  console.error('anchor not found')
  process.exit(1)
}
const to = [
  'if(!e)return"Falta el identificador de tu empresa (companyId). No puedo acceder a la base de datos.";',
  'if(window.__apliPix&&window.__apliPix.answerFromErp){',
  'const _erp=await window.__apliPix.answerFromErp(n,{messages:t,companyId:e,tiendaId:o,formatMoney:r,',
  'getProductos:ca,getClientes:di,getProveedores:yh,getTiendas:Ec,getAlmacenes:Gl,getVentas:Vo,getKardex:_T,',
  'getMarcas:$Y,getCategorias:RY,getTallas:Lge,getColores:zge,getFacturasProveedores:ap,getTransferencias:IT,',
  'getMateriasPrimas:FT,getPersonal:vh,getCotizaciones:t1,getPedidos:Zg,getStockAlmacen:Hl,getCompany:e1,',
  'getOrdenesCompra:e0,getOrdenesProduccion:r1,getGarantias:ST,getUnidadesMedida:NT,getAsientosContables:Yx,',
  'getMovimientosTesoreria:ZW,getListasPrecios:oK,getReclamos:kT,getNotasCreditoDebito:Xx,getEnvios:ET,getBOMs:TT,',
  'getNominas:xS,getProyectos:op,getCourriers:nY,getSolicitudesCompra:LT,getRecepciones:$T,getInventariosFisicos:HY,',
  'getAjustesInventario:Bge,getContactos:ZK,getLeads:Ege,getEvaluacionesProveedores:Dge,getParametros:jY,getRoles:xY,',
  'getReservas:zT,findProducts:uj,stockOf:su});if(_erp)return _erp}',
  'const i=(f,g)=>{'
].join('')
s = s.replace(from, to)
fs.writeFileSync(bundle, s)
console.log('patched', s.includes('answerFromErp') && s.includes('getMarcas:$Y'))
