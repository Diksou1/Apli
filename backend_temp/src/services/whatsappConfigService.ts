import { SettingsModel } from '../models/Settings.js';

export type WhatsAppRuntimeConfig = {
  phoneNumberId: string;
  accessToken: string;
  appSecret: string;
  verifyToken: string;
  apiVersion: string;
  disabled: boolean;
};

function envStr(key: string): string {
  const v = process.env[key];
  return typeof v === 'string' ? v.trim() : '';
}

/**
 * Config dinámica: primero BD (Settings), fallback a ENV.
 * Permite registrar credenciales desde el CRM sin tocar `.env`.
 */
export async function getWhatsAppRuntimeConfig(companyId?: string, slotId: string = 'slot-1'): Promise<WhatsAppRuntimeConfig> {
  const disabled = ((await SettingsModel.get('whatsapp_disabled', companyId, slotId)) ?? 'true') === 'true';

  const [dbPhone, dbToken, dbSecret, dbVerify, dbVersion] = await Promise.all([
    SettingsModel.get('whatsapp_phone_number_id', companyId, slotId),
    SettingsModel.get('whatsapp_access_token', companyId, slotId),
    SettingsModel.get('whatsapp_app_secret', companyId, slotId),
    SettingsModel.get('whatsapp_verify_token', companyId, slotId),
    SettingsModel.get('whatsapp_api_version', companyId, slotId),
  ]);

  const phoneNumberId = String(dbPhone || envStr('WHATSAPP_PHONE_NUMBER_ID'));
  const accessToken = String(dbToken || envStr('WHATSAPP_ACCESS_TOKEN'));
  const appSecret = String(dbSecret || envStr('WHATSAPP_APP_SECRET'));
  const verifyToken = String(dbVerify || envStr('WHATSAPP_VERIFY_TOKEN'));
  const apiVersion = String(dbVersion || envStr('WHATSAPP_API_VERSION') || 'v21.0');

  return {
    phoneNumberId,
    accessToken,
    appSecret,
    verifyToken,
    apiVersion,
    disabled,
  };
}

export async function validateWhatsAppRuntimeConfig(companyId?: string, slotId: string = 'slot-1'): Promise<{
  ok: boolean;
  missing: Array<keyof Pick<WhatsAppRuntimeConfig, 'phoneNumberId' | 'accessToken' | 'appSecret' | 'verifyToken'>>;
}> {
  const cfg = await getWhatsAppRuntimeConfig(companyId, slotId);
  const missing: Array<
    keyof Pick<WhatsAppRuntimeConfig, 'phoneNumberId' | 'accessToken' | 'appSecret' | 'verifyToken'>
  > = [];
  if (!cfg.phoneNumberId) missing.push('phoneNumberId');
  if (!cfg.accessToken) missing.push('accessToken');
  if (!cfg.appSecret) missing.push('appSecret');
  if (!cfg.verifyToken) missing.push('verifyToken');
  return { ok: missing.length === 0, missing };
}

