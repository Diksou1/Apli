import { Request, Response } from 'express';
import { SettingsModel } from '../models/Settings.js';
import { ChannelModel } from '../models/Channel.js';
import { logger } from '../utils/logger.js';
import { validateWhatsAppRuntimeConfig } from '../services/whatsappConfigService.js';
import { invalidateBotProfileCache } from './botController.js';
import { twilioService } from '../services/twilioService.js';
import { query } from '../config/database.js';

// Cache para /integrations/status — 8 queries DB por llamada, estado casi nunca cambia
const integStatusCache = new Map<string, { data: any; expiresAt: number }>();
const INTEG_STATUS_TTL_MS = 5 * 60 * 1000; // 5 minutos

/** Invalida el cache de status para una empresa/slot (llamar al conectar/desconectar). */
export function invalidateIntegStatusCache(companyId: string, slotId: string = 'slot-1'): void {
  integStatusCache.delete(`${companyId}:${slotId}`);
}

const DEFAULT_GMAIL_REDIRECT_URI = (process.env.API_PUBLIC_URL || 'http://localhost:8080').replace(/\/$/, '') + '/api/gmail/oauth/callback';

const DEFAULT_GMAIL_SCOPES =
  'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.modify';

export const getIntegrationsStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const companyId = (req as any).user?.company_id;
    const slotId = (req as any).slotId || 'slot-1';
    const forceRefresh = req.query.refresh === 'true';
    const cacheKey = `${companyId}:${slotId}`;
    const now = Date.now();

    // Servir desde caché si no hay refresh forzado (ahorra 8 queries DB por tick)
    const cached = integStatusCache.get(cacheKey);
    if (!forceRefresh && cached && cached.expiresAt > now) {
      res.set('X-Cache', 'HIT');
      res.json(cached.data);
      return;
    }

    const [gmailClientId, gmailClientSecret, gmailRefreshToken,
           instagramUserToken, messengerUserToken,
           tgToken, tgWebhook,
           twilioSid, twilioToken, twilioPhone] = await Promise.all([
      SettingsModel.get('gmail_client_id', companyId, slotId),
      SettingsModel.get('gmail_client_secret', companyId, slotId),
      SettingsModel.get('gmail_refresh_token', companyId, slotId),
      SettingsModel.get('instagram_user_access_token', companyId, slotId),
      SettingsModel.get('messenger_user_access_token', companyId, slotId),
      SettingsModel.get('telegram_bot_token', companyId, slotId),
      SettingsModel.get('telegram_webhook_url', companyId, slotId),
      SettingsModel.get('twilio_account_sid', companyId, slotId),
      SettingsModel.get('twilio_auth_token', companyId, slotId),
      SettingsModel.get('twilio_phone_number', companyId, slotId),
    ]);

    const gmailConfigured = Boolean(gmailClientId && gmailClientSecret);
    const gmailConnected = Boolean(gmailRefreshToken);
    const instagramConnected = Boolean(instagramUserToken?.trim());
    const messengerConnected = Boolean(messengerUserToken?.trim());
    const telegramConnected = Boolean(tgToken?.trim() && tgWebhook?.trim());
    const twilioConnected = Boolean(twilioSid?.trim() && twilioToken?.trim() && twilioPhone?.trim());

    const channels = await ChannelModel.findAll(companyId, slotId);
    const whatsappChannel = channels.find(c => c.type === 'whatsapp');
    const whatsappConnected = whatsappChannel?.status === 'active' && !!whatsappChannel.external_id && !!whatsappChannel.access_token;

    const responseData = {
      channels: {
        instagram: { connected: instagramConnected },
        messenger: { connected: messengerConnected },
        whatsapp: { connected: whatsappConnected },
        telegram: { connected: telegramConnected },
        tiktok: { connected: false },
        sms: { connected: twilioConnected },
        email: { connected: gmailConnected },
      },
      gmail: { configured: gmailConfigured, connected: gmailConnected },
      email: gmailConnected,
      telegram: telegramConnected,
      whatsapp: whatsappConnected,
      instagram: instagramConnected,
      messenger: messengerConnected,
      sms: twilioConnected,
      publicApiUrl: process.env.API_PUBLIC_URL || '',
    };

    integStatusCache.set(cacheKey, { data: responseData, expiresAt: now + INTEG_STATUS_TTL_MS });
    res.set('X-Cache', 'MISS');
    res.json(responseData);
  } catch (error) {
    logger.error('Error al obtener estado de integraciones', error);
    res.status(500).json({ error: 'Error al obtener estado de integraciones' });
  }
};

