# WhatsApp CRM - Backend

Backend para integración con WhatsApp Business API (Meta Cloud API).

## 🚀 Inicio Rápido

### 1. Instalar dependencias
```bash
npm install
```

### 2. Configurar variables de entorno
Copia el archivo `.env.example` a `.env` y completa los valores:

```bash
# En Windows PowerShell
Copy-Item .env.example .env

# En Linux/Mac
cp .env.example .env
```

**Variables importantes:**
- `DATABASE_URL`: URL de conexión a PostgreSQL
- `WHATSAPP_PHONE_NUMBER_ID`: ID del número de teléfono de WhatsApp Business
- `WHATSAPP_ACCESS_TOKEN`: Token de acceso de Meta
- `WHATSAPP_APP_SECRET`: Secret de la aplicación de Meta
- `WHATSAPP_VERIFY_TOKEN`: Token secreto para verificar webhooks

### 3. Configurar base de datos
```bash
# Crear base de datos
createdb whatsapp_crm

# Ejecutar migraciones
psql -d whatsapp_crm -f migrations/001_initial_schema.sql
```

### 4. Ejecutar en desarrollo
```bash
npm run dev
```

El servidor estará disponible en `http://localhost:3001`

## 📁 Estructura del Proyecto

```
server/
├── src/
│   ├── config/          # Configuración (DB, WhatsApp)
│   ├── controllers/     # Controladores de rutas
│   ├── services/        # Lógica de negocio
│   ├── models/          # Modelos de datos
│   ├── routes/          # Definición de rutas
│   ├── middleware/      # Middleware (auth, validación)
│   ├── utils/           # Utilidades
│   └── index.ts         # Punto de entrada
├── migrations/          # Scripts SQL
└── package.json
```

## 🔧 Scripts Disponibles

- `npm run dev`: Ejecuta en modo desarrollo con hot-reload
- `npm run build`: Compila TypeScript a JavaScript
- `npm start`: Ejecuta la versión compilada
- `npm run migrate`: Ejecuta migraciones de base de datos

## 📚 Documentación

Ver `../ARQUITECTURA_WHATSAPP.md` para la documentación completa de la arquitectura.

## 💚 IRISIA (Yape) → CRM

IRISIA envía eventos de pago por HTTP al backend del CRM.

- Endpoint: `POST /api/yape-payment` (alias: `POST /api/yape-event`)
- Seguridad: define `IRISIA_INGEST_KEY` en `server/.env` y envía el header `X-IRISIA-KEY`.
- Respuestas:
  - `200` procesado
  - `409` `uniqueId` duplicado (deduplicación)
  - `400` payload inválido
  - `401` sin clave / clave incorrecta

