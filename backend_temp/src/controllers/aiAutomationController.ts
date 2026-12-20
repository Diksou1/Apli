import { Request, Response } from 'express';
import { logger } from '../utils/logger.js';
import { UserModel } from '../models/User.js';
import { MessageModel } from '../models/Message.js';
import { processCrmBrain } from '../services/crmBrainService.js';
import { getWhatsAppService } from '../services/whatsappService.js';
import { sendMetaTextMessage, sendTelegramTextMessage } from './messagesController.js';
import { twilioService } from '../services/twilioService.js';

let lastAiEvent: any = null;

export const updateLastAiEvent = (payload: any) => {
  const isUserMessage = payload?.data?.sender === 'user' || payload?.sender === 'user';
  lastAiEvent = { 
    ...payload, 
    _received_at: new Date().toISOString(), 
    _status: isUserMessage ? 'USER_MESSAGE_CAPTURED' : 'SYSTEM_EVENT_CAPTURED' 
  };
  return lastAiEvent;
};

export const getLastAiEvent = (req: Request, res: Response) => {
  res.json(lastAiEvent || { message: 'Esperando señal del CRM...' });
};

export const testWebhookPath = (req: Request, res: Response) => {
  res.json({ status: 'online', endpoint: '/api/webhooks/bot-crm', message: 'El CRM está listo para recibir mensajes.' });
};

export const handleAiAutomationWebhook = async (req: Request, res: Response) => {
  const requestId = Math.random().toString(36).substring(7);
  try {
    const payload = req.body;
    logger.info(`[AI_WEBHOOK_${requestId}] Payload recibido:`, JSON.stringify(payload));
    updateLastAiEvent(payload);

    const { action, userId, signal, response } = payload;
    
    if (action === 'signal' || signal || response) {
      if (userId) {
        logger.info(`[AI_WEBHOOK_${requestId}] Procesando para userId: ${userId}`);
        
        // Registrar en el brain (visuales)
        try {
           await processCrmBrain(userId, signal || payload.query || 'response_signal', 'bot');
        } catch (brainErr) {
           logger.error(`[AI_WEBHOOK_${requestId}] Error en processCrmBrain:`, brainErr);
        }
        
        if (response) {
          logger.info(`[AI_WEBHOOK_${requestId}] Detectada respuesta para enviar: "${response.substring(0, 50)}..."`);
          const user = await UserModel.findById(userId);
          
          if (!user) {
            logger.error(`[AI_WEBHOOK_${requestId}] USUARIO NO ENCONTRADO en BD: ${userId}`);
            return res.status(404).json({ error: 'Usuario no encontrado' });
          }

          const userTags = Array.isArray(user.tags) ? user.tags.map(String) : [];
          if (!user.is_bot_enabled || userTags.includes('interpreter_pause')) {
            logger.info(
              `[AI_WEBHOOK_${requestId}] PIX/ERP bloqueado — bot pausado o Encargado activo (user ${user.id})`
            );
            return res.status(200).json({
              success: true,
              skipped: true,
              reason: 'bot_paused_or_encargado',
              requestId,
            });
          }

          let providerMessageId = '';
          const channel = (user.channel || 'whatsapp').toLowerCase();
          const recipientId = String(user.phone || '').trim();

          logger.info(`[AI_WEBHOOK_${requestId}] Enviando a ${recipientId} via ${channel} (User: ${user.id})`);

          try {
            if (channel === 'whatsapp') {
              const whatsappService = await getWhatsAppService(user.company_id, user.slot_id || 'slot-1');
              providerMessageId = await whatsappService.sendTextMessage(recipientId, response);
              logger.info(`[AI_WEBHOOK_${requestId}] WhatsApp enviado. ID: ${providerMessageId}`);
            } else if (channel === 'instagram' || channel === 'messenger') {
              providerMessageId = await sendMetaTextMessage(recipientId, response, channel as any, user.company_id, user.slot_id);
              logger.info(`[AI_WEBHOOK_${requestId}] Meta enviado. ID: ${providerMessageId}`);
            } else if (channel === 'telegram') {
              providerMessageId = await sendTelegramTextMessage(recipientId, response, undefined, user.company_id, user.slot_id);
              logger.info(`[AI_WEBHOOK_${requestId}] Telegram enviado. ID: ${providerMessageId}`);
            } else if (channel === 'sms') {
              const { sid } = await twilioService.sendSMS(recipientId, response, user.company_id, user.slot_id || 'slot-1');
              providerMessageId = sid;
              logger.info(`[AI_WEBHOOK_${requestId}] SMS enviado. SID: ${providerMessageId}`);
            } else {
              logger.warn(`[AI_WEBHOOK_${requestId}] Canal no soportado: ${channel}`);
            }

            if (providerMessageId) {
              await MessageModel.create({ 
                user_id: user.id, 
                whatsapp_message_id: providerMessageId, 
                sender: 'bot', 
                text: response, 
                status: 'sent',
                company_id: user.company_id,
                slot_id: user.slot_id
              });
              logger.info(`[AI_WEBHOOK_${requestId}] Registro de mensaje creado en BD`);
            }
          } catch (sendError: any) {
            logger.error(`[AI_WEBHOOK_${requestId}] ERROR FATAL AL ENVIAR:`, {
              message: sendError.message,
              stack: sendError.stack,
              data: sendError.response?.data
            });
            // No retornamos error al ERP para que no reintente infinitamente si es un error de Meta
          }
        }
      } else {
        logger.warn(`[AI_WEBHOOK_${requestId}] Payload sin userId`);
      }
    } else {
      logger.warn(`[AI_WEBHOOK_${requestId}] Payload no reconocido como señal o respuesta`);
    }
    
    return res.status(200).json({ 
      success: true, 
      message: 'Capturado', 
      requestId,
      received: lastAiEvent._received_at 
    });
  } catch (error: any) {
    logger.error(`[AI_WEBHOOK_${requestId}] Error interno:`, error);
    return res.status(500).json({ error: 'Error interno', requestId });
  }
};
