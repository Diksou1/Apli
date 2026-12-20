$ErrorActionPreference = 'Stop'
Get-ChildItem 'C:\Users\Marihuana\Downloads\Apli\dist\assets\*.js' |
  Sort-Object Length -Descending |
  Select-Object -First 15 Name, Length |
  ForEach-Object { '{0,10:N0} KB  {1}' -f ($_.Length/1KB), $_.Name }