export const connectWhatsApp = async (req: Request, res: Response): Promise<void> => {
  try {
    const { ok, missing } = await validateWhatsAppRuntimeConfig();
    if (!ok) {
      res.status(400).json({
        success: false,
        error: `WhatsApp no está configurado. Faltan: ${missing.join(', ')}`,
        missing,
      });
      return;
    }

    const slotId = (req as any).slotId || 'slot-1';
    const companyId = (req as any).user?.company_id;
    await SettingsModel.set('whatsapp_disabled', 'false', 'WhatsApp habilitado desde Waami', companyId, slotId);
    invalidateBotProfileCache('whatsapp', slotId, companyId);
    res.json({ success: true, connected: true });
  } catch (error) {
    logger.error('Error al conectar WhatsApp', error);
    res.status(500).json({ success: false, error: 'Error al conectar WhatsApp' });
  }
};

export const getWhatsAppConfig = async (req: Request, res: Response): Promise<void> => {
  try {
    const companyId = (req as any).user?.company_id;
    const slotId = (req as any).slotId || 'slot-1';
    const channels = await ChannelModel.findAll(companyId, slotId);
    const whatsappChannel = channels.find(c => c.type === 'whatsapp');

    res.json({
      success: true,
      data: {
        phoneNumberId: whatsappChannel?.external_id || '',
        apiVersion: whatsappChannel?.settings?.apiVersion || '',
        disabled: whatsappChannel?.status !== 'active',
        hasAccessToken: Boolean(whatsappChannel?.access_token),
        hasAppSecret: Boolean(whatsappChannel?.settings?.appSecret),
        hasVerifyToken: Boolean(whatsappChannel?.settings?.verifyToken),
      },
    });
  } catch (error) {
    logger.error('Error al obtener config de WhatsApp', error);
    res.status(500).json({ success: false, error: 'Error al obtener config de WhatsApp' });
  }
};

export const saveWhatsAppConfig = async (req: Request, res: Response): Promise<void> => {
  try {
    const phoneNumberId = String(req.body?.phoneNumberId || '').trim();
    const accessToken = String(req.body?.accessToken || '').trim();
    const appSecret = String(req.body?.appSecret || '').trim();
    const verifyToken = String(req.body?.verifyToken || '').trim();
    const apiVersion = String(req.body?.apiVersion || '').trim();

    if (!phoneNumberId) {
      res.status(400).json({ success: false, error: 'phoneNumberId es requerido' });
      return;
    }
    if (!accessToken) {
      res.status(400).json({ success: false, error: 'accessToken es requerido' });
      return;
    }

    const companyId = (req as any).user?.company_id;
    const slotId = (req as any).slotId || 'slot-1';
    const channels = await ChannelModel.findAll(companyId, slotId);
    let whatsappChannel = channels.find(c => c.type === 'whatsapp');

    const { query } = await import('../config/database.js');
    if (whatsappChannel) {
      await query(
        `UPDATE channels SET external_id = $1, access_token = $2, settings = $3, status = 'active', updated_at = NOW() WHERE id = $4`,
        [phoneNumberId, accessToken, { ...(whatsappChannel.settings || {}), appSecret, verifyToken, apiVersion }, whatsappChannel.id]
      );
    } else {
      await ChannelModel.create({
        type: 'whatsapp',
        external_id: phoneNumberId,
        access_token: accessToken,
        settings: { appSecret, verifyToken, apiVersion },
        status: 'active',
        slot_id: slotId,
        company_id: companyId
      });
    }

    invalidateBotProfileCache('whatsapp', slotId, companyId);
    res.json({ success: true, message: 'Configuración de WhatsApp guardada correctamente' });
  } catch (error) {
    logger.error('Error al guardar config de WhatsApp', error);
    res.status(500).json({ success: false, error: 'Error al guardar config de WhatsApp' });
  }
};

