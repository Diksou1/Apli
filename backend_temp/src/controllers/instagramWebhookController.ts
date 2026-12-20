/**
 * Webhook Instagram (+ Messenger vía objeto `page`): DMs entran aquí, no en /webhook/whatsapp.
 */
import type { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { query } from '../config/database.js';
import { UserModel } from '../models/User.js';
import { MessageModel } from '../models/Message.js';
import { SettingsModel } from '../models/Settings.js';
import { logger } from '../utils/logger.js';
import { loadMetaCredentialsFromDb, getMetaAppSecret } from '../config/metaCredentials.js';
import { BotService } from '../services/botService.js';

const GRAPH = 'https://graph.facebook.com/v21.0';

/** Cache token de página (me/accounts) para no golpear Graph en cada mensaje. */
let cachedPageToken: { token: string; at: number; key: string } | null = null;
const PAGE_TOKEN_TTL_MS = 5 * 60_000;

/** Cache por remitente: nombre/foto ya resueltos (Graph tiene límites). */
const senderProfileCache = new Map<string, number>();
const SENDER_PROFILE_TTL_MS = 2 * 60 * 60_000;
let cachedPageIdForWebhook: { id: string; at: number; key: string } | null = null;

async function getPageAccessTokenForWebhook(channel: 'instagram' | 'messenger'): Promise<string | null> {
  const cacheKey = `token:${channel}`;
  if (cachedPageToken && cachedPageToken.key === cacheKey && Date.now() - cachedPageToken.at < PAGE_TOKEN_TTL_MS) {
    return cachedPageToken.token;
  }
  
  const tokenKey = channel === 'messenger' ? 'messenger_user_access_token' : 'instagram_user_access_token';
  const pageIdKey = channel === 'messenger' ? 'messenger_facebook_page_id' : 'instagram_facebook_page_id';
  
  const userToken = (await SettingsModel.get(tokenKey))?.trim();
  if (!userToken) return null;
  const preferredPageId = (await SettingsModel.get(pageIdKey))?.trim();
  try {
    const url = new URL(`${GRAPH}/me/accounts`);
    url.searchParams.set('fields', 'id,access_token');
    url.searchParams.set('limit', '50');
    url.searchParams.set('access_token', userToken);
    const r = await fetch(url.toString());
    const body = (await r.json()) as {
      data?: Array<{ id: string; access_token?: string }>;
      error?: { message?: string };
    };
    if (!r.ok || body.error) {
      logger.warn('me/accounts webhook', { message: body.error?.message, channel });
      return null;
    }
    const pages = body.data || [];
    let tok = preferredPageId
      ? pages.find((p) => p.id === preferredPageId)?.access_token
      : undefined;
    if (!tok) tok = pages[0]?.access_token;
    const t = tok?.trim();
    if (!t) return null;
    cachedPageToken = { token: t, at: Date.now(), key: cacheKey };
    return t;
  } catch (e) {
    logger.warn('getPageAccessTokenForWebhook', { channel, error: e });
    return null;
  }
}

async function getPreferredPageIdForWebhook(channel: 'instagram' | 'messenger'): Promise<string | null> {
  const cacheKey = `pageId:${channel}`;
  if (cachedPageIdForWebhook && cachedPageIdForWebhook.key === cacheKey && Date.now() - cachedPageIdForWebhook.at < PAGE_TOKEN_TTL_MS) {
    return cachedPageIdForWebhook.id;
  }
  
  const pageIdKey = channel === 'messenger' ? 'messenger_facebook_page_id' : 'instagram_facebook_page_id';
  const igIdKey = 'instagram_business_account_id'; // Esto suele ser solo para IG

  // 1. Intentar desde BD
  const pageId = String((await SettingsModel.get(pageIdKey)) || '').trim();
  const igId = channel === 'instagram' ? String((await SettingsModel.get(igIdKey)) || '').trim() : null;
  let finalId = igId || pageId || null;

  // 2. Si no hay ID en BD, intentar obtener el ID de la página desde el token de acceso
  if (!finalId) {
    const pageToken = await getPageAccessTokenForWebhook(channel);
    if (pageToken) {
      try {
        const r = await fetch(`${GRAPH}/me?fields=id&access_token=${pageToken}`);
        const body = (await r.json()) as { id?: string };
        if (body?.id) finalId = body.id;
      } catch (e) {
        logger.warn('Error auto-detectando Page ID', { channel, error: e });
      }
    }
  }

  if (finalId) {
    cachedPageIdForWebhook = { id: finalId, at: Date.now(), key: cacheKey };
  }
  return finalId;
}

async function findCompanyAndSlotByMetaId(metaId: string): Promise<{ companyId: string | null; slotId: string }> {
  try {
    const r = await query(
      `SELECT company_id, slot_id FROM settings 
       WHERE (key = 'instagram_facebook_page_id' OR key = 'instagram_business_account_id' OR key = 'messenger_facebook_page_id') 
       AND value = $1 LIMIT 1`,
      [metaId]
    );
    return {
      companyId: r.rows[0]?.company_id || null,
      slotId: r.rows[0]?.slot_id || 'slot-1'
    };
  } catch (e) {
    logger.error('Error buscando empresa por Meta ID', { metaId, error: e });
    return { companyId: null, slotId: 'slot-1' };
  }
}

async function resolveMessengerCustomerId(
  primarySenderId: string,
  channel: 'instagram' | 'messenger',
  recipientId?: string
): Promise<{ contactId: string; companyId: string | null; slotId: string }> {
  const sender = String(primarySenderId || '').trim();
  const recipient = String(recipientId || '').trim();
  
  // Identificar quién es el cliente y quién es la empresa
  let companyId: string | null = null;
  let slotId = 'slot-1';
  let contactId = sender;

  if (recipient) {
    const res = await findCompanyAndSlotByMetaId(recipient);
    companyId = res.companyId;
    slotId = res.slotId;
    if (companyId) {
      contactId = sender;
    } else {
      // Intentar al revés (por si Meta invierte el orden en algunos eventos)
      const resRev = await findCompanyAndSlotByMetaId(sender);
      companyId = resRev.companyId;
      slotId = resRev.slotId;
      if (companyId) contactId = recipient;
    }
  }

  // Fallback si no se encontró empresa por ID: buscar por token (menos preciso en multi-tenant)
  if (!companyId) {
    const pageIdKey = channel === 'messenger' ? 'messenger_facebook_page_id' : 'instagram_facebook_page_id';
    const pageIdFromSettings = (await SettingsModel.get(pageIdKey))?.trim();
    if (pageIdFromSettings) {
      const resFallback = await findCompanyAndSlotByMetaId(pageIdFromSettings);
      companyId = resFallback.companyId;
      slotId = resFallback.slotId;
    }
  }
  
  return { contactId, companyId, slotId };
}

async function fetchMessagingSenderProfile(
  senderId: string,
  pageAccessToken: string,
  channel: 'instagram' | 'messenger'
): Promise<{ name: string | null; avatarUrl: string | null } | null> {
  const req = async (fields: string) => {
    const url = new URL(`${GRAPH}/${encodeURIComponent(senderId)}`);
    url.searchParams.set('fields', fields);
    url.searchParams.set('access_token', pageAccessToken);
    const r = await fetch(url.toString());
    const d = (await r.json()) as Record<string, unknown> & {
      error?: { message?: string };
    };
    return { ok: r.ok, d };
  };

  try {
    if (channel === 'messenger') {
      const { ok, d } = await req('first_name,last_name,profile_pic');
      if (ok && !d.error) {
        const fn = String((d as { first_name?: string }).first_name || '').trim();
        const ln = String((d as { last_name?: string }).last_name || '').trim();
        const name = [fn, ln].filter(Boolean).join(' ') || null;
        const avatarUrl = (d as { profile_pic?: string }).profile_pic
          ? String((d as { profile_pic?: string }).profile_pic)
          : null;
        if (name || avatarUrl) return { name, avatarUrl };
      }
      return null;
    }

    let { ok, d } = await req('name,username,profile_pic');
    if (!ok || d.error) {
      const second = await req('name,username,profile_picture_url');
      ok = second.ok;
      d = second.d;
    }
    if (!ok || d.error) {
      logger.debug('Graph perfil remitente IG', {
        id: senderId.slice(0, 12),
        err: (d.error as { message?: string } | undefined)?.message,
      });
      return null;
    }
    const username = String((d as { username?: string }).username || '').trim();
    const nameRaw = String((d as { name?: string }).name || '').trim();
    const name =
      nameRaw || (username ? `@${username}` : '') || username || null;
    const avatarUrl =
      ((d as { profile_pic?: string }).profile_pic &&
        String((d as { profile_pic?: string }).profile_pic)) ||
      ((d as { profile_picture_url?: string }).profile_picture_url &&
        String((d as { profile_picture_url?: string }).profile_picture_url)) ||
      null;
    return { name, avatarUrl };
  } catch (e) {
    logger.warn('fetchMessagingSenderProfile', e);
    return null;
  }
}

/**
 * Actualiza nombre y foto del contacto en BD (visible en lista de chats).
 */
async function enrichSenderProfileFromWebhook(
  senderId: string,
  channel: 'instagram' | 'messenger',
  companyId?: string | null,
  slotId: string = 'slot-1'
): Promise<void> {
  const cacheKey = `${channel}:${senderId}:${slotId}`;
  const last = senderProfileCache.get(cacheKey);
  if (last && Date.now() - last < SENDER_PROFILE_TTL_MS) return;

  const pageToken = await getPageAccessTokenForWebhook(channel);
  if (!pageToken) return;

  const user = await UserModel.findByPhone(senderId, channel, slotId);
  if (!user) return;

  const prof = await fetchMessagingSenderProfile(senderId, pageToken, channel);
  if (!prof || (!prof.name && !prof.avatarUrl)) return;

  senderProfileCache.set(cacheKey, Date.now());

  const updates: { name?: string; avatar_url?: string } = {};
  if (prof.name && String(prof.name).trim() !== String(user.name || '').trim()) {
    updates.name = prof.name;
  }
  if (
    prof.avatarUrl &&
    String(prof.avatarUrl).trim() !== String(user.avatar_url || '').trim()
  ) {
    updates.avatar_url = prof.avatarUrl;
  }
  if (Object.keys(updates).length === 0) return;

  await UserModel.update(user.id, updates);
}

async function getWebhookVerifyToken(): Promise<string> {
  const wa = await SettingsModel.get('whatsapp_verify_token');
  if (wa?.trim()) return wa.trim();
  
  const ig = process.env.INSTAGRAM_VERIFY_TOKEN?.trim();
  if (ig) return ig;
  return process.env.WHATSAPP_VERIFY_TOKEN?.trim() || 'crm_bot_verify_token_default';
}

export const verifyInstagramWebhook = (req: Request, res: Response): void => {
  void (async () => {
    try {
      const mode = req.query['hub.mode'];
      const token = String(req.query['hub.verify_token'] || '');
      const challenge = req.query['hub.challenge'];
      const expected = await getWebhookVerifyToken();

      if (mode === 'subscribe' && expected && token === expected) {
        logger.info('Webhook Instagram/Messenger verificado (GET)');
        res.status(200).send(challenge);
        return;
      }
      logger.warn('Verificación Instagram webhook fallida', {
        mode,
        hasToken: Boolean(expected),
      });
      res.status(403).send('Forbidden');
    } catch (e) {
      logger.error('verifyInstagramWebhook', e);
      res.status(500).send('Error');
    }
  })();
};

/** Firma Meta (mismo App Secret que en developers) — solo producción; el body ya viene como JSON. */
export const verifyInstagramPostSignature = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (process.env.NODE_ENV !== 'production') {
    next();
    return;
  }
  try {
    const signature = req.headers['x-hub-signature-256'] as string | undefined;
    if (!signature) {
      res.status(401).json({ error: 'Missing signature' });
      return;
    }
    await loadMetaCredentialsFromDb();
    const appSecret = getMetaAppSecret();
    if (!appSecret) {
      logger.warn('instagram webhook: sin META_APP_SECRET, se omite firma');
      next();
      return;
    }
    const hash = signature.replace('sha256=', '');
    const payload = (req as any).rawBody ? (req as any).rawBody : JSON.stringify(req.body);
    const expectedHash = crypto.createHmac('sha256', appSecret).update(payload).digest('hex');
    if (hash.length !== expectedHash.length) {
      res.status(401).json({ error: 'Invalid signature' });
      return;
    }
    const a = Buffer.from(hash, 'hex');
    const b = Buffer.from(expectedHash, 'hex');
    if (!crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ error: 'Invalid signature' });
      return;
    }
    next();
  } catch (e) {
    logger.error('verifyInstagramPostSignature', e);
    res.status(500).json({ error: 'Signature error' });
  }
};

