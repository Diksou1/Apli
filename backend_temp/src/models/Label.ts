/**
 * Modelo de Etiquetas (Labels)
 */
import { query } from '../config/database.js';
import { logger } from '../utils/logger.js';

export interface Label {
  id: string;
  name: string;
  color: string;
  created_at: Date;
  updated_at: Date;
}

export interface CreateLabelData {
  name: string;
  color?: string;
}

export interface UpdateLabelData {
  name?: string;
  color?: string;
}

export class LabelModel {
  /**
   * Obtiene todas las etiquetas
   */
  static async findAll(): Promise<Label[]> {
    try {
      const result = await query('SELECT * FROM labels ORDER BY name ASC');
      return result.rows;
    } catch (error) {
      logger.error('Error al obtener etiquetas', { error });
      throw error;
    }
  }

  /**
   * Busca etiqueta por ID
   */
  static async findById(id: string): Promise<Label | null> {
    try {
      const result = await query('SELECT * FROM labels WHERE id = $1', [id]);
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Error al buscar etiqueta por ID', error);
      throw error;
    }
  }

  /**
   * Busca etiqueta por Nombre
   */
  static async findByName(name: string): Promise<Label | null> {
    try {
      const result = await query('SELECT * FROM labels WHERE name = $1', [name]);
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Error al buscar etiqueta por Nombre', { name, error });
      throw error;
    }
  }

  /**
   * Crea una nueva etiqueta
   */
  static async create(data: CreateLabelData): Promise<Label> {
    try {
      const result = await query(
        'INSERT INTO labels (name, color) VALUES ($1, $2) RETURNING *',
        [data.name, data.color || '#00A884']
      );
      return result.rows[0];
    } catch (error) {
      logger.error('Error al crear etiqueta', { data, error });
      throw error;
    }
  }

  /**
   * Actualiza una etiqueta
   */
  static async update(id: string, data: UpdateLabelData): Promise<Label> {
    try {
      const updates: string[] = [];
      const values: any[] = [];
      let paramIndex = 1;

      if (data.name !== undefined) {
        updates.push(`name = $${paramIndex++}`);
        values.push(data.name);
      }
      if (data.color !== undefined) {
        updates.push(`color = $${paramIndex++}`);
        values.push(data.color);
      }

      if (updates.length === 0) {
        return await this.findById(id) as Label;
      }

      values.push(id);
      const sql = `UPDATE labels SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`;
      const result = await query(sql, values);
      return result.rows[0];
    } catch (error) {
      logger.error('Error al actualizar etiqueta', error);
      throw error;
    }
  }

  /**
   * Elimina una etiqueta
   */
  static async delete(id: string): Promise<void> {
    try {
      await query('DELETE FROM labels WHERE id = $1', [id]);
    } catch (error) {
      logger.error('Error al eliminar etiqueta', error);
      throw error;
    }
  }

  /**
   * Obtiene etiquetas de un usuario
   */
  static async findByUserId(userId: string): Promise<Label[]> {
    try {
      const result = await query(
        `SELECT l.* FROM labels l
         JOIN user_labels ul ON l.id = ul.label_id
         WHERE ul.user_id = $1`,
        [userId]
      );
      return result.rows;
    } catch (error) {
      logger.error('Error al obtener etiquetas de usuario', { userId, error });
      throw error;
    }
  }

  /**
   * Asigna una etiqueta a un usuario
   */
  static async assignToUser(userId: string, labelId: string): Promise<void> {
    try {
      // Nota: Aquí confiamos en que labelId ya fue validado por empresa en el controlador
      await query(
        'INSERT INTO user_labels (user_id, label_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [userId, labelId]
      );
    } catch (error) {
      logger.error('Error al asignar etiqueta a usuario', error);
      throw error;
    }
  }

  /**
   * Quita una etiqueta de un usuario
   */
  static async removeFromUser(userId: string, labelId: string): Promise<void> {
    try {
      await query('DELETE FROM user_labels WHERE user_id = $1 AND label_id = $2', [userId, labelId]);
    } catch (error) {
      logger.error('Error al quitar etiqueta de usuario', error);
      throw error;
    }
  }

  /**
   * Sincroniza etiquetas de un usuario (reemplaza todas)
   */
  static async syncUserLabels(userId: string, labelIds: string[]): Promise<void> {
    try {
      await query('BEGIN');
      await query('DELETE FROM user_labels WHERE user_id = $1', [userId]);
      for (const labelId of labelIds) {
        await query(
          'INSERT INTO user_labels (user_id, label_id) VALUES ($1, $2)',
          [userId, labelId]
        );
      }
      await query('COMMIT');
    } catch (error) {
      await query('ROLLBACK').catch(() => {});
      logger.error('Error al sincronizar etiquetas de usuario', error);
      throw error;
    }
  }

  /**
   * Obtiene etiquetas para múltiples usuarios (evita N+1)
   */
  static async findLabelsForUsers(userIds: string[]): Promise<Record<string, Label[]>> {
    if (!userIds.length) return {};
    try {
      const result = await query(
        `SELECT l.*, ul.user_id 
         FROM labels l
         JOIN user_labels ul ON l.id = ul.label_id
         WHERE ul.user_id = ANY($1)`,
        [userIds]
      );
      
      const labelsByUser: Record<string, Label[]> = {};
      result.rows.forEach(row => {
        const { user_id, ...label } = row;
        const userIdStr = String(user_id);
        if (!labelsByUser[userIdStr]) labelsByUser[userIdStr] = [];
        labelsByUser[userIdStr].push(label as Label);
      });
      return labelsByUser;
    } catch (error) {
      logger.error('Error al obtener etiquetas por lote', { error });
      throw error;
    }
  }
}
