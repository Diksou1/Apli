/**
 * Controlador para estadísticas
 */
import { Request, Response } from 'express';
import { query } from '../config/database.js';
import { logger } from '../utils/logger.js';
import { parseSupportedChannel } from '../utils/channels.js';

// Cache en memoria para stats — evita 7 queries a Neon por cada tick de polling
const statsCache = new Map<string, { data: any; expiresAt: number }>();
const STATS_CACHE_TTL_MS = 60_000; // 1 minuto del CRM

/**
 * Obtiene estadísticas del CRM
 */
export const getStats = async (req: Request, res: Response): Promise<void> => {
  try {
    const channel = parseSupportedChannel(req.query.channel);
    if (!channel) {
      res.status(400).json({ error: 'Canal inválido o faltante en stats' });
      return;
    }

    const slotId = (req as any).slotId || 'slot-1';
    const companyId = (req as any).user?.company_id || 'default';
    const cacheKey = `${companyId}:${slotId}:${channel}`;
    const now = Date.now();
    const cached = statsCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      res.set('X-Cache', 'HIT');
      res.json(cached.data);
      return;
    }

    // Parallelize queries
    const [totalUsersResult, activeChatsResult, botMessagesResult, totalMessagesResult, newLeadsResult] = await Promise.all([
      query('SELECT COUNT(*) as count FROM users'),
      query(`SELECT COUNT(DISTINCT user_id) as count FROM messages WHERE timestamp > NOW() - INTERVAL '24 hours'`),
      query(`SELECT COUNT(*) as count FROM messages WHERE sender = 'bot'`),
      query('SELECT COUNT(*) as count FROM messages'),
      query(`SELECT COUNT(*) as count FROM users WHERE status = 'Lead' AND created_at::date = CURRENT_DATE`)
    ]);

    const totalUsers = parseInt(totalUsersResult.rows[0].count, 10);
    const activeChats = parseInt(activeChatsResult.rows[0].count, 10);
    const botMessages = parseInt(botMessagesResult.rows[0].count, 10);
    const totalMessages = parseInt(totalMessagesResult.rows[0].count, 10);
    const botResolutionRate = totalMessages > 0 
      ? Math.round((botMessages / totalMessages) * 100) 
      : 0;
    const newLeadsToday = parseInt(newLeadsResult.rows[0].count, 10);

    const responseData = {
      totalUsers,
      activeChats,
      botResolutionRate,
      newLeadsToday,
    };

    // Guardar en cache por 60s
    statsCache.set(cacheKey, { data: responseData, expiresAt: now + STATS_CACHE_TTL_MS });
    res.set('X-Cache', 'MISS');
    res.json(responseData);
  } catch (error) {
    logger.error('Error al obtener estadísticas', error);
    res.status(500).json({ error: 'Error al obtener estadísticas' });
  }
};
