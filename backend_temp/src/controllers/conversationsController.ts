import { Request, Response } from 'express';
import { UserModel } from '../models/User.js';
import { MessageModel } from '../models/Message.js';
import { getSignedUrl } from '../services/storageService.js';
import { logger } from '../utils/logger.js';
import { getGmailMessageMetadata } from '../services/gmailService.js';
import { query } from '../config/database.js';
import { parseSupportedChannel } from '../utils/channels.js';
import { LabelModel } from '../models/Label.js';

// Cache para /conversations — evita N+1 queries por usuario en cada tick de polling
const convsCache = new Map<string, { data: any; expiresAt: number }>();
const CONVS_CACHE_TTL_MS = 5000; // 5s — alineado con el polling rápido del frontend

/** Invalida el caché de conversaciones para un tenant/slot/canal (llamar al recibir webhook). */
export function invalidateConversationsCache(companyId: string, slotId: string, channel?: string): void {
  if (channel) {
    convsCache.delete(`${companyId}:${slotId}:${channel}`);
  } else {
    for (const k of convsCache.keys()) {
      if (k.startsWith(`${companyId}:${slotId}:`)) convsCache.delete(k);
    }
  }
}

/** Invalida el caché de mensajes para un usuario específico. */
export function invalidateMessagesCache(userId: string, slotId: string, channel: string): void {
  messagesCache.delete(`${userId}:${slotId}:${channel}`);
}

// Cache para /messages — corta duración (5s) para evitar ráfagas de CPU
const messagesCache = new Map<string, { data: any; expiresAt: number; lastAt: string }>();
const MESSAGES_CACHE_TTL_MS = 5000;

function looksLikeMissingEmailSubject(s: unknown): boolean {
  const t = String(s || '').trim();
  if (!t) return true;
  return /^(re:\s*)*\(sin asunto\)$/i.test(t);
}

