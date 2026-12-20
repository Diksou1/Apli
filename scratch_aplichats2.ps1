$p = 'C:\Users\Marihuana\Downloads\Apli\public\assets\index-apli-main.js'
$c = [IO.File]::ReadAllText($p)
$i = $c.IndexOf('Inicio ApliChats')
$start = [Math]::Max(0, $i - 1200)
$len = [Math]::Min(4500, $c.Length - $start)
[IO.File]::WriteAllText('C:\Users\Marihuana\Downloads\Apli\scratch_aplichats_full.txt', $c.Substring($start, $len), [Text.UTF8Encoding]::new($false))
Write-Output 'wrote'
# also find stats with ascii
$j = $c.IndexOf('Estad')
Write-Output ("Estad idx near tabs: " + $c.IndexOf('Estad', $i))
Write-Output ($c.Substring($c.IndexOf('Estad', $i), 40))
