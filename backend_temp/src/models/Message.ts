import { query } from '../config/database.js';
import { logger } from '../utils/logger.js';
import { processCrmBrain } from '../services/crmBrainService.js';
import { OutboundWebhookService } from '../services/outboundWebhookService.js';
import fs from 'fs';
import path from 'path';
import { deleteFileFromStorage } from '../services/storageService.js';

/**
 * Representación de un mensaje almacenado en la tabla `messages`.
 */
export interface Message {
  id: string;
  user_id: string;
  whatsapp_message_id?: string; // ID de mensaje en WhatsApp (opcional)
  sender: 'human' | 'bot' | 'user';
  type?: string; // text | image | audio | video | document …
  text?: string;
  media_url?: string;
  mime_type?: string;
  file_name?: string;
  status?: string; // sent | delivered | read | failed …
  timestamp?: Date;
  is_deleted?: boolean; // true → mensaje marcado como eliminado
  interactive?: any; // Datos de mensaje interactivo
  button?: any; // Datos de botón legacy
  payment_format?: any; // Datos extra para pagos
  file_size?: number; // Tamaño en bytes
  file_hash?: string; // Hash del archivo para deduplicación
  company_id?: string | null;
  slot_id: string;
}

export class MessageModel {
  // ---------------------------------------------------------------------
  // CREATE
  // ---------------------------------------------------------------------
  static async create(data: Partial<Message>): Promise<Message> {
    const result = await query(
      `INSERT INTO messages (user_id, whatsapp_message_id, sender, type, text, media_url, mime_type, file_name, status, is_deleted, interactive, button, payment_format, timestamp, file_size, file_hash, company_id, slot_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
       RETURNING *`,
      [
        data.user_id,
        data.whatsapp_message_id ?? null,
        data.sender,
        data.type ?? 'text',
        data.text ?? null,
        data.media_url ?? null,
        data.mime_type ?? null,
        data.file_name ?? null,
        data.status ?? 'sent',
        data.is_deleted ?? false,
        data.interactive ?? null,
        data.button ?? null,
        data.payment_format ?? null,
        data.timestamp ?? new Date(),
        data.file_size ?? null,
        data.file_hash ?? null,
        data.company_id ?? null,
        data.slot_id || 'slot-1',
      ]
    );
    const message = result.rows[0];

    // MENTE DEL CRM: Procesamiento automático de etapas
    if (message.user_id && message.text) {
      processCrmBrain(message.user_id, message.text, message.sender).catch(err => {
        logger.error('Error al procesar CRM Brain en MessageModel:', err);
      });
    }

    // WEBHOOK EXTERNO: Reenvío al ERP para automatización IA
    OutboundWebhookService.forwardMessage(message).catch(err => {
      logger.error('Error al reenviar mensaje al ERP:', err);
    });

    return message;
  }

  // ---------------------------------------------------------------------
  // READ
  // ---------------------------------------------------------------------
  static async findById(id: string): Promise<Message | null> {
    const result = await query('SELECT * FROM messages WHERE id = $1', [id]);
    return result.rows[0] || null;
  }

  /** Busca por ID de mensaje de WhatsApp (p. ej. para citas / respuestas a botones). */
  static async findByWhatsAppMessageId(
    whatsappMessageId: string,
    slotId: string = 'slot-1'
  ): Promise<Message | null> {
    if (!whatsappMessageId) return null;
    const result = await query(`SELECT * FROM messages WHERE whatsapp_message_id = $1 AND slot_id = $2 LIMIT 1`, [whatsappMessageId, slotId]);
    return result.rows[0] || null;
  }

  static async findByUserId(userId: string, slotId: string = 'slot-1', limit = 100, offset = 0): Promise<Message[]> {
    const result = await query(
      `SELECT * FROM (
         SELECT * FROM messages
         WHERE user_id = $1 AND slot_id = $2
         ORDER BY timestamp DESC, created_at DESC
         LIMIT $3 OFFSET $4
       ) recent
       ORDER BY timestamp ASC, created_at ASC`,
      [userId, slotId, limit, offset]
    );
    return result.rows;
  }

  static async getLastMessage(userId: string, slotId: string = 'slot-1'): Promise<Message | null> {
    const result = await query(
      `SELECT * FROM messages WHERE user_id = $1 AND slot_id = $2 ORDER BY timestamp DESC, id DESC LIMIT 1`,
      [userId, slotId]
    );
    return result.rows[0] || null;
  }

  static async countByUserId(userId: string, slotId: string = 'slot-1'): Promise<number> {
    const result = await query('SELECT COUNT(*) as count FROM messages WHERE user_id = $1 AND slot_id = $2', [userId, slotId]);
    return parseInt(result.rows[0].count, 10);
  }

  static async isFirstMessage(userId: string, slotId: string = 'slot-1'): Promise<boolean> {
    try {
      const count = await this.countByUserId(userId, slotId);
      return count === 0;
    } catch (error) {
      logger.error('Error al verificar primer mensaje', error);
      return false;
    }
  }

  // ---------------------------------------------------------------------
  // UPDATE
  // ---------------------------------------------------------------------
  static async updateStatus(whatsappMessageId: string, status: string, slotId: string = 'slot-1'): Promise<Message | null> {
    const result = await query(
      `UPDATE messages SET status = $1 WHERE whatsapp_message_id = $2 AND slot_id = $3 RETURNING *`,
      [status, whatsappMessageId, slotId]
    );
    if (result.rows[0]) {
      logger.info('Estado de mensaje actualizado', { whatsappMessageId, status, slotId });
    }
    return result.rows[0] || null;
  }

  // ---------------------------------------------------------------------
  // DELETE / LOGICAL DELETE
  // ---------------------------------------------------------------------
  /** Borrado físico del registro. */
  static async deleteById(id: string): Promise<void> {
    await query('DELETE FROM messages WHERE id = $1', [id]);
  }

  /** Marca el mensaje como eliminado (soft‑delete). */
  static async markDeleted(id: string): Promise<void> {
    await query(
      `UPDATE messages
         SET is_deleted = true,
             text = NULL,
             media_url = NULL,
             mime_type = NULL,
             type = 'text'
       WHERE id = $1`,
      [id]
    );
  }

  /** Elimina el archivo multimedia asociado (si existe) y luego marca el registro como eliminado. */
  static async deleteMessageAndFile(id: string): Promise<void> {
    const msg = await this.findById(id);
    if (msg && msg.media_url) {
      // 1. Intentar borrar de GCS (si es una ruta de bucket)
      if (!msg.media_url.startsWith('http') && !msg.media_url.startsWith('/uploads/')) {
        await deleteFileFromStorage(msg.media_url);
      } else {
        // 2. Fallback: borrar localmente (si es una ruta antigua /uploads/)
        if (msg.media_url.startsWith('/uploads/')) {
          const absolute = path.join(process.cwd(), 'public', msg.media_url);
          try {
            if (fs.existsSync(absolute)) {
              await fs.promises.unlink(absolute);
              logger.info('Archivo multimedia local borrado', { path: absolute });
            }
          } catch (e) {
            logger.warn('No se pudo borrar archivo multimedia local', { path: absolute, error: e });
          }
        }
      }
    }
    await this.markDeleted(id);
  }

  /** Borra físicamente todos los mensajes de un usuario (para vaciar conversación). */
  static async deleteByUserId(userId: string, slotId: string = 'slot-1'): Promise<void> {
    await query('DELETE FROM messages WHERE user_id = $1 AND slot_id = $2', [userId, slotId]);
  }
}