async function enrichEmailMetadataIfNeeded(messages: any[]): Promise<any[]> {
  if (!Array.isArray(messages) || messages.length === 0) return messages;

  const out = [...messages];
  for (let i = 0; i < out.length; i++) {
    const msg = out[i];
    const btn = (msg.button || {}) as Record<string, any>;
    const currentSubject = String(btn.emailSubject || '').trim();
    const currentThreadId = String(btn.emailThreadId || btn.threadId || '').trim();
    const gmailId = String(msg.whatsapp_message_id || btn.value || '').trim();

    if (!gmailId || gmailId.length < 8) continue;
    if (!looksLikeMissingEmailSubject(currentSubject) && currentThreadId) continue;

    try {
      const meta = await getGmailMessageMetadata(gmailId);
      const subj = String(meta.subject || '').trim();
      const tid = String(meta.threadId || '').trim();
      if (!subj && !tid) continue;

      const nextButton = {
        ...btn,
        ...(subj && looksLikeMissingEmailSubject(currentSubject) ? { emailSubject: subj } : {}),
        ...(tid && !currentThreadId ? { emailThreadId: tid, threadId: tid } : {}),
      };

      out[i] = { ...msg, button: nextButton };
      await query(`UPDATE messages SET button = $1 WHERE id = $2`, [nextButton, msg.id]);
    } catch (error) {
      logger.warn('No se pudo enriquecer metadata Gmail para mensaje', {
        messageId: msg.id,
        gmailId,
        err: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return out;
}

/**
 * Obtiene todas las conversaciones (usuarios con resumen)
 */
export const getConversations = async (req: Request, res: Response): Promise<void> => {
  try {
    const { status, kanban_status, search, channel, limit = '100', offset = '0' } = req.query;
    const slotId = (req as any).slotId || 'slot-1';
    const companyId = (req as any).user?.company_id || 'default';

    const resolvedChannel = parseSupportedChannel(channel);
    if (!resolvedChannel) {
      res.status(400).json({ error: 'Canal inválido o faltante en conversations' });
      return;
    }

    // Omitir caché si hay filtros de búsqueda (resultados dinámicos)
    const hasFilter = Boolean(status || kanban_status || search);
    const cacheKey = `${companyId}:${slotId}:${resolvedChannel}`;
    const now = Date.now();
    if (!hasFilter) {
      const cached = convsCache.get(cacheKey);
      if (cached && cached.expiresAt > now) {
        res.set('X-Cache', 'HIT');
        res.json(cached.data);
        return;
      }
    }

    const filters: any = {
      limit: parseInt(limit as string, 10),
      offset: parseInt(offset as string, 10),
    };

    if (status) filters.status = status as string;
    if (kanban_status) filters.kanban_status = kanban_status as string;
    if (search) filters.search = search as string;
    filters.channel = resolvedChannel;
    filters.slotId = slotId;

    const users = await UserModel.findWithFilters(filters);

    const userIds = users.map(u => u.id);
    const labelsByUser = await LabelModel.findLabelsForUsers(userIds);

    const conversations = await Promise.all(
      users.map(async (user) => {
        const lastMessage = await MessageModel.getLastMessage(user.id, slotId);
        const messageCount = await MessageModel.countByUserId(user.id, slotId);

        return {
          id: user.id,
          name: user.name || user.phone,
          email: user.email,
          phone: user.phone,
          channel: user.channel,
          status: user.status,
          kanbanStatus: user.kanban_status,
          tags: user.tags || [],
          labels: labelsByUser[user.id] || [],
          lastSeen: user.last_seen,
          isBotEnabled: user.is_bot_enabled,
          avatar: user.avatar_url || (user.channel === 'telegram'
            ? `/api/telegram/user/avatar/${user.phone}`
            : `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name || user.phone)}&background=00a884&color=fff`),
          messages: lastMessage ? [
            {
              id: lastMessage.id,
              sender: lastMessage.sender,
              type: lastMessage.type,
              text: lastMessage.text,
              hasMedia: !!lastMessage.media_url,
              mimeType: lastMessage.mime_type,
              fileName: lastMessage.file_name,
              timestamp: lastMessage.timestamp,
              whatsappMessageId: lastMessage.whatsapp_message_id,
              interactive: lastMessage.interactive,
              button: lastMessage.button,
              paymentFormat: lastMessage.payment_format,
              mediaUrl: lastMessage.media_url ? await getSignedUrl(lastMessage.media_url) : undefined,
              status: lastMessage.status,
              isDeleted: lastMessage.is_deleted,
            },
          ] : [],
          messageCount,
        };
      })
    );

    const responseData = { conversations };

    // Guardar en caché solo si no hay filtros de búsqueda
    if (!hasFilter) {
      convsCache.set(cacheKey, { data: responseData, expiresAt: now + CONVS_CACHE_TTL_MS });
      res.set('X-Cache', 'MISS');
    }
    res.json(responseData);
  } catch (error) {
    logger.error('Error al obtener conversaciones', error);
    res.status(500).json({ error: 'Error al obtener conversaciones' });
  }
};

/**
 * Obtiene los mensajes de una conversación específica
 */
export const getConversationMessages = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;
    const slotId = (req as any).slotId || 'slot-1';
    const limit = parseInt(String(req.query.limit || '100'), 10);
    const offset = parseInt(String(req.query.offset || '0'), 10);
    const channel = parseSupportedChannel(req.query.channel);
    if (!channel) {
      res.status(400).json({ error: 'Canal inválido o faltante en messages' });
      return;
    }

    const isUUID = (str: string) => {
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      return uuidRegex.test(str);
    };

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

    const cacheKey = `${user.id}:${slotId}:${channel}`;
    const now = Date.now();
    const cached = messagesCache.get(cacheKey);

    // Servir desde caché si no ha expirado
    if (cached && cached.expiresAt > now) {
      res.set('X-Cache', 'HIT');
      res.set('X-Last-Message-At', cached.lastAt);
      res.json(cached.data);
      return;
    }

    let messages = await MessageModel.findByUserId(user.id, slotId, limit, offset);
    if (channel === 'email') {
      messages = await enrichEmailMetadataIfNeeded(messages);
    }

    const formattedMessages = await Promise.all(messages.map(async (msg) => ({
      id: msg.id,
      sender: msg.sender,
      type: msg.type,
      text: msg.text,
      hasMedia: !!msg.media_url,
      mimeType: msg.mime_type,
      fileName: msg.file_name,
      timestamp: msg.timestamp,
      whatsappMessageId: msg.whatsapp_message_id,
      interactive: msg.interactive,
      button: msg.button,
      paymentFormat: msg.payment_format,
      mediaUrl: msg.media_url ? await getSignedUrl(msg.media_url) : undefined,
      status: msg.status,
      isDeleted: msg.is_deleted,
    })));

    const responseData = { messages: formattedMessages };
    const lastAt = messages.length > 0 ? String(messages[0].timestamp) : 'none';

    messagesCache.set(cacheKey, { 
      data: responseData, 
      expiresAt: now + MESSAGES_CACHE_TTL_MS,
      lastAt
    });

    res.set('X-Cache', 'MISS');
    res.set('X-Last-Message-At', lastAt);
    res.json(responseData);
  } catch (error) {
    logger.error('Error al obtener mensajes de conversación', error);
    res.status(500).json({ error: 'Error al obtener mensajes' });
  }
};

/**
 * Elimina todos los mensajes de una conversación
 */
export const clearConversationMessages = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;
    const slotId = (req as any).slotId || 'slot-1';
    const channel = parseSupportedChannel(req.query.channel);
    if (!channel) {
      res.status(400).json({ error: 'Canal inválido o faltante para vaciar chat' });
      return;
    }

    const isUUID = (str: string) => {
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      return uuidRegex.test(str);
    };

    let user = isUUID(userId) ? await UserModel.findById(userId) : await UserModel.findByPhone(userId, channel);
    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado' });
      return;
    }

    await MessageModel.deleteByUserId(user.id, slotId);
    res.json({ success: true, message: 'Chat vaciado con éxito' });
  } catch (error) {
    logger.error('Error al vaciar chat', error);
    res.status(500).json({ error: 'Error al vaciar chat' });
  }
};
