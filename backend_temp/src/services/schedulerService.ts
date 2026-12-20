
import fs from 'fs';
import path from 'path';
import axios from 'axios';
import FormData from 'form-data';
import { ScheduledEventModel } from '../models/ScheduledEvent.js';
import { getWhatsAppService } from './whatsappService.js';
import { twilioService } from './twilioService.js';
import { logger } from '../utils/logger.js';
import { MessageModel } from '../models/Message.js';
import { SettingsModel } from '../models/Settings.js';
import { processLocalhostMedia } from '../utils/mediaUtils.js';
import { SERVER_ROOT } from '../serverRoot.js';
import {
    buildBankTransferTextParts,
    paymentFormatDataOnly,
    BANK_TRANSFER_WHATSAPP_FOOTER,
    resolveYapePlinPhoneDigits,
    normalizeYapePlinPaymentData,
    type BankPaymentTextInput,
} from '../utils/paymentText.js';
import { normalizePhoneNumber } from '../utils/validators.js';
import { normalizeWhatsAppCtaUrl } from '../utils/ctaUrl.js';
import type { User } from '../models/User.js';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const GRAPH = 'https://graph.facebook.com/v21.0';
let schedulerRunInFlight = false;

/** Texto visible para CRM (misma forma que /messages/send con messenger_template). */
function previewTextFromMessengerTemplate(tpl: unknown): string {
    if (!tpl || typeof tpl !== 'object') return '';
    const root = tpl as Record<string, unknown>;
    const msg = root.message as Record<string, unknown> | undefined;
    if (!msg) return '';
    if (typeof msg.text === 'string' && msg.text.trim()) return msg.text.trim();
    const att = msg.attachment as Record<string, unknown> | undefined;
    const payload = att?.payload as Record<string, unknown> | undefined;
    if (!payload) return '';
    const tt = String(payload.template_type || '').toLowerCase();
    if (tt === 'button' && typeof payload.text === 'string' && payload.text.trim()) return payload.text.trim();
    if (tt === 'generic' && Array.isArray(payload.elements) && payload.elements[0]) {
        const el = payload.elements[0] as Record<string, unknown>;
        if (typeof el.title === 'string' && el.title.trim()) return el.title.trim();
    }
    return '';
}

/** Eventos viejos pueden tener userId = teléfono en vez de UUID de Postgres. */
async function resolveScheduledUser(userId: string, slotId: string = 'slot-1'): Promise<User | null> {
    const { UserModel } = await import('../models/User.js');
    let user = await UserModel.findById(userId);
    if (user) return user;
    const digits = normalizePhoneNumber(String(userId));
    if (digits.length >= 10) {
        user = await UserModel.findByPhone(digits, 'whatsapp', slotId);
        if (user) {
            logger.warn('Evento programado: userId no era UUID; resuelto por teléfono', {
                originalUserId: String(userId).slice(0, 24),
                phone: digits.slice(0, 12),
            });
        }
    }
    return user || null;
}

function getPublicBaseForMeta(): string {
    const forced = String(process.env.API_PUBLIC_URL || '').trim().replace(/\/$/, '');
    if (forced) return forced;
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
    // Fallback dinámico si no hay nada configurado (usualmente funcionará en el mismo subdominio)
    return ''; 
}

