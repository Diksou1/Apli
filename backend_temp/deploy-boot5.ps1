$ErrorActionPreference = 'Stop'
$root = 'C:\Users\Marihuana\Downloads\Apli'
Copy-Item (Join-Path $root 'public\index.html') (Join-Path $root 'dist\index.html') -Force
$html = Get-Content (Join-Path $root 'dist\index.html') -Raw
if ($html -notmatch 'APLI-BOOT-5' -or $html -notmatch 'boot-5 · módulo' -or $html -notmatch 'await import\(ROOT_JS\)') {
  throw 'boot-5 markers missing'
}
Set-Location $root
firebase deploy --only hosting:crm
