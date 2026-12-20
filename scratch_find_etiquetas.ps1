$files = @(
  'C:\Users\Marihuana\Downloads\Apli Chat\scratch\_live_js_check.js',
  'C:\Users\Marihuana\Downloads\Apli Chat\scratch\prod_index-DwFReim7.js'
)
foreach ($f in $files) {
  if (-not (Test-Path $f)) { Write-Output "missing $f"; continue }
  $c = [IO.File]::ReadAllText($f)
  $i = $c.IndexOf('Buscar etiquetas')
  Write-Output ("$([IO.Path]::GetFileName($f)) i=$i")
  if ($i -ge 0) {
    $start = [Math]::Max(0, $i - 1500)
    $len = [Math]::Min(4000, $c.Length - $start)
    [IO.File]::WriteAllText(('C:\Users\Marihuana\Downloads\Apli\scratch_etiquetas_' + [IO.Path]::GetFileNameWithoutExtension($f) + '.txt'), $c.Substring($start, $len))
  }
}

# Also search source tree with ripgrep for partial strings
