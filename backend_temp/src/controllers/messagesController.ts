/**
 * Controlador para envío de mensajes
 */
import { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { UserModel } from '../models/User.js';
import { MessageModel } from '../models/Message.js';
import { SettingsModel } from '../models/Settings.js';
import { getWhatsAppService } from '../services/whatsappService.js';
import { sendReplyInThread } from '../services/gmailService.js';
import { twilioService } from '../services/twilioService.js';
import { logger } from '../utils/logger.js';
import { isValidMessage } from '../utils/validators.js';
import { compressVideoToMp4UnderSize, processLocalhostMedia, trimVideoToMp4Segment, convertWebpToPng } from '../utils/mediaUtils.js';
import { convertToMp3, convertToM4aAac } from '../utils/audioConverter.js';
import type { User } from '../models/User.js';
import FormData from 'form-data';
import axios from 'axios';
import { parseSupportedChannel, SEND_MEDIA_CHANNELS, SEND_TEXT_CHANNELS } from '../utils/channels.js';
import { replaceBotVariables } from '../utils/variableReplacer.js';
import { uploadFileToStorage, getSignedUrl } from '../services/storageService.js';

const isUUID = (str: string) => {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(str);
};

function contactEmailForUser(user: User): string | null {
  if (user.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email)) {
    return user.email;
  }
  const p = (user.phone || '').replace(/^email:/i, '').trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p)) return p;
  return null;
}

const GRAPH = 'https://graph.facebook.com/v21.0';

function getApiPublicBase(req: Request): string {
  const force = String(process.env.API_PUBLIC_URL || '').trim();
  if (force) return force.replace(/\/$/, '');

  const candidates = [
    String(process.env.WEBHOOK_URL || '').trim(),
    String(process.env.INSTAGRAM_REDIRECT_URI || '').trim(),
  ].filter(Boolean);

  for (const raw of candidates) {
    try {
      const u = new URL(raw);
      if (/^https?:$/i.test(u.protocol)) {
        return `${u.protocol}//${u.host}`;
      }
    } catch {
      // ignore invalid candidate
    }
  }

  const proto = req.protocol || 'http';
  const host = req.get('host') || `localhost:${process.env.PORT || 8080}`;

  return `${proto}://${host}`;
}

function isLikelyPublicHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (!/^https?:$/i.test(u.protocol)) return false;
    const h = u.hostname.toLowerCase();
    if (h === 'localhost' || h === '127.0.0.1' || h === '::1') return false;
    return true;
  } catch {
    return false;
  }
}

function rewriteMetaTemplateImageUrls(template: unknown, publicBase: string): unknown {
  const base = String(publicBase || '').replace(/\/$/, '');
  if (!base) return template;

  const walk = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map((item) => walk(item));
    if (!value || typeof value !== 'object') return value;
    const input = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input)) {
      if (k === 'image_url' && typeof v === 'string') {
        const urlStr = v.trim();
        if (urlStr.startsWith('/')) out[k] = `${base}${urlStr}`;
        else out[k] = v;
      } else {
        out[k] = walk(v);
      }
    }
    return out;
  };
  return walk(template);
}

