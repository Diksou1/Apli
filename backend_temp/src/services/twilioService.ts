import twilio from 'twilio';
import { SettingsModel } from '../models/Settings.js';
import { logger } from '../utils/logger.js';

async function getTwilioConfig(companyId?: string, slotId: string = 'slot-1') {
  const [accountSid, authToken, fromNumber] = await Promise.all([
    SettingsModel.get('twilio_account_sid', companyId, slotId),
    SettingsModel.get('twilio_auth_token', companyId, slotId),
    SettingsModel.get('twilio_phone_number', companyId, slotId),
  ]);

  if (!accountSid || !authToken || !fromNumber) {
    throw new Error('Twilio no está totalmente configurado. Verifique Account SID, Auth Token y Phone Number.');
  }
  return { accountSid, authToken, fromNumber };
}

function normalizeToE164(phone: string): string {
  const clean = phone.replace(/\D/g, '');
  if (!phone.startsWith('+')) {
    // Si no tiene +, asumimos que necesita uno.
    return `+${clean}`;
  }
  return `+${clean}`; // Mantener el + original pero limpiar el resto
}

async function sendSMS(to: string, body: string, companyId?: string, slotId: string = 'slot-1'): Promise<{ sid: string }> {
  const normalizedTo = normalizeToE164(to);
  const { accountSid, authToken, fromNumber } = await getTwilioConfig(companyId, slotId);
  const client = twilio(accountSid, authToken);

  try {
    const message = await client.messages.create({
      body: body,
      from: fromNumber,
      to: normalizedTo,
    });
    
    logger.info('SMS enviado satisfactoriamente via Twilio', { sid: message.sid, to: normalizedTo });
    return { sid: message.sid };
  } catch (error) {
    logger.error('Error al enviar SMS via Twilio', { error, to: normalizedTo });
    throw error;
  }
}

async function sendMMS(to: string, body: string, mediaUrl: string, companyId?: string, slotId: string = 'slot-1'): Promise<{ sid: string }> {
  const normalizedTo = normalizeToE164(to);
  const { accountSid, authToken, fromNumber } = await getTwilioConfig(companyId, slotId);
  const client = twilio(accountSid, authToken);

  try {
    const message = await client.messages.create({
      body: body,
      from: fromNumber,
      to: normalizedTo,
      mediaUrl: [mediaUrl],
    });
    
    logger.info('MMS enviado satisfactoriamente via Twilio', { sid: message.sid, to: normalizedTo, mediaUrl });
    return { sid: message.sid };
  } catch (error) {
    logger.error('Error al enviar MMS via Twilio', { error, to: normalizedTo, mediaUrl });
    throw error;
  }
}

export const twilioService = {
  getTwilioConfig,
  sendSMS,
  sendMMS
};
