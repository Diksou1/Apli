$ErrorActionPreference = 'Stop'
Set-Location 'C:\Users\Marihuana\Downloads\Apli'

$jsPath = (Resolve-Path 'dist\assets\index-DUTGS3zH.js').Path
$utf8 = New-Object System.Text.UTF8Encoding $false
$c = $utf8.GetString([IO.File]::ReadAllBytes($jsPath))

$bak = "$jsPath.bak_dedupe"
if (-not (Test-Path $bak)) { Copy-Item $jsPath $bak -Force }

# Dedupe helper (by nombre case-insensitive, keep first)
$helper = 'function $dA(t){const e=new Map;for(const r of t||[]){if(!r||r.id==null)continue;const o=String(r.nombre||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase()||("__id__:"+r.id);if(!e.has(o))e.set(o,r)}return Array.from(e.values())}'

# Insert helper just before Gl=async (getAlmacenes)
$marker = 'Gl=async(t=null)=>{try{const e=t||ct(),r=vt(Be,"almacenes");'
$idx = $c.IndexOf($marker)
if ($idx -lt 0) { throw 'getAlmacenes marker Gl= not found' }
if ($c.Contains('function $dA(')) {
  Write-Output 'helper already present'
} else {
  $c = $c.Insert($idx, $helper)
  Write-Output 'helper inserted'
}

# Path 1: success return bare array s
$old1 = 'return n.forEach(i=>{s.push({id:i.id,...i.data()})}),s}catch{const n=Pt(r,jt("companyId","==",e)),s=await yt(n),i=[];return s.forEach(l=>{i.push({id:l.id,...l.data()})}),i.sort((l,c)=>{'
$new1 = 'return n.forEach(i=>{s.push({id:i.id,...i.data()})}),$dA(s)}catch{const n=Pt(r,jt("companyId","==",e)),s=await yt(n),i=[];return s.forEach(l=>{i.push({id:l.id,...l.data()})}),$dA(i).sort((l,c)=>{'

# The catch path currently builds into i then sorts and returns i - wait:
# return s.forEach(l=>{i.push(...)}),i.sort(...)
# forEach returns undefined, then i.sort runs - the comma operator returns sort result which is sorted array
# So replacing: s.forEach(...,i=[];return s.forEach(...),i.sort with $dA(i).sort

if (-not $c.Contains($old1)) {
  # try find partial
  $p1 = 'n.forEach(i=>{s.push({id:i.id,...i.data()})}),s}catch{const n=Pt(r,jt("companyId","==",e))'
  Write-Output "partial1 exists: $($c.Contains($p1))"
  $i1 = $c.IndexOf($p1)
  if ($i1 -ge 0) { Write-Output $c.Substring($i1, 280) }
  throw 'old1 pattern not found'
}

$c = $c.Replace($old1, $new1)
Write-Output 'Gl returns patched'

# Sanity
if (-not $c.Contains('$dA(s)')) { throw 'patch verify failed: $dA(s)' }
if (-not $c.Contains('$dA(i).sort')) { throw 'patch verify failed: $dA(i).sort' }

[IO.File]::WriteAllText($jsPath, $c, $utf8)
Write-Output ("WROTE " + $utf8.GetByteCount($c))
Write-Output 'OK dedupe almacenes in dist'
