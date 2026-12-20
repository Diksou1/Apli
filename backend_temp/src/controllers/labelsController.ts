/**
 * Controlador de Etiquetas (Labels)
 */
import { Request, Response } from 'express';
import { AuthRequest } from '../middleware/auth.js';
import { LabelModel } from '../models/Label.js';
import { logger } from '../utils/logger.js';
import { ensureAllKanbanLabelsExist } from '../services/kanbanLabelService.js';

/**
 * Obtiene todas las etiquetas
 */
export async function getLabels(req: Request, res: Response) {
  try {
    // Asegurar que las etiquetas de Kanban existen para que aparezcan en el selector
    await ensureAllKanbanLabelsExist();
    
    const labels = await LabelModel.findAll();
    res.json(labels);
  } catch (error) {
    logger.error('Error en getLabels', error);
    res.status(500).json({ error: 'Error al obtener etiquetas' });
  }
}

/**
 * Crea una etiqueta
 */
export async function createLabel(req: Request, res: Response) {
  const { name, color } = req.body;
  
  if (!name) {
    return res.status(400).json({ error: 'El nombre es obligatorio' });
  }

  try {
    const existing = await LabelModel.findByName(name);
    if (existing) {
      return res.status(400).json({ error: 'Ya existe una etiqueta con ese nombre' });
    }

    const label = await LabelModel.create({ name, color });
    res.status(201).json(label);
  } catch (error) {
    logger.error('Error en createLabel', error);
    res.status(500).json({ error: 'Error al crear la etiqueta' });
  }
}

/**
 * Actualiza una etiqueta
 */
export async function updateLabel(req: Request, res: Response) {
  const { id } = req.params;
  const { name, color } = req.body;

  try {
    const label = await LabelModel.update(id, { name, color });
    res.json(label);
  } catch (error) {
    logger.error('Error en updateLabel', error);
    res.status(500).json({ error: 'Error al actualizar la etiqueta' });
  }
}

/**
 * Elimina una etiqueta
 */
export async function deleteLabel(req: Request, res: Response) {
  const { id } = req.params;

  try {
    await LabelModel.delete(id);
    res.json({ success: true });
  } catch (error) {
    logger.error('Error en deleteLabel', error);
    res.status(500).json({ error: 'Error al eliminar la etiqueta' });
  }
}

/**
 * Sincroniza etiquetas de un usuario
 */
export async function syncUserLabels(req: Request, res: Response) {
  const { userId } = req.params;
  const { labelIds } = req.body;

  if (!Array.isArray(labelIds)) {
    return res.status(400).json({ error: 'labelIds debe ser un array' });
  }

  try {
    await LabelModel.syncUserLabels(userId, labelIds);
    const updatedLabels = await LabelModel.findByUserId(userId);
    res.json(updatedLabels);
  } catch (error) {
    logger.error('Error en syncUserLabels', error);
    res.status(500).json({ error: 'Error al sincronizar etiquetas de usuario' });
  }
}

/**
 * Obtiene etiquetas de un usuario
 */
export async function getUserLabels(req: Request, res: Response) {
  const { userId } = req.params;

  try {
    const labels = await LabelModel.findByUserId(userId);
    res.json(labels);
  } catch (error) {
    logger.error('Error en getUserLabels', error);
    res.status(500).json({ error: 'Error al obtener etiquetas del usuario' });
  }
}
