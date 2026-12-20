$cssRule = '.text-apli-chat-tab{--tw-text-opacity:1;color:rgb(44 47 188 / var(--tw-text-opacity, 1))}'
$cssPaths = @(
  'C:\Users\Marihuana\Downloads\Apli\public\assets\index.css',
  'C:\Users\Marihuana\Downloads\Apli\dist\assets\index.css'
)
foreach ($p in $cssPaths) {
  $c = [IO.File]::ReadAllText($p)
  if ($c.Contains('.text-apli-chat-tab{')) {
    Write-Output "css class already in $p"
  } else {
    # append near text-gray-200 for locality
    $marker = '.text-gray-200{--tw-text-opacity: 1;color:rgb(229 231 235 / var(--tw-text-opacity, 1))}'
    if ($c.Contains($marker)) {
      $c = $c.Replace($marker, $marker + $cssRule)
    } else {
      $c = $c + "`n" + $cssRule
    }
    [IO.File]::WriteAllText($p, $c)
    Write-Output "added css to $p"
  }
}

$jsOld = 'bg-white/10 text-gray-200 border border-white/10 hover:bg-white/15'
$jsNew = 'bg-white/10 text-apli-chat-tab border border-white/10 hover:bg-white/15'
# Also apply blue on light inactive tabs in that same ApliChats strip if user sees them
$jsOldLight = 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
# Only replace the one next to ApliChats — the pattern appears with the indigo active class nearby
$anchor = 'bg-indigo-600 text-white shadow-md'
$jsPaths = @(
  'C:\Users\Marihuana\Downloads\Apli\public\assets\index-apli-main.js',
  'C:\Users\Marihuana\Downloads\Apli\dist\assets\index-apli-main.js'
)
foreach ($p in $jsPaths) {
  $c = [IO.File]::ReadAllText($p)
  $i = $c.IndexOf('Inicio ApliChats')
  if ($i -lt 0) { Write-Output "no ApliChats in $p"; continue }
  # search backwards for the class ternary near the tabs
  $start = [Math]::Max(0, $i - 500)
  $chunk = $c.Substring($start, [Math]::Min(700, $c.Length - $start))
  if ($chunk.Contains($jsOld)) {
    $chunk2 = $chunk.Replace($jsOld, $jsNew)
    # also set light inactive to same blue for consistency on that strip
    if ($chunk2.Contains($jsOldLight)) {
      $chunk2 = $chunk2.Replace($jsOldLight, 'bg-white text-apli-chat-tab border border-gray-200 hover:bg-gray-50')
    }
    $c2 = $c.Substring(0, $start) + $chunk2 + $c.Substring($start + $chunk.Length)
    [IO.File]::WriteAllText($p, $c2)
    Write-Output "patched tabs in $p"
  } elseif ($chunk.Contains('text-apli-chat-tab')) {
    Write-Output "already patched $p"
  } else {
    Write-Output "pattern not found near tabs in $p"
    [IO.File]::WriteAllText('C:\Users\Marihuana\Downloads\Apli\scratch_tab_chunk.txt', $chunk)
  }
}

# bump css cache
foreach ($html in @('C:\Users\Marihuana\Downloads\Apli\public\index.html','C:\Users\Marihuana\Downloads\Apli\dist\index.html')) {
  if (-not (Test-Path $html)) { continue }
  $h = [IO.File]::ReadAllText($html)
  $h2 = [regex]::Replace($h, 'index\.css\?[^"\s]+', 'index.css?v=apli-tab-blue-1')
  $h2 = [regex]::Replace($h2, 'index-apli-main\.js\?v=\d+', 'index-apli-main.js?v=74')
  if ($h2 -ne $h) {
    [IO.File]::WriteAllText($html, $h2)
    Write-Output "bumped cache in $html"
  }
}
