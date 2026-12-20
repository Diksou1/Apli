$ErrorActionPreference = 'Stop'
$root = 'C:\Users\Marihuana\Downloads\Apli'
Write-Host 'dist files:' (Get-ChildItem (Join-Path $root 'dist') -Recurse -File).Count
Write-Host 'public assets:' (Get-ChildItem (Join-Path $root 'public\assets') -File).Count
Write-Host 'dist assets:' (Get-ChildItem (Join-Path $root 'dist\assets') -File -ErrorAction SilentlyContinue).Count
Write-Host 'backup cocina files:' (Get-ChildItem (Join-Path $root 'dist_backup_pre_cocina') -Recurse -File -ErrorAction SilentlyContinue).Count
Write-Host 'backup facturacion files:' (Get-ChildItem (Join-Path $root 'dist_backup_pre_react_facturacion_20260825-124329') -Recurse -File -ErrorAction SilentlyContinue).Count
Write-Host '--- dist asset names ---'
Get-ChildItem (Join-Path $root 'dist\assets') -File | Select-Object -ExpandProperty Name | Sort-Object
Write-Host '--- check key live scripts ---'
$urls = @(
  'https://apli-gestion.web.app/assets/index-apli-main.js?v=78',
  'https://apli-gestion.web.app/assets/index.css?v=mobile-fix-3',
  'https://apli-gestion.web.app/assets/presentacion-ventas.js?v=15',
  'https://apli-gestion.web.app/assets/apli-orders.js?v=4'
)
foreach ($u in $urls) {
  try {
    $r = Invoke-WebRequest -Uri $u -Method Head -UseBasicParsing
    Write-Host $r.StatusCode $u
  } catch {
    Write-Host 'FAIL' $u $_.Exception.Message
  }
}
