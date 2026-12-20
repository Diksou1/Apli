$paths = @(
  'C:\Users\Marihuana\Downloads\Apli\public\assets\index-apli-main.js',
  'C:\Users\Marihuana\Downloads\Apli\dist\assets\index-apli-main.js'
)

$oldStart = 'function kXe(){const{currentTheme:t}=Eu(),[o,n]=j.useState("home"),'
# Find end: `})}const EXe=` after kXe return
foreach ($p in $paths) {
  $c = [IO.File]::ReadAllText($p)
  $i = $c.IndexOf('function kXe(){')
  $j = $c.IndexOf('const EXe=', $i)
  if ($i -lt 0 -or $j -lt 0) { Write-Output "markers fail $p i=$i j=$j"; continue }

  $newFn = @'
function kXe(){const{currentTheme:t}=Eu(),r=t==="dark",d=a.jsx("div",{className:`p-8 rounded-2xl shadow-lg border ${r?"bg-white border-gray-700":"bg-white border-gray-100"}`,children:a.jsxs("div",{className:"flex flex-col items-center text-center space-y-6",children:[a.jsx("img",{src:cXe,alt:"ApliChats",className:"w-24 h-24 object-contain shadow-lg rounded-2xl"}),a.jsxs("div",{className:"space-y-4 max-w-2xl",children:[a.jsx("h2",{className:"text-2xl font-bold text-[#4e1cab]",children:"Plataforma Omnicanal ApliChats"}),a.jsx("p",{className:`text-lg leading-relaxed ${r?"text-[#a362c3]":"text-gray-600"}`,children:"ApliChats es tu centro de comunicaciones integrado. Centraliza todas tus conversaciones digitales en una única plataforma, automatiza la atención al cliente mediante PIX y empodera a tu equipo comercial para gestionar leads y cerrar ventas de manera eficiente y escalable."})]}),a.jsxs("a",{href:"https://apli-chats.web.app/",target:"_blank",rel:"noopener noreferrer",className:"mt-4 inline-flex items-center space-x-2 px-8 py-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold transition-all duration-200 transform hover:scale-105 shadow-md hover:shadow-lg",children:[a.jsx("span",{children:"IR A ApliChats"}),a.jsx(Hc,{className:"w-5 h-5"})]})]})});return a.jsxs("div",{className:`p-6 mx-auto space-y-6 max-w-4xl ${r?"text-gray-100":"text-gray-800"}`,children:[a.jsxs("div",{className:"flex items-center space-x-4",children:[a.jsx("div",{className:"p-3 bg-indigo-500 bg-opacity-20 rounded-lg",children:a.jsx(Bm,{className:"w-8 h-8 text-indigo-500"})}),a.jsxs("div",{children:[a.jsx("h1",{className:"text-3xl font-bold text-[#4e1cab]",children:"ApliChats"}),a.jsx("p",{className:"text-sm text-gray-500",children:"Centro de comunicaciones omnicanal"})]})]}),d]})}
'@

  $c2 = $c.Substring(0, $i) + $newFn.Trim() + $c.Substring($j)
  [IO.File]::WriteAllText($p, $c2)
  Write-Output ("patched $p delta=" + ($c2.Length - $c.Length))
}

# bump cache
foreach ($html in @('C:\Users\Marihuana\Downloads\Apli\public\index.html','C:\Users\Marihuana\Downloads\Apli\dist\index.html')) {
  if (-not (Test-Path $html)) { continue }
  $h = [IO.File]::ReadAllText($html)
  $h2 = [regex]::Replace($h, 'index-apli-main\.js\?v=\d+', 'index-apli-main.js?v=75')
  if ($h2 -ne $h) {
    [IO.File]::WriteAllText($html, $h2)
    Write-Output "bumped $html"
  }
}
