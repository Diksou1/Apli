# Variables de Entorno - Guía de Configuración

Copia este contenido a tu archivo `.env` y completa los valores.

```env
# ============================================
# CONFIGURACIÓN DEL SERVIDOR
# ============================================
PORT=3001
NODE_ENV=development

# ============================================
# BASE DE DATOS POSTGRESQL
# ============================================
DATABASE_URL=postgresql://usuario:password@localhost:5432/whatsapp_crm

# ============================================
# WHATSAPP BUSINESS API (META CLOUD API)
# ============================================
# Obtener estos valores desde: https://developers.facebook.com/apps
WHATSAPP_PHONE_NUMBER_ID=123456789012345
WHATSAPP_ACCESS_TOKEN=EAABwzLixnjYBO_TU_TOKEN_AQUI
WHATSAPP_APP_SECRET=tu_app_secret_aqui
WHATSAPP_VERIFY_TOKEN=tu_token_secreto_aleatorio_para_webhook
WHATSAPP_API_VERSION=v21.0

# URL del webhook (usar ngrok para desarrollo local)
# Ejemplo local: https://abc123.ngrok.io/api/webhook/whatsapp
# Ejemplo producción: https://tu-dominio.com/api/webhook/whatsapp
WEBHOOK_URL=https://tu-dominio.com/api/webhook/whatsapp

# ============================================
# GEMINI AI (EXISTENTE)
# ============================================
GEMINI_API_KEY=tu_gemini_api_key_aqui

# ============================================
# IRISIA / YAPE INGEST (App móvil)
# ============================================
# Clave compartida para proteger:
# POST /api/yape-payment  (alias: /api/yape-event)
# Enviar como header: X-IRISIA-KEY: <tu_clave>
IRISIA_INGEST_KEY=tu_clave_secreta_aqui

# ============================================
# CONFIGURACIÓN OPCIONAL
# ============================================
# CORS (orígenes permitidos, separados por coma)
CORS_ORIGIN=http://localhost:3000,http://localhost:5173
```

## 📝 Cómo obtener las credenciales de WhatsApp

1. Ve a https://developers.facebook.com/apps
2. Crea una nueva aplicación o selecciona una existente
3. Agrega el producto "WhatsApp"
4. En la sección "Getting Started":
   - **Phone Number ID**: Se muestra en la página principal
   - **Access Token**: Genera un token temporal o permanente
   - **App Secret**: En Configuración > Básico
5. Configura el webhook:
   - URL: Tu dominio o ngrok URL
   - Verify Token: El mismo que pongas en `WHATSAPP_VERIFY_TOKEN`

