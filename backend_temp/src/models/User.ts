/**
 * Modelo de Usuario - Operaciones con la tabla users
 */
import { query } from '../config/database.js';
import { logger } from '../utils/logger.js';
import { normalizePhoneNumber } from '../utils/validators.js';

export interface User {
  id: string;
  phone: string;
  channel: string;
  name: string | null;
  email: string | null;
  status: 'Lead' | 'Customer' | 'Active' | 'Churned';
  kanban_status: 'new' | 'interested' | 'negotiating' | 'closed' | 'pending_payment' | 'paid' | 'debtor' | 'new_order' | 'finished_order' | 'moderate' | 'urgent' | 'critical' | 'client' | 'new_client' | 'old_client' | 'low_qty' | 'med_qty' | 'high_qty';
  tags: string[];
  avatar_url: string | null;
  is_bot_enabled: boolean;
  last_seen: Date;
  created_at: Date;
  updated_at: Date;
  company_id?: string;
  slot_id: string;
}

export interface CreateUserData {
  phone: string;
  channel?: string;
  name?: string;
  email?: string;
  status?: User['status'];
  kanban_status?: User['kanban_status'];
  tags?: string[];
  avatar_url?: string;
  is_bot_enabled?: boolean;
  company_id?: string;
  slot_id?: string;
}

export interface UpdateUserData {
  name?: string;
  channel?: string;
  email?: string;
  status?: User['status'];
  kanban_status?: User['kanban_status'];
  tags?: string[];
  avatar_url?: string;
  is_bot_enabled?: boolean;
}

export class UserModel {
  /**
   * Busca un usuario por número de teléfono
   */
  static async findByPhone(phone: string, channel: string = 'whatsapp', slotId: string = 'slot-1'): Promise<User | null> {
    try {
      const normalizedPhone = normalizePhoneNumber(phone);
      const result = await query(
        'SELECT * FROM users WHERE phone = $1 AND channel = $2 AND slot_id = $3',
        [normalizedPhone, channel, slotId]
      );
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Error al buscar usuario por teléfono', error);
      throw error;
    }
  }

  /**
   * Busca un usuario por ID
   */
  static async findById(id: string): Promise<User | null> {
    try {
      const result = await query('SELECT * FROM users WHERE id = $1', [id]);
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Error al buscar usuario por ID', error);
      throw error;
    }
  }

  /**
   * Busca un usuario por su ID externo de plataforma (ej: PSID de Instagram/Messenger).
   */
  static async findByExternalId(externalId: string, channel: string, slotId: string = 'slot-1'): Promise<User | null> {
    try {
      const result = await query(
        'SELECT * FROM users WHERE phone = $1 AND channel = $2 AND slot_id = $3',
        [externalId, channel, slotId]
      );
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Error al buscar usuario por ID externo', { externalId, channel, error });
      throw error;
    }
  }

  /**
   * Crea un nuevo usuario
   */
  static async create(data: CreateUserData): Promise<User> {
    const channel = String(data.channel || 'whatsapp').toLowerCase();
    try {
      const normalizedPhone = normalizePhoneNumber(data.phone);
      
      const result = await query(
        `INSERT INTO users (phone, channel, name, email, status, kanban_status, tags, avatar_url, is_bot_enabled, company_id, slot_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING *`,
        [
          normalizedPhone,
          channel,
          data.name || null,
          data.email || null,
          data.status || 'Lead',
          data.kanban_status || 'new',
          data.tags || [],
          data.avatar_url || null,
          data.is_bot_enabled !== undefined ? data.is_bot_enabled : true,
          data.company_id || null,
          data.slot_id || 'slot-1',
        ]
      );

      logger.info('Usuario creado', { id: result.rows[0].id, phone: normalizedPhone, companyId: data.company_id });
      return result.rows[0];
    } catch (error: any) {
      if (error.code === '23505') { // Unique violation
        logger.warn('Usuario ya existe, buscando existente', { phone: data.phone, channel, slotId: data.slot_id });
        const existing = await this.findByPhone(data.phone, channel, data.slot_id || 'slot-1');
        if (existing) return existing;
      }
      logger.error('Error al crear usuario', error);
      throw error;
    }
  }

  /**
   * Busca o crea un usuario (upsert)
   */
  static async findOrCreate(data: CreateUserData): Promise<User> {
    const channel = String(data.channel || 'whatsapp').toLowerCase();
    // Buscar usuario existente que coincida con el canal, teléfono Y empresa (si se provee)
    const normalizedPhone = normalizePhoneNumber(data.phone);
    const slotId = data.slot_id || 'slot-1';
    let existingRes;
    if (data.company_id) {
      existingRes = await query(
        'SELECT * FROM users WHERE phone = $1 AND channel = $2 AND slot_id = $3 AND (company_id = $4 OR company_id IS NULL) LIMIT 1',
        [normalizedPhone, channel, slotId, data.company_id]
      );
    } else {
      existingRes = await query(
        'SELECT * FROM users WHERE phone = $1 AND channel = $2 AND slot_id = $3 LIMIT 1',
        [normalizedPhone, channel, slotId]
      );
    }

    const existing = existingRes.rows[0];

    if (existing) {
      // Si el usuario no tenía empresa y ahora sabemos cuál es, la actualizamos
      if (!existing.company_id && data.company_id) {
        await this.update(existing.id, { company_id: data.company_id } as any);
      }
      await this.updateLastSeen(existing.id);
      return existing;
    }
    return await this.create(data);
  }

