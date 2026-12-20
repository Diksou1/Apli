import type { Request, Response } from 'express';
import { SettingsModel } from '../models/Settings.js';
import { UserModel } from '../models/User.js';
import { MessageModel } from '../models/Message.js';
import { logger } from '../utils/logger.js';

type TgGetMe = { ok: boolean; result?: { id: number; is_bot: boolean; first_name?: string; username?: string }; description?: string };
type TgSetWebhook = { ok: boolean; description?: string; result?: boolean };
type TgUserProfilePhotos = { ok: boolean; result?: { total_count: number; photos: Array<Array<{ file_id: string; file_unique_id: string; file_size?: number; width: number; height: number }>> }; description?: string };
type TgGetFile = { ok: boolean; result?: { file_path?: string; file_id: string }; description?: string };

function tgApiBase(botToken: string): string { return `https://api.telegram.org/bot${botToken}`; }
function tgFileBase(botToken: string): string { return `https://api.telegram.org/file/bot${botToken}`; }
async function tgGetMe(botToken: string): Promise<TgGetMe> { const r = await fetch(`${tgApiBase(botToken)}/getMe`); return (await r.json()) as TgGetMe; }
async function tgSetWebhook(botToken: string, webhookUrl: string): Promise<TgSetWebhook> { const url = new URL(`${tgApiBase(botToken)}/setWebhook`); url.searchParams.set('url', webhookUrl); const r = await fetch(url.toString(), { method: 'POST' }); return (await r.json()) as TgSetWebhook; }
async function tgGetUserProfilePhotos(botToken: string, userId: string): Promise<TgUserProfilePhotos> { const url = new URL(`${tgApiBase(botToken)}/getUserProfilePhotos`); url.searchParams.set('user_id', userId); url.searchParams.set('limit', '1'); const r = await fetch(url.toString()); return (await r.json()) as TgUserProfilePhotos; }
async function tgGetFile(botToken: string, fileId: string): Promise<TgGetFile> { const url = new URL(`${tgApiBase(botToken)}/getFile`); url.searchParams.set('file_id', fileId); const r = await fetch(url.toString()); return (await r.json()) as TgGetFile; }

let cachedBotAvatar: { filePath: string; at: number } | null = null;
const BOT_AVATAR_TTL_MS = 10 * 60_000;

export const getTelegramStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const companyId = (req as any).user?.company_id;
    const slotId = (req as any).slotId || 'slot-1';

    const [botToken, botUsername, botName, webhookUrl] = await Promise.all([
      SettingsModel.get('telegram_bot_token', companyId, slotId),
      SettingsModel.get('telegram_bot_username', companyId, slotId),
      SettingsModel.get('telegram_bot_name', companyId, slotId),
      SettingsModel.get('telegram_webhook_url', companyId, slotId),
    ]);
    res.json({ connected: Boolean(botToken?.trim() && webhookUrl?.trim()), botUsername: botUsername?.trim() || null, webhookUrl: webhookUrl?.trim() || null });
  } catch (e: any) {
    logger.error('Error Telegram status', e.message);
    res.status(500).json({ error: 'Error al obtener estado' });
  }
};

export const connectTelegram = async (req: Request, res: Response): Promise<void> => {
  try {
    const { botToken, webhookUrl } = req.body;
    if (!botToken || !webhookUrl) return void res.status(400).json({ error: 'Faltan campos' });
    const me = await tgGetMe(botToken);
    if (!me.ok || !me.result?.is_bot) return void res.status(400).json({ error: me.description || 'Token inválido' });
    const hook = await tgSetWebhook(botToken, webhookUrl);
    if (!hook.ok) return void res.status(400).json({ error: hook.description || 'Fallo webhook' });

    const companyId = (req as any).user?.company_id;
    const slotId = (req as any).slotId || 'slot-1';

    await Promise.all([
      SettingsModel.set('telegram_bot_token', botToken, undefined, companyId, slotId),
      SettingsModel.set('telegram_webhook_url', webhookUrl, undefined, companyId, slotId),
      SettingsModel.set('telegram_bot_username', me.result.username || '', undefined, companyId, slotId),
      SettingsModel.set('telegram_bot_name', me.result.first_name || '', undefined, companyId, slotId),
      SettingsModel.set('telegram_bot_id', String(me.result.id), undefined, companyId, slotId),
    ]);
    invalidateBotProfileCache('telegram', slotId, companyId);
    res.json({ ok: true, data: { connected: true, botUsername: me.result.username || null, webhookUrl } });
  } catch (e: any) {
    logger.error('Error connect Telegram', e.message);
    res.status(500).json({ error: e.message });
  }
};

