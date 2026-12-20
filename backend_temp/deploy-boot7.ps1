$ErrorActionPreference = 'Stop'
$root = 'C:\Users\Marihuana\Downloads\Apli'
Copy-Item (Join-Path $root 'public\index.html') (Join-Path $root 'dist\index.html') -Force
if (-not (Test-Path (Join-Path $root 'dist\assets\index-apli-main-classic.js'))) {
  Copy-Item (Join-Path $root 'public\assets\index-apli-main-classic.js') (Join-Path $root 'dist\assets\index-apli-main-classic.js') -Force
}
$html = Get-Content (Join-Path $root 'dist\index.html') -Raw
Write-Host ('hasGreenCss=' + ($html -match 'background: #22c55e'))
Write-Host ('hasAlive=' + ($html -match 'id=\"apli-alive\"'))
Write-Host ('hasBoot7=' + ($html -match 'boot-7'))
Write-Host ('title=' + ([regex]::Match($html, '<title>[^<]+')).Value)
if ($html -match 'background: #22c55e' -or $html -match 'id=\"apli-alive\"') { throw 'green diagnostic still in html' }
Set-Location $root
firebase deploy --only hosting:crm