function normalizeMessengerTemplateForSend(template: unknown): Record<string, unknown> {
  const raw = (template && typeof template === 'object' ? template : {}) as Record<string, any>;
  const msg = raw?.message && typeof raw.message === 'object' ? raw.message : null;
  const attachment = msg?.attachment && typeof msg.attachment === 'object' ? msg.attachment : null;
  const payload = attachment?.payload && typeof attachment.payload === 'object' ? attachment.payload : null;
  const templateType = String(payload?.template_type || '').toLowerCase();

  if (templateType === 'button') {
    const text = String(payload?.text || msg?.text || '').trim() || 'Elige una opción';
    const buttons = Array.isArray(payload?.buttons) ? payload.buttons : [];
    const onlyPostbacks = buttons.length > 0 && buttons.every((b: any) => String(b?.type || '').toLowerCase() === 'postback');
    if (onlyPostbacks) {
      const quickReplies = buttons
        .map((b: any, idx: number) => {
          const title = String(b?.title || '').trim().slice(0, 20);
          const p = String(b?.payload || '').trim() || `BTN_${idx + 1}_${title.replace(/\s+/g, '_').toUpperCase().slice(0, 30)}`;
          if (!title) return null;
          return { content_type: 'text', title, payload: p };
        })
        .filter(Boolean)
        .slice(0, 13);
      if (quickReplies.length > 0) {
        return {
          messaging_type: String(raw?.messaging_type || 'RESPONSE'),
          message: {
            text,
            quick_replies: quickReplies,
          },
        };
      }
    }
  }

  if (templateType === 'list') {
    const elements = Array.isArray(payload?.elements) ? payload.elements : [];
    const quickReplies = elements
      .map((el: any, idx: number) => {
        const title = String(el?.title || '').trim().slice(0, 20);
        const p =
          String(el?.payload || '').trim() ||
          `LIST_${idx + 1}_${title.replace(/\s+/g, '_').toUpperCase().slice(0, 30)}`;
        if (!title) return null;
        return { content_type: 'text', title, payload: p };
      })
      .filter(Boolean)
      .slice(0, 13);

    const listTitle =
      String(msg?.text || '').trim() ||
      String(payload?.title || '').trim() ||
      'Elige una opción';

    return {
      messaging_type: String(raw?.messaging_type || 'RESPONSE'),
      message: {
        text: listTitle,
        quick_replies: quickReplies,
      },
    };
  }

  return raw as Record<string, unknown>;
}

function buildMetaFallbackTextMessage(template: unknown): Record<string, unknown> {
  const raw = (template && typeof template === 'object' ? template : {}) as Record<string, any>;
  const msg = raw?.message && typeof raw.message === 'object' ? raw.message : null;
  const attachment = msg?.attachment && typeof msg.attachment === 'object' ? msg.attachment : null;
  const payload = attachment?.payload && typeof attachment.payload === 'object' ? attachment.payload : null;
  const baseText =
    String(msg?.text || '').trim() ||
    String(payload?.title || '').trim() ||
    'Crear Botón';

  return {
    messaging_type: String(raw?.messaging_type || 'RESPONSE'),
    message: { text: baseText },
  };
}

async function getMetaPageCredentials(channel: 'instagram' | 'messenger', companyId?: string, slotId: string = 'slot-1'): Promise<{ pageId: string; pageToken: string }> {
  const tokenKey = channel === 'messenger' ? 'messenger_user_access_token' : 'instagram_user_access_token';
  const pageIdKey = channel === 'messenger' ? 'messenger_facebook_page_id' : 'instagram_facebook_page_id';
  
  const storedToken = String((await SettingsModel.get(tokenKey, companyId, slotId)) || '').trim();
  if (!storedToken) {
    throw new Error(`Meta no está configurado para ${channel}: falta ${tokenKey}`);
  }
  const preferredPageId = String((await SettingsModel.get(pageIdKey, companyId, slotId)) || '').trim();

  // 1. Verificar si el token es de una Página o un Usuario
  try {
    const meRes = await axios.get(`${GRAPH}/me`, {
      params: { fields: 'id,name', access_token: storedToken },
      validateStatus: () => true
    });
    
    const meData = meRes.data;
    // Si el ID de /me coincide con el preferredPageId, es probable que ya tengamos un Page Token
    if (meData?.id && preferredPageId && meData.id === preferredPageId) {
      logger.info(`Usando Page Token directo para ${channel}`, { pageId: meData.id });
      return { pageId: meData.id, pageToken: storedToken };
    }

    // 2. Intentar obtener cuentas (si es un User Token)
    const { data } = await axios.get<{ data?: Array<{ id: string; access_token?: string }>; error?: { message?: string; code?: number } }>(
      `${GRAPH}/me/accounts`,
      {
        params: {
          fields: 'id,access_token',
          limit: 50,
          access_token: storedToken,
        },
        validateStatus: () => true,
      }
    );

    if (data?.error) {
      // Si falla con error #100 (campo accounts no existe), es un Page Token
      if (data.error.code === 100 && meData?.id) {
        logger.info(`Detectado Page Token vía error #100 para ${channel}`, { pageId: meData.id });
        return { pageId: meData.id, pageToken: storedToken };
      }
      throw new Error(data.error.message || 'Error desconocido al obtener cuentas Meta');
    }

    const pages = data?.data || [];
    if (pages.length === 0 && meData?.id) {
       // Si no hay páginas pero tenemos un ID, probamos si el token actual sirve para ese ID
       return { pageId: meData.id, pageToken: storedToken };
    }

    const picked = (preferredPageId ? pages.find((p) => p.id === preferredPageId) : undefined) || pages[0];
    const pageId = String(picked?.id || '').trim();
    const pageToken = String(picked?.access_token || '').trim();

    if (!pageId || !pageToken) {
      if (meData?.id) return { pageId: meData.id, pageToken: storedToken };
      throw new Error(`Meta no devolvió page id/token para ${channel}`);
    }
    return { pageId, pageToken };
  } catch (e: any) {
    logger.error('Error en getMetaPageCredentials', { channel, error: e.message });
    throw e;
  }
}

