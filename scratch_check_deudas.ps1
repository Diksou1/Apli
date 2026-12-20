$c = [System.IO.File]::ReadAllText('C:\Users\Marihuana\Downloads\Apli\public\assets\index-apli-main.js')
$i = $c.IndexOf('apliDeudasBp=')
$j = $c.IndexOf(',apli', $i + 10)
if ($j -lt 0) { $j = $i + 800 }
$c.Substring($i, [Math]::Min(900, $c.Length - $i)) | Out-File -Encoding utf8 'C:\Users\Marihuana\Downloads\Apli\scratch_deudas_bp.txt'
Write-Output 'ok'
# verify new flow marker
Write-Output ('has PIX venta: ' + ($c.Contains('PIX venta')))
Write-Output ('has Moroso CRM: ' + ($c.Contains('Moroso CRM')))
