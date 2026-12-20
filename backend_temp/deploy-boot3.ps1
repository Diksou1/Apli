$ErrorActionPreference = 'Stop'
$root = 'C:\Users\Marihuana\Downloads\Apli'
Copy-Item (Join-Path $root 'public\index.html') (Join-Path $root 'dist\index.html') -Force
$html = Get-Content (Join-Path $root 'dist\index.html') -Raw
if ($html -notmatch 'APLI-BOOT-OK' -or $html -notmatch 'APLI HTML OK' -or $html -notmatch 'boot-3') {
  throw 'diagnostic markers missing from dist/index.html'
}
Set-Location $root
firebase deploy --only hosting:crm
