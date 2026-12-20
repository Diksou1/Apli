import { query } from '../config/database.js';

export interface ScheduledEventData {
  id: string;
  user_id?: string;
  status: 'pending' | 'processing' | 'sent' | 'failed';
  schedule: any;
  content: any;
  created_at?: Date;
  slot_id?: string;
}

export class ScheduledEventModel {
  static async create(data: ScheduledEventData): Promise<ScheduledEventData> {
    const result = await query(
      `INSERT INTO scheduled_events (id, user_id, status, schedule, content, slot_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        data.id,
        data.user_id || null,
        data.status || 'pending',
        JSON.stringify(data.schedule),
        JSON.stringify(data.content),
        data.slot_id || 'slot-1'
      ]
    );
    return result.rows[0];
  }

  static async findAll(): Promise<ScheduledEventData[]> {
    const result = await query('SELECT * FROM scheduled_events ORDER BY created_at ASC');
    return result.rows;
  }

  static async findPending(): Promise<ScheduledEventData[]> {
    const result = await query("SELECT * FROM scheduled_events WHERE status = 'pending' ORDER BY created_at ASC");
    return result.rows;
  }

  /**
   * Reclama (claim) eventos vencidos de forma atómica.
   */
  static async claimDue(nowMs: number, limit: number = 25): Promise<ScheduledEventData[]> {
    const result = await query(
      `UPDATE scheduled_events
       SET status = 'processing', updated_at = NOW()
       WHERE id IN (
         SELECT id
         FROM scheduled_events
         WHERE status = 'pending'
           AND COALESCE(((schedule::jsonb)->>'isPaused')::boolean, false) = false
           AND (((schedule::jsonb)->>'timestamp')::bigint) <= $1
         ORDER BY created_at ASC
         LIMIT $2
       )
       RETURNING *`,
      [nowMs, limit]
    );
    return result.rows;
  }

  static async update(id: string, data: { status?: string; schedule?: any; content?: any }): Promise<void> {
    const fields = [];
    const values = [];
    let i = 1;

    if (data.status !== undefined && data.status !== null) {
      fields.push(`status = $${i++}`);
      values.push(data.status);
    }
    if (data.schedule !== undefined) {
      fields.push(`schedule = $${i++}`);
      values.push(JSON.stringify(data.schedule));
    }
    if (data.content !== undefined) {
      fields.push(`content = $${i++}`);
      values.push(JSON.stringify(data.content));
    }

    if (fields.length === 0) return;

    values.push(id);
    await query(
      `UPDATE scheduled_events SET ${fields.join(', ')}, updated_at = NOW() WHERE id = $${i}`,
      values
    );
  }

  static async updateStatus(id: string, status: string): Promise<void> {
    await query('UPDATE scheduled_events SET status = $1, updated_at = NOW() WHERE id = $2', [status, id]);
  }

  /** Intenta reclamar un evento para procesarlo. */
  static async claimPending(id: string): Promise<boolean> {
    const result = await query(
      'UPDATE scheduled_events SET status = $1, updated_at = NOW() WHERE id = $2 AND status = $3 RETURNING id',
      ['processing', id, 'pending']
    );
    return result.rows.length > 0;
  }

  static async deleteById(id: string): Promise<void> {
    await query('DELETE FROM scheduled_events WHERE id = $1', [id]);
  }

  static async deleteAll(): Promise<void> {
    await query('DELETE FROM scheduled_events');
  }

  /** Borra fijados de un contacto en una red. */
  static async deleteByUserAndChannel(userId: string, channel: string, channelFallback: string): Promise<void> {
    const u = String(userId);
    const ch = String(channel).toLowerCase();
    const fb = String(channelFallback || ch).toLowerCase();
    await query(
      `DELETE FROM scheduled_events
       WHERE user_id = $1
       AND LOWER(COALESCE(NULLIF(BTRIM(content->>'channel'), ''), $2)) = $3`,
      [u, fb, ch]
    );
  }

  static async findPendingByUserId(userIds: string | string[]): Promise<ScheduledEventData[]> {
    const ids = Array.isArray(userIds) ? userIds : [userIds];
    const result = await query(
      "SELECT * FROM scheduled_events WHERE user_id = ANY($1) AND status = 'pending' ORDER BY created_at ASC",
      [ids]
    );
    return result.rows;
  }
}
