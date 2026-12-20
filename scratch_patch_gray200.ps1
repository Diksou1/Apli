$paths = @(
  'C:\Users\Marihuana\Downloads\Apli\public\assets\index.css',
  'C:\Users\Marihuana\Downloads\Apli\dist\assets\index.css'
)
$old = '.text-gray-200{--tw-text-opacity: 1;color:rgb(229 231 235 / var(--tw-text-opacity, 1))}'
$new = '.text-gray-200{--tw-text-opacity: 1;color:rgb(44 47 188 / var(--tw-text-opacity, 1))}'
foreach ($p in $paths) {
  if (-not (Test-Path $p)) { Write-Output "missing $p"; continue }
  $c = [IO.File]::ReadAllText($p)
  if ($c.Contains($old)) {
    $c2 = $c.Replace($old, $new)
    [IO.File]::WriteAllText($p, $c2)
    Write-Output "patched $p"
  } elseif ($c.Contains('.text-gray-200{--tw-text-opacity: 1;color:rgb(44 47 188')) {
    Write-Output "already patched $p"
  } else {
    # try flexible match
    $c2 = [regex]::Replace($c, '\.text-gray-200\{--tw-text-opacity:\s*1;color:rgb\([^)]+\)\}', $new)
    if ($c2 -ne $c) {
      [IO.File]::WriteAllText($p, $c2)
      Write-Output "regex-patched $p"
    } else {
      Write-Output "NOT FOUND in $p"
    }
  }
}

# Also patch the ApliChats inactive dark tabs to keep intended blue even if CSS utilities differ
$jsPaths = @(
  'C:\Users\Marihuana\Downloads\Apli\public\assets\index-apli-main.js',
  'C:\Users\Marihuana\Downloads\Apli\dist\assets\index-apli-main.js'
)
$jsOld = 'bg-white/10 text-gray-200 border border-white/10 hover:bg-white/15'
# keep using text-gray-200 so the CSS change applies — no JS change needed if CSS is enough
foreach ($p in $jsPaths) {
  $c = [IO.File]::ReadAllText($p)
  Write-Output ("js has tab class: " + $c.Contains($jsOld) + " path=$p")
}