function timestampFromMeta(ts: unknown): Date {
  const n = typeof ts === 'string' ? Number.parseInt(ts, 10) : Number(ts);
  if (!Number.isFinite(n)) return new Date();
  return new Date(n > 1_000_000_000_000 ? n : n * 1000);
}

async function messageExists(mid: string): Promise<boolean> {
  if (!mid) return false;
  const r = await query('SELECT 1 FROM messages WHERE whatsapp_message_id = $1 LIMIT 1', [mid]);
  return r.rows.length > 0;
}

async function persistIncomingDm(
  senderId: string,
  mid: string,
  text: string,
  channel: 'instagram' | 'messenger',
  timestamp: Date,
  companyId: string | null,
  slotId: string = 'slot-1',
  media?: { type?: 'image' | 'video' | 'audio' | 'document' | 'sticker'; url?: string }
): Promise<void> {
  if (!senderId || !mid) return;
  let safeMid = mid;
  if (await messageExists(safeMid)) {
    logger.warn('MID duplicado en webhook; ignorado', { channel, senderId: senderId.slice(0, 8), mid });
    return;
  }

  let user = await UserModel.findOrCreate({
    phone: senderId,
    name: undefined,
    channel,
    is_bot_enabled: await SettingsModel.isBotEnabled(companyId || undefined),
    company_id: companyId || undefined,
    slot_id: slotId
  } as any);
  user = (await UserModel.findById(user.id)) || user;

  const messageText = String(text || '').trim();
  const messageType = media?.type || 'text';

  let interpreterHandled = false;
  let interpreterDecision: any = null;
  let interpreterSkipReply = false;
  const canInterpret =
    messageType === 'text' ||
    messageType === 'sticker' ||
    (messageType === 'image' && messageText && !/^\[/.test(messageText));

  if (canInterpret) {
    try {
      const { applyInterpreterGate } = await import('../services/interpreterService.js');
      const gate = await applyInterpreterGate({
        user,
        text: messageText || (messageType === 'sticker' ? 'Sticker' : ''),
        messageType,
        companyId,
        slotId,
      });
      user = (await UserModel.findById(user.id)) || user;
      if (gate.handledByEncargado) {
        interpreterHandled = true;
        interpreterDecision = gate.decision;
        interpreterSkipReply = !!gate.skipReply;
      }
    } catch (err) {
      logger.error('Error en EL INTERPRETE (Meta)', err);
    }
  }

  await MessageModel.create({
    user_id: user.id,
    whatsapp_message_id: safeMid,
    sender: 'user',
    type: media?.type || 'text',
    text: text || '(mensaje)',
    media_url: media?.url || undefined,
    status: 'delivered',
    timestamp,
    company_id: companyId || undefined,
    slot_id: slotId
  });
  await UserModel.updateLastSeen(user.id);
  logger.info('Mensaje Instagram/Messenger guardado', { channel, companyId, senderId: senderId.slice(0, 8), mid: safeMid });

  if (interpreterHandled && interpreterDecision) {
    const { sendEncargadoReply } = await import('../services/interpreterService.js');
    sendEncargadoReply({
      user,
      decision: interpreterDecision,
      companyId,
      slotId,
      customerText: messageText,
      skipReply: interpreterSkipReply,
    }).catch((err) => logger.error('Error respuesta Encargado Meta', err));
    return;
  }

  if (messageType === 'text' && messageText && user.is_bot_enabled) {
    BotService.processIncomingMessage(user.id, messageText, safeMid).catch((err) => {
      logger.error('Error bot Meta incoming', err);
    });
  }
}

function parseMetaAttachment(
  atts: Array<Record<string, unknown>> | undefined
): { type?: 'image' | 'video' | 'audio' | 'document' | 'sticker'; url?: string } {
  if (!Array.isArray(atts) || atts.length === 0) return {};
  const first = atts[0] || {};
  const rawType = String(first.type || '').toLowerCase();
  const payload = (first.payload as Record<string, unknown> | undefined) || {};
  
  // Extraer URL de diversas posibles ubicaciones en el payload de Meta
  const url = String(
    payload.url || 
    payload.media_url || 
    (payload.elements as any)?.[0]?.image_url ||
    payload.sticker_url ||
    ''
  ).trim() || undefined;

  // Detección agresiva de stickers por dominio CDN
  const isStickerUrl = url && (
    url.includes('scontent.cdninstagram.com') || 
    url.includes('fbcdn.net/v/t39.1997-6/') ||
    url.includes('giphy.com') ||
    url.includes('cdninstagram.com') ||
    url.includes('facebook.com/stickers')
  );

  // Prioridad STICKER: si la URL huele a sticker, ES un sticker.
  if (rawType === 'sticker' || isStickerUrl) return { type: 'sticker', url };
  
  if (rawType === 'image') return { type: 'image', url };
  if (rawType === 'video') return { type: 'video', url };
  if (rawType === 'audio' || rawType === 'voice') return { type: 'audio', url };
  if (rawType === 'file' || rawType === 'document' || rawType === 'template') return { type: 'document', url };
  
  return { type: 'document', url };
}

async function handleMessagingEvent(
  event: Record<string, unknown>,
  channel: 'instagram' | 'messenger'
): Promise<void> {
  if (event.read || event.delivery) return;
  logger.info('Webhook evento completo', {
    channel,
    event: JSON.stringify(event),
  });

  const message = event.message as Record<string, unknown> | undefined;
  const postback = event.postback as Record<string, unknown> | undefined;
  if (!message && !postback) return;
  
  const senderRaw = String((event.sender as { id?: string } | undefined)?.id || '').trim();
  const recipientRaw = String((event.recipient as { id?: string } | undefined)?.id || '').trim();
  const { contactId, companyId, slotId } = await resolveMessengerCustomerId(senderRaw, channel, recipientRaw);
  
  if (!contactId) return;

  if (postback) {
    const postbackTitle = String(postback.title || '').trim();
    const postbackPayload = String(postback.payload || '').trim();
    const text = postbackPayload || postbackTitle || '(button_click)';
    const postbackMid = `postback-${contactId}-${Date.now()}`;
    const ts =
      event.timestamp !== undefined
        ? timestampFromMeta(event.timestamp)
        : new Date();
    await persistIncomingDm(contactId, postbackMid, text, channel, ts, companyId, slotId);
    await enrichSenderProfileFromWebhook(contactId, channel, companyId, slotId);
    logger.info('POSTBACK RECIBIDO', { channel, companyId, sender: contactId.slice(0, 8), payload: postbackPayload });
    return;
  }
  
  if (!message) return;
  if (message.is_echo === true && !postback) {
    logger.info('Webhook echo ignorado (mensaje saliente detectado automáticamente)', {
      channel,
      mid: String(message.mid || '').slice(0, 8),
    });
    return;
  }

  const mid = String(message.mid || message.message_id || '').trim() || `ig-${contactId}-${Date.now()}`;
  let text = String(message.text || '').trim();
  const quickReplyPayload = String(
    (message.quick_reply as { payload?: string } | undefined)?.payload || ''
  ).trim();
  if (!text && quickReplyPayload) {
    text = quickReplyPayload;
  }
  const atts = message.attachments as Array<Record<string, unknown>> | undefined;
  const media = parseMetaAttachment(atts);
  if (!text && atts?.length) {
    if (media.type === 'sticker') {
      text = 'Sticker';
    } else {
      text = `[${atts[0].type || 'adjunto'}]`;
    }
  }
  const ts =
    event.timestamp !== undefined
      ? timestampFromMeta(event.timestamp)
      : new Date();
  await persistIncomingDm(contactId, mid, text, channel, ts, companyId, slotId, media);
  await enrichSenderProfileFromWebhook(contactId, channel, companyId, slotId);
}

/** Cambios estilo `field: messages` (algunas suscripciones Meta). */
async function handleMessagesChangeValue(
  value: Record<string, unknown>,
  channel: 'instagram' | 'messenger'
): Promise<void> {
  const senderRaw = String((value.sender as { id?: string } | undefined)?.id || (value as { from?: string }).from || '').trim();
  const recipientRaw = String((value.recipient as { id?: string } | undefined)?.id || '').trim();
  const { contactId, companyId, slotId } = await resolveMessengerCustomerId(senderRaw, channel, recipientRaw);
  
  const msg = value.message as Record<string, unknown> | undefined;
  if (msg?.is_echo === true) {
    logger.info('Webhook change echo ignorado auto', { channel });
    return;
  }
  const postback = value.postback as Record<string, unknown> | undefined;
  if (!contactId || (!msg && !postback)) return;

  if (postback) {
    const postbackTitle = String(postback.title || '').trim();
    const postbackPayload = String(postback.payload || '').trim();
    const text = postbackPayload || postbackTitle || '(button_click)';
    const ts =
      value.timestamp !== undefined
        ? timestampFromMeta(value.timestamp)
        : new Date();
    await persistIncomingDm(contactId, `postback-${contactId}-${Date.now()}`, text, channel, ts, companyId, slotId);
    await enrichSenderProfileFromWebhook(contactId, channel, companyId, slotId);
    logger.info('POSTBACK(change) RECIBIDO', { channel, companyId, sender: contactId.slice(0, 8), payload: postbackPayload });
    return;
  }
  
  if (!msg) return;
  const mid = String(msg.mid || msg.message_id || '').trim() || `ig-${contactId}-${Date.now()}`;
  let text = String(msg.text || '').trim();
  const quickReplyPayload = String(
    (msg.quick_reply as { payload?: string } | undefined)?.payload || ''
  ).trim();
  if (!text && quickReplyPayload) text = quickReplyPayload;
  const atts = msg.attachments as Array<Record<string, unknown>> | undefined;
  const media = parseMetaAttachment(atts);
  if (!text && atts?.length) {
    if (media.type === 'sticker') {
      text = 'Sticker';
    } else {
      text = `[${atts[0].type || 'adjunto'}]`;
    }
  }
  const ts =
    value.timestamp !== undefined
      ? timestampFromMeta(value.timestamp)
      : new Date();
  await persistIncomingDm(contactId, mid, text, channel, ts, companyId, slotId, media);
  await enrichSenderProfileFromWebhook(contactId, channel, companyId, slotId);
}

async function processEntry(entry: Record<string, unknown>, channel: 'instagram' | 'messenger'): Promise<void> {
  const messaging = entry.messaging as unknown[] | undefined;
  logger.info('Webhook entry recibido', {
    channel,
    hasMessaging: Array.isArray(messaging),
    messagingCount: Array.isArray(messaging) ? messaging.length : 0,
    hasStandby: Array.isArray(entry.standby),
    standbyCount: Array.isArray(entry.standby) ? (entry.standby as unknown[]).length : 0,
    hasChanges: Array.isArray(entry.changes),
    changesCount: Array.isArray(entry.changes) ? (entry.changes as unknown[]).length : 0,
  });
  if (Array.isArray(messaging)) {
    for (const ev of messaging) {
      if (ev && typeof ev === 'object') await handleMessagingEvent(ev as Record<string, unknown>, channel);
    }
  }
  const standby = entry.standby as unknown[] | undefined;
  if (Array.isArray(standby)) {
    for (const ev of standby) {
      if (ev && typeof ev === 'object') await handleMessagingEvent(ev as Record<string, unknown>, channel);
    }
  }

  const changes = entry.changes as unknown[] | undefined;
  if (!Array.isArray(changes)) return;
  for (const ch of changes) {
    if (!ch || typeof ch !== 'object') continue;
    const c = ch as { field?: string; value?: Record<string, unknown> };
    logger.info('Webhook change detectado', {
      channel,
      field: String(c.field || ''),
      valueKeys: c.value ? Object.keys(c.value) : [],
    });
    if ((c.field === 'messages' || c.field === 'messaging_postbacks') && c.value) {
      await handleMessagesChangeValue(c.value, channel);
      continue;
    }
    // Fallback defensivo: algunas configuraciones envían message/postback con otros field names.
    if (c.value && (c.value.message || c.value.postback || c.value.sender || c.value.from)) {
      await handleMessagesChangeValue(c.value, channel);
    }
  }
}


export const handleInstagramWebhook = async (req: Request, res: Response): Promise<void> => {
  logger.info('INICIO handleInstagramWebhook', {
    method: req.method,
    headers: req.headers,
    body: JSON.stringify(req.body)
  });

  try {
    res.status(200).json({ status: 'ok' });
  } catch (e) {
    logger.error('Error enviando 200 OK a Meta', e);
    return;
  }

  try {
    const body = req.body as { object?: string; entry?: unknown[] };
    const objectType = String(body.object || '');
    logger.info('Webhook Instagram/Messaging', {
      object: objectType,
      entries: Array.isArray(body.entry) ? body.entry.length : 0,
    });

    let channel: 'instagram' | 'messenger' = 'instagram';
    if (objectType === 'page') channel = 'messenger';
    else if (objectType !== 'instagram') {
      logger.warn('Webhook objeto no soportado (esperado instagram o page)', { object: objectType });
      return;
    }

    const entries = body.entry || [];
    for (const raw of entries) {
      if (raw && typeof raw === 'object') {
        await processEntry(raw as Record<string, unknown>, channel);
      }
    }
  } catch (e) {
    logger.error('handleInstagramWebhook', e);
  }
};