export const embeddedSignupWhatsApp = async (req: Request, res: Response): Promise<void> => {
  try {
    const { accessToken, code, phoneNumberId, wabaId } = req.body;
    let finalToken = accessToken;

    const companyId = (req as any).user?.company_id;
    const slotId = (req as any).slotId || 'slot-1';
    if (phoneNumberId) {
      const channels = await ChannelModel.findAll(companyId, slotId);
      const existingChannel = channels.find(c => c.type === 'whatsapp');
      const tokenToUse = finalToken || existingChannel?.access_token || '';

      const { query } = await import('../config/database.js');
      if (existingChannel) {
        await query(`UPDATE channels SET external_id = $1, status = 'active', updated_at = NOW() WHERE id = $2`, [phoneNumberId, existingChannel.id]);
      } else {
        await ChannelModel.create({
          type: 'whatsapp',
          external_id: phoneNumberId,
          access_token: tokenToUse,
          name: 'WhatsApp Business',
          settings: { mode: 'easy', apiVersion: 'v21.0', waba_id: wabaId },
          status: 'active',
          slot_id: slotId,
          company_id: companyId
        });
      }
      await SettingsModel.set('whatsapp_disabled', 'false', 'Autodesbloqueo por conexión', (req as any).user?.company_id, slotId);
      invalidateBotProfileCache('whatsapp', slotId, companyId);
      res.json({ success: true, message: 'Canal vinculado', phoneId: phoneNumberId });
      return;
    }

    if (!accessToken && !code) {
      res.status(400).json({ success: false, error: 'Token o Código requerido' });
      return;
    }

    if (code) {
      try {
        const appId = await SettingsModel.get('meta_app_id', undefined, slotId) || '1868394237179539';
        const appSecret = await SettingsModel.get('meta_app_secret', undefined, slotId) || '6f4c042d78e5dbf611bcd85b6a6ffd59';
        const { default: axios } = await import('axios');
        const tokenResponse = await axios.get(`https://graph.facebook.com/v21.0/oauth/access_token`, {
          params: { client_id: appId, client_secret: appSecret, code: code }
        });
        finalToken = tokenResponse.data.access_token;
      } catch (error: any) {
        logger.error('Error intercambio code Meta', error.message);
        res.status(500).json({ success: false, error: 'Error autorizar Meta' });
        return;
      }
    }

    const { default: axios } = await import('axios');
    let realPhoneId = 'pending_id';
    let realPhoneName = 'WhatsApp Business';
    let realPhoneNumber = '';

    try {
      const meRes = await axios.get('https://graph.facebook.com/v21.0/me', {
        params: { access_token: finalToken, fields: 'id,name,whatsapp_business_accounts{phone_numbers}' }
      }).catch(() => null);
      
      const meWabas = meRes?.data?.whatsapp_business_accounts?.data || [];
      for (const biz of meWabas) {
        try {
          const phonesRes = await axios.get(`https://graph.facebook.com/v21.0/${biz.id}/phone_numbers`, {
            params: { access_token: finalToken, fields: 'id,display_phone_number,verified_name' }
          });
          const phones = phonesRes.data?.data || [];
          if (phones.length > 0) {
            realPhoneId = phones[0].id;
            realPhoneName = phones[0].verified_name || 'WhatsApp Business';
            realPhoneNumber = phones[0].display_phone_number || '';
            break;
          }
        } catch (e: any) {}
      }
    } catch (e: any) {}

    const channels = await ChannelModel.findAll(companyId, slotId);
    const whatsappChannel = channels.find(c => c.type === 'whatsapp');

    const { query } = await import('../config/database.js');
    if (whatsappChannel) {
      await query(
        `UPDATE channels SET access_token = $1, status = 'active', external_id = $2, name = $3, settings = $4, updated_at = NOW() WHERE id = $5`,
        [finalToken, realPhoneId, realPhoneName, { ...whatsappChannel.settings, mode: 'easy', phoneNumber: realPhoneNumber }, whatsappChannel.id]
      );
    } else {
      await ChannelModel.create({
        type: 'whatsapp',
        external_id: realPhoneId,
        access_token: finalToken,
        name: realPhoneName,
        settings: { mode: 'easy', apiVersion: 'v21.0', phoneNumber: realPhoneNumber },
        status: 'active',
        slot_id: slotId,
        company_id: companyId
      });
    }

    await SettingsModel.set('whatsapp_disabled', 'false', 'Autodesbloqueo exitoso', (req as any).user?.company_id, slotId);
    invalidateBotProfileCache('whatsapp', slotId, companyId);
    res.json({ success: true, message: 'Registro automático completado', phoneId: realPhoneId });
  } catch (error) {
    logger.error('Error embedded signup', error);
    res.status(500).json({ success: false, error: 'Error procesar registro Meta' });
  }
};

