$ErrorActionPreference = 'Stop'
$root = 'C:\Users\Marihuana\Downloads\Apli'
Copy-Item (Join-Path $root 'public\index.html') (Join-Path $root 'dist\index.html') -Force
# keep classic js
if (-not (Test-Path (Join-Path $root 'dist\assets\index-apli-main-classic.js'))) {
  Copy-Item (Join-Path $root 'public\assets\index-apli-main-classic.js') (Join-Path $root 'dist\assets\index-apli-main-classic.js') -Force
}
$html = Get-Content (Join-Path $root 'dist\index.html') -Raw
if ($html -notmatch 'boot-9') { throw 'boot-9 missing' }
$fb = Get-Content (Join-Path $root 'firebase.json') -Raw
if ($fb -notmatch '"destination": "/\?v=boot-9"') { throw 'redirect missing' }
Set-Location $root
firebase deploy --only hosting:crm