export async function sendMetaTextMessage(recipientId: string, text: string, channel: 'instagram' | 'messenger', companyId?: string, slotId: string = 'slot-1'): Promise<string> {
  const { pageId, pageToken } = await getMetaPageCredentials(channel, companyId, slotId);
  const payload = {
    recipient: { id: recipientId },
    messaging_type: 'RESPONSE',
    message: { text },
  };
  const resp = await axios.post(
    `${GRAPH}/${encodeURIComponent(pageId)}/messages`,
    payload,
    { params: { access_token: pageToken }, validateStatus: () => true }
  );
  const body = resp.data as
    | { message_id?: string; error?: { message?: string } }
    | undefined;
  if (resp.status < 200 || resp.status >= 300 || !body?.message_id) {
    throw new Error(body?.error?.message || `Meta HTTP ${resp.status}`);
  }
  return body.message_id;
}

export async function sendMetaStructuredMessage(recipientId: string, structuredMessage: Record<string, unknown>, channel: 'instagram' | 'messenger', companyId?: string, slotId: string = 'slot-1'): Promise<string> {
  const { pageId, pageToken } = await getMetaPageCredentials(channel, companyId, slotId);
  const payload = {
    recipient: { id: recipientId },
    ...(structuredMessage || {}),
  };
  const resp = await axios.post(
    `${GRAPH}/${encodeURIComponent(pageId)}/messages`,
    payload,
    { params: { access_token: pageToken }, validateStatus: () => true }
  );
  const body = resp.data as
    | { message_id?: string; error?: { message?: string } }
    | undefined;
  if (resp.status < 200 || resp.status >= 300 || !body?.message_id) {
    throw new Error(body?.error?.message || `Meta HTTP ${resp.status}`);
  }
  return body.message_id;
}

async function sendMetaMediaMessage(args: {
  recipientId: string;
  type: 'image' | 'video' | 'audio' | 'document';
  mediaUrl: string;
  caption?: string;
  channel: 'instagram' | 'messenger';
  companyId?: string;
  slotId?: string;
}): Promise<string> {
  const { pageId, pageToken } = await getMetaPageCredentials(args.channel, args.companyId, args.slotId || 'slot-1');
  const mediaType = args.type === 'document' ? 'file' : args.type;
  const payload = {
    recipient: { id: args.recipientId },
    messaging_type: 'RESPONSE',
    message: {
      attachment: {
        type: mediaType,
        payload: { url: args.mediaUrl, is_reusable: true },
      },
      ...(args.caption && args.type !== 'audio' ? { text: args.caption } : {}),
    },
  };
  const resp = await axios.post(
    `${GRAPH}/${encodeURIComponent(pageId)}/messages`,
    payload,
    { params: { access_token: pageToken }, validateStatus: () => true }
  );
  const body = resp.data as
    | { message_id?: string; error?: { message?: string } }
    | undefined;
  if (resp.status < 200 || resp.status >= 300 || !body?.message_id) {
    throw new Error(body?.error?.message || `Meta HTTP ${resp.status}`);
  }
  return body.message_id;
}