  /**
   * Actualiza un usuario
   */
  static async update(id: string, data: UpdateUserData): Promise<User> {
    try {
      const updates: string[] = [];
      const values: any[] = [];
      let paramIndex = 1;

      if (data.name !== undefined) {
        updates.push(`name = $${paramIndex++}`);
        values.push(data.name);
      }
      if (data.email !== undefined) {
        updates.push(`email = $${paramIndex++}`);
        values.push(data.email);
      }
      if (data.status !== undefined) {
        updates.push(`status = $${paramIndex++}`);
        values.push(data.status);
      }
      if (data.kanban_status !== undefined) {
        updates.push(`kanban_status = $${paramIndex++}`);
        values.push(data.kanban_status);
      }
      if (data.tags !== undefined) {
        updates.push(`tags = $${paramIndex++}`);
        values.push(data.tags);
      }
      if (data.avatar_url !== undefined) {
        updates.push(`avatar_url = $${paramIndex++}`);
        values.push(data.avatar_url);
      }
      if (data.channel !== undefined) {
        updates.push(`channel = $${paramIndex++}`);
        values.push(data.channel);
      }
      if (data.is_bot_enabled !== undefined) {
        updates.push(`is_bot_enabled = $${paramIndex++}`);
        values.push(data.is_bot_enabled);
      }

      if (updates.length === 0) {
        return await this.findById(id) as User;
      }

      values.push(id);
      const sql = `UPDATE users SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`;
      const result = await query(sql, values);

      logger.info('Usuario actualizado', { id });
      return result.rows[0];
    } catch (error) {
      logger.error('Error al actualizar usuario', error);
      throw error;
    }
  }

  /**
   * Actualiza last_seen de un usuario
   */
  static async updateLastSeen(id: string): Promise<void> {
    try {
      await query('UPDATE users SET last_seen = NOW() WHERE id = $1', [id]);
    } catch (error) {
      logger.error('Error al actualizar last_seen', error);
    }
  }

  /**
   * Obtiene todos los usuarios de una empresa
   */
  static async findAll(slotId: string = 'slot-1', limit: number = 100, offset: number = 0): Promise<User[]> {
    try {
      const result = await query(
        `SELECT * FROM users WHERE slot_id = $1 ORDER BY last_seen DESC LIMIT $2 OFFSET $3`,
        [slotId, limit, offset]
      );
      return result.rows;
    } catch (error) {
      logger.error('Error al obtener usuarios', error);
      throw error;
    }
  }

  /**
   * Obtiene usuarios con filtros para una empresa
   */
  static async findWithFilters(filters: {
    status?: string;
    kanban_status?: string;
    channel?: string;
    search?: string;
    limit?: number;
    offset?: number;
    slotId?: string;
  }): Promise<User[]> {
    try {
      const conditions: string[] = [];
      const values: any[] = [];
      let paramIndex = 1;

      if (filters.status) {
        conditions.push(`status = $${paramIndex++}`);
        values.push(filters.status);
      }

      if (filters.kanban_status) {
        conditions.push(`kanban_status = $${paramIndex++}`);
        values.push(filters.kanban_status);
      }

      if (filters.channel) {
        conditions.push(`channel = $${paramIndex++}`);
        values.push(filters.channel);
      }

      if (filters.search) {
        conditions.push(`(name ILIKE $${paramIndex} OR phone ILIKE $${paramIndex})`);
        values.push(`%${filters.search}%`);
        paramIndex++;
      }

      const slotId = filters.slotId || 'slot-1';
      conditions.push(`slot_id = $${paramIndex++}`);
      values.push(slotId);

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const limit = filters.limit || 100;
      const offset = filters.offset || 0;

      values.push(limit, offset);

      const result = await query(
        `SELECT * FROM users ${whereClause} ORDER BY last_seen DESC LIMIT $${paramIndex++} OFFSET $${paramIndex}`,
        values
      );

      return result.rows;
    } catch (error) {
      logger.error('Error al obtener usuarios con filtros', error);
      throw error;
    }
  }

  /**
   * Elimina un usuario por ID
   */
  static async delete(id: string): Promise<void> {
    try {
      await query('DELETE FROM users WHERE id = $1', [id]);
      logger.info('Usuario eliminado', { id });
    } catch (error) {
      logger.error('Error al eliminar usuario', error);
      throw error;
    }
  }


}
