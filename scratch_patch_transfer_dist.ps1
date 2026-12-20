$ErrorActionPreference = 'Stop'
Set-Location 'C:\Users\Marihuana\Downloads\Apli'

$jsPath = (Resolve-Path 'dist\assets\index-DUTGS3zH.js').Path
$utf8 = New-Object System.Text.UTF8Encoding $false
$c = $utf8.GetString([IO.File]::ReadAllBytes($jsPath))

# Backup once
$bak = "$jsPath.bak_xfer"
if (-not (Test-Path $bak)) {
  Copy-Item $jsPath $bak -Force
  Write-Output "Backup: $bak"
}

# 1) Transferencias page - stop immediate stock move
$startMarker = 'estado:"Completada"};await PT(_e,e),await yc(re.productoId,re.almacenOrigen,Ee-G,e)'
$start = $c.IndexOf($startMarker)
Write-Output "T1 start=$start"
if ($start -lt 0) { throw 'T1 marker not found' }
$endMarker = 'catch(G){alert("Error: "+G.message)}'
$end = $c.IndexOf($endMarker, $start)
if ($end -lt 0) { throw 'T1 end not found' }
$oldBlock = $c.Substring($start, $end - $start)
Write-Output "T1 old len=$($oldBlock.Length)"
$newBlock = 'estado:"PENDIENTE",tipo:"ENVIO",productoNombre:(r.find(He=>He.id===re.productoId)||{}).nombre||""};await PT(_e,e),alert("Transferencia enviada. La tienda de recepcion debe aceptarla para mover el stock."),await ne(),z(!1)}'
$c = $c.Remove($start, $oldBlock.Length).Insert($start, $newBlock)
Write-Output 'T1 patched'

# 2) Almacenes transfer flow
$startMarker2 = 'estado:"Completada"};await PT(H,t);const ne=re-V;await yc(w.productoId,w.almacenOrigen,ne,t)'
$start2 = $c.IndexOf($startMarker2)
Write-Output "T2 start=$start2"
if ($start2 -lt 0) { throw 'T2 marker not found' }
$endMarker2 = 'catch(V){console.error("Error al realizar transferencia:"'
$end2 = $c.IndexOf($endMarker2, $start2)
if ($end2 -lt 0) { throw 'T2 end not found' }
$old2 = $c.Substring($start2, $end2 - $start2)
Write-Output "T2 old len=$($old2.Length)"
$new2 = 'estado:"PENDIENTE",tipo:"ENVIO"};await PT(H,t),alert("Transferencia enviada. La tienda de recepcion debe aceptarla para mover el stock."),await A(),x(!1)}'
$c = $c.Remove($start2, $old2.Length).Insert($start2, $new2)
Write-Output 'T2 patched'

# 3) Notification text/tipo on saveTransferencia
$oldPT = 'return await uK({transferenciaId:i.id,almacenOrigen:n.almacenOrigen,almacenDestino:n.almacenDestino,mensaje:`Nueva solicitud de transferencia de ${n.cantidad} unidades.`,tipo:"SOLICITUD",leida:!1},r),{id:i.id,...n}'
$newPT = 'return await uK({transferenciaId:i.id,almacenOrigen:n.almacenOrigen,almacenDestino:n.almacenDestino,mensaje:`Transferencia entrante de ${n.cantidad} unidad(es). Acepta para recibir el stock.`,tipo:"ENVIO",leida:!1},r),{id:i.id,...n}'
if (-not $c.Contains($oldPT)) { throw 'PT notif marker not found' }
$c = $c.Replace($oldPT, $newPT)
Write-Output 'PT notif patched'

# 4) Visible UI copy
$c = $c.Replace('Movimiento de stock entre ubicaciones', 'Entre tiendas · el stock se mueve al aceptar la recepcion')
$c = $c.Replace('" Confirmar Transferencia"', '" Enviar a recepcion"')

[IO.File]::WriteAllText($jsPath, $c, $utf8)
Write-Output ("WROTE bytes=" + $utf8.GetByteCount($c))

$c2 = [IO.File]::ReadAllText($jsPath)
$checks = @(
  'estado:"PENDIENTE",tipo:"ENVIO"',
  'La tienda de recepcion debe aceptarla',
  'el stock se mueve al aceptar',
  'Enviar a recepcion'
)
foreach ($chk in $checks) {
  Write-Output ("OK $($c2.Contains($chk)) :: $chk")
}
$bad = 'estado:"Completada"};await PT(_e,e),await yc(re.productoId'
Write-Output ("BAD leftover " + $c2.Contains($bad) + " :: $bad")
