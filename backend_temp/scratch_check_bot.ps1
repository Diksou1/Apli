$argsList = @(
  'logging','read',
  'resource.type=cloud_run_revision AND resource.labels.service_name=iconos-crm-backend AND resource.labels.revision_name=iconos-crm-backend-00326-sdp',
  '--project=cubic-9dfb1','--limit=40','--freshness=15m','--format=value(timestamp,textPayload)'
)
& gcloud @argsList 2>&1 | Out-File "$env:TEMP\crm_new.txt" -Encoding utf8
Select-String -Path "$env:TEMP\crm_new.txt" -Pattern "botBuffer|PIX_LOCAL|OUTBOUND|Enviando mensaje|Hola|AI_WEBHOOK|webhook/whatsapp|flushHandler|Integraciones|empresa" | Select-Object -First 40
Write-Host "---- raw recent ----"
Get-Content "$env:TEMP\crm_new.txt" | Select-Object -First 30
