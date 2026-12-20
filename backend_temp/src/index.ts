/**
 * Punto de entrada del servidor
 * WhatsApp CRM Backend
 */
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { SERVER_ROOT } from './serverRoot.js';
dotenv.config({ path: path.join(SERVER_ROOT, '.env') });

import express, { Express } from 'express';
import cors from 'cors';
import { testConnection } from './config/database.js';
import { validateWhatsAppRuntimeConfig } from './services/whatsappConfigService.js';
import { logger } from './utils/logger.js';
import webhookRoutes from './routes/webhook.js';
import instagramWebhookRoutes from './routes/instagramWebhook.js';
import telegramWebhookRoutes from './routes/telegramWebhook.js';
import twilioWebhookRoutes from './routes/twilioWebhook.js';
import apiRoutes from './routes/api.js';
import trackRoutes from './routes/track.js';
import saasRoutes from './routes/saas.js';
import { checkAndSendScheduledEvents } from './services/schedulerService.js';

// En Render no hay cuenta de servicio de Google. Un fallo de credenciales no debe tumbar el login.
process.on('unhandledRejection', (err) => {
  logger.error('unhandledRejection', err);
});
process.on('uncaughtException', (err) => {
  logger.error('uncaughtException', err);
});

const apiPublicUrl = String(process.env.API_PUBLIC_URL || '').trim().replace(/\/$/, '');
const webhookUrl = String(process.env.WEBHOOK_URL || '').trim();
let metaAttachmentsOrigin = '';
try {
  if (apiPublicUrl) metaAttachmentsOrigin = apiPublicUrl;
  else if (webhookUrl) metaAttachmentsOrigin = new URL(webhookUrl).origin;
} catch {
  metaAttachmentsOrigin = '';
}
logger.info('Adjuntos Instagram/Messenger: URL base para que Meta baje /uploads', {
  API_PUBLIC_URL: apiPublicUrl || '(vacío — Meta usará WEBHOOK_URL o fallará con localhost)',
  derivado: metaAttachmentsOrigin || '(no se pudo derivar; revisa .env)',
});

const app: Express = express();
const PORT = Number(process.env.PORT || 8080);

// [DEBUG_REQUEST middleware eliminado — generaba logs masivos y costo extra en Cloud Logging]

// Logging de requests (MOVIDO AL INICIO PARA DEBUG)
app.use((req, res, next) => {
  logger.info(`📨 ${req.method} ${req.path}`, {
    origin: req.get('origin'),
    userAgent: req.get('user-agent'),
  });
  next();
});

// --- CORS ---
const rawCorsOrigins = String(process.env.CORS_ORIGIN || '').trim();
const allowedOrigins = rawCorsOrigins
  ? rawCorsOrigins.split(/[\s,]+/).map(o => o.trim()).filter(Boolean)
  : [];

