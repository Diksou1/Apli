$ErrorActionPreference = 'Stop'
$path = 'C:\Users\Marihuana\Downloads\Apli\dist\assets\index.css'
$css = [IO.File]::ReadAllText($path)
$patterns = @(
  '#root\{[^}]{0,300}\}',
  'body\{[^}]{0,300}\}',
  'html\{[^}]{0,300}\}',
  'opacity:0!important',
  'visibility:hidden!important',
  '#apli-boot'
)
foreach ($p in $patterns) {
  Write-Host "==== $p ===="
  $ms = [regex]::Matches($css, $p)
  Write-Host ("count=" + $ms.Count)
  $i = 0
  foreach ($m in $ms) {
    if ($i -ge 5) { break }
    Write-Host ($m.Value.Substring(0, [Math]::Min(220, $m.Value.Length)))
    $i++
  }
}
