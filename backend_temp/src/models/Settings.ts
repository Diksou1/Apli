/**
 * Modelo de Configuración - Operaciones con la tabla settings
 */
import { query } from '../config/database.js';
import { logger } from '../utils/logger.js';

export interface Setting {
  key: string;
  value: string;
  description: string | null;
  updated_at: Date;
}

export class SettingsModel {
  /**
   * Obtiene el valor de una configuración
   */
  static async get(key: string, companyId?: string, slotId: string = 'slot-1'): Promise<string | null> {
    try {
      if (companyId) {
        // Búsqueda específica por empresa
        const result = await query('SELECT value FROM settings WHERE key = $1 AND company_id = $2 AND slot_id = $3 LIMIT 1', [key, companyId, slotId]);
        if (result.rows.length > 0) return result.rows[0].value;
        return null;
      } else {
        // Configuraciones globales (company_id IS NULL)
        const result = await query('SELECT value FROM settings WHERE key = $1 AND company_id IS NULL AND slot_id = $2 LIMIT 1', [key, slotId]);
        if (result.rows.length > 0) return result.rows[0].value;
        
        // Fallback a variables de entorno solo para uso global del sistema
        return process.env[key.toUpperCase()] || null;
      }
    } catch (error) {
      logger.error('Error al obtener configuración', { key, error });
      return null;
    }
  }

  /**
   * Establece el valor de una configuración
   */
  static async set(key: string, value: string, description?: string, companyId?: string, slotId: string = 'slot-1'): Promise<Setting> {
    try {
      const finalCompanyId = companyId || null; 

      // Usamos una consulta que maneje el conflicto manualmente si company_id es NULL, 
      // ya que el índice único estándar no trata NULL como duplicado.
      let result;
      if (finalCompanyId) {
        result = await query(
          `INSERT INTO settings (key, value, description, company_id, slot_id)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (company_id, slot_id, key) 
           DO UPDATE SET value = $2, description = COALESCE($3, settings.description), updated_at = NOW()
           RETURNING *`,
          [key, value, description || null, finalCompanyId, slotId]
        );
      } else {
        // Para settings globales, verificamos si existe antes de insertar
        const existing = await query('SELECT id FROM settings WHERE key = $1 AND company_id IS NULL AND slot_id = $2', [key, slotId]);
        if (existing.rows.length > 0) {
          result = await query(
            'UPDATE settings SET value = $1, description = COALESCE($2, description), updated_at = NOW() WHERE id = $3 RETURNING *',
            [value, description || null, existing.rows[0].id]
          );
        } else {
          result = await query(
            'INSERT INTO settings (key, value, description, company_id, slot_id) VALUES ($1, $2, $3, NULL, $4) RETURNING *',
            [key, value, description || null, slotId]
          );
        }
      }
      
      logger.info('Configuración actualizada', { key, companyId: finalCompanyId, slotId });
      return result.rows[0];
    } catch (error) {
      logger.error('Error al establecer configuración', { key, error });
      throw error;
    }
  }

  /**
   * Obtiene todas las configuraciones
   */
  static async getAll(): Promise<Record<string, string>> {
    try {
      const result = await query('SELECT key, value FROM settings');
      const settings: Record<string, string> = {};
      result.rows.forEach((row) => { settings[row.key] = row.value; });
      return settings;
    } catch (error) {
      logger.error('Error al obtener todas las configuraciones', error);
      return {};
    }
  }

  /**
   * Obtiene mensaje de bienvenida
   */
  static async getWelcomeMessage(companyId?: string, slotId: string = 'slot-1'): Promise<string> {
    const message = await this.get('welcome_message', companyId, slotId);
    return message || '¡Hola! Bienvenido a nuestro servicio. ¿En qué puedo ayudarte?';
  }

  /**
   * Obtiene mensaje de ausencia
   */
  static async getAwayMessage(companyId?: string, slotId: string = 'slot-1'): Promise<string> {
    const message = await this.get('away_message', companyId, slotId);
    return message || 'Gracias por contactarnos. Estamos fuera de horario. Te responderemos pronto.';
  }

  /**
   * Obtiene horario de negocio
   */
  static async getBusinessHours(companyId?: string, slotId: string = 'slot-1'): Promise<{ start: string; end: string; days: number[]; timezone: string; }> {
    const start = await this.get('business_hours_start', companyId, slotId) || '09:00';
    const end = await this.get('business_hours_end', companyId, slotId) || '18:00';
    const daysStr = await this.get('business_days', companyId, slotId) || '1,2,3,4,5';
    const timezone = await this.get('business_timezone', companyId, slotId) || 'America/Lima';
    const days = daysStr.split(',').map((d) => parseInt(d.trim(), 10));
    return { start, end, days, timezone };
  }

  /**
   * Verifica si el bot está habilitado para una empresa específica
   */
  static async isBotEnabled(companyId?: string): Promise<boolean> {
    const enabled = await this.get('bot_enabled', companyId);
    // Sin setting explícito → bot activo
    if (enabled == null || enabled === '') return true;
    return enabled === 'true' || enabled === '1';
  }
}
