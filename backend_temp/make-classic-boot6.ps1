$ErrorActionPreference = 'Stop'
$src = 'C:\Users\Marihuana\Downloads\Apli\dist\assets\index-apli-main.js'
$dst = 'C:\Users\Marihuana\Downloads\Apli\dist\assets\index-apli-main-classic.js'
$pub = 'C:\Users\Marihuana\Downloads\Apli\public\assets\index-apli-main-classic.js'
$t = [IO.File]::ReadAllText($src)
$n = [regex]::Replace($t, 'export\{[^}]+\}', '')
[IO.File]::WriteAllText($dst, $n)
Copy-Item $dst $pub -Force
Write-Host ("src=" + $t.Length + " dst=" + $n.Length + " stillExport=" + $n.Contains('export{'))

# Point boot to classic script loader
$htmlPath = 'C:\Users\Marihuana\Downloads\Apli\public\index.html'
$html = [IO.File]::ReadAllText($htmlPath)
$html = $html.Replace('APLI-BOOT-5', 'APLI-BOOT-6')
$html = $html.Replace('boot-5 · módulo ESM', 'boot-6 · classic sin export')
$html = $html.Replace("var ROOT_JS = '/assets/index-apli-main.js?v=boot-5'", "var ROOT_JS = '/assets/index-apli-main-classic.js?v=boot-6'")
$html = $html.Replace('index.css?v=boot-5', 'index.css?v=boot-6')
# Replace module boot block with classic script tag loader - simpler: change import to script inject
$html = $html.Replace('<script type="module">', '<script>')
$html = $html.Replace('if (status) status.textContent = ''1/3 Descargando JS…''
          var res = await fetch(ROOT_JS, { cache: ''no-store'' })
          if (!res.ok) throw new Error(''HTTP '' + res.status + '' al pedir el JS'')
          var buf = await res.arrayBuffer()
          if (status) status.textContent = ''2/3 JS '' + buf.byteLength + '' bytes — importando módulo…''
          if (buf.byteLength < 500000) throw new Error(''JS incompleto ('' + buf.byteLength + '' bytes). Prueba otra red.'')
          await import(ROOT_JS)
          if (status) status.textContent = ''3/3 Módulo OK — montando React…''
          setTimeout(function () {
            if (!checkMounted()) {
              fail(''Módulo importó pero React no pintó. F12 → Consola: copia el error rojo.'')
            }
          }, 10000)', @'
if (status) status.textContent = '1/2 Descargando JS classic…'
          var res = await fetch(ROOT_JS, { cache: 'no-store' })
          if (!res.ok) throw new Error('HTTP ' + res.status + ' al pedir el JS')
          var buf = await res.arrayBuffer()
          if (buf.byteLength < 500000) throw new Error('JS incompleto (' + buf.byteLength + ' bytes)')
          if (status) status.textContent = '2/2 JS ' + buf.byteLength + ' bytes — ejecutando…'
          await new Promise(function (resolve, reject) {
            var s = document.createElement('script')
            s.src = ROOT_JS
            s.onload = function () { resolve() }
            s.onerror = function () { reject(new Error('script.onerror')) }
            document.body.appendChild(s)
          })
          if (status) status.textContent = 'Script OK — montando React…'
          setTimeout(function () {
            if (!checkMounted()) {
              fail('Script ejecutó pero React no pintó. F12 → Consola.')
            }
          }, 10000)
'@)

# boot() is async with await - need script type=module OR rewrite without async
# Keep as module wrapper only for await, loading classic child script is fine
$html = $html.Replace('<script>', '<script type="module">', 1) # might replace wrong first script

[IO.File]::WriteAllText($htmlPath, $html)
Write-Host 'html patched (check manually if module tag ok)'