export async function sendTelegramTextMessage(chatId: string, text: string, replyMarkup?: any, companyId?: string, slotId: string = 'slot-1'): Promise<string> {
  const botToken = String((await SettingsModel.get('telegram_bot_token', companyId, slotId)) || '').trim();
  if (!botToken) {
    throw new Error('Telegram no está configurado: falta bot token');
  }
  const payload = {
    chat_id: chatId,
    text,
    disable_web_page_preview: true,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {})
  };
  const r = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = (await r.json()) as {
    ok?: boolean;
    description?: string;
    result?: { message_id?: number };
  };
  if (!r.ok || !body.ok) {
    throw new Error(body.description || `Telegram HTTP ${r.status}`);
  }
  const mid = body.result?.message_id;
  if (!mid) throw new Error('Telegram no devolvió message_id');
  return `tg-${mid}`;
}

async function sendTelegramMediaMessage(args: {
  chatId: string;
  type: 'image' | 'video' | 'audio' | 'document';
  filePath: string;
  fileName: string;
  mimeType: string;
  caption?: string;
  companyId?: string;
  slotId?: string;
}): Promise<string> {
  const slotIdToUse = args.slotId || 'slot-1';
  const botToken = String((await SettingsModel.get('telegram_bot_token', args.companyId, slotIdToUse)) || '').trim();
  if (!botToken) throw new Error('Telegram no está configurado: falta bot token');

  const api = `https://api.telegram.org/bot${botToken}`;
  const map: Record<string, { endpoint: string; field: string }> = {
    image: { endpoint: 'sendPhoto', field: 'photo' },
    video: { endpoint: 'sendVideo', field: 'video' },
    audio: { endpoint: 'sendAudio', field: 'audio' },
    document: { endpoint: 'sendDocument', field: 'document' },
  };
  const m = map[args.type];
  if (!m) throw new Error(`Tipo no soportado en Telegram: ${args.type}`);

  const form = new FormData();
  form.append('chat_id', args.chatId);
  if (args.caption) form.append('caption', args.caption);
  form.append('disable_web_page_preview', 'true');
  form.append(m.field, fs.createReadStream(args.filePath), {
    filename: args.fileName,
    contentType: args.mimeType,
  } as any);

  const resp = await axios.post(`${api}/${m.endpoint}`, form, {
    headers: form.getHeaders(),
    maxBodyLength: Infinity,
    maxContentLength: Infinity,
    timeout: 120000,
    validateStatus: () => true,
  });
  const body = resp.data as { ok?: boolean; description?: string; result?: { message_id?: number } };
  if (resp.status < 200 || resp.status >= 300 || !body?.ok) {
    throw new Error(body?.description || `Telegram HTTP ${resp.status}`);
  }
  const mid = body.result?.message_id;
  if (!mid) throw new Error('Telegram no devolvió message_id');
  return `tg-${mid}`;
}

/**
 * Envía un mensaje a un usuario (intervención humana)
 */
