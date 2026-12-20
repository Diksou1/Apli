
import { Request, Response } from 'express';
import { ScheduledEventModel } from '../models/ScheduledEvent.js';
import { logger } from '../utils/logger.js';


// Cache para /scheduled-events — evita queries constantes en el polling
const scheduledCache = new Map<string, { data: any; expiresAt: number }>();
const CACHE_TTL = 60000; // 60 segundos

export const getScheduledEvents = async (req: Request, res: Response) => {
  try {
    const now = Date.now();
    const cacheKey = 'global'; // Podría ser por company/slot si se implementa multi-tenant completo aquí
    const cached = scheduledCache.get(cacheKey);
    
    if (cached && cached.expiresAt > now) {
      res.set('X-Cache', 'HIT');
      return void res.json(cached.data);
    }

    const events = await ScheduledEventModel.findAll();
    const formatted = events.map(e => ({
      id: e.id,
      userId: e.user_id,
      status: e.status,
      schedule: typeof e.schedule === 'string' ? JSON.parse(e.schedule) : e.schedule,
      content: typeof e.content === 'string' ? JSON.parse(e.content) : e.content,
      createdAt: e.created_at
    }));

    const responseData = { events: formatted };
    scheduledCache.set(cacheKey, { data: responseData, expiresAt: now + CACHE_TTL });
    res.set('X-Cache', 'MISS');
    res.json(responseData);
  } catch (error) {
    logger.error('Error al obtener eventos programados', error);
    res.status(500).json({ error: 'Error al obtener eventos' });
  }
};

export const createScheduledEvent = async (req: Request, res: Response) => {
  try {
    const event = req.body;
    await ScheduledEventModel.create({
      id: event.id,
      user_id: event.userId,
      status: event.status || 'pending',
      schedule: event.schedule,
      content: event.content
    });
    scheduledCache.clear(); // Invalida caché global
    res.status(201).json({ success: true });
  } catch (error) {
    logger.error('Error al crear evento programado', error);
    res.status(500).json({ error: 'Error al crear evento' });
  }
};

export const updateScheduledEvent = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const b = req.body as {
      status?: string;
      schedule?: unknown;
      content?: unknown;
    };
    await ScheduledEventModel.update(id, {
      ...(b.status !== undefined ? { status: b.status } : {}),
      ...(b.schedule !== undefined ? { schedule: b.schedule } : {}),
      ...(b.content !== undefined ? { content: b.content } : {}),
    });
    scheduledCache.clear(); // Invalida caché global
    res.json({ success: true });
  } catch (error) {
    logger.error('Error al actualizar evento programado', error);
    res.status(500).json({ error: 'Error al actualizar evento' });
  }
};

export const deleteScheduledEvent = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    await ScheduledEventModel.deleteById(id);
    scheduledCache.clear(); // Invalida caché global
    res.json({ success: true });
  } catch (error) {
    logger.error('Error al eliminar evento programado', error);
    res.status(500).json({ error: 'Error al eliminar evento' });
  }
};

export const deleteAllScheduledEvents = async (req: Request, res: Response) => {
  try {
    const userId = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
    const channel = typeof req.query.channel === 'string' ? req.query.channel.trim().toLowerCase() : '';
    const fallback =
      typeof req.query.fallback === 'string' && req.query.fallback.trim()
        ? req.query.fallback.trim().toLowerCase()
        : channel || 'whatsapp';

    if (userId && channel) {
      await ScheduledEventModel.deleteByUserAndChannel(userId, channel, fallback);
    } else {
      await ScheduledEventModel.deleteAll();
    }
    scheduledCache.clear(); // Invalida caché global
    res.json({ success: true });
  } catch (error) {
    logger.error('Error al eliminar todos los eventos programados', error);
    res.status(500).json({ error: 'Error al eliminar eventos' });
  }
};
