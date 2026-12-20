$ErrorActionPreference = 'Stop'
$p = 'C:\Users\Marihuana\Downloads\Apli\dist\assets\index-apli-main-classic.js'
$t = [IO.File]::ReadAllText($p)
$old = 'if(!e){try{if(sessionStorage.getItem("apli_pending_onboarding")&&n.pathname!=="/setup-business")return a.jsx(kb,{to:"/setup-business",replace:!0})}catch{}return a.jsx(kb,{to:"/login",replace:!0})}'
$new = 'if(e){try{sessionStorage.removeItem("apli_pending_onboarding")}catch{}}if(!e){try{if(sessionStorage.getItem("apli_pending_onboarding")&&n.pathname!=="/setup-business")return a.jsx(kb,{to:"/setup-business",replace:!0})}catch{}return a.jsx(kb,{to:"/login",replace:!0})}'
if ($t.IndexOf($old) -lt 0) { throw 'ProtectedRoute needle missing' }
$t2 = $t.Replace($old, $new)
[IO.File]::WriteAllText($p, $t2)
Copy-Item $p 'C:\Users\Marihuana\Downloads\Apli\public\assets\index-apli-main-classic.js' -Force
Write-Host 'protected route patched'