export const sendMessage = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId, text, interactive, button, template, messengerTemplate, components, languageCode } = req.body;
    const slotId = (req as any).slotId || 'slot-1';
    const companyId = (req as any).user?.company_id;
    
    const messengerTemplateFromPoll = req.body?.poll?.messengerTemplate?.payload;
    const effectiveMessengerTemplate =
      (messengerTemplate && typeof messengerTemplate === 'object' ? messengerTemplate : null) ||
      (messengerTemplateFromPoll && typeof messengerTemplateFromPoll === 'object' ? messengerTemplateFromPoll : null);

    const channel = parseSupportedChannel(req.body?.channel);
    if (!channel) {
      res.status(400).json({ error: 'Canal inválido o faltante en /messages/send' });
      return;
    }
    if (!(SEND_TEXT_CHANNELS as readonly string[]).includes(channel)) {
      res.status(400).json({ error: `Canal '${channel}' no habilitado para envío de texto` });
      return;
    }

    if (!userId || (!text && !interactive && !button && !template && !effectiveMessengerTemplate)) {
      res.status(400).json({ error: 'userId y (text o interactivo o template) son requeridos' });
      return;
    }

    let user = null;
    if (isUUID(userId)) {
      user = await UserModel.findById(userId);
    } else {
      user = await UserModel.findByPhone(userId, channel, slotId);
    }

    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado' });
      return;
    }

    const processedText = await replaceBotVariables(text || '', user, channel);

    const gmailReplyToMessageId = req.body.gmailReplyToMessageId as string | undefined;
    if (gmailReplyToMessageId && text) {
      try {
        const gmailResult = await sendReplyInThread({
          gmailMessageId: gmailReplyToMessageId,
          bodyText: text,
          bodyHtml: req.body.emailBodyHtml,
          fallbackSubject: req.body.emailSubject || '',
          toEmailFallback: contactEmailForUser(user),
        });

        const message = await MessageModel.create({
          user_id: user.id,
          whatsapp_message_id: gmailResult.gmailMessageId,
          sender: 'human',
          type: 'text',
          text,
          status: 'sent',
          timestamp: new Date(),
          company_id: user.company_id || (req as any).user?.company_id,
          slot_id: slotId,
        });

        await UserModel.updateLastSeen(user.id);
        if (user.is_bot_enabled) await UserModel.update(user.id, { is_bot_enabled: false });

        res.json({ success: true, message: { id: message.id, sender: message.sender, text: message.text, timestamp: message.timestamp } });
        return;
      } catch (gmailErr: any) {
        logger.error('Error al enviar respuesta Gmail', gmailErr);
        res.status(500).json({ error: 'Error al enviar correo' });
        return;
      }
    }

    if (channel === 'telegram') {
      const chatId = String(user.phone || '').trim();
      const providerMessageId = await sendTelegramTextMessage(chatId, processedText, undefined, companyId, slotId);
      const message = await MessageModel.create({
        user_id: user.id,
        whatsapp_message_id: providerMessageId,
        sender: 'human',
        text: processedText,
        type: 'text',
        status: 'sent',
        timestamp: new Date(),
        company_id: user.company_id || (req as any).user?.company_id,
        slot_id: slotId,
      });
      await UserModel.updateLastSeen(user.id);
      if (user.is_bot_enabled) await UserModel.update(user.id, { is_bot_enabled: false });
      res.json({ success: true, message: { id: message.id, sender: message.sender, text: message.text, timestamp: message.timestamp } });
      return;
    }

    if (channel === 'instagram' || channel === 'messenger') {
      const recipientId = String(user.phone || '').trim();
      let providerMessageId = '';
      if (effectiveMessengerTemplate) {
        const metaPayload = normalizeMessengerTemplateForSend(rewriteMetaTemplateImageUrls(effectiveMessengerTemplate, getApiPublicBase(req)));
        providerMessageId = await sendMetaStructuredMessage(recipientId, metaPayload, channel);
      } else {
        providerMessageId = await sendMetaTextMessage(recipientId, processedText, channel);
      }

      const message = await MessageModel.create({
        user_id: user.id,
        whatsapp_message_id: providerMessageId,
        sender: 'human',
        text: processedText,
        type: effectiveMessengerTemplate ? 'template' : 'text',
        status: 'sent',
        timestamp: new Date(),
        company_id: user.company_id || (req as any).user?.company_id,
        slot_id: slotId,
      });
      await UserModel.updateLastSeen(user.id);
      if (user.is_bot_enabled) await UserModel.update(user.id, { is_bot_enabled: false });
      res.json({ success: true, message: { id: message.id, sender: message.sender, text: message.text, timestamp: message.timestamp } });
      return;
    }

    if (channel === 'sms') {
      const { sid } = await twilioService.sendSMS(user.phone, processedText);
      const message = await MessageModel.create({
        user_id: user.id,
        whatsapp_message_id: sid,
        sender: 'human',
        text: processedText,
        type: 'text',
        status: 'sent',
        timestamp: new Date(),
        company_id: user.company_id || (req as any).user?.company_id,
        slot_id: (req as any).slotId || 'slot-1',
      });
      await UserModel.updateLastSeen(user.id);
      if (user.is_bot_enabled) await UserModel.update(user.id, { is_bot_enabled: false });
      res.json({ success: true, message: { id: message.id, sender: message.sender, text: message.text, timestamp: message.timestamp } });
      return;
    }

    if (channel === 'whatsapp') {
      const whatsappService = await getWhatsAppService(companyId, slotId);
      let whatsappMessageId;

      if (interactive) {
        whatsappMessageId = await whatsappService.sendInteractiveMessage(user.phone, interactive);
      } else if (template) {
        whatsappMessageId = await whatsappService.sendTemplateMessage(user.phone, template, languageCode || 'es', components || []);
      } else {
        whatsappMessageId = await whatsappService.sendTextMessage(user.phone, processedText);
      }

      const message = await MessageModel.create({
        user_id: user.id,
        whatsapp_message_id: whatsappMessageId,
        sender: 'human',
        text: processedText || (interactive?.body?.text) || template || 'Mensaje de WhatsApp',
        type: template ? 'template' : (interactive ? 'interactive' : 'text'),
        status: 'sent',
        timestamp: new Date(),
        company_id: user.company_id || (req as any).user?.company_id,
        slot_id: slotId,
      });

      await UserModel.updateLastSeen(user.id);
      if (user.is_bot_enabled) await UserModel.update(user.id, { is_bot_enabled: false });

      res.json({ success: true, message: { id: message.id, sender: message.sender, text: message.text, timestamp: message.timestamp } });
      return;
    }

    res.status(400).json({ error: 'Canal no soportado' });
  } catch (error: any) {
    logger.error('Error en sendMessage', error);
    res.status(500).json({ error: 'Error al enviar mensaje', message: error.message });
  }
};

