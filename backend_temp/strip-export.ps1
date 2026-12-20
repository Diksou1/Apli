$ErrorActionPreference = 'Stop'
$src = 'C:\Users\Marihuana\Downloads\Apli\dist\assets\index-apli-main.js'
$dst = 'C:\Users\Marihuana\Downloads\Apli\dist\assets\index-apli-main-classic.js'
$pub = 'C:\Users\Marihuana\Downloads\Apli\public\assets\index-apli-main-classic.js'
$t = [IO.File]::ReadAllText($src)
$n = [regex]::Replace($t, 'export\{[^}]+\}', '')
[IO.File]::WriteAllText($dst, $n)
Copy-Item -LiteralPath $dst -Destination $pub -Force
Write-Host ("ok bytes=" + $n.Length + " exportLeft=" + ([regex]::Matches($n, 'export\{')).Count)
