$ErrorActionPreference = 'Stop'
$root = 'C:\Users\Marihuana\Downloads\Apli'
Copy-Item (Join-Path $root 'public\index.html') (Join-Path $root 'dist\index.html') -Force
$html = Get-Content (Join-Path $root 'dist\index.html') -Raw
if ($html -notmatch 'APLI-BOOT-4' -or $html -notmatch 'boot-4' -or $html -match 'type="module" crossorigin src="/assets/index-apli-main') {
  throw 'boot-4 markers missing or old module tag still present'
}
if ($html -match 'defer src="/assets/apli-watch') {
  throw 'static overlay defer scripts should be removed'
}
Set-Location $root
firebase deploy --only hosting:crm
