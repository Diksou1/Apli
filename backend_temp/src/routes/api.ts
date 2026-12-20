/**
 * Rutas API REST para el frontend
 */
import { Router } from 'express';
import { getConversations, getConversationMessages, clearConversationMessages } from '../controllers/conversationsController.js';
import { sendMessage, sendMedia, uploadFile } from '../controllers/messagesController.js';
import { updateUser, getUser, deleteUser } from '../controllers/usersController.js';
import { getStats } from '../controllers/statsController.js';
import { getBotProfile } from '../controllers/botController.js';
import { getScheduledEvents, createScheduledEvent, updateScheduledEvent, deleteScheduledEvent, deleteAllScheduledEvents } from '../controllers/scheduledController.js';
import { getLabels, createLabel, updateLabel, deleteLabel, syncUserLabels, getUserLabels } from '../controllers/labelsController.js';
import { upload } from '../utils/multer.js';
import { getGmailMessageMetadata } from '../controllers/gmailMetadataController.js';
import { logger } from '../utils/logger.js';
import {
  getIntegrationsStatus,
  getGmailConfig,
  saveGmailConfig,
  connectWhatsApp,
  disconnectWhatsApp,
  getWhatsAppConfig,
  saveWhatsAppConfig,
  embeddedSignupWhatsApp,
  getTwilioConfig,
  saveTwilioConfig,
  testTwilioConfig,
  getErpConfig,
  saveErpConfig,
} from '../controllers/integrationsController.js';
import { saveManualConnection as igSaveManual, linkAccessToken as igLink, disconnect as igDisconnect } from '../controllers/instagramOAuthController.js';
import { saveManualConnection as msSaveManual, linkAccessToken as msLink, disconnect as msDisconnect } from '../controllers/messengerOAuthController.js';
import { connectTelegram, disconnectTelegram, getTelegramStatus, telegramBotAvatar, telegramUserAvatar } from '../controllers/telegramController.js';
import { gmailOAuthLogin, gmailOAuthCallback } from '../controllers/gmailOAuthController.js';
import instagramRoutes from './instagram.js';
import messengerRoutes from './messenger.js';
import { handleErpSignal } from '../controllers/erpController.js';
import { handleAiAutomationWebhook, getLastAiEvent, testWebhookPath } from '../controllers/aiAutomationController.js';
import { handleYapePayment } from '../controllers/yapePaymentController.js';
import { handleArpPaymentRegister } from '../controllers/arpPaymentController.js';
import { handleArpNotification, handleArpDeviceKey } from '../controllers/arpNotificationController.js';
import { getCatalog, syncCatalog } from '../controllers/catalogController.js';

import { authMiddleware } from '../middleware/auth.js';
import { proxyMedia } from '../controllers/proxyController.js';


const router = Router();

// --- RUTAS PÚBLICAS (Webhooks / Callbacks / Avatars) ---
router.get('/public/gmail/oauth/callback', gmailOAuthCallback);
router.post('/webhooks/bot-crm', handleAiAutomationWebhook);
router.get('/webhooks/last-event', getLastAiEvent);
router.get('/webhooks/test', testWebhookPath);
router.post('/yape-payment', handleYapePayment);
router.post('/yape-event', handleYapePayment);
// Celular del dueño: JWT o x-arp-key. NUNCA poner estas dos detrás de authMiddleware.
router.post('/arp/notification', handleArpNotification);
router.post('/arp/device-key', handleArpDeviceKey);
// Alias usado por apli-gestion.web.app (sync ARP → Neon sin JWT)
router.post('/arp-payment', handleArpPaymentRegister);
router.post('/arp/payments/register', handleArpPaymentRegister);
router.get('/telegram/bot/avatar', telegramBotAvatar);
router.get('/telegram/user/avatar/:userId', telegramUserAvatar);
router.get('/proxy/media', proxyMedia);


import { oauthCallback as msgCallback } from '../controllers/messengerOAuthController.js';
import { oauthCallback as igCallback } from '../controllers/instagramOAuthController.js';

router.get('/messenger/oauth/callback', msgCallback);
router.get('/instagram/oauth/callback', igCallback);

// --- RUTAS PROTEGIDAS ---
router.use(authMiddleware);

router.use('/instagram', instagramRoutes);
router.use('/messenger', messengerRoutes);

