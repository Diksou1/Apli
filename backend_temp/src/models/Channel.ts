
import { query } from '../config/database.js';
import { logger } from '../utils/logger.js';

export interface Channel {
  id: string;
  type: string;
  external_id: string;
  access_token: string | null;
  name: string | null;
  status: string;
  settings: any;
  created_at: Date;
  updated_at: Date;
  company_id?: string;
  slot_id: string;
}

export class ChannelModel {
  static async findAnyByExternalId(externalId: string, type: string = 'whatsapp'): Promise<Channel | null> {
    try {
      const result = await query(
        'SELECT * FROM channels WHERE external_id = $1 AND type = $2 LIMIT 1',
        [externalId, type]
      );
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Error al buscar cualquier canal por external_id', { externalId, type, error });
      return null;
    }
  }

  static async findByExternalId(externalId: string, type: string = 'whatsapp', slotId: string = 'slot-1'): Promise<Channel | null> {
    try {
      const result = await query(
        'SELECT * FROM channels WHERE external_id = $1 AND type = $2 AND slot_id = $3',
        [externalId, type, slotId]
      );
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Error al buscar canal por external_id', { externalId, type, slotId, error });
      return null;
    }
  }

  static async findAll(companyId: string, slotId: string = 'slot-1'): Promise<Channel[]> {
    try {
      const result = await query(
        'SELECT * FROM channels WHERE company_id = $1 AND slot_id = $2',
        [companyId, slotId]
      );
      return result.rows;
    } catch (error) {
      logger.error('Error al buscar todos los canales', { companyId, slotId, error });
      return [];
    }
  }

  static async findOneByExternalId(externalId: string, type: string = 'whatsapp', slotId: string = 'slot-1'): Promise<Channel | null> {
    return this.findByExternalId(externalId, type, slotId);
  }

  static async findOneByType(companyId: string, type: string = 'whatsapp', slotId: string = 'slot-1'): Promise<Channel | null> {
    try {
      const result = await query(
        'SELECT * FROM channels WHERE company_id = $1 AND type = $2 AND slot_id = $3 LIMIT 1',
        [companyId, type, slotId]
      );
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Error al buscar canal por tipo', { companyId, type, slotId, error });
      return null;
    }
  }

  static async findOne(id: string): Promise<Channel | null> {
    try {
      const result = await query('SELECT * FROM channels WHERE id = $1', [id]);
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Error al buscar canal por id', { id, error });
      return null;
    }
  }

  static async updateExternalId(id: string, externalId: string): Promise<void> {
    try {
      await query(
        'UPDATE channels SET external_id = $1, updated_at = NOW() WHERE id = $2',
        [externalId, id]
      );
    } catch (error) {
      logger.error('Error al actualizar external_id de canal', { id, externalId, error });
      throw error;
    }
  }

  static async create(data: Partial<Channel>): Promise<Channel> {
    const result = await query(
      `INSERT INTO channels (type, external_id, access_token, name, settings, slot_id, company_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        data.type || 'whatsapp',
        data.external_id,
        data.access_token || null,
        data.name || null,
        data.settings || {},
        data.slot_id || 'slot-1',
        data.company_id
      ]
    );
    return result.rows[0];
  }

  static async deleteByType(companyId: string, type: string, slotId: string = 'slot-1'): Promise<boolean> {
    try {
      const result = await query(
        'DELETE FROM channels WHERE company_id = $1 AND type = $2 AND slot_id = $3',
        [companyId, type, slotId]
      );
      return (result.rowCount || 0) > 0;
    } catch (error) {
      logger.error('Error al eliminar canal', { companyId, type, slotId, error });
      throw error;
    }
  }
}
