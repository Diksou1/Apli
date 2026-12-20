$oldStart = 'apliDeudasFlow=['
$newFlow = @'
apliDeudasFlow=[{id:"asist-pix-venta",module:"gateway:CustomWebHook",version:1,metadata:{designer:{x:0,y:0,name:"PIX venta"},description:"PIX cierra la venta y manda monto, identidad y si pago fue completo o parcial."}},{id:"asist-identidad",parentId:"asist-pix-venta",module:"airtable:CreateRecord",version:1,metadata:{designer:{x:180,y:0,name:"Identidad"},description:"Registra nombre, apellidos, DNI/RUC, celular WhatsApp u ID de cuenta en otra red."}},{id:"asist-monto",parentId:"asist-identidad",module:"builtin:SetVariable",version:1,metadata:{designer:{x:360,y:0,name:"Monto"},description:"El monto es la funcion esencial: total, abonos y saldo pendiente siempre al dia."}},{id:"asist-tipo",parentId:"asist-monto",module:"builtin:BasicRouter",version:1,metadata:{designer:{x:540,y:0,name:"Tipo operacion"},description:"Enruta segun venta, servicio recurrente o prestamo en cuotas."}},{id:"asist-venta",parentId:"asist-tipo",module:"builtin:Filter",version:1,metadata:{designer:{x:740,y:-160,name:"Venta / credito"},description:"Venta unica o a credito: PIX informa pagos totales o parciales hasta liquidar."}},{id:"asist-servicio",parentId:"asist-tipo",module:"builtin:Filter",version:1,metadata:{designer:{x:740,y:0,name:"Servicio mensual"},description:"Cobros indefinidos mensuales (ej. internet). PIX avisa al parar servicio y se detienen recordatorios."}},{id:"asist-prestamo",parentId:"asist-tipo",module:"builtin:Filter",version:1,metadata:{designer:{x:740,y:160,name:"Prestamo cuotas"},description:"Prestamo diario, mensual o anual. PIX informa plan (ej. 1000 en 3 cuotas) y cada pago."}},{id:"asist-conteo",parentId:"asist-prestamo",module:"builtin:SetVariable",version:1,metadata:{designer:{x:960,y:160,name:"Conteo cuotas"},description:"Cuenta cuantas cuotas van pagadas vs total acordado."}},{id:"asist-ventana",parentId:"asist-venta",module:"builtin:Filter",version:1,metadata:{designer:{x:960,y:-160,name:"Ventana 3 dias"},description:"Solo con cobro pendiente: desde 3 dias antes hasta la fecha acordada manda recordatorio."}},{id:"asist-nopago",parentId:"asist-ventana",module:"builtin:SetVariable",version:1,metadata:{designer:{x:1140,y:-80,name:"Sin pago PIX"},description:"Si PIX no notifica pago de ese cliente, el asistente interpreta que aun no pago."}},{id:"asist-mora",parentId:"asist-nopago",module:"crm:SendMessage",version:1,metadata:{designer:{x:1320,y:-40,name:"Moroso CRM"},description:"Si excede la fecha: alerta al sistema y marca MOROSO en CRM y registros."}},{id:"asist-cierre",parentId:"asist-mora",module:"builtin:Filter",version:1,metadata:{designer:{x:1500,y:0,name:"Cerrado / al dia"},description:"Saldo 0 o servicio pausado: deja de cobrar y archiva o mantiene historial."}}]
'@

$path = 'C:\Users\Marihuana\Downloads\Apli\public\assets\index-apli-main.js'
$c = [System.IO.File]::ReadAllText($path)
$i = $c.IndexOf($oldStart)
$j = $c.IndexOf(',apliDeudasBp=')
if ($i -lt 0 -or $j -lt 0) { throw "markers not found i=$i j=$j" }
$c2 = $c.Substring(0, $i) + $newFlow.Trim() + $c.Substring($j)
[System.IO.File]::WriteAllText($path, $c2)
Write-Output "patched flow len delta=$($c2.Length - $c.Length)"

# Also patch dist if present
$dist = 'C:\Users\Marihuana\Downloads\Apli\dist\assets\index-apli-main.js'
if (Test-Path $dist) {
  $d = [System.IO.File]::ReadAllText($dist)
  $di = $d.IndexOf($oldStart)
  $dj = $d.IndexOf(',apliDeudasBp=')
  if ($di -ge 0 -and $dj -gt $di) {
    $d2 = $d.Substring(0, $di) + $newFlow.Trim() + $d.Substring($dj)
    [System.IO.File]::WriteAllText($dist, $d2)
    Write-Output 'patched dist index-apli-main.js'
  } else {
    Write-Output 'dist flow markers missing/skip'
  }
}
