# Solo nombres de vars (sin valores)
gcloud run services describe iconos-crm-backend --region=southamerica-east1 --project=cubic-9dfb1 --format="value(spec.template.spec.containers[0].env.name)" 2>&1 | Out-File "C:\Users\Marihuana\Downloads\Apli\scratch_crm_env_names.txt" -Encoding utf8
Select-String -Path "C:\Users\Marihuana\Downloads\Apli\scratch_crm_env_names.txt" -Pattern "TIKTOK|API_PUBLIC|FRONTEND" 