export const disconnectTelegram = async (req: Request, res: Response): Promise<void> => {
  try {
    const companyId = (req as any).user?.company_id;
    const slotId = (req as any).slotId || 'slot-1';

    const botToken = await SettingsModel.get('telegram_bot_token', companyId, slotId);
    if (botToken) await fetch(`https://api.telegram.org/bot${botToken}/deleteWebhook`).catch(() => {});
    await Promise.all([
      SettingsModel.set('telegram_bot_token', '', undefined, companyId, slotId),
      SettingsModel.set('telegram_webhook_url', '', undefined, companyId, slotId),
      SettingsModel.set('telegram_bot_username', '', undefined, companyId, slotId),
      SettingsModel.set('telegram_bot_name', '', undefined, companyId, slotId),
      SettingsModel.set('telegram_bot_id', '', undefined, companyId, slotId),
    ]);
    invalidateBotProfileCache('telegram', slotId, companyId);
    res.json({ ok: true });
  } catch (e: any) {
    logger.error('Error disconnect Telegram', e.message);
    res.status(500).json({ error: 'Error al desconectar' });
  }
};

import { invalidateBotProfileCache } from './botController.js';
 
export const telegramBotAvatar = async (req: Request, res: Response): Promise<void> => {
  try {
    const slotId = (req as any).slotId || 'slot-1';
    const companyId = (req as any).user?.company_id;
    const [botToken, botId, botUsername, botName] = await Promise.all([
      SettingsModel.get('telegram_bot_token', companyId, slotId),
      SettingsModel.get('telegram_bot_id', companyId, slotId),
      SettingsModel.get('telegram_bot_username', companyId, slotId),
      SettingsModel.get('telegram_bot_name', companyId, slotId),
    ]);
    const token = String(botToken || '').trim();
    let uid = String(botId || '').trim();
    const fallbackAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(botUsername || botName || 'TG')}&background=26A5E4&color=fff&size=256`;
    if (!token) return void res.redirect(302, fallbackAvatar);

    if (req.query.refresh === 'true') cachedBotAvatar = null;
    if (!uid) {
      const me = await tgGetMe(token);
      if (me.ok && me.result?.id) {
        uid = String(me.result.id);
        await Promise.all([
          SettingsModel.set('telegram_bot_id', uid, undefined, companyId, slotId),
          SettingsModel.set('telegram_bot_username', me.result.username || '', undefined, companyId, slotId),
          SettingsModel.set('telegram_bot_name', me.result.first_name || '', undefined, companyId, slotId),
        ]);
      } else return void res.redirect(302, fallbackAvatar);
    }

    if (cachedBotAvatar && Date.now() - cachedBotAvatar.at < BOT_AVATAR_TTL_MS) {
      const r = await fetch(`${tgFileBase(token)}/${cachedBotAvatar.filePath}`);
      if (r.ok) {
        res.setHeader('Content-Type', r.headers.get('content-type') || 'image/jpeg');
        res.status(200).send(Buffer.from(await r.arrayBuffer()));
        return;
      }
      cachedBotAvatar = null;
    }

    let fileId: string | undefined;
    const chatInfo: any = await fetch(`${tgApiBase(token)}/getChat?chat_id=${uid}`).then(r => r.json());
    if (chatInfo.ok && chatInfo.result?.photo) fileId = chatInfo.result.photo.big_file_id || chatInfo.result.photo.small_file_id;
    if (!fileId) {
      const photos = await tgGetUserProfilePhotos(token, uid);
      fileId = photos.ok ? photos.result?.photos?.[0]?.slice(-1)?.[0]?.file_id : undefined;
    }
    if (!fileId) return void res.redirect(302, fallbackAvatar);

    const file = await tgGetFile(token, fileId);
    const filePath = file.ok ? String(file.result?.file_path || '').trim() : '';
    if (!filePath) return void res.redirect(302, fallbackAvatar);

    cachedBotAvatar = { filePath, at: Date.now() };
    const r = await fetch(`${tgFileBase(token)}/${filePath}`);
    if (!r.ok) return void res.redirect(302, fallbackAvatar);
    res.setHeader('Content-Type', r.headers.get('content-type') || 'image/jpeg');
    res.status(200).send(Buffer.from(await r.arrayBuffer()));
  } catch (e: any) { res.status(404).end(); }
};

export const telegramWebhook = async (req: Request, res: Response): Promise<void> => {
  try {
    const slotId = (req as any).slotId || 'slot-1';
    const update = (req.body || {}) as any;
    if (update.callback_query) {
      const cq = update.callback_query;
      const chatId = String(cq.message?.chat?.id || cq.from?.id || '').trim();
      const from = cq.from || {};
      const display = [from.first_name, from.last_name].filter(Boolean).join(' ') || from.username || `User ${chatId}`;
      const user = await UserModel.findOrCreate({ phone: chatId, name: display, channel: 'telegram', slot_id: slotId });
      await MessageModel.create({ user_id: user.id, whatsapp_message_id: `tg-cb-${cq.id}`, sender: 'user', type: 'text', text: String(cq.data || '').trim(), status: 'delivered', timestamp: new Date(), slot_id: slotId });
      const botToken = await SettingsModel.get('telegram_bot_token', undefined, slotId);
      if (botToken) fetch(`https://api.telegram.org/bot${botToken}/answerCallbackQuery`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ callback_query_id: cq.id }) }).catch(() => {});
      await UserModel.updateLastSeen(user.id);
      return void res.json({ ok: true });
    }

    const msg = update.message || update.edited_message || null;
    if (!msg || !msg.chat) return void res.json({ ok: true });
    const chatId = String(msg.chat.id ?? '').trim();
    const chat = msg.chat;
    const display = [chat.title, chat.first_name, chat.last_name].filter(Boolean).join(' ') || (chat.username ? `@${chat.username}` : `TG ${chatId}`);
    const user = await UserModel.findOrCreate({ phone: chatId, name: display, channel: 'telegram', slot_id: slotId });
    if (!user.avatar_url || user.avatar_url.includes('ui-avatars.com')) await UserModel.update(user.id, { avatar_url: `/api/telegram/user/avatar/${chatId}` });

    let text = String(msg.text || msg.caption || '').trim() || '(archivo)';
    let msgType = 'text', interactiveData = null;
    if (msg.location) {
      msgType = 'location'; interactiveData = { latitude: msg.location.latitude, longitude: msg.location.longitude };
      text = `📍 Ubicación: https://www.google.com/maps?q=${msg.location.latitude},${msg.location.longitude}`;
    }

    await MessageModel.create({ user_id: user.id, whatsapp_message_id: String(msg.message_id || update.update_id), sender: 'user', type: msgType, text, status: 'delivered', timestamp: msg.date ? new Date(Number(msg.date) * 1000) : new Date(), interactive: interactiveData, slot_id: slotId });
    await UserModel.updateLastSeen(user.id);
    res.json({ ok: true });
  } catch (e: any) { logger.error('telegramWebhook error', e.message); res.json({ ok: true }); }
};

export const telegramUserAvatar = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.params.userId;
    const botToken = await SettingsModel.get('telegram_bot_token', undefined, (req as any).slotId || 'slot-1');
    if (!botToken || !userId) return void res.status(404).end();
    const photos = await tgGetUserProfilePhotos(botToken, userId);
    const fileId = photos.ok ? photos.result?.photos?.[0]?.slice(-1)?.[0]?.file_id : undefined;
    if (!fileId) {
      const user = await UserModel.findByPhone(userId, 'telegram', (req as any).slotId || 'slot-1');
      return void res.redirect(302, `https://ui-avatars.com/api/?name=${encodeURIComponent(user?.name || userId)}&background=26A5E4&color=fff&size=256`);
    }
    const file = await tgGetFile(botToken, fileId);
    if (!file.ok || !file.result?.file_path) return void res.status(404).end();
    const r = await fetch(`${tgFileBase(botToken)}/${file.result.file_path}`);
    if (!r.ok) return void res.status(404).end();
    res.setHeader('Content-Type', r.headers.get('content-type') || 'image/jpeg');
    res.status(200).send(Buffer.from(await r.arrayBuffer()));
  } catch (e: any) { res.status(404).end(); }
};
