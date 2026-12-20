import { query } from './src/config/database.js';

const userId = process.argv[2] || '';
const evtId = process.argv[3] || '';

if (!userId || !evtId) {
  console.error('Uso: node debug_scheduled_event_query.mjs <userId> <evtId>');
  process.exit(1);
}

const userRes = await query(
  'SELECT id, phone, channel, name, created_at, updated_at FROM users WHERE id = $1',
  [userId]
);
console.log('USER_ROWS:', userRes.rows);

const eventRes = await query(
  'SELECT id, user_id, status, schedule, content, created_at, updated_at FROM scheduled_events WHERE id = $1',
  [evtId]
);
console.log('EVENT_ROWS:', eventRes.rows);

const lastMsgsRes = await query(
  `SELECT id, sender, type, text, media_url, whatsapp_message_id, status, timestamp, created_at
   FROM messages
   WHERE user_id = $1
   ORDER BY created_at DESC
   LIMIT 5`,
  [userId]
);
console.log('LAST_MESSAGES_ROWS:', lastMsgsRes.rows);