function toPublicMediaUrl(raw: string): string {
    const v = String(raw || '').trim();
    if (!v) return v;
    if (v.startsWith('/')) return `${getPublicBaseForMeta()}${v}`;
    try {
        const u = new URL(v);
        if (u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '::1') {
            return `${getPublicBaseForMeta()}${u.pathname}${u.search || ''}${u.hash || ''}`;
        }
        return v;
    } catch {
        return v;
    }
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

function mediaLocalPathFromUrl(raw: string): string | null {
    const v = String(raw || '').trim();
    if (!v) return null;
    let rel = '';
    if (v.startsWith('/uploads/')) {
        rel = v.replace(/^\/+/, '');
    } else {
        try {
            const u = new URL(v);
            if (u.pathname.startsWith('/uploads/')) rel = u.pathname.replace(/^\/+/, '');
        } catch {
            return null;
        }
    }
    if (!rel) return null;
    return path.join(SERVER_ROOT, 'public', rel);
}

function metaUploadAttachmentType(bodyType: string): 'image' | 'video' | 'audio' | 'file' {
    if (bodyType === 'document') return 'file';
    if (bodyType === 'image' || bodyType === 'video' || bodyType === 'audio') return bodyType;
    return 'file';
}

async function uploadMessengerAttachmentToMeta(args: {
    pageId: string;
    pageToken: string;
    localPath: string;
    attachmentType: 'image' | 'video' | 'audio' | 'file';
}): Promise<string> {
    const form = new FormData();
    form.append(
        'message',
        JSON.stringify({
            attachment: {
                type: args.attachmentType,
                payload: { is_reusable: true },
            },
        })
    );
    form.append('filedata', fs.createReadStream(args.localPath));
    const up = await axios.post(
        `${GRAPH}/${encodeURIComponent(args.pageId)}/message_attachments`,
        form,
        {
            params: { access_token: args.pageToken },
            headers: form.getHeaders(),
            maxBodyLength: Infinity,
            maxContentLength: Infinity,
            validateStatus: () => true,
        }
    );
    const upData = up.data as { attachment_id?: string; error?: { message?: string } };
    if (up.status < 200 || up.status >= 300 || !upData?.attachment_id) {
        throw new Error(upData?.error?.message || `Meta message_attachments HTTP ${up.status}`);
    }
    return upData.attachment_id;
}

async function getMetaPageCredentialsForScheduler(slotId: string = 'slot-1', companyId?: string): Promise<{ pageId: string; pageToken: string }> {
    const userToken = String((await SettingsModel.get('instagram_user_access_token', companyId, slotId)) || '').trim();
    if (!userToken) throw new Error('Meta no configurado: falta instagram_user_access_token');
    const preferredPageId = String((await SettingsModel.get('instagram_facebook_page_id', companyId, slotId)) || '').trim();
    const url = new URL(`${GRAPH}/me/accounts`);
    url.searchParams.set('fields', 'id,access_token');
    url.searchParams.set('limit', '50');
    url.searchParams.set('access_token', userToken);
    const r = await fetch(url.toString());
    const d = (await r.json()) as { data?: Array<{ id: string; access_token?: string }>; error?: { message?: string } };
    if (!r.ok || d.error) throw new Error(d.error?.message || `Meta HTTP ${r.status}`);
    const pages = d.data || [];
    const picked = (preferredPageId ? pages.find((p) => p.id === preferredPageId) : undefined) || pages[0];
    const pageId = String(picked?.id || '').trim();
    const pageToken = String(picked?.access_token || '').trim();
    if (!pageId || !pageToken) throw new Error('Meta no devolvió page id/token');
    return { pageId, pageToken };
}

async function sendTelegramTextMessage(chatId: string, text: string, replyMarkup?: any, slotId: string = 'slot-1', companyId?: string): Promise<string> {
  const botToken = String((await SettingsModel.get('telegram_bot_token', companyId, slotId)) || '').trim();
  if (!botToken) throw new Error('Telegram no configurado: falta bot token');
  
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
  
  const body = (await r.json()) as { ok?: boolean; description?: string; result?: { message_id?: number } };
  if (!r.ok || !body.ok) throw new Error(body.description || `Telegram HTTP ${r.status}`);
  return `tg-${body.result?.message_id}`;
}

async function sendTelegramMediaMessage(args: {
  chatId: string;
  type: 'image' | 'video' | 'audio' | 'document';
  mediaUrl: string;
  caption?: string;
  fileName?: string;
  replyMarkup?: any;
}, slotId: string = 'slot-1', companyId?: string): Promise<string> {
  const botToken = String((await SettingsModel.get('telegram_bot_token', companyId, slotId)) || '').trim();
  if (!botToken) throw new Error('Telegram no configurado: falta bot token');

  const api = `https://api.telegram.org/bot${botToken}`;
  const map: Record<string, { endpoint: string; field: string }> = {
    image: { endpoint: 'sendPhoto', field: 'photo' },
    video: { endpoint: 'sendVideo', field: 'video' },
    audio: { endpoint: 'sendAudio', field: 'audio' },
    document: { endpoint: 'sendDocument', field: 'document' },
  };
  const m = map[args.type];
  if (!m) throw new Error(`Tipo no soportado en Telegram: ${args.type}`);

  const isLocal = args.mediaUrl.includes('localhost') || args.mediaUrl.includes('127.0.0.1') || args.mediaUrl.startsWith('/');
  
  if (isLocal) {
    // Si es local, debemos subir el archivo físicamente
    const urlPath = args.mediaUrl.includes('://') ? new URL(args.mediaUrl).pathname : args.mediaUrl;
    const fileName = path.basename(urlPath);
    // Los archivos subidos están en server/public/uploads/
    const localPath = path.join(SERVER_ROOT, 'public', 'uploads', fileName);

    if (fs.existsSync(localPath)) {
      const form = new FormData();
      form.append('chat_id', args.chatId);
      form.append(m.field, fs.createReadStream(localPath));
      if (args.caption) form.append('caption', args.caption);
      if (args.replyMarkup) form.append('reply_markup', JSON.stringify(args.replyMarkup));
      
      const res = await axios.post(`${api}/${m.endpoint}`, form, {
        headers: form.getHeaders()
      });
      if (!res.data.ok) throw new Error(res.data.description || 'Error al subir a Telegram');
      return `tg-${res.data.result?.message_id}`;
    }
  }

  // Si es remota o el archivo local no existe, enviar por URL (comportamiento original)
  const publicUrl = toPublicMediaUrl(args.mediaUrl);
  const payload: any = {
    chat_id: args.chatId,
    [m.field]: publicUrl,
    caption: args.caption,
    disable_web_page_preview: true,
    reply_markup: args.replyMarkup || undefined
  };

  const r = await fetch(`${api}/${m.endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const body = (await r.json()) as { ok?: boolean; description?: string; result?: { message_id?: number } };
  if (!r.ok || !body.ok) throw new Error(body.description || `Telegram HTTP ${r.status}`);
  return `tg-${body.result?.message_id}`;
}

async function sendInstagramScheduled(user: User, body: any, slotId: string = 'slot-1', companyId?: string): Promise<string> {
    const { pageId, pageToken } = await getMetaPageCredentialsForScheduler(slotId, companyId || user.company_id);
    const recipientId = String(user.phone || '').trim();
    if (!recipientId) throw new Error('Usuario instagram sin recipient id');

    logger.info('Scheduler Instagram: pieza a enviar', {
        recipientId: recipientId.slice(0, 18),
        bodyType: body?.type,
        hasMediaUrl: Boolean(body?.mediaUrl),
        textPreview: typeof body?.text === 'string' ? String(body.text).trim().slice(0, 80) : '',
    });

    let payload: Record<string, unknown>;
    
    // Instagram solo soporta Quick Replies o texto plano/media. No soporta list/button templates nativos con URL.
    if (body.type === 'image' || body.type === 'video' || body.type === 'audio' || body.type === 'document') {
        const rawMedia = String(body.mediaUrl || '').trim();
        const publicUrl = toPublicMediaUrl(rawMedia);
        const attachmentType = body.type === 'document' ? 'file' : body.type;
        const caption = (body.type !== 'audio' && typeof body.text === 'string') ? body.text.trim() : undefined;

        payload = {
            recipient: { id: recipientId },
            messaging_type: 'RESPONSE',
            message: {
                attachment: {
                    type: attachmentType,
                    payload: { url: publicUrl, is_reusable: true },
                },
                ...(caption ? { text: caption } : {}),
            },
        };
    } else if (body.type === 'template' && body.messengerTemplate) {
        // Fallback para templates en Instagram: convertirlos a Quick Replies si es posible, o texto plano.
        const tmpl = body.messengerTemplate as any;
        const msgObj = tmpl?.message || tmpl;
        const qrs = Array.isArray(msgObj?.quick_replies) ? msgObj.quick_replies : 
                  Array.isArray(msgObj?.quickReplies) ? msgObj.quickReplies : [];
        const bodyText = body.text || msgObj?.text || 'Elige una opción';

        if (qrs.length > 0) {
            payload = {
                recipient: { id: recipientId },
                messaging_type: 'RESPONSE',
                message: {
                    text: bodyText,
                    quick_replies: qrs.slice(0, 13).map((q: any) => ({
                        content_type: 'text',
                        title: String(q.title || q.text || '').slice(0, 20),
                        payload: String(q.payload || q.title || q.text || 'CLICK').slice(0, 1000)
                    }))
                }
            };
        } else {
            payload = {
                recipient: { id: recipientId },
                messaging_type: 'RESPONSE',
                message: { text: bodyText },
            };
        }
    } else {
        payload = {
            recipient: { id: recipientId },
            messaging_type: 'RESPONSE',
            message: { text: String(body.text || '').trim() },
        };
    }

    const resp = await fetch(`${GRAPH}/${encodeURIComponent(pageId)}/messages?access_token=${encodeURIComponent(pageToken)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });
    const out = (await resp.json()) as { message_id?: string; error?: { message?: string } };
    if (!resp.ok || !out?.message_id) throw new Error(out?.error?.message || `Meta Instagram HTTP ${resp.status}`);
    return out.message_id;
}

async function sendMessengerScheduled(user: User, body: any, slotId: string = 'slot-1', companyId?: string): Promise<string> {
    const { pageId, pageToken } = await getMetaPageCredentialsForScheduler(slotId, companyId || user.company_id);
    const recipientId = String(user.phone || '').trim();
    if (!recipientId) throw new Error('Usuario messenger sin recipient id');

    logger.info('Scheduler Messenger: pieza a enviar', {
        recipientId: recipientId.slice(0, 18),
        bodyType: body?.type,
        hasMediaUrl: Boolean(body?.mediaUrl),
        textPreview: typeof body?.text === 'string' ? String(body.text).trim().slice(0, 80) : '',
    });

    let payload: Record<string, unknown>;
    if (body.type === 'image' || body.type === 'video' || body.type === 'audio' || body.type === 'document') {
        const rawMedia = String(body.mediaUrl || '').trim();
        const publicUrl = toPublicMediaUrl(rawMedia);
        const attachmentType =
            body.type === 'document'
                ? 'file'
                : body.type;
        const captionRaw = typeof body.text === 'string' ? body.text.trim() : '';
        const caption =
            body.type !== 'audio' && captionRaw
                ? captionRaw
                : undefined;

        let attachmentInnerPayload: Record<string, unknown>;
        if (isLikelyPublicHttpUrl(publicUrl)) {
            logger.info('Scheduler Messenger: media URL pública', {
                rawMediaPreview: rawMedia.slice(0, 80),
                publicUrlPreview: publicUrl.slice(0, 100),
                attachmentType,
            });
            attachmentInnerPayload = { url: publicUrl, is_reusable: true };
        } else {
            const localPath =
                mediaLocalPathFromUrl(rawMedia) ||
                mediaLocalPathFromUrl(publicUrl) ||
                null;
            const localExists = localPath ? fs.existsSync(localPath) : false;
            logger.info('Scheduler Messenger: media local a subir', {
                rawMediaPreview: rawMedia.slice(0, 80),
                publicUrlPreview: publicUrl.slice(0, 100),
                localPathPreview: localPath ? localPath.slice(-120) : '',
                localExists,
                attachmentType,
            });
            if (!localPath || !fs.existsSync(localPath)) {
                throw new Error(
                    'Messenger programado: archivo no encontrado o sin URL HTTPS pública. ' +
                        'Sube a /uploads o configura API_PUBLIC_URL con HTTPS (mismo criterio que el chat).'
                );
            }
            const uploadKind = metaUploadAttachmentType(body.type);
            const attachmentId = await uploadMessengerAttachmentToMeta({
                pageId,
                pageToken,
                localPath,
                attachmentType: uploadKind,
            });
            attachmentInnerPayload = { attachment_id: attachmentId };
            logger.info('Scheduler Messenger: media subida (attachment_id)', {
                attachmentType: uploadKind,
                attachmentIdPreview: String(attachmentId).slice(0, 28),
            });
        }

        const message: Record<string, unknown> = {
            attachment: {
                type: attachmentType,
                payload: attachmentInnerPayload,
            },
        };
        if (caption) message.text = caption;

        payload = {
            recipient: { id: recipientId },
            messaging_type: 'RESPONSE',
            message,
        };
    } else if (body.type === 'template' && body.messengerTemplate) {
        logger.info('Scheduler Messenger: plantilla a enviar', {
            hasTemplate: Boolean(body?.messengerTemplate),
        });
        payload = { recipient: { id: recipientId }, ...(body.messengerTemplate as Record<string, unknown>) };
    } else {
        payload = {
            recipient: { id: recipientId },
            messaging_type: 'RESPONSE',
            message: { text: String(body.text || '').trim() },
        };
    }

    const resp = await fetch(`${GRAPH}/${encodeURIComponent(pageId)}/messages?access_token=${encodeURIComponent(pageToken)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });
    const out = (await resp.json()) as { message_id?: string; error?: { message?: string } };
    if (!resp.ok || !out?.message_id) throw new Error(out?.error?.message || `Meta HTTP ${resp.status}`);
    return out.message_id;
}

async function sendEventContentsInstagram(userId: string, content: any, slotId: string = 'slot-1', companyId?: string): Promise<boolean> {
    let ok = true;
    const pf = content?.paymentFormat;
    logger.info('Scheduler Instagram: enviando contenido de evento', {
        userId: String(userId).slice(0, 22),
        textsCount: Array.isArray(content?.texts) ? content.texts.length : 0,
        imagesCount: Array.isArray(content?.images) ? content.images.length : 0,
    });

    const send = async (body: any): Promise<boolean> => {
        const r = await sendFormattedMessage(userId, body, slotId, companyId);
        if (!r) ok = false;
        return r;
    };

    // 1. Textos (Se envían si no van como caption de imagen/video)
    let textAlreadySentAsCaption = false;
    
    // Comprobamos si el texto único coincide con algún caption de media única
    const mainText = String(content.text || '').trim();
    if (mainText) {
        if (content.image?.url && (content.image.message || mainText) === mainText) textAlreadySentAsCaption = true;
        else if (content.video?.url && (content.video.message || mainText) === mainText) textAlreadySentAsCaption = true;
    }

    if (Array.isArray(content.texts) && content.texts.length > 0) {
        for (const line of content.texts) {
            const t = String(line ?? '').trim();
            if (!t) continue;
            await sleep(350);
            await send({ type: 'text', text: t });
        }
    } else if (mainText && !textAlreadySentAsCaption) {
        await send({ type: 'text', text: mainText });
    }

    // 2. Multimedia
    if (content.image?.url) {
        await sleep(400);
        await send({ type: 'image', mediaUrl: content.image.url, text: content.image.message || content.text });
    }
    if (content.images && content.images.length > 0) {
        for (const img of content.images) {
            await sleep(400);
            await send({ type: 'image', mediaUrl: img.url, text: img.message });
        }
    }
    if (content.video?.url) {
        await sleep(400);
        await send({ type: 'video', mediaUrl: content.video.url, text: content.video.message || content.text });
    }
    if (content.videos && content.videos.length > 0) {
        for (const vid of content.videos) {
            await sleep(400);
            await send({ type: 'video', mediaUrl: vid.url, text: vid.message });
        }
    }
    if (content.audio?.url) {
        await sleep(400);
        await send({ type: 'audio', mediaUrl: content.audio.url });
    }
    if (content.audios && content.audios.length > 0) {
        for (const aud of content.audios) {
            await sleep(400);
            await send({ type: 'audio', mediaUrl: aud.url });
        }
    }
    if (content.document?.url) {
        await sleep(400);
        await send({ type: 'document', mediaUrl: content.document.url, fileName: content.document.name || content.document.fileName });
    }
    if (content.documents && content.documents.length > 0) {
        for (const doc of content.documents) {
            await sleep(400);
            await send({ type: 'document', mediaUrl: doc.url, fileName: doc.name });
        }
    }

    // 3. Pagos (Instagram: a texto plano por ahora o similar a WhatsApp sin botones interactivos si no hay Quick Replies)
    if (pf?.enabled) {
        const payImageUrl = String(pf.media?.url || '').trim();
        if (payImageUrl) {
            await sleep(400);
            await send({ type: 'image', mediaUrl: payImageUrl, text: undefined });
        }
        
        const normalized = normalizeYapePlinPaymentData({ ...(pf.data as BankPaymentTextInput) });

        // Caso especial: Link Tracking / Botón de enlace (Custom) para Instagram
        if (normalized.linkType === 'custom' && normalized.url) {
            await sleep(400);
            await send({ type: 'text', text: normalized.url });
        }

        const textParts = buildBankTransferTextParts(normalized);
        for (let i = 0; i < textParts.length; i++) {
            if (i > 0) await sleep(400);
            const isLast = i === textParts.length - 1;
            const bodyText = isLast ? textParts[i] + BANK_TRANSFER_WHATSAPP_FOOTER : textParts[i];
            await send({ type: 'text', text: bodyText });
        }
    }

    // 4. Polls / Templates (Instagram: Fallback a Quick Replies en sendInstagramScheduled)
    if (content.poll?.messengerTemplate) {
        await sleep(400);
        const tplRaw = content.poll.messengerTemplate.payload || content.poll.messengerTemplate;
        await send({
            type: 'template',
            text: String(content.poll?.question || 'Opciones'),
            messengerTemplate: tplRaw,
        });
    }

    return ok;
}

async function sendEventContentsMessenger(userId: string, content: any, slotId: string = 'slot-1', companyId?: string): Promise<boolean> {
    let ok = true;
    const pf = content?.paymentFormat;
    logger.info('Scheduler Messenger: evento content', {
        userId: String(userId).slice(0, 22),
        hasText: Boolean(content?.text || (Array.isArray(content?.texts) && content.texts.length > 0)),
        textsCount: Array.isArray(content?.texts) ? content.texts.length : 0,
        hasLegacyImage: Boolean(content?.image?.url),
        imagesCount: Array.isArray(content?.images) ? content.images.length : 0,
        hasPaymentFormat: Boolean(pf?.enabled),
        paymentLinkType: pf?.data?.linkType ? String(pf.data.linkType) : '',
        paymentMode: pf?.data?.mode ? String(pf.data.mode) : '',
        hasPollTemplate: Boolean(content?.poll?.messengerTemplate),
    });
    const send = async (body: any): Promise<boolean> => {
        const r = await sendFormattedMessage(userId, body, slotId, companyId);
        if (!r) ok = false;
        return r;
    };

    let textAlreadySentAsCaption = false;
    const mainText = String(content.text || '').trim();
    if (mainText) {
        if (content.image?.url) textAlreadySentAsCaption = true;
        else if (content.video?.url) textAlreadySentAsCaption = true;
    }

    if (Array.isArray(content.texts) && content.texts.length > 0) {
        for (const line of content.texts) {
            const t = String(line ?? '').trim();
            if (!t) continue;
            await sleep(350);
            await send({ type: 'text', text: t });
        }
    } else if (mainText && !textAlreadySentAsCaption) {
        await send({ type: 'text', text: mainText });
    }

    if (content.image?.url) {
        await sleep(350);
        await send({ type: 'image', mediaUrl: content.image.url, text: content.image.message || content.text });
    }
    if (content.video?.url) {
        await sleep(350);
        await send({ type: 'video', mediaUrl: content.video.url, text: content.video.message || content.text });
    }
    if (content.audio?.url) {
        await sleep(350);
        await send({ type: 'audio', mediaUrl: content.audio.url });
    }
    if (content.document?.url) {
        await sleep(350);
        await send({
            type: 'document',
            mediaUrl: content.document.url,
            fileName: content.document.name || 'document',
        });
    }

    if (content.images && content.images.length > 0) {
        for (const img of content.images) {
            await sleep(400);
            await send({ type: 'image', mediaUrl: img.url, text: img.message });
        }
    }
    if (content.videos && content.videos.length > 0) {
        for (const vid of content.videos) {
            await sleep(400);
            await send({ type: 'video', mediaUrl: vid.url, text: vid.message });
        }
    }
    if (content.audios && content.audios.length > 0) {
        for (const aud of content.audios) {
            await sleep(400);
            await send({ type: 'audio', mediaUrl: aud.url });
        }
    }
    if (content.documents && content.documents.length > 0) {
        for (const doc of content.documents) {
            await sleep(400);
            await send({ type: 'document', mediaUrl: doc.url, fileName: doc.name });
        }
    }

    let messengerPaymentTemplateAlreadySent = false;

    if (pf?.enabled) {
        const payLt = String(pf.data?.linkType || '').toLowerCase();
        const payMode = String(pf.data?.mode || '').toLowerCase();
        const ctaUrl = normalizeWhatsAppCtaUrl(String((pf.data as { url?: string })?.url || ''));
        const payImageUrl = String(pf.media?.url || '').trim();
        const isCustomUrl = payLt === 'custom' && payMode === 'url' && !!ctaUrl;

        if (isCustomUrl) {
            if (payImageUrl) {
                await sleep(400);
                await send({ type: 'image', mediaUrl: payImageUrl, text: undefined });
            }
            await sleep(450);
            let tpl =
                (content.poll?.messengerTemplate?.payload as Record<string, unknown> | undefined) ||
                (content.poll?.messengerTemplate as Record<string, unknown> | undefined) ||
                null;
            if (!tpl || typeof tpl !== 'object' || !('message' in tpl)) {
                const paymentTitle =
                    `Pagar en ${String((pf.data as { bank?: string })?.bank || '').trim() || 'Pago'}`.slice(0, 20);
                tpl = {
                    messaging_type: 'RESPONSE',
                    message: {
                        attachment: {
                            type: 'template',
                            payload: {
                                template_type: 'button',
                                text: 'Haz clic para pagar',
                                buttons: [{ type: 'web_url', title: paymentTitle, url: ctaUrl }],
                            },
                        },
                    },
                };
            }
            await send({
                type: 'template',
                text: previewTextFromMessengerTemplate(tpl) || 'Haz clic para pagar',
                messengerTemplate: tpl,
            });
            messengerPaymentTemplateAlreadySent = true;
        } else {
            if (payImageUrl) {
                await sleep(400);
                await send({ type: 'image', mediaUrl: payImageUrl, text: undefined });
            }
            const normalized = normalizeYapePlinPaymentData({ ...(pf.data as BankPaymentTextInput) });
            const forParts =
                normalized.mode === 'url'
                    ? { ...normalized, mode: 'text' as const }
                    : normalized;
            const textParts = buildBankTransferTextParts(forParts);
            if (textParts.length === 0) {
                logger.warn('Messenger formato pago: sin texto bancario ni custom URL', { userId });
            }
            for (let i = 0; i < textParts.length; i++) {
                if (i > 0) await sleep(400);
                const isLast = i === textParts.length - 1;
                const bodyText = isLast ? textParts[i] + BANK_TRANSFER_WHATSAPP_FOOTER : textParts[i];
                await send({ type: 'text', text: bodyText });
            }
        }
    }

    if (content.poll?.messengerTemplate && !messengerPaymentTemplateAlreadySent) {
        await sleep(400);
        const tplRaw = content.poll.messengerTemplate.payload || content.poll.messengerTemplate;
        await send({
            type: 'template',
            text: String(content.poll?.question || 'Mensaje'),
            messengerTemplate: tplRaw,
        });
    }

    return ok;
}

async function sendEventContentsTelegram(userId: string, content: any, slotId: string = 'slot-1', companyId?: string): Promise<boolean> {
    let ok = true;
    const send = async (body: any): Promise<boolean> => {
        const r = await sendFormattedMessage(userId, body, slotId, companyId);
        if (!r) ok = false;
        return r;
    };

    const tgTpl = content.poll?.telegramTemplate;
    const paymentMedia = content.paymentFormat?.media;

    // 1. Textos
    const mainText = String(content.text || '').trim();
    const tgTplText = String(tgTpl?.text || '').trim();
    const mainTextEqualsTgTpl = tgTpl && (mainText === tgTplText || !mainText);

    if (Array.isArray(content.texts) && content.texts.length > 0) {
        for (let i = 0; i < content.texts.length; i++) {
            const t = String(content.texts[i] ?? '').trim();
            if (!t) continue;
            if (i === 0 && mainTextEqualsTgTpl) continue;
            await sleep(350);
            await send({ type: 'text', text: t });
        }
    } else if (mainText && !content.image?.url && !content.video?.url && !mainTextEqualsTgTpl) {
        await send({ type: 'text', text: mainText });
    }

    // 2. Multimedia principal (Sin botones)
    if (content.image?.url) {
        await sleep(400);
        await send({ type: 'image', mediaUrl: content.image.url, text: content.image.message || '' });
    }
    if (content.images && content.images.length > 0) {
        for (const img of content.images) {
            await sleep(400);
            await send({ type: 'image', mediaUrl: img.url, text: img.message || '' });
        }
    }
    if (content.video?.url) {
        await sleep(400);
        await send({ type: 'video', mediaUrl: content.video.url, text: content.video.message || '' });
    }
    if (content.videos && content.videos.length > 0) {
        for (const vid of content.videos) {
            await sleep(400);
            await send({ type: 'video', mediaUrl: vid.url, text: vid.message || '' });
        }
    }
    
    // 3. Multimedia de Pago (BCP/YAPE QR, etc. - SEPARADO)
    if (paymentMedia?.url) {
        await sleep(400);
        await send({ 
            type: paymentMedia.type === 'gif' ? 'video' : 'image', 
            mediaUrl: paymentMedia.url, 
            text: '' 
        });
    }

    if (content.audio?.url) {
        await sleep(400);
        await send({ type: 'audio', mediaUrl: content.audio.url });
    }
    if (content.audios && content.audios.length > 0) {
        for (const aud of content.audios) {
            await sleep(400);
            await send({ type: 'audio', mediaUrl: aud.url });
        }
    }
    if (content.document?.url) {
        await sleep(400);
        await send({ type: 'document', mediaUrl: content.document.url, fileName: content.document.name || 'document' });
    }
    if (content.documents && content.documents.length > 0) {
        for (const doc of content.documents) {
            await sleep(400);
            await send({ type: 'document', mediaUrl: doc.url, fileName: doc.name });
        }
    }

    // 4. Botones (Final - SEPARADO)
    if (tgTpl) {
        await sleep(600); 
        await send({
            type: 'poll',
            text: tgTpl.text || content.poll.question || 'Elige una opción',
            telegramTemplate: tgTpl
        });
    } else if (content.interactive) {
        await sleep(600);
        await send({
            type: 'interactive',
            interactive: content.interactive,
            text: content.interactive.body?.text || ''
        });
    }

    return ok;
}

export async function checkAndSendScheduledEvents() {
    if (schedulerRunInFlight) {
        logger.warn('⏰ Scheduler: ejecución omitida (otra ejecución sigue en curso)');
        return;
    }
    schedulerRunInFlight = true;
    try {
        const nowMs = Date.now();
        const last = (checkAndSendScheduledEvents as any).__lastTickLogAt as number | undefined;
        const shouldLog = !last || nowMs - last > 30000;
        if (shouldLog) {
            (checkAndSendScheduledEvents as any).__lastTickLogAt = nowMs;
            logger.info('⏰ Scheduler tick', { nowIso: new Date(nowMs).toISOString() });
        }

        // Reclamo atómico de eventos vencidos: si hay 2 instancias/ticks, solo una los obtiene.
        const dueEvents = await ScheduledEventModel.claimDue(nowMs, 25);
        if (shouldLog) {
            logger.info('⏰ Scheduler due claimed', { claimed: dueEvents.length });
            if (dueEvents.length > 0) {
                const sample = dueEvents.slice(0, 3).map((e: any) => {
                    const sched = typeof e.schedule === 'string' ? JSON.parse(e.schedule) : e.schedule;
                    return {
                        id: e.id,
                        user_id: e.user_id,
                        status: e.status,
                        scheduleTimestamp: sched?.timestamp,
                        msDiff: typeof sched?.timestamp === 'number' ? sched.timestamp - nowMs : null,
                    };
                });
                logger.info('⏰ Scheduler claimed sample', { sample });
            }
        }

        for (const event of dueEvents) {
            const schedule = typeof event.schedule === 'string' ? JSON.parse(event.schedule) : event.schedule;
            logger.info(`Enviando evento programado: ${event.id} (${schedule?.name || 'Sin nombre'})`);
            const sentOk = await sendEventContents(event);
            if (!sentOk) {
                await ScheduledEventModel.updateStatus(event.id, 'failed');
                logger.error('Evento programado falló al enviar; no se marca como sent', { eventId: event.id });
                continue;
            }

            // Manejar Repetición
            const repeatConfig = schedule?.repeatConfig;
            const repeatType = schedule?.repeat || 'none';

            if (repeatType !== 'none') {
                let shouldRepeat = false;
                let remainingCount = 0;

                if (repeatConfig) {
                    if (repeatConfig.type === 'infinite') {
                        shouldRepeat = true;
                    } else if (repeatConfig.type === 'count') {
                        remainingCount = (repeatConfig.count || 0) - 1;
                        if (remainingCount >= 0) shouldRepeat = true;
                    }
                } else if (schedule?.repeat && schedule.repeat !== 'none') {
                    shouldRepeat = true;
                }

                if (shouldRepeat) {
                    const eventTimestamp = schedule?.timestamp;
                    let nextTime = new Date(eventTimestamp);
                    if (repeatType === 'daily') nextTime.setDate(nextTime.getDate() + 1);
                    else if (repeatType === 'weekly') nextTime.setDate(nextTime.getDate() + 7);
                    else if (repeatType === 'monthly') nextTime.setMonth(nextTime.getMonth() + 1);
                    else if (repeatType === 'yearly') nextTime.setFullYear(nextTime.getFullYear() + 1);

                    const nextSchedule = {
                        ...schedule,
                        timestamp: nextTime.getTime(),
                    };
                    if (repeatConfig && repeatConfig.type === 'count') {
                        nextSchedule.repeatConfig = { ...repeatConfig, count: remainingCount };
                    }

                    await ScheduledEventModel.update(event.id, {
                        status: 'pending',
                        schedule: nextSchedule,
                    });
                    logger.info(`Evento ${event.id} reprogramado para ${nextTime.toISOString()}. Repeticiones restantes: ${remainingCount}`);
                } else {
                    await ScheduledEventModel.updateStatus(event.id, 'sent');
                }
            } else {
                await ScheduledEventModel.updateStatus(event.id, 'sent');
            }
        }
    } catch (error) {
        logger.error('Error en el scheduler de backend', error);
    } finally {
        schedulerRunInFlight = false;
    }
}
/**
 * Dispara los eventos programados configurados con 'sendWhen': 'conversation_end'
 * para un usuario específico.
 */
export async function triggerConversationEndEvents(user: any): Promise<void> {
    if (!user) return;
    const identifiers = [user.id, user.phone, user.email].filter(Boolean) as string[];

    setImmediate(async () => {
        try {
            logger.info('🔍 Checking for conversation_end events', { identifiers });
            const pendings = await ScheduledEventModel.findPendingByUserId(identifiers);
            logger.info(`🔍 Found ${pendings.length} total pending events for user`, { identifiers });

            for (const ev of pendings) {
                const schedule = typeof ev.schedule === 'string' ? JSON.parse(ev.schedule) : ev.schedule;
                const content = typeof ev.content === 'string' ? JSON.parse(ev.content) : ev.content;
                const sendWhenAtRoot = content?.sendWhen;
                const sendWhenInPoll = content?.poll?.sendWhen;
                const sendWhenInWh = content?.poll?.whatsappInteractive?.sendWhen;
                const sendWhen = schedule?.sendWhen || sendWhenAtRoot || sendWhenInPoll || sendWhenInWh;

                logger.info('🔍 Checking event for conversation_end', {
                    eventId: ev.id,
                    scheduleSendWhen: schedule?.sendWhen,
                    sendWhenAtRoot,
                    sendWhenInPoll,
                    sendWhenInWh,
                    finalSendWhen: sendWhen
                });

                if (sendWhen === 'conversation_end') {
                    logger.info('🚀 Triggering conversation_end event', { eventId: ev.id });
                    const claimed = await ScheduledEventModel.claimPending(ev.id);
                    if (claimed) {
                        const ok = await sendEventContents(ev);
                        await ScheduledEventModel.updateStatus(ev.id, ok ? 'sent' : 'failed');
                        logger.info(`✅ Event ${ev.id} processed: ${ok ? 'sent' : 'failed'}`);
                    } else {
                        logger.warn('⚠️ Could not claim event for conversation_end', { eventId: ev.id });
                    }
                }
            }
        } catch (err) {
            logger.error('❌ Error triggering conversation_end events:', err);
        }
    });
}


export async function sendEventContents(event: any): Promise<boolean> {
    const content = typeof event.content === 'string' ? JSON.parse(event.content) : event.content;
    const userId = event.user_id;
    if (!userId) return false;
    const slotId = event.slot_id || 'slot-1';
    const companyId = event.company_id;
    const user = await resolveScheduledUser(userId, slotId);
    const channel = String(user?.channel || '').toLowerCase();
    const pf = content.paymentFormat;
    if (channel === 'messenger') {
        return await sendEventContentsMessenger(userId, content, slotId, companyId);
    }
    if (channel === 'instagram') {
        return await sendEventContentsInstagram(userId, content, slotId, companyId);
    }
    if (channel === 'telegram') {
        return await sendEventContentsTelegram(userId, content, slotId, companyId);
    }
    let allOk = true;

    // Aquí iría la lógica para enviar cada tipo de contenido
    // Usaremos los servicios de whatsappService que ya existen
    
    // 1. Textos
    let textAlreadySentAsCaption = false;
    const mainText = content.text;
    if (mainText) {
        if (content.image?.url) textAlreadySentAsCaption = true;
        else if (content.video?.url) textAlreadySentAsCaption = true;
    }

    if (content.texts && content.texts.length > 0) {
        for (const text of content.texts) {
            const ok = await sendFormattedMessage(userId, { type: 'text', text });
            if (!ok) allOk = false;
        }
    } else if (mainText && !textAlreadySentAsCaption) {
        const ok = await sendFormattedMessage(userId, { type: 'text', text: mainText });
        if (!ok) allOk = false;
    }

    // Detectamos si podemos fusionar la imagen con un mensaje interactivo (para enviar imagen + botón en un solo mensaje)
    // Para WhatsApp desactivamos la fusión por petición del usuario (prefiere imagen y luego botón por separado)
    const canMergeMainImage = !!(content.interactive && content.image?.url && !content.interactive.header && channel !== 'whatsapp');

    if (content.image?.url && !canMergeMainImage) {
        const ok = await sendFormattedMessage(userId, { type: 'image', mediaUrl: content.image.url, text: content.image.message || content.text });
        if (!ok) allOk = false;
    }
    // ...
    if (content.images && content.images.length > 0) {
        for (const img of content.images) {
            const ok = await sendFormattedMessage(userId, img, slotId, companyId);
            if (!ok) allOk = false;
        }
    }

    // 3. Videos
    if (content.video?.url) {
        const ok = await sendFormattedMessage(userId, { type: 'video', mediaUrl: content.video.url, text: content.video.message || content.text });
        if (!ok) allOk = false;
    }
    if (content.videos && content.videos.length > 0) {
        for (const vid of content.videos) {
            const ok = await sendFormattedMessage(userId, { type: 'video', mediaUrl: vid.url, text: vid.message });
            if (!ok) allOk = false;
        }
    }

    // 4. Audios
    if (content.audio?.url) {
        const ok = await sendFormattedMessage(userId, { type: 'audio', mediaUrl: content.audio.url });
        if (!ok) allOk = false;
    }
    if (content.audios && content.audios.length > 0) {
        for (const aud of content.audios) {
            const ok = await sendFormattedMessage(userId, { type: 'audio', mediaUrl: aud.url });
            if (!ok) allOk = false;
        }
    }

    // 5. Documentos
    if (content.document?.url) {
        const ok = await sendFormattedMessage(userId, { type: 'document', mediaUrl: content.document.url, fileName: content.document.name || content.document.fileName });
        if (!ok) allOk = false;
    }
    if (content.documents && content.documents.length > 0) {
        for (const doc of content.documents) {
            const ok = await sendFormattedMessage(userId, { type: 'document', mediaUrl: doc.url, fileName: doc.name });
            if (!ok) allOk = false;
        }
    }

    // 6. Pagos / Interactivos
    let isPayment = false;
    if (pf?.enabled) {
        isPayment = true;
        const payLt = String(pf.data?.linkType || '').toLowerCase();
        const payMode = String(pf.data?.mode || '').toLowerCase();
        /** CUSTOM + modo URL: unificar URL desde interactive o solo desde paymentFormat (eventos viejos / JSON incompleto). */
        if (payLt === 'custom' && payMode === 'url') {
            const fromInteractive =
                typeof content.interactive?.action?.parameters?.url === 'string'
                    ? content.interactive.action.parameters.url
                    : '';
            const firstCustomButton = pf.data?.customButtons?.[0]?.url || '';
            const fromData = (typeof pf.data?.url === 'string' ? pf.data.url : '') || firstCustomButton;
            const mergedCta = normalizeWhatsAppCtaUrl(fromInteractive || fromData);
            if (mergedCta) {
                const bankLabel = String(pf.data?.bank || pf.data?.customButtons?.[0]?.title || 'Pagar').trim() || 'Pagar';
                const existingDisplay =
                    typeof content.interactive?.action?.parameters?.display_text === 'string'
                        ? content.interactive.action.parameters.display_text.trim()
                        : '';
                const displayText = (existingDisplay || (pf.data?.customButtons?.[0]?.title) || `Pagar en ${bankLabel}`).substring(0, 20);
                const bodyTxt =
                    (content.interactive?.body?.text && String(content.interactive.body.text).trim()) ||
                    'Haz clic para pagar';
                content.interactive = {
                    type: 'cta_url',
                    body: { text: bodyTxt },
                    action: {
                        name: 'cta_url',
                        parameters: {
                            display_text: displayText,
                            url: mergedCta,
                        },
                    },
                };
            } else {
                logger.warn('CUSTOM+URL: sin URL usable en paymentFormat ni interactive', {
                    userId,
                    dataUrlLen: fromData ? String(fromData).length : 0,
                });
            }
        }

        const qrUrl = pf.media?.url;
        const claimsUrlMode = payMode === 'url';
        const ctaUrl =
            typeof content.interactive?.action?.parameters?.url === 'string'
                ? content.interactive.action.parameters.url.trim()
                : '';
        const hasInteractiveUrl =
            content.interactive?.type === 'cta_url' && ctaUrl.length > 0;
        const isYapePlinScheme = /^(yape|plin):\/\//i.test(ctaUrl);
        /** CTA con botón solo CUSTOM + URL https; Yape/Plin van siempre como texto. */
        const isCustomHttpsUrl =
            /^https?:\/\//i.test(ctaUrl) && !isYapePlinScheme;
        const linkType = payLt;
        const isUrlMode =
            claimsUrlMode &&
            hasInteractiveUrl &&
            !isYapePlinScheme &&
            (linkType === 'custom' || (!linkType && isCustomHttpsUrl));

        let dataForText: BankPaymentTextInput = { ...pf.data };
        if (isYapePlinScheme && ctaUrl) {
            const m = ctaUrl.match(/^(yape|plin):\/\/send\/(\d+)/i);
            if (m) {
                dataForText = {
                    ...dataForText,
                    mode: 'text',
                    linkType: m[1].toLowerCase() as 'yape' | 'plin',
                    phoneNumber: m[2] || dataForText.phoneNumber,
                };
            }
        }

        const hasBankDigits = !!(
            dataForText.accountNumber?.replace(/\s/g, '').trim() ||
            dataForText.cci?.replace(/\s/g, '').trim()
        );
        const lt = String(dataForText.linkType || '').toLowerCase();
        const bankLt = String(dataForText.bank || '').toLowerCase();
        const effectiveLt = lt === 'yape' || lt === 'plin' ? lt : bankLt === 'yape' || bankLt === 'plin' ? bankLt : lt;
        const resolvedYapePlinDigits = resolveYapePlinPhoneDigits({
            ...dataForText,
            linkType: effectiveLt as any,
        });
        if (effectiveLt === 'yape' || effectiveLt === 'plin') {
            const rawAny = dataForText as any;
            logger.info('Debug Yape/Plin paymentFormat.data (campos recibidos)', {
                userId,
                linkType: rawAny.linkType,
                bank: rawAny.bank,
                mode: rawAny.mode,
                phoneNumber: rawAny.phoneNumber ? String(rawAny.phoneNumber) : '',
                phone_number: rawAny.phone_number ? String(rawAny.phone_number) : '',
                accountNumber: rawAny.accountNumber ? String(rawAny.accountNumber) : '',
                url: rawAny.url ? String(rawAny.url).slice(0, 60) : '',
                resolvedDigits: resolvedYapePlinDigits,
            });
        }
        const hasYapePlinPhone =
            (effectiveLt === 'yape' || effectiveLt === 'plin') && !!resolvedYapePlinDigits;
        if ((effectiveLt === 'yape' || effectiveLt === 'plin') && !resolvedYapePlinDigits) {
            logger.warn('paymentFormat yape/plin sin número resuelto', {
                userId,
                linkType: effectiveLt,
                mode: dataForText.mode,
                bank: dataForText.bank,
                phoneNumber: dataForText.phoneNumber ? String(dataForText.phoneNumber).slice(0, 6) : '',
            });
        }
        const hasOtrosNotes =
            dataForText.linkType === 'otros' && !!(dataForText.otherDetails && String(dataForText.otherDetails).trim());
        const hasPaymentText = hasBankDigits || hasYapePlinPhone || hasOtrosNotes;

        if (qrUrl) {
            // Fusión de QR en interactivo si es modo URL (imagen + botón en un solo mensaje)
            // En WhatsApp enviamos por separado para mejor visibilidad
            const canMergeQr = !!(isUrlMode && content.interactive && !content.interactive.header && channel !== 'whatsapp');
            if (canMergeQr) {
                content.interactive.header = {
                    type: 'image',
                    image: { link: qrUrl }
                };
                if (!content.interactive.body?.text) {
                    content.interactive.body = { text: 'Haz clic para pagar' };
                }
            } else {
                const ok = await sendFormattedMessage(userId, {
                    type: 'image',
                    mediaUrl: qrUrl,
                    /** En CUSTOM+URL el texto va en el mensaje interactivo (botón); evita burbuja solo texto sin CTA. */
                    text: undefined,
                    paymentFormat: isUrlMode ? pf : undefined,
                });
                if (!ok) allOk = false;
            }
        }

        if (!isUrlMode || hasPaymentText) {
            const forParts =
                dataForText.mode === 'url'
                    ? { ...dataForText, mode: 'text' as const }
                    : dataForText;
            const textParts = buildBankTransferTextParts(forParts);
            if (textParts.length > 0) {
                if (qrUrl) {
                    await sleep(500);
                }
                logger.info('Enviando datos de transferencia en mensajes separados', {
                    userId,
                    parts: textParts.length,
                    isUrlMode,
                    hasPaymentText,
                });

                // Para Yape/Plin queremos: IMAGEN -> DATOS(incluye número) -> FOOTER (en mensaje aparte).
                const normalizedForParts =
                    forParts.linkType === 'yape' || forParts.linkType === 'plin'
                        ? normalizeYapePlinPaymentData({ ...forParts })
                        : normalizeYapePlinPaymentData({ ...forParts });
                const isYapePlin =
                    String(normalizedForParts.linkType || '').toLowerCase() === 'yape' ||
                    String(normalizedForParts.linkType || '').toLowerCase() === 'plin';

                if (isYapePlin) {
                    const datosText = textParts.join('\n');
                    const pfForCrm = { ...pf, data: normalizeYapePlinPaymentData({ ...pf.data }) };
                    const bankOk = await sendFormattedMessage(userId, {
                        type: 'text',
                        text: datosText,
                        paymentFormat: paymentFormatDataOnly(pfForCrm),
                    });
                    if (!bankOk) {
                        logger.error('Falló envío de DATOS de pago Yape/Plin por WhatsApp', {
                            userId,
                        });
                    }
                    await sleep(400);
                    const footerText = BANK_TRANSFER_WHATSAPP_FOOTER.trim();
                    const footerOk = await sendFormattedMessage(userId, {
                        type: 'text',
                        text: footerText,
                    });
                    if (!footerOk) {
                        logger.error('Falló envío del FOOTER de pago por WhatsApp', {
                            userId,
                        });
                    }
                } else {
                    // Resto (banca/otros): comportamiento previo (footer pegado a la última parte).
                    for (let i = 0; i < textParts.length; i++) {
                        if (i > 0) {
                            await sleep(400);
                        }
                        const isLast = i === textParts.length - 1;
                        const bodyText = isLast ? textParts[i] + BANK_TRANSFER_WHATSAPP_FOOTER : textParts[i];
                        const pfLinkType = String(pf.data?.linkType || '').toLowerCase();
                        const pfForCrm =
                            isLast && (pfLinkType === 'yape' || pfLinkType === 'plin')
                                ? { ...pf, data: normalizeYapePlinPaymentData({ ...pf.data }) }
                                : pf;
                        const bankOk = await sendFormattedMessage(userId, {
                            type: 'text',
                            text: bodyText,
                            paymentFormat: isLast ? paymentFormatDataOnly(pfForCrm) : undefined,
                        });
                        if (!bankOk) {
                            logger.error(
                                'Falló envío de parte de datos bancarios por WhatsApp',
                                { userId, partIndex: i + 2 }
                            );
                        } else if (isLast) {
                            logger.info('Última parte de transferencia enviada (incl. pie y CRM payment_format)', {
                                userId,
                            });
                        }
                    }
                }
            } else {
                logger.warn('paymentFormat habilitado pero texto bancario vacío', { userId, mode: pf.data?.mode });
            }
        }
    }

    if (content.interactive) {
        // Redeterminar si podemos fusionar la imagen principal ahora que el interactivo pudo haber sido creado por el pago
        const finalCanMergeImage = !!(content.image?.url && !content.interactive.header && channel !== 'whatsapp');
        if (finalCanMergeImage) {
            content.interactive.header = {
                type: 'image',
                image: { link: content.image.url }
            };
            if (!content.interactive.body?.text) {
                const bodyTxt = (content.image.message || content.text || 'Opciones').substring(0, 1024);
                content.interactive.body = { text: bodyTxt };
            }
        }

        const ctaUrl =
            typeof content.interactive?.action?.parameters?.url === 'string'
                ? content.interactive.action.parameters.url.trim()
                : '';
        const isYapePlinUrl = /^(yape|plin):\/\//i.test(ctaUrl);
        const lt = String(content.paymentFormat?.data?.linkType || '').toLowerCase();
        
        /** Solo saltamos si es un CTA URL con link inválido para WhatsApp (y no tiene imagen fusionada) */
        const isBrokenCta = content.interactive?.type === 'cta_url' && !ctaUrl;
        const isInvalidProtocol = content.interactive?.type === 'cta_url' && isYapePlinUrl;
        const skipInteractive = (isBrokenCta || isInvalidProtocol) && !content.interactive.header;

        if (skipInteractive) {
            logger.info('Omitido CTA interactivo por URL inválida o ausente', { userId, isBrokenCta, isInvalidProtocol });
            // Si tenía imagen y decidimos no enviar el interactivo, enviarla por separado
            if (content.image?.url) {
                await sendFormattedMessage(userId, { 
                    type: 'image', 
                    mediaUrl: content.image.url, 
                    text: content.image.message || content.text 
                });
            }
        } else {
            const ok = await sendFormattedMessage(userId, {
                type: isPayment ? 'payment' : 'interactive',
                interactive: content.interactive,
                paymentFormat: isPayment ? pf : undefined,
                text: isPayment ? 'Haz clic para pagar' : undefined,
            });
            
            // Fallback: si el mensaje interactivo falló (ej. URL rechazada por Meta) y tenía imagen, 
            // intentamos mandar al menos la imagen sola para que no se pierda el contenido.
            if (!ok && content.image?.url) {
                logger.warn('Fallo envío interactivo; reintentando solo imagen como fallback', { userId });
                await sendFormattedMessage(userId, { 
                    type: 'image', 
                    mediaUrl: content.image.url, 
                    text: content.image.message || content.text 
                });
            }
            if (!ok) allOk = false;
        }
    }

    if (content.poll?.messengerTemplate) {
        const ok = await sendFormattedMessage(userId, {
            type: 'template',
            text: String(content.poll?.question || 'Opciones'),
            messengerTemplate: content.poll.messengerTemplate.payload || content.poll.messengerTemplate,
        });
        if (!ok) allOk = false;
    }
    return allOk;
}

async function sendFormattedMessage(userId: string, body: any, slotId: string = 'slot-1', companyId?: string): Promise<boolean> {
    /**
     * Importante: solo persistimos en BD después de que Meta devuelve message_id.
     * Si antes se tragaba el error, el CRM podía mostrar datos incoherentes con WhatsApp.
     */
    try {
        const user = await resolveScheduledUser(userId, slotId);
        if (!user) {
            logger.error('Programado: usuario no encontrado (ni por id ni por teléfono)', {
                userId: String(userId).slice(0, 40),
            });
            return false;
        }
        const channel = String(user.channel || 'whatsapp').toLowerCase();
        if (channel === 'messenger') {
            const providerMessageId = await sendMessengerScheduled(user, body, slotId);
            const tpl = body.messengerTemplate;
            const templatePreview =
                body.type === 'template' && tpl ? previewTextFromMessengerTemplate(tpl) : '';
            await MessageModel.create({
                user_id: user.id,
                whatsapp_message_id: providerMessageId,
                sender: 'bot',
                type: body.type === 'template' ? 'template' : (body.type || 'text'),
                text:
                    body.type === 'template' && tpl
                        ? templatePreview || String(body.text || '').trim() || 'Mensaje'
                        : body.text || (body.type === 'image' ? 'Imagen' : ''),
                media_url: body.mediaUrl || null,
                button:
                    body.type === 'template' && tpl && typeof tpl === 'object'
                        ? { type: 'messenger_template', value: JSON.stringify(tpl) }
                        : undefined,
                status: 'sent',
                timestamp: new Date(),
                slot_id: slotId,
                company_id: companyId || user.company_id
            });
            return true;
        }
        if (channel === 'instagram') {
            const providerMessageId = await sendInstagramScheduled(user, body, slotId);
            const tpl = body.messengerTemplate;
            const templatePreview =
                body.type === 'template' && tpl ? previewTextFromMessengerTemplate(tpl) : '';
            await MessageModel.create({
                user_id: user.id,
                whatsapp_message_id: providerMessageId,
                sender: 'bot',
                type: body.type === 'template' ? 'template' : (body.type || 'text'),
                text:
                    body.type === 'template' && tpl
                        ? templatePreview || String(body.text || '').trim() || 'Mensaje'
                        : body.text || (body.type === 'image' ? 'Imagen' : ''),
                media_url: body.mediaUrl || null,
                button:
                    body.type === 'template' && tpl && typeof tpl === 'object'
                        ? { type: 'messenger_template', value: JSON.stringify(tpl) }
                        : undefined,
                status: 'sent',
                timestamp: new Date(),
                slot_id: slotId,
                company_id: companyId || user.company_id
            });
            return true;
        }
        if (channel === 'sms') {
            const to = String(user.phone || '').trim();
            if (!to) throw new Error('Usuario SMS sin número de teléfono');

            let providerMessageId: string;
            if (body.type === 'image' || body.type === 'video' || body.type === 'audio') {
                const rawMedia = String(body.mediaUrl || '').trim();
                const publicUrl = toPublicMediaUrl(rawMedia);
                if (!isLikelyPublicHttpUrl(publicUrl)) {
                    throw new Error('MMS programado: URL de archivo no pública');
                }
                const { sid: tsid } = await twilioService.sendMMS(to, String(body.text || '').trim() || 'Multimedia', publicUrl, companyId || user.company_id, slotId);
                providerMessageId = tsid;
            } else {
                const { sid: tsid } = await twilioService.sendSMS(to, String(body.text || '').trim(), companyId || user.company_id, slotId);
                providerMessageId = tsid;
            }

            await MessageModel.create({
                user_id: user.id,
                whatsapp_message_id: providerMessageId,
                sender: 'bot',
                type: body.type || 'text',
                text: body.text || (body.type === 'image' ? 'Imagen' : ''),
                media_url: body.mediaUrl || null,
                status: 'sent',
                timestamp: new Date(),
                slot_id: slotId,
                company_id: companyId || user.company_id
            });
            return true;
        }

        if (channel === 'telegram') {
            const chatId = String(user.phone || '').trim();
            if (!chatId) throw new Error('Usuario Telegram sin chatId');

            let providerMessageId: string;
            const tpl = body.telegramTemplate;
            let replyMarkup = null;
            if (tpl) {
                if (tpl.kind === 'inline') replyMarkup = { inline_keyboard: tpl.inlineKeyboard };
                else if (tpl.kind === 'keyboard') replyMarkup = { keyboard: tpl.keyboard, resize_keyboard: tpl.resize_keyboard !== false, one_time_keyboard: tpl.one_time_keyboard !== false };
            }

            if (body.type === 'image' || body.type === 'video' || body.type === 'audio' || body.type === 'document') {
                providerMessageId = await sendTelegramMediaMessage({
                    chatId,
                    type: body.type,
                    mediaUrl: body.mediaUrl,
                    caption: body.text,
                    fileName: body.fileName,
                    replyMarkup
                }, slotId, companyId || user.company_id);
            } else {
                providerMessageId = await sendTelegramTextMessage(chatId, body.text || 'Opciones', replyMarkup, slotId, companyId || user.company_id);
            }

            const tgTplForDb = body.telegramTemplate;
            await MessageModel.create({
                user_id: user.id,
                whatsapp_message_id: providerMessageId,
                sender: 'bot',
                type: body.type || 'text',
                text: body.text || (body.type === 'image' ? 'Imagen' : ''),
                media_url: body.mediaUrl || null,
                // Guardar telegramTemplate en button para que el CRM lo muestre correctamente
                button: tgTplForDb && typeof tgTplForDb === 'object'
                    ? { type: 'telegram_template', value: JSON.stringify(tgTplForDb) }
                    : undefined,
                status: 'sent',
                timestamp: new Date(),
                slot_id: slotId,
                company_id: companyId || user.company_id
            });
            return true;
        }

        if (channel !== 'whatsapp') {
            logger.warn('No se envía evento programado: canal no soportado', { userId, channel: user.channel });
            return false;
        }

        const whatsappService = await getWhatsAppService(companyId || user.company_id, slotId);
        let whatsappMessageId: string | undefined;
        if (body.type === 'image' || body.type === 'video' || body.type === 'audio' || body.type === 'document') {
            const mUrl = body.mediaUrl;
            let mediaIdOrUrl: string | undefined;
            const processedId = await processLocalhostMedia(mUrl, body.type, slotId, companyId || user.company_id);
            
            if (processedId) {
                mediaIdOrUrl = processedId;
            } else if (mUrl && (mUrl.startsWith('http') || mUrl.startsWith('https'))) {
                // Es una URL pública, podemos mandarla directo si processLocalhostMedia no la procesó
                mediaIdOrUrl = mUrl;
            }

            if (!mediaIdOrUrl) {
                logger.error('No se pudo obtener media_id ni URL pública para envío programado', {
                    type: body.type,
                    url: mUrl?.substring?.(0, 80),
                });
                if (body.text) {
                    whatsappMessageId = await whatsappService.sendTextMessage(user.phone, body.text);
                    await MessageModel.create({
                        user_id: user.id,
                        whatsapp_message_id: whatsappMessageId,
                        sender: 'bot',
                        type: 'text',
                        text: body.text,
                        status: 'sent',
                        timestamp: new Date(),
                        slot_id: slotId,
                        company_id: companyId || user.company_id
                    });
                    return true;
                }
                return false;
            }
            whatsappMessageId = await whatsappService.sendMediaMessage(user.phone, body.type, mediaIdOrUrl, body.text);
        } else if (body.type === 'interactive' || body.type === 'payment') {
            if (body.interactive?.header?.type === 'image' && body.interactive.header.image?.link) {
                const mediaId = await processLocalhostMedia(body.interactive.header.image.link, 'image', slotId, companyId || user.company_id);
                if (mediaId) body.interactive.header.image = { id: mediaId };
            }
            whatsappMessageId = await whatsappService.sendInteractiveMessage(user.phone, body.interactive);
        } else {
            const txt = typeof body.text === 'string' ? body.text : '';
            if (!txt.trim()) {
                logger.error('Programado: intento de enviar texto vacío', { userId });
                return false;
            }
            whatsappMessageId = await whatsappService.sendTextMessage(user.phone, txt);
        }

        if (!whatsappMessageId) {
            logger.error('Meta no devolvió message_id tras envío programado', { userId, type: body?.type });
            return false;
        }

        await MessageModel.create({
            user_id: user.id,
            whatsapp_message_id: whatsappMessageId,
            sender: 'bot',
            type: body.type,
            text: body.text || body.interactive?.body?.text || (body.type !== 'text' ? 'Multimedia Programada' : ''),
            media_url: body.mediaUrl || null,
            interactive: body.interactive || null,
            payment_format: body.paymentFormat || null,
            status: 'sent',
            timestamp: new Date(),
            slot_id: slotId,
            company_id: companyId || user.company_id
        });
        return true;
    } catch (err: any) {
        const metaDetail = err?.response?.data ?? err?.message;
        logger.error('Error al enviar mensaje programado individual', {
            metaDetail: typeof metaDetail === 'object' ? JSON.stringify(metaDetail) : metaDetail,
            bodyType: body?.type,
            textPreview: String(body?.text || '').slice(0, 160),
        });
        return false;
    }
}
