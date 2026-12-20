$ErrorActionPreference = 'Stop'
$uri = 'https://apli-gestion.web.app/assets/index-apli-main.js?v=boot-3'
$req = [System.Net.HttpWebRequest]::Create($uri)
$req.Method = 'GET'
$resp = $req.GetResponse()
Write-Host ('Status=' + [int]$resp.StatusCode)
Write-Host ('ContentType=' + $resp.ContentType)
Write-Host ('Length=' + $resp.ContentLength)
Write-Host ('ACAO=' + $resp.Headers['Access-Control-Allow-Origin'])
Write-Host ('ACEH=' + $resp.Headers['Access-Control-Expose-Headers'])
$stream = $resp.GetResponseStream()
$reader = New-Object System.IO.StreamReader($stream)
$chunk = $reader.ReadScriptBlock
# read first 200 chars
$buf = New-Object char[] 200
$n = $reader.Read($buf, 0, 200)
Write-Host ('start=' + (-join $buf[0..([Math]::Max(0,$n-1))]))
$reader.Close(); $resp.Close()

# local file analysis
$p = 'C:\Users\Marihuana\Downloads\Apli\dist\assets\index-apli-main.js'
$fs = [IO.File]::OpenRead($p)
$ba = New-Object byte[] 120
[void]$fs.Read($ba,0,120)
$fs.Close()
Write-Host ('localStart=' + [Text.Encoding]::UTF8.GetString($ba))
Write-Host ('localSize=' + (Get-Item $p).Length)

# find bare imports
$rg = & rg -o "from\"\./[^\"]+\"" $p 2>$null | Select-Object -First 20
Write-Host 'imports:'
$rg
$rg2 = & rg -o "import\(\"[^\"]+\"\)" $p 2>$null | Select-Object -First 20
Write-Host 'dynamic:'
$rg2