// --- RUTAS DE DESCONEXIÓN (PRIORIDAD MÁXIMA) ---
router.post('/integrations/instagram/disconnect', (req, res, next) => {
  logger.info('>>> PETICIÓN DE DESCONEXIÓN INSTAGRAM RECIBIDA');
  igDisconnect(req, res);
});
router.post('/integrations/messenger/disconnect', (req, res, next) => {
  logger.info('>>> PETICIÓN DE DESCONEXIÓN MESSENGER RECIBIDA');
  msDisconnect(req, res);
});
router.post('/messenger/disconnect', (req, res, next) => {
  logger.info('>>> PETICIÓN DE DESCONEXIÓN MESSENGER (ALT) RECIBIDA');
  msDisconnect(req, res);
});
router.post('/instagram/disconnect', (req, res, next) => {
  logger.info('>>> PETICIÓN DE DESCONEXIÓN INSTAGRAM (ALT) RECIBIDA');
  igDisconnect(req, res);
});

router.get('/conversations', getConversations);
router.get('/conversations/:userId/messages', getConversationMessages);
router.delete('/conversations/:userId/messages', clearConversationMessages);
router.get('/gmail/messages/:messageId/metadata', getGmailMessageMetadata);
router.get('/gmail/oauth/login', gmailOAuthLogin);

router.get('/integrations/status', getIntegrationsStatus);
router.get('/integrations/gmail/config', getGmailConfig);
router.post('/integrations/gmail/config', saveGmailConfig);
router.post('/integrations/whatsapp/connect', connectWhatsApp);
router.post('/integrations/whatsapp/disconnect', disconnectWhatsApp);
router.get('/integrations/whatsapp/config', getWhatsAppConfig);
router.post('/integrations/whatsapp/config', saveWhatsAppConfig);
router.post('/integrations/whatsapp/embedded-signup', embeddedSignupWhatsApp);
router.get('/integrations/telegram/status', getTelegramStatus);
router.post('/integrations/telegram/connect', connectTelegram);
router.post('/integrations/telegram/disconnect', disconnectTelegram);
// Eliminados de aquí para evitar duplicidad y priorizar los de arriba

router.post('/integrations/meta/link', async (req: any, res) => {
  try {
    const { type, accessToken } = req.body as { type: string; accessToken: string };
    const companyId = req.user?.company_id;
    const slotId = req.slotId || 'slot-1';

    if (!accessToken || !type) return void res.status(400).json({ error: 'type y accessToken son requeridos' });
    if (type === 'instagram') {
      await igLink(accessToken, companyId, slotId);
      res.json({ success: true });
    } else if (type === 'messenger') {
      await msLink(accessToken, companyId, slotId);
      res.json({ success: true });
    } else res.status(400).json({ error: `Tipo no soportado: ${type}` });
  } catch (e: any) { res.status(500).json({ error: e.message || 'Error al guardar' }); }
});

router.get('/integrations/twilio/config', getTwilioConfig);
router.post('/integrations/twilio/config', saveTwilioConfig);
router.post('/integrations/twilio/test', testTwilioConfig);
router.get('/integrations/erp/config', getErpConfig);
router.post('/integrations/erp/config', saveErpConfig);

// --- CATÁLOGO ---
router.get('/catalog', getCatalog);
router.post('/catalog/sync', syncCatalog);

router.post('/messages/send', sendMessage);
router.post('/messages/send-media', upload.single('file'), sendMedia);
router.post('/upload', upload.single('file'), uploadFile);
router.get('/messages/:messageId/media', async (req: any, res) => {
  try {
    const { MessageModel } = await import('../models/Message.js');
    const { getSignedUrl } = await import('../services/storageService.js');
    const msg = await MessageModel.findById(req.params.messageId);
    if (!msg) return res.status(404).json({ error: 'Mensaje no encontrado' });
    if (!msg.media_url) return res.status(400).json({ error: 'Mensaje sin multimedia' });
    res.json({ url: await getSignedUrl(msg.media_url) });
  } catch (error) { res.status(500).json({ error: 'Error al generar URL' }); }
});

router.get('/users/:userId', getUser);
router.put('/users/:userId', updateUser);
router.delete('/users/:userId', deleteUser);
router.get('/stats', getStats);
router.get('/bot/profile', getBotProfile);
router.post('/erp/signal', handleErpSignal);

router.get('/scheduled-events', getScheduledEvents);
router.post('/scheduled-events', createScheduledEvent);
router.put('/scheduled-events/:id', updateScheduledEvent);
router.delete('/scheduled-events/:id', deleteScheduledEvent);
router.delete('/scheduled-events', deleteAllScheduledEvents);

router.get('/labels', getLabels);
router.post('/labels', createLabel);
router.put('/labels/:id', updateLabel);
router.delete('/labels/:id', deleteLabel);
router.get('/users/:userId/labels', getUserLabels);
router.post('/users/:userId/labels/sync', syncUserLabels);

export default router;
