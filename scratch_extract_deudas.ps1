$c = Get-Content -Raw 'C:\Users\Marihuana\Downloads\Apli\public\assets\index-apli-main.js'
$i = $c.IndexOf('apliDeudasFlow=')
$j = $c.IndexOf(',apliDeudasBp=')
Write-Output "i=$i j=$j"
if ($i -ge 0 -and $j -gt $i) {
  $c.Substring($i, [Math]::Min(8000, $j - $i)) | Out-File -Encoding utf8 'C:\Users\Marihuana\Downloads\Apli\scratch_deudas_flow.txt'
  Write-Output 'wrote scratch'
}