export const getGmailConfig = async (req: Request, res: Response): Promise<void> => {
  try {
    const slotId = (req as any).slotId || 'slot-1';
    const companyId = (req as any).user?.company_id;
    const [clientId, clientSecret, refreshToken, redirectUri, scopes] = await Promise.all([
      SettingsModel.get('gmail_client_id', companyId, slotId),
      SettingsModel.get('gmail_client_secret', companyId, slotId),
      SettingsModel.get('gmail_refresh_token', companyId, slotId),
      SettingsModel.get('gmail_redirect_uri', companyId, slotId),
      SettingsModel.get('gmail_scopes', companyId, slotId),
    ]);

    res.json({
      success: true,
      data: {
        configured: Boolean(clientId && clientSecret),
        connected: Boolean(refreshToken),
        hasClientSecret: Boolean(clientSecret),
        hasRefreshToken: Boolean(refreshToken),
        clientId: clientId || '',
        redirectUri: redirectUri || DEFAULT_GMAIL_REDIRECT_URI,
        scopes: scopes || DEFAULT_GMAIL_SCOPES,
      },
    });
  } catch (error) {
    logger.error('Error al obtener configuración Gmail', error);
    res.status(500).json({ success: false, error: 'Error al obtener configuración Gmail' });
  }
};

export const saveGmailConfig = async (req: Request, res: Response): Promise<void> => {
  try {
    const { clientId, clientSecret, redirectUri = DEFAULT_GMAIL_REDIRECT_URI, scopes = DEFAULT_GMAIL_SCOPES } = req.body;
    if (!clientId) {
      res.status(400).json({ success: false, error: 'clientId requerido' });
      return;
    }
    const slotId = (req as any).slotId || 'slot-1';
    const companyId = (req as any).user?.company_id;
    await SettingsModel.set('gmail_client_id', clientId, 'Gmail Client ID', companyId, slotId);
    await SettingsModel.set('gmail_redirect_uri', redirectUri, 'Gmail Redirect URI', companyId, slotId);
    await SettingsModel.set('gmail_scopes', scopes, 'Gmail Scopes', companyId, slotId);
    if (clientSecret) await SettingsModel.set('gmail_client_secret', clientSecret, 'Gmail Client Secret', companyId, slotId);

    res.json({ success: true });
  } catch (error) {
    logger.error('Error al guardar configuración Gmail', error);
    res.status(500).json({ success: false, error: 'Error al guardar configuración Gmail' });
  }
};

export const getTwilioConfig = async (req: Request, res: Response): Promise<void> => {
  try {
    const slotId = (req as any).slotId || 'slot-1';
    const companyId = (req as any).user?.company_id;
    const [accountSid, phoneNumber] = await Promise.all([
      SettingsModel.get('twilio_account_sid', companyId, slotId),
      SettingsModel.get('twilio_phone_number', companyId, slotId),
    ]);
    const hasAuthToken = Boolean(await SettingsModel.get('twilio_auth_token', companyId, slotId));

    res.json({
      success: true,
      data: { accountSid: accountSid || '', phoneNumber: phoneNumber || '', hasAuthToken, connected: Boolean(accountSid && hasAuthToken && phoneNumber) },
    });
  } catch (error) {
    logger.error('Error al obtener config de Twilio', error);
    res.status(500).json({ success: false, error: 'Error al obtener config de Twilio' });
  }
};

export const saveTwilioConfig = async (req: Request, res: Response): Promise<void> => {
  try {
    const { accountSid, authToken, phoneNumber } = req.body;
    if (!accountSid || !phoneNumber) {
      res.status(400).json({ success: false, error: 'accountSid y phoneNumber requeridos' });
      return;
    }
    const slotId = (req as any).slotId || 'slot-1';
    const companyId = (req as any).user?.company_id;
    await SettingsModel.set('twilio_account_sid', accountSid, 'Twilio SID', companyId, slotId);
    await SettingsModel.set('twilio_phone_number', phoneNumber, 'Twilio Phone', companyId, slotId);
    if (authToken) await SettingsModel.set('twilio_auth_token', authToken, 'Twilio Token', companyId, slotId);

    invalidateBotProfileCache('sms', slotId, companyId);
    res.json({ success: true });
  } catch (error) {
    logger.error('Error al guardar config de Twilio', error);
    res.status(500).json({ success: false, error: 'Error al guardar config de Twilio' });
  }
};

