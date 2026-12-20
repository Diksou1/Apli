$ErrorActionPreference = 'Stop'
$root = 'C:\Users\Marihuana\Downloads\Apli'
$pub = Join-Path $root 'public'
$dist = Join-Path $root 'dist'

Copy-Item (Join-Path $pub 'index.html') (Join-Path $dist 'index.html') -Force
Copy-Item (Join-Path $pub 'assets\presentacion-ventas.js') (Join-Path $dist 'assets\presentacion-ventas.js') -Force
Copy-Item (Join-Path $pub 'assets\apli-orders.js') (Join-Path $dist 'assets\apli-orders.js') -Force
Copy-Item (Join-Path $pub 'assets\index.css') (Join-Path $dist 'assets\index.css') -Force

# Ensure min-height guard in css
$css = Join-Path $dist 'assets\index.css'
$c = Get-Content $css -Raw -Encoding UTF8
if ($c -notmatch 'min-height:100dvh!important') {
  [System.IO.File]::AppendAllText($css, "`n@media screen and (max-width:768px){html,body,#root{min-height:100%!important;min-height:100dvh!important}}")
}

Select-String -Path (Join-Path $dist 'index.html') -Pattern 'blankfix|Anti-pantalla|apli-overlay-boleta main' | ForEach-Object { $_.Line.Trim().Substring(0, [Math]::Min(120, $_.Line.Trim().Length)) }

Set-Location $root
firebase deploy --only hosting:crm
