$paths = @(
  'C:\Users\Marihuana\Downloads\Apli\public\assets\index-apli-main.js',
  'C:\Users\Marihuana\Downloads\Apli\dist\assets\index-apli-main.js'
)
foreach ($p in $paths) {
  if (-not (Test-Path $p)) { Write-Output "missing $p"; continue }
  $c = [IO.File]::ReadAllText($p)
  $needles = @(
    'Inicio ApliChats',
    'Maestro de Clientes',
    'Estadísticas de Chats',
    'Plataforma Omnicanal',
    'IR A ApliChats',
    'Centro CRM'
  )
  foreach ($n in $needles) {
    $i = $c.IndexOf($n)
    Write-Output ("$([IO.Path]::GetFileName($p)) | $n => $i")
  }
  $i = $c.IndexOf('Inicio ApliChats')
  if ($i -ge 0) {
    $start = [Math]::Max(0, $i - 800)
    $len = [Math]::Min(2500, $c.Length - $start)
    [IO.File]::WriteAllText(($p -replace 'index-apli-main\.js$','scratch_aplichats_snip.txt'), $c.Substring($start, $len))
  }
}
