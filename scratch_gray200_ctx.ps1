$js = [IO.File]::ReadAllText('C:\Users\Marihuana\Downloads\Apli\public\assets\index-apli-main.js')
$matches = [regex]::Matches($js, '.{80}text-gray-200.{80}')
$out = New-Object System.Collections.Generic.List[string]
for ($k = 0; $k -lt $matches.Count; $k++) {
  $out.Add("---- $k ----")
  $out.Add($matches[$k].Value)
}
[IO.File]::WriteAllLines('C:\Users\Marihuana\Downloads\Apli\scratch_gray200_contexts.txt', $out)
Write-Output ("contexts=" + $matches.Count)
