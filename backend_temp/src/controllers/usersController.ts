/**
 * Controlador para usuarios
 */
import { Request, Response } from 'express';
import { UserModel } from '../models/User.js';
import { logger } from '../utils/logger.js';
import { parseSupportedChannel } from '../utils/channels.js';
import { LabelModel } from '../models/Label.js';
import { triggerConversationEndEvents } from '../services/schedulerService.js';
import { syncKanbanLabel } from '../services/kanbanLabelService.js';

const isUUID = (str: string) => {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(str);
};

/**
 * Actualiza un usuario
 */
export const updateUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;
    const slotId = (req as any).slotId || 'slot-1';
    const { name, phone, status, kanbanStatus, tags, isBotEnabled, avatar, avatar_url, channel } = req.body;
    const resolvedChannel = parseSupportedChannel(channel);

    let user = isUUID(userId) ? await UserModel.findById(userId) : await UserModel.findByPhone(userId, resolvedChannel || 'whatsapp', slotId);

    const updateData: any = {};
    if (name !== undefined) updateData.name = name;
    if (status !== undefined) updateData.status = status;
    if (kanbanStatus !== undefined) updateData.kanban_status = kanbanStatus;
    if (tags !== undefined) updateData.tags = tags;
    if (resolvedChannel) updateData.channel = resolvedChannel;
    if (isBotEnabled !== undefined) updateData.is_bot_enabled = isBotEnabled;
    if (avatar !== undefined || avatar_url !== undefined) updateData.avatar_url = avatar || avatar_url;

    if (user) {
      user = await UserModel.update(user.id, updateData);
      if (kanbanStatus !== undefined) await syncKanbanLabel(user.id, kanbanStatus);
      if (kanbanStatus === 'closed' || updateData.kanban_status === 'closed') triggerConversationEndEvents(user);
    } else {
      const phoneToUse = phone || userId;
      user = await UserModel.create({
        phone: phoneToUse,
        channel: resolvedChannel || 'whatsapp',
        name: name || phoneToUse,
        status: status || 'Lead',
        kanban_status: kanbanStatus || 'new',
        tags: tags || [],
        avatar_url: avatar || avatar_url || null,
        is_bot_enabled: isBotEnabled !== undefined ? isBotEnabled : true,
        slot_id: slotId
      });
    }

    if (!user) {
      res.status(500).json({ error: 'No se pudo crear o actualizar el usuario' });
      return;
    }

    const labels = await LabelModel.findByUserId(user.id);

    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        channel: user.channel,
        status: user.status,
        kanbanStatus: user.kanban_status,
        tags: user.tags,
        labels: labels,
        isBotEnabled: user.is_bot_enabled,
        lastSeen: user.last_seen,
        avatar: user.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name || user.phone)}&background=00a884&color=fff`,
      },
    });
  } catch (error) {
    logger.error('Error al actualizar usuario', error);
    res.status(500).json({ error: 'Error al actualizar usuario' });
  }
};

/**
 * Obtiene un usuario por ID o Teléfono
 */
export const getUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;
    const resolvedChannel = parseSupportedChannel(req.query.channel);
    let user = isUUID(userId) ? await UserModel.findById(userId) : await UserModel.findByPhone(userId, resolvedChannel || 'whatsapp', (req as any).slotId || 'slot-1');

    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado' });
      return;
    }

    const labels = await LabelModel.findByUserId(user.id);

    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        channel: user.channel,
        status: user.status,
        kanbanStatus: user.kanban_status,
        tags: user.tags,
        labels: labels,
        isBotEnabled: user.is_bot_enabled,
        lastSeen: user.last_seen,
        avatar: user.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name || user.phone)}&background=00a884&color=fff`,
      },
    });
  } catch (error) {
    logger.error('Error al obtener usuario', error);
    res.status(500).json({ error: 'Error al obtener usuario' });
  }
};

/**
 * Elimina un usuario por ID o Teléfono
 */
export const deleteUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;
    const resolvedChannel = parseSupportedChannel(req.query.channel);
    let user = isUUID(userId) ? await UserModel.findById(userId) : await UserModel.findByPhone(userId, resolvedChannel || 'whatsapp');

    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado' });
      return;
    }

    await UserModel.delete(user.id);
    res.json({ success: true, message: 'Usuario eliminado con éxito' });
  } catch (error) {
    logger.error('Error al eliminar usuario', error);
    res.status(500).json({ error: 'Error al eliminar usuario' });
  }
};
