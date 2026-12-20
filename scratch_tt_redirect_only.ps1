# Solo valores no secretos de TikTok redirect / scopes
$yaml = gcloud run services describe iconos-crm-backend --region=southamerica-east1 --project=cubic-9dfb1 --format=yaml 2>&1 | Out-String
$lines = $yaml -split "`n"
for ($i=0; $i -lt $lines.Length; $i++) {
  if ($lines[$i] -match 'name:\s*(TIKTOK_REDIRECT_URI|TIKTOK_SCOPES|API_PUBLIC_URL|FRONTEND_URL|FRONTEND_ORIGIN)\s*$') {
    $name = $Matches[1]
    $val = ''
    if ($lines[$i+1] -match 'value:\s*(.+)$') { $val = $Matches[1].Trim() }
    Write-Output "$name=$val"
  }
}
