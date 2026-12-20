$cssPath = 'C:\Users\Marihuana\Downloads\Apli\public\assets\index.css'
$c = [IO.File]::ReadAllText($cssPath)
$m = [regex]::Match($c, '\.text-gray-200\s*\{[^}]+\}')
Write-Output ('match=' + $m.Value)

$js = [IO.File]::ReadAllText('C:\Users\Marihuana\Downloads\Apli\public\assets\index-apli-main.js')
$needles = @('Inicio Apli', 'Leads', 'bg-white/10 text-gray-200', 'text-gray-200 border')
foreach ($n in $needles) {
  $i = $js.IndexOf($n)
  Write-Output ("needle=$n i=$i")
}
$i = $js.IndexOf('bg-white/10 text-gray-200')
if ($i -lt 0) { $i = $js.IndexOf('text-gray-200') }
if ($i -ge 0) {
  $start = [Math]::Max(0, $i - 200)
  $len = [Math]::Min(800, $js.Length - $start)
  [IO.File]::WriteAllText('C:\Users\Marihuana\Downloads\Apli\scratch_tabs.txt', $js.Substring($start, $len))
  Write-Output 'wrote scratch_tabs.txt'
}

# count text-gray-200 in js
$cnt = ([regex]::Matches($js, 'text-gray-200')).Count
Write-Output ("text-gray-200 count in main js=$cnt")
