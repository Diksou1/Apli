import { Request, Response } from 'express';
import { UserModel } from '../models/User.js';
import { MessageModel } from '../models/Message.js';
import { BotService } from '../services/botService.js';
import { logger } from '../utils/logger.js';
import { SettingsModel } from '../models/Settings.js';

/**
 * Manejador para el webhook de Twilio
 */
export const handleTwilioWebhook = async (req: Request, res: Response): Promise<void> => {
  try {
    res.type('text/xml').send('<Response></Response>');

    const body = req.body;
    const messageSid = body.MessageSid || body.SmsSid;
    const from = body.From;
    const text = body.Body || '';
    const numMedia = parseInt(body.NumMedia || '0', 10);

    if (!from) return void logger.warn('Twilio webhook sin número de origen');

    const user = await UserModel.findOrCreate({
      phone: from,
      name: undefined,
      channel: 'sms',
      is_bot_enabled: await SettingsModel.isBotEnabled(),
    });

    let mediaUrl = numMedia > 0 ? body.MediaUrl0 : undefined;
    let mimeType = numMedia > 0 ? body.MediaContentType0 : undefined;

    await MessageModel.create({
      user_id: user.id,
      whatsapp_message_id: messageSid,
      sender: 'user',
      type: numMedia > 0 ? 'image' : 'text',
      text,
      media_url: mediaUrl,
      mime_type: mimeType,
      status: 'delivered',
      timestamp: new Date(),
    });

    await UserModel.updateLastSeen(user.id);
    if (text.trim()) BotService.processIncomingMessage(user.id, text, messageSid).catch(() => {});

  } catch (error) {
    logger.error('Error Twilio webhook', error);
  }
};
