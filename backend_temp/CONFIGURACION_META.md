# 🔧 Configuración en Meta Developers - Guía Detallada

## Paso 1: Crear/Seleccionar Aplicación

1. Ve a https://developers.facebook.com/apps
2. Si no tienes una app:
   - Clic en **"Crear app"**
   - Selecciona **"Negocio"** como tipo
   - Completa nombre y email de contacto
3. Si ya tienes una app, selecciónala

## Paso 2: Agregar Producto WhatsApp

1. En el dashboard de tu app, busca **"WhatsApp"** en la lista de productos
2. Haz clic en **"Configurar"** o **"Agregar"**
3. Sigue las instrucciones para configurar WhatsApp Business API

## Paso 3: Obtener Credenciales

### Phone Number ID

1. En la sección **"Getting Started"** de WhatsApp
2. Busca **"Phone number ID"**
3. Copia este número (ej: `123456789012345`)

### Access Token

**Para Desarrollo (Temporal):**
1. En **"Getting Started"**, busca **"Temporary access token"**
2. Haz clic en **"Generate token"**
3. Copia el token (ej: `EAABwzLixnjYBO...`)
4. ⚠️ Este token expira en 24 horas

**Para Producción (Permanente):**
1. Ve a **"WhatsApp > API Setup"**
2. En **"Access tokens"**, haz clic en **"Generate token"**
3. Selecciona los permisos necesarios
4. ⚠️ Requiere aprobación de Meta (puede tardar días)

### App Secret

1. Ve a **"Configuración > Básico"**
2. Busca **"App Secret"**
3. Haz clic en **"Mostrar"** (requiere contraseña)
4. Copia el secret

## Paso 4: Configurar Webhook

### 4.1 Preparar URL del Webhook

**Para Desarrollo Local:**
```bash
# Instalar ngrok
# Windows: Descargar de https://ngrok.com/download
# Mac: brew install ngrok
# Linux: Descargar binario

# Ejecutar ngrok
ngrok http 3001

# Copiar la URL HTTPS (ej: https://abc123.ngrok-free.app)
```

**Para Producción:**
- Usa tu dominio real: `https://tu-dominio.com/api/webhook/whatsapp`
- Debe ser HTTPS (obligatorio)

### 4.2 Configurar en Meta

1. En Meta Developers, ve a **"WhatsApp > Configuration"**
2. En la sección **"Webhook"**, haz clic en **"Edit"**
3. Completa:
   - **Callback URL**: Tu URL de webhook
   - **Verify Token**: Un token secreto aleatorio (ej: `mi_token_secreto_123`)
4. Haz clic en **"Verify and Save"**
5. Meta enviará un GET request a tu servidor
6. Si todo está bien, verás ✅ "Webhook verified"

### 4.3 Suscribirse a Eventos

1. En la misma página de configuración
2. En **"Webhook fields"**, marca:
   - ✅ `messages` - Para recibir mensajes entrantes
   - ✅ `message_status` - Para recibir estados (sent, delivered, read)
3. Haz clic en **"Save"**

## Paso 5: Verificar Número de Teléfono

1. En **"WhatsApp > API Setup"**
2. Verifica que tengas un número de teléfono asociado
3. Si no, agrega uno desde **"Phone numbers"**

## Paso 6: Probar Configuración

### 6.1 Verificar Webhook

Meta debería haber enviado un GET request. Revisa los logs de tu servidor:

```
[INFO] Verificación de webhook recibida
[INFO] Webhook verificado exitosamente
```

### 6.2 Enviar Mensaje de Prueba

1. En Meta Developers, ve a **"WhatsApp > API Setup"**
2. En **"Send and receive"**, hay una herramienta de prueba
3. Ingresa tu número personal de WhatsApp
4. Envía un mensaje de prueba
5. Deberías recibirlo en tu WhatsApp personal

### 6.3 Verificar en Logs

En los logs de tu servidor deberías ver:

```
[INFO] Webhook recibido
[INFO] Mensaje entrante recibido
[INFO] Enviando mensaje de bienvenida
[INFO] Mensaje enviado exitosamente
```

## Variables de Entorno Finales

Tu archivo `.env` debería tener:

```env
WHATSAPP_PHONE_NUMBER_ID=123456789012345
WHATSAPP_ACCESS_TOKEN=EAABwzLixnjYBO...
WHATSAPP_APP_SECRET=tu_app_secret_aqui
WHATSAPP_VERIFY_TOKEN=mi_token_secreto_123
WHATSAPP_API_VERSION=v21.0
WEBHOOK_URL=https://tu-url.com/api/webhook/whatsapp
```

## Troubleshooting

### "Webhook verification failed"

- Verifica que `WHATSAPP_VERIFY_TOKEN` en `.env` coincida con el de Meta
- Verifica que el servidor esté corriendo
- Verifica que ngrok esté activo (si es desarrollo local)
- Verifica que la URL del webhook sea accesible públicamente

### "Invalid access token"

- El token temporal expira en 24 horas, genera uno nuevo
- Verifica que el token tenga los permisos correctos
- Para producción, asegúrate de tener un token permanente

### "Phone number not verified"

- Verifica que tengas un número de teléfono asociado en Meta
- Algunos números requieren verificación adicional

## Recursos Oficiales

- **Documentación Meta Cloud API**: https://developers.facebook.com/docs/whatsapp/cloud-api
- **Guía de Webhooks**: https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks
- **Referencia de API**: https://developers.facebook.com/docs/whatsapp/cloud-api/reference

