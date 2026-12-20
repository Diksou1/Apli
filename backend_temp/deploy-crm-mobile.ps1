$ErrorActionPreference = 'Stop'
$root = 'C:\Users\Marihuana\Downloads\Apli'
$distCss = Join-Path $root 'dist\assets\index.css'
$pubCss = Join-Path $root 'public\assets\index.css'

Copy-Item $pubCss $distCss -Force
$c = Get-Content $distCss -Raw -Encoding UTF8
if ($c -notmatch 'min-height:100dvh!important') {
  $inject = "`n@media screen and (max-width:768px){html,body,#root{min-height:100%!important;min-height:100dvh!important}}"
  [System.IO.File]::AppendAllText($distCss, $inject)
  Write-Host 'appended min-height to dist css'
}
Copy-Item $distCss $pubCss -Force

Set-Location $root
firebase deploy --only hosting:crm
