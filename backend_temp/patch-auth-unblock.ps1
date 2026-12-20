$ErrorActionPreference = 'Stop'
$classic = 'C:\Users\Marihuana\Downloads\Apli\dist\assets\index-apli-main-classic.js'
$pub = 'C:\Users\Marihuana\Downloads\Apli\public\assets\index-apli-main-classic.js'
$t = [IO.File]::ReadAllText($classic)

$old = 'r(w),T&&n(T),z&&i(z);let _=T,F=z,__apliMeSt=0,__apliFsOk=!1;try{'
$new = 'r(w),T&&n(T),z&&i(z),c(!1);try{sessionStorage.removeItem("apli_pending_onboarding")}catch{};let _=T,F=z,__apliMeSt=0,__apliFsOk=!1;try{'

if ($t.IndexOf($old) -lt 0) {
  # try alternate without z&&i(z)
  $old2 = 'r(w),T&&n(T);let _=T,F=z,__apliMeSt=0'
  Write-Host 'primary needle missing'
  Write-Host ('idx alt=' + $t.IndexOf('r(w),T&&n(T)'))
  Write-Host ('snippet=' + $t.Substring([Math]::Max(0,$t.IndexOf('__apliMeSt=0')-80), 160))
  throw 'needle not found'
}

$t2 = $t.Replace($old, $new)
if ($t2 -eq $t) { throw 'replace failed' }

# Wrap saas/me fetch with AbortController 8s if not already
$fetchOld = 'D=await fetch(`${U}/saas/me`,{headers:{Authorization:`Bearer ${w}`}})'
$fetchNew = 'D=await (async()=>{const ac=new AbortController();const tm=setTimeout(()=>ac.abort(),8000);try{return await fetch(`${U}/saas/me`,{headers:{Authorization:`Bearer ${w}`},signal:ac.signal})}finally{clearTimeout(tm)}})()'
if ($t2.Contains($fetchOld)) {
  $t2 = $t2.Replace($fetchOld, $fetchNew)
  Write-Host 'fetch timeout wrapped'
} else {
  Write-Host 'fetch needle missing (ok if already patched)'
}

[IO.File]::WriteAllText($classic, $t2)
Copy-Item $classic $pub -Force
Write-Host ('patched ok len=' + $t2.Length)
Write-Host ('earlyUnblock=' + $t2.Contains('z&&i(z),c(!1);try{sessionStorage.removeItem("apli_pending_onboarding")'))