const corsOptions = {
  origin: (origin, callback) => {
    // 1. Permitir peticiones sin Origin (webhooks, etc)
    if (!origin) return callback(null, true);

    // 2. Limpiar lista de orígenes permitidos
    const alwaysAllowed = [
      'https://apli-app.com',
      'https://www.apli-app.com',
      'https://apli-gestion.web.app',
      'https://apli-gestion.firebaseapp.com',
    ]
    const origins = [
      ...new Set([
        ...(allowedOrigins.length > 0
          ? allowedOrigins
          : ['https://nudo-crm.web.app', 'https://waami-api.web.app', 'https://iconos-sistema-erp.web.app']),
        ...alwaysAllowed,
      ]),
    ];
    
    // 3. Verificar coincidencia (Lógica expandida para debug)
    const isAllowed = origins.includes(origin) || 
                      origin.includes('nudo-crm.web.app') || 
                      origin.includes('iconos-sistema-erp.web.app') ||
                      origin.includes('waami-api.web.app') ||
                      origin === 'https://apli-app.com' ||
                      origin === 'https://www.apli-app.com' ||
                      origin.endsWith('.apli-app.com');

    if (isAllowed) {
      return callback(null, true);
    }

    // 4. Log de rechazo para debug
    logger.warn('⚠️ CORS BLOQUEADO', { 
      origin, 
      allowedList: origins,
      envVar: process.env.CORS_ORIGIN 
    });
    return callback(new Error(`CORS: Origin ${origin} not allowed`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'x-slot-id',
    'x-company-id',
    'x-erp-company-id',
    'x-erp-user-id',
    'Accept'
  ],
};

app.use(cors(corsOptions));

// Responder OK a todas las preflight requests (OPTIONS) de forma explícita
app.options('*', cors(corsOptions));

app.use(express.json({ 
  limit: '10mb',
  verify: (req: any, res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Archivos estáticos
const isCloudRun = !!process.env.K_SERVICE || process.env.NODE_ENV === 'production';
const uploadsPath = isCloudRun
  ? '/tmp/uploads'
  : path.join(SERVER_ROOT, 'public', 'uploads');

if (!fs.existsSync(uploadsPath)) {
  fs.mkdirSync(uploadsPath, { recursive: true });
}

app.use('/uploads', express.static(uploadsPath));
// Middleware para extraer slotId de la URL del webhook si existe
const webhookSlotMiddleware = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const { slotId } = req.params;
  if (slotId) (req as any).slotId = slotId;
  next();
};

// Rutas
app.use('/api/webhook/whatsapp/:slotId?', webhookSlotMiddleware, webhookRoutes);
app.use('/api/webhook/instagram/:slotId?', webhookSlotMiddleware, instagramWebhookRoutes);
app.use('/api/webhook/telegram/:slotId?', webhookSlotMiddleware, telegramWebhookRoutes);
app.use('/api/webhook/twilio/:slotId?', webhookSlotMiddleware, twilioWebhookRoutes);
app.use('/track', trackRoutes);   // 🔗 Link tracking de Instagram

// 🏢 SaaS Routes (DEBEN IR ANTES DE /api PARA EVITAR EL AUTH MIDDLEWARE)
app.use('/api/saas', saasRoutes); 

// Rutas protegidas generales
app.use('/api', apiRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Ruta raíz
app.get('/', (req, res) => {
  res.json({
    name: 'Iconos API',
    version: '1.0.0',
    endpoints: {
      webhook: '/api/webhook/whatsapp',
      api: '/api',
      health: '/health',
    },
  });
});

// Manejo de errores
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  logger.error('Error no manejado', {
    error: err.message,
    stack: err.stack,
    path: req.path,
  });

  res.status(err.status || 500).json({
    error: process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message,
  });
});

// Inicializar servidor
async function startServer() {
  try {
    // Diagnóstico de entorno
    const hasDbUrl = !!process.env.DATABASE_URL;
    if (!hasDbUrl) {
      logger.error('❌ CRÍTICO: La variable DATABASE_URL no está definida. Cloud Run FALLARÁ.');
    } else {
      if (process.env.DATABASE_URL?.includes('localhost') || process.env.DATABASE_URL?.includes('127.0.0.1')) {
        logger.error('⚠️ ALERTA: DATABASE_URL apunta a LOCALHOST. Esto NO funcionará en Cloud Run.');
      }
      const maskedUrl = process.env.DATABASE_URL?.replace(/:([^@]+)@/, ':****@');
      logger.info('🔍 Diagnóstico: DATABASE_URL detectada', { url: maskedUrl });
    }

    // Verificar conexión a base de datos
    const dbConnected = await testConnection();
    if (!dbConnected) {
      logger.error('❌ No se pudo conectar a la base de datos al inicio. Verifica DATABASE_URL.');
      // NO hacemos process.exit(1) para permitir que el contenedor arranque y responda health checks
    } else {
      logger.info('✅ Conexión a base de datos establecida');
    }

    // Verificar configuración de WhatsApp
    const whatsappValid = await validateWhatsAppRuntimeConfig();
    if (!whatsappValid.ok) {
      logger.warn('Configuración de WhatsApp incompleta. Algunas funciones no estarán disponibles.');
    }

    // En Cloud Run, el host DEBE ser 0.0.0.0
    const HOST = '0.0.0.0';

    // Iniciar servidor (capturar errores como EADDRINUSE para que no quede unhandled)
    const server = app.listen(PORT, HOST, () => {
      logger.info(`🚀 Servidor iniciado en http://${HOST}:${PORT}`);
      logger.info(`📡 Webhook: http://localhost:${PORT}/api/webhook/whatsapp`);
      logger.info(`✈️ Telegram Webhook: http://localhost:${PORT}/api/webhook/telegram`);
      logger.info(`💬 Twilio Webhook: http://localhost:${PORT}/api/webhook/twilio`);
      logger.info(`🔌 API REST: http://localhost:${PORT}/api`);
      logger.info(`💚 Health: http://localhost:${PORT}/health`);

      // Iniciar scheduler de tareas programadas
      // Default: 60s (era 5s → -92% de queries a DB en idle)
      const schedulerIntervalMs = Number(process.env.SCHEDULER_INTERVAL_MS || 60000);
      const effectiveIntervalMs =
        Number.isFinite(schedulerIntervalMs) && schedulerIntervalMs > 0 ? schedulerIntervalMs : 60000;
      setInterval(() => {
        // Sin logger.info por tick — evita spam de Cloud Logging
        void checkAndSendScheduledEvents().catch((e) => {
          logger.error('Scheduler interval error', e);
        });
      }, effectiveIntervalMs);
      logger.info('⏰ Scheduler de tareas programadas iniciado', { intervalMs: effectiveIntervalMs });
    });

    server.on('error', (err: any) => {
      if (err?.code === 'EADDRINUSE') {
        logger.error(`Puerto ${PORT} ya está en uso. Evita ejecutar múltiples instancias del backend.`, {
          code: err.code,
          port: PORT,
        });
        process.exit(1);
      }
      throw err;
    });
  } catch (error) {
    logger.error('Error al iniciar servidor', error);
    process.exit(1);
  }
}

// Manejar cierre graceful
process.on('SIGTERM', () => {
  logger.info('SIGTERM recibido, cerrando servidor...');
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT recibido, cerrando servidor...');
  process.exit(0);
});

// Iniciar
startServer();

