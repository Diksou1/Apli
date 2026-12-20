$ErrorActionPreference = 'Stop'
$root = 'C:\Users\Marihuana\Downloads\Apli'
Copy-Item (Join-Path $root 'public\index.html') (Join-Path $root 'dist\index.html') -Force
Copy-Item (Join-Path $root 'public\assets\index-apli-main-classic.js') (Join-Path $root 'dist\assets\index-apli-main-classic.js') -Force
$html = Get-Content (Join-Path $root 'dist\index.html') -Raw
if ($html -notmatch 'boot-8') { throw 'boot-8 missing in html' }
$js = Get-Content (Join-Path $root 'dist\assets\index-apli-main-classic.js') -Raw
if ($js -notmatch 'z&&i\(z\),c\(!1\);try\{sessionStorage.removeItem\("apli_pending_onboarding"\)') { throw 'auth unblock missing in js' }
Set-Location $root
firebase deploy --only hosting:crm
