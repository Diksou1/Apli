$ErrorActionPreference = 'Stop'
$root = 'C:\Users\Marihuana\Downloads\Apli'
Copy-Item (Join-Path $root 'public\index.html') (Join-Path $root 'dist\index.html') -Force
Copy-Item (Join-Path $root 'public\assets\presentacion-ventas.js') (Join-Path $root 'dist\assets\presentacion-ventas.js') -Force
Copy-Item (Join-Path $root 'public\assets\apli-orders.js') (Join-Path $root 'dist\assets\apli-orders.js') -Force

$html = Get-Content (Join-Path $root 'dist\index.html') -Raw
if ($html -notmatch 'Cargando Apli' -or $html -notmatch 'defer src="/assets/apli-watch' -or $html -notmatch 'v=boot-1') {
  throw 'index.html missing expected boot markers'
}
if ($html -match '<script src="/assets/apli-watch.js') {
  throw 'blocking apli-watch still present'
}

Set-Location $root
firebase deploy --only hosting:crm
