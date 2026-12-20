$ErrorActionPreference = 'Stop'
$root = 'C:\Users\Marihuana\Downloads\Apli'
$dist = Join-Path $root 'dist'
$pub = Join-Path $root 'public'

if (-not (Test-Path (Join-Path $dist 'index.html'))) {
  Write-Host 'Restoring dist from public...'
  if (Test-Path $dist) { Remove-Item $dist -Recurse -Force }
  New-Item -ItemType Directory -Path $dist | Out-Null
  Copy-Item -Path (Join-Path $pub '*') -Destination $dist -Recurse -Force
} else {
  Write-Host 'dist exists'
}

$files = @(
  'index.html',
  'assets\presentacion-ventas.js',
  'assets\apli-orders.js'
)

foreach ($f in $files) {
  $src = Join-Path $pub $f
  $dst = Join-Path $dist $f
  $dstDir = Split-Path $dst -Parent
  if (-not (Test-Path $dstDir)) { New-Item -ItemType Directory -Path $dstDir -Force | Out-Null }
  Copy-Item $src $dst -Force
  Write-Host "synced $f"
}

# Patch min-height into live CSS if present (cache buster already bumped in html)
$css = Join-Path $dist 'assets\index.css'
if (Test-Path $css) {
  $txt = Get-Content $css -Raw -Encoding UTF8
  if ($txt -notmatch 'min-height:100dvh!important') {
    $inject = '@media screen and (max-width:768px){html,body,#root{min-height:100%!important;min-height:100dvh!important}}'
    Set-Content -Path $css -Value ($txt + "`n" + $inject) -Encoding UTF8 -NoNewline
    Write-Host 'appended mobile min-height to index.css'
  } else {
    Write-Host 'index.css already has min-height guard'
  }
}

Select-String -Path (Join-Path $dist 'index.html') -Pattern 'presentacion-ventas|apli-orders|mobile-fix' | ForEach-Object { $_.Line.Trim() }
Get-Item (Join-Path $dist 'index.html') | Format-List FullName, Length, LastWriteTime
