import { User } from '../models/User.js';
import { SettingsModel } from '../models/Settings.js';

/**
 * Utilidad para reemplazar variables dinámicas en los textos del bot o agentes
 */
export const replaceBotVariables = async (text: string, user?: User | null, channel?: string): Promise<string> => {
  if (!text) return text;

  let result = text;
  const now = new Date();

  // 1. Variables de Tiempo (Dinámicas)
  result = result.replace(/\$fecha_actual/g, now.toLocaleDateString('es-PE'));
  result = result.replace(/\$current_datetime/g, now.toLocaleString('es-PE'));

  // 2. Variables de Usuario (Bot) - Datos Reales según el CANAL
  let botName = 'AGENTE CRM';
  let botId = 'BOT-SYSTEM-ID';

  const chan = (channel || user?.channel || 'whatsapp').toLowerCase();

  const slotId = user?.slot_id || 'slot-1';
  const companyId = user?.company_id;
 
  if (chan === 'telegram') {
    botName = await SettingsModel.get('telegram_bot_name', companyId, slotId) || 'Bot Telegram';
    botId = await SettingsModel.get('telegram_bot_username', companyId, slotId) || botId;
  } else if (chan === 'instagram' || chan === 'messenger') {
    botName = await SettingsModel.get('instagram_page_name', companyId, slotId) || 'Meta Page';
    botId = await SettingsModel.get('instagram_facebook_page_id', companyId, slotId) || botId;
  } else if (chan === 'email') {
    botName = await SettingsModel.get('gmail_account_email', companyId, slotId) || 'Email Service';
    botId = botName;
  } else {
    // Default: WhatsApp
    botName = await SettingsModel.get('whatsapp_verified_name', companyId, slotId) || 'WhatsApp Business';
    botId = await SettingsModel.get('whatsapp_phone_number_id', companyId, slotId) || botId;
  }

  result = result.replace(/\$bot_id/g, botId);
  result = result.replace(/\$nombre_bot/g, botName);

  // 3. Variables de Cliente (Contexto de la Conversación)
  if (user) {
    result = result.replace(/\$customer_name/g, user.name || 'Cliente');
    result = result.replace(/\$customer_phone/g, user.phone || '');
  }

  return result;
};
