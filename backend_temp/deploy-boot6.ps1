$ErrorActionPreference = 'Stop'
$root = 'C:\Users\Marihuana\Downloads\Apli'
Copy-Item (Join-Path $root 'public\index.html') (Join-Path $root 'dist\index.html') -Force
Copy-Item (Join-Path $root 'public\assets\index-apli-main-classic.js') (Join-Path $root 'dist\assets\index-apli-main-classic.js') -Force
$html = Get-Content (Join-Path $root 'dist\index.html') -Raw
if ($html -notmatch 'APLI-BOOT-6' -or $html -notmatch 'index-apli-main-classic.js') { throw 'boot-6 missing' }
if (-not (Test-Path (Join-Path $root 'dist\assets\index-apli-main-classic.js'))) { throw 'classic js missing' }
Set-Location $root
firebase deploy --only hosting:crm
