$srcAssets = 'C:\Users\Marihuana\Downloads\Apli\public\assets'
$distAssets = 'C:\Users\Marihuana\Downloads\Apli\dist\assets'
$srcIndex = 'C:\Users\Marihuana\Downloads\Apli\public\index.html'
$distIndex = 'C:\Users\Marihuana\Downloads\Apli\dist\index.html'

if (-not (Test-Path $distAssets)) { New-Item -ItemType Directory -Path $distAssets -Force | Out-Null }
Copy-Item -Force (Join-Path $srcAssets 'asistente-deudas.js') (Join-Path $distAssets 'asistente-deudas.js')
Copy-Item -Force (Join-Path $srcAssets 'index-apli-main.js') (Join-Path $distAssets 'index-apli-main.js')

if (Test-Path $distIndex) {
  $html = [System.IO.File]::ReadAllText($distIndex)
  $html2 = $html
  $html2 = [regex]::Replace($html2, 'asistente-deudas\.js\?v=\d+', 'asistente-deudas.js?v=3')
  if ($html2 -notmatch 'asistente-deudas\.js') {
    # inject before index-apli-main if missing
    $html2 = $html2 -replace '(<script[^>]+index-apli-main\.js[^>]*>)', '<script src="/assets/asistente-deudas.js?v=3"></script>`n  $1'
  }
  $html2 = [regex]::Replace($html2, 'index-apli-main\.js\?v=\d+', 'index-apli-main.js?v=73')
  if ($html2 -ne $html) {
    [System.IO.File]::WriteAllText($distIndex, $html2)
    Write-Output 'updated dist/index.html cache bust'
  } else {
    Write-Output 'dist/index.html unchanged or no match'
  }
} else {
  Copy-Item -Force $srcIndex $distIndex
  Write-Output 'copied public/index.html to dist'
}
Write-Output 'synced asistente-deudas + index-apli-main to dist/assets'