/**
 * Envía un mensaje multimedia
 */
export const sendMedia = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId, type, caption } = req.body;
    const slotId = (req as any).slotId || 'slot-1';
    const companyId = (req as any).user?.company_id;
    const channel = parseSupportedChannel(req.body?.channel);
    const file = req.file;

    if (!userId || !type || !file || !channel) {
      res.status(400).json({ error: 'Faltan parámetros' });
      return;
    }

    let user = isUUID(userId) ? await UserModel.findById(userId) : await UserModel.findByPhone(userId, channel, slotId);
    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado' });
      return;
    }

    if (channel === 'telegram') {
      const providerMessageId = await sendTelegramMediaMessage({
        chatId: user.phone,
        type: type as any,
        filePath: file.path,
        fileName: file.originalname || 'file',
        mimeType: file.mimetype,
        caption,
        companyId,
        slotId
      });

      const message = await MessageModel.create({
        user_id: user.id,
        whatsapp_message_id: providerMessageId,
        sender: 'human',
        type: type as any,
        text: caption || type,
        media_url: `/uploads/${path.basename(file.path)}`,
        status: 'sent',
        timestamp: new Date(),
        company_id: user.company_id || (req as any).user?.company_id,
        slot_id: (req as any).slotId || 'slot-1',
      });

      await UserModel.updateLastSeen(user.id);
      if (user.is_bot_enabled) await UserModel.update(user.id, { is_bot_enabled: false });
      res.json({ success: true, message: { id: message.id, text: message.text, mediaUrl: message.media_url } });
      return;
    }

    if (channel === 'instagram' || channel === 'messenger') {
      const absUrl = `${getApiPublicBase(req)}/uploads/${path.basename(file.path)}`;
      const providerMessageId = await sendMetaMediaMessage({
        recipientId: user.phone,
        type: type === 'voice' ? 'audio' : type as any,
        mediaUrl: absUrl,
        caption,
        channel: channel as any,
      });

      const message = await MessageModel.create({
        user_id: user.id,
        whatsapp_message_id: providerMessageId,
        sender: 'human',
        type: type as any,
        text: caption || type,
        media_url: `/uploads/${path.basename(file.path)}`,
        status: 'sent',
        timestamp: new Date(),
        company_id: user.company_id || (req as any).user?.company_id,
        slot_id: (req as any).slotId || 'slot-1',
      });

      await UserModel.updateLastSeen(user.id);
      if (user.is_bot_enabled) await UserModel.update(user.id, { is_bot_enabled: false });
      res.json({ success: true, message: { id: message.id, text: message.text, mediaUrl: message.media_url } });
      return;
    }

    if (channel === 'whatsapp') {
      const whatsappService = await getWhatsAppService(companyId, slotId);
      const mediaId = await whatsappService.uploadMedia(file.path, type as any, file.mimetype);
      const { destination: mediaPath } = await uploadFileToStorage({ path: file.path, originalname: file.originalname, mimetype: file.mimetype }, type, slotId);

      const whatsappMessageId = await whatsappService.sendMediaMessage(user.phone, type as any, mediaId, caption);
      const message = await MessageModel.create({
        user_id: user.id,
        whatsapp_message_id: whatsappMessageId,
        sender: 'human',
        type: type as any,
        text: caption || type,
        media_url: mediaPath,
        status: 'sent',
        timestamp: new Date(),
        company_id: user.company_id || (req as any).user?.company_id,
        slot_id: slotId,
      });

      await UserModel.updateLastSeen(user.id);
      if (user.is_bot_enabled) await UserModel.update(user.id, { is_bot_enabled: false });
      res.json({ success: true, message: { id: message.id, text: message.text, mediaUrl: await getSignedUrl(message.media_url!) } });
      return;
    }

    res.status(400).json({ error: 'Canal no soportado para multimedia' });
  } catch (error: any) {
    logger.error('Error en sendMedia', error);
    res.status(500).json({ error: 'Error al enviar multimedia', message: error.message });
  } finally {
    if (req.file) try { fs.unlinkSync(req.file.path); } catch {}
  }
};

/**
 * Sube un archivo al servidor sin enviarlo
 */
export const uploadFile = async (req: Request, res: Response) => {
  const file = req.file;
  try {
    if (!file) return res.status(400).json({ error: 'No hay archivo' });

    let type = 'document';
    if (file.mimetype.startsWith('image/')) type = 'image';
    const slotId = (req as any).slotId || 'slot-1';
    const { destination: mediaPath } = await uploadFileToStorage({ path: file.path, originalname: file.originalname, mimetype: file.mimetype }, type, slotId);

    res.json({ success: true, url: await getSignedUrl(mediaPath), media_path: mediaPath });
    try { fs.unlinkSync(file.path); } catch {}
  } catch (error: any) {
    logger.error('Error en uploadFile', {
      error: error.message,
      stack: error.stack,
      file: file ? { name: file.originalname, size: file.size, path: file.path } : 'no-file'
    });
    res.status(500).json({ 
      error: 'Error en el servidor al procesar la subida', 
      details: error.message,
      stack: process.env.NODE_ENV === 'production' ? undefined : error.stack 
    });
  }
};
