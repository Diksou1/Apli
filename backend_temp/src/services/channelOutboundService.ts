/**
 * Envío de texto del bot al canal del usuario (WhatsApp, Instagram, Messenger, etc.)
 */
import { getWhatsAppService } from './whatsappService.js';
import { sendMetaTextMessage, sendTelegramTextMessage } from '../controllers/messagesController.js';
import { twilioService } from './twilioService.js';
import { logger } from '../utils/logger.js';

export async function sendBotTextToUser(opts: {
  user: { id: string; phone: string; channel?: string; company_id?: string | null; slot_id?: string };
  text: string;
  companyId?: string | null;
  slotId?: string;
}): Promise<string> {
  const user = opts.user;
  const slotId = opts.slotId || user.slot_id || 'slot-1';
  const companyId = opts.companyId ?? user.company_id ?? undefined;
  const channel = String(user.channel || 'whatsapp').toLowerCase();
  const recipientId = String(user.phone || '').trim();
  if (!recipientId) throw new Error('Usuario sin recipient id');

  if (channel === 'whatsapp') {
    const wa = await getWhatsAppService(companyId, slotId);
    return wa.sendTextMessage(recipientId, opts.text);
  }
  if (channel === 'instagram' || channel === 'messenger') {
    return sendMetaTextMessage(recipientId, opts.text, channel as 'instagram' | 'messenger', companyId, slotId);
  }
  if (channel === 'telegram') {
    return sendTelegramTextMessage(recipientId, opts.text, undefined, companyId, slotId);
  }
  if (channel === 'sms') {
    const { sid } = await twilioService.sendSMS(recipientId, opts.text, companyId, slotId);
    return sid;
  }
  logger.warn('sendBotTextToUser: canal no soportado', { channel, userId: user.id });
  throw new Error(`Canal no soportado: ${channel}`);
}
