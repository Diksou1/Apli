# 📦 Guía de Instalación - WhatsApp CRM Backend

## Prerrequisitos

1. **Node.js** (v18 o superior)
2. **PostgreSQL** (v12 o superior)
3. **Cuenta de Meta Developers** (para WhatsApp Business API)

## Paso 1: Instalar Dependencias

```bash
cd server
npm install
```

## Paso 2: Configurar Base de Datos

### 2.1 Crear base de datos

```bash
# En PostgreSQL
createdb whatsapp_crm

# O usando psql
psql -U postgres
CREATE DATABASE whatsapp_crm;
\q
```

### 2.2 Ejecutar migraciones

```bash
# Opción 1: Desde psql
psql -d whatsapp_crm -f migrations/001_initial_schema.sql

# Opción 2: Desde pgAdmin o cualquier cliente SQL
# Abre el archivo migrations/001_initial_schema.sql y ejecútalo
```

## Paso 3: Configurar Variables de Entorno

1. Crea un archivo `.env` en la carpeta `server/`:

```bash
# En Windows PowerShell
Copy-Item ENV_VARIABLES.md .env
# Luego edita .env y completa los valores

# En Linux/Mac
cp ENV_VARIABLES.md .env
# Luego edita .env y completa los valores
```

2. Completa las variables en `.env`:

```env
# Base de datos
DATABASE_URL=postgresql://usuario:password@localhost:5432/whatsapp_crm

# WhatsApp (obtener de Meta Developers)
WHATSAPP_PHONE_NUMBER_ID=tu_phone_number_id
WHATSAPP_ACCESS_TOKEN=tu_access_token
WHATSAPP_APP_SECRET=tu_app_secret
WHATSAPP_VERIFY_TOKEN=tu_token_secreto_aleatorio

# Gemini AI
GEMINI_API_KEY=tu_gemini_key
```

## Paso 4: Configurar WhatsApp en Meta

### 4.1 Crear App en Meta Developers

1. Ve a https://developers.facebook.com/apps
2. Crea una nueva app o selecciona una existente
3. Agrega el producto **"WhatsApp"**

### 4.2 Obtener Credenciales

En la sección **"Getting Started"** de WhatsApp:

- **Phone Number ID**: Se muestra en la página principal
- **Access Token**: 
  - Para desarrollo: Token temporal (válido 24 horas)
  - Para producción: Token permanente (requiere aprobación)
- **App Secret**: En **Configuración > Básico > App Secret**

### 4.3 Configurar Webhook (Desarrollo Local)

Para desarrollo local, necesitas exponer tu servidor con **ngrok**:

```bash
# Instalar ngrok (si no lo tienes)
# Descarga desde: https://ngrok.com/download

# Ejecutar ngrok
ngrok http 3001

# Copia la URL HTTPS (ej: https://abc123.ngrok.io)
```

### 4.4 Configurar Webhook en Meta

1. En Meta Developers, ve a **WhatsApp > Configuration**
2. En **Webhook**, haz clic en **"Edit"**
3. Configura:
   - **Callback URL**: `https://tu-url-ngrok.io/api/webhook/whatsapp`
   - **Verify Token**: El mismo que pusiste en `WHATSAPP_VERIFY_TOKEN`
4. Haz clic en **"Verify and Save"**
5. En **Webhook fields**, suscríbete a:
   - ✅ `messages`
   - ✅ `message_status`

## Paso 5: Ejecutar el Servidor

### Desarrollo (con hot-reload)

```bash
npm run dev
```

### Producción

```bash
# Compilar TypeScript
npm run build

# Ejecutar
npm start
```

El servidor estará disponible en `http://localhost:3001`

## Paso 6: Verificar Instalación

### 6.1 Health Check

```bash
curl http://localhost:3001/health
```

Debería responder:
```json
{
  "status": "ok",
  "timestamp": "...",
  "uptime": ...
}
```

### 6.2 Verificar Webhook

Meta enviará un GET request para verificar el webhook. Si todo está bien configurado, deberías ver en los logs:

```
[INFO] Verificación de webhook recibida
[INFO] Webhook verificado exitosamente
```

### 6.3 Probar Envío de Mensaje

Desde Meta Developers, puedes enviar un mensaje de prueba a tu número de WhatsApp Business. Deberías ver en los logs:

```
[INFO] Mensaje entrante recibido
[INFO] Enviando mensaje de bienvenida
```

## Solución de Problemas

### Error: "Cannot connect to database"

- Verifica que PostgreSQL esté corriendo
- Verifica `DATABASE_URL` en `.env`
- Verifica que la base de datos `whatsapp_crm` exista

### Error: "WhatsApp configuration invalid"

- Verifica que todas las variables de WhatsApp estén en `.env`
- Verifica que el Access Token sea válido (no expirado)

### Webhook no se verifica

- Verifica que ngrok esté corriendo
- Verifica que `WHATSAPP_VERIFY_TOKEN` coincida en Meta y `.env`
- Verifica que el servidor esté corriendo en el puerto correcto

### Mensajes no llegan

- Verifica que el webhook esté suscrito a `messages`
- Verifica los logs del servidor
- Verifica que el número de teléfono esté verificado en Meta

## Próximos Pasos

1. ✅ Backend funcionando
2. ⏭️ Configurar frontend para consumir la API
3. ⏭️ Probar flujo completo de mensajes
4. ⏭️ Configurar para producción