export const testTwilioConfig = async (req: Request, res: Response): Promise<void> => {
  try {
    const to = String(req.body?.to || '').trim();
    if (!to) {
      res.status(400).json({ success: false, error: 'Número de destino requerido' });
      return;
    }
    const result = await twilioService.sendSMS(to, 'Mensaje de prueba desde el CRM 🎉');
    res.json({ success: true, sid: result.sid });
  } catch (error: any) {
    logger.error('Error al probar Twilio', error);
    res.status(500).json({ success: false, error: error.message || 'Error al probar Twilio' });
  }
};

export const disconnectWhatsApp = async (req: Request, res: Response): Promise<void> => {
  try {
    const slotId = (req as any).slotId || 'slot-1';
    const companyId = (req as any).user?.company_id;
    await SettingsModel.set('whatsapp_disabled', 'true', undefined, companyId, slotId);
    await SettingsModel.set('whatsapp_access_token', '', undefined, companyId, slotId);
    await SettingsModel.set('whatsapp_phone_number_id', '', undefined, companyId, slotId);
    await ChannelModel.deleteByType(companyId, 'whatsapp', slotId);
    invalidateBotProfileCache('whatsapp', slotId, companyId);
    res.json({ success: true, message: 'WhatsApp desconectado' });
  } catch (error) {
    logger.error('Error desconectar WhatsApp', error);
    res.status(500).json({ success: false, error: 'Fallo desconexión' });
  }
};

export const getErpConfig = async (req: Request, res: Response): Promise<void> => {
  try {
    const slotId = (req as any).slotId || 'slot-1';
    const companyId = (req as any).user?.company_id;
    
    const [url, erpCompanyId, firebaseApiKey, erpProjectId] = await Promise.all([
      SettingsModel.get('erp_webhook_url', companyId, slotId),
      SettingsModel.get('erp_company_id', companyId, slotId),
      SettingsModel.get('firebase_api_key', companyId, slotId),
      SettingsModel.get('erp_project_id', companyId, slotId)
    ]);
    
    const companyRes = await query('SELECT iconos_company_id FROM companies WHERE id = $1', [companyId]);
    const dbIconosId = companyRes.rows[0]?.iconos_company_id;

    res.json({ 
      success: true, 
      url: url || '',
      erpCompanyId: erpCompanyId || dbIconosId || companyId,
      firebaseApiKey: firebaseApiKey || 'AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA',


      erpProjectId: erpProjectId || 'cubic-9dfb1'
    });
  } catch (error) {
    logger.error('Error al obtener config ERP', error);
    res.status(500).json({ success: false, error: 'Error al obtener config ERP' });
  }
};

export const saveErpConfig = async (req: Request, res: Response): Promise<void> => {
  try {
    const { url, erpCompanyId, firebaseApiKey, erpProjectId } = req.body;
    const slotId = (req as any).slotId || 'slot-1';
    const companyId = (req as any).user?.company_id;
    const promises = [];
    if (url !== undefined) promises.push(SettingsModel.set('erp_webhook_url', url || '', 'ERP Outbound Webhook URL', companyId, slotId));
    if (erpCompanyId !== undefined) promises.push(SettingsModel.set('erp_company_id', erpCompanyId || '', 'ID de Empresa ERP Iconos', companyId, slotId));
    if (firebaseApiKey !== undefined) promises.push(SettingsModel.set('firebase_api_key', firebaseApiKey || '', 'Firebase API Key ERP Iconos', companyId, slotId));
    if (erpProjectId !== undefined) promises.push(SettingsModel.set('erp_project_id', erpProjectId || '', 'Firebase Project ID ERP Iconos', companyId, slotId));
    
    await Promise.all(promises);
    res.json({ success: true });
  } catch (error) {
    logger.error('Error al guardar config ERP', error);
    res.status(500).json({ success: false, error: 'Error al guardar config ERP' });
  }
};
