import { query } from './src/config/database.js';

const userId = process.argv[2] || '';
const evtId = process.argv[3] || '';

if (!userId) {
  console.error('Uso: npx tsx debug_scheduled_event_query.ts <userId> [evtId]');
  process.exit(1);
}

const userRes = await query(
  'SELECT id, phone, channel, name, created_at, updated_at FROM users WHERE id = $1',
  [userId]
);
console.log('USER_ROWS:', userRes.rows);

if (evtId) {
  const eventRes = await query(
    'SELECT id, user_id, status, schedule, content, created_at, updated_at FROM scheduled_events WHERE id = $1',
    [evtId]
  );
  console.log('EVENT_ROWS:', eventRes.rows);

  const lengthsRes = await query(
    `SELECT
        COALESCE(jsonb_array_length(content->'texts'), 0) AS texts_len,
        COALESCE(jsonb_array_length(content->'images'), 0) AS images_len,
        COALESCE(jsonb_array_length(content->'videos'), 0) AS videos_len,
        COALESCE(jsonb_array_length(content->'audios'), 0) AS audios_len,
        COALESCE(jsonb_array_length(content->'documents'), 0) AS documents_len,
        CASE
          WHEN content ? 'text' THEN 1
          ELSE 0
        END AS has_legacy_text
     FROM scheduled_events
     WHERE id = $1`,
    [evtId]
  );
  console.log('EVENT_CONTENT_LENGTHS:', lengthsRes.rows);

  const contentsRes = await query(
    `SELECT
        content->'texts' AS texts,
        content->'images' AS images,
        content->'text' AS text
     FROM scheduled_events
     WHERE id = $1`,
    [evtId]
  );
  console.log('EVENT_CONTENT_PREVIEW:', contentsRes.rows);
} else {
  const eventsRes = await query(
    'SELECT id, user_id, status, schedule, content, created_at, updated_at FROM scheduled_events WHERE user_id = $1 ORDER BY created_at DESC LIMIT 10',
    [userId]
  );
  const enriched = [];
  for (const e of eventsRes.rows) {
    const sched = e.schedule;
    const c = e.content || {};
    const videosLen = Array.isArray(c.videos) ? c.videos.length : 0;
    const imagesLen = Array.isArray(c.images) ? c.images.length : 0;
    const audiosLen = Array.isArray(c.audios) ? c.audios.length : 0;
    const documentsLen = Array.isArray(c.documents) ? c.documents.length : 0;
    const hasLegacyVideo = c.video && typeof c.video.url === 'string' && c.video.url.trim() ? true : false;
    const videoUrls =
      Array.isArray(c.videos)
        ? c.videos
            .map((v: any) => (typeof v?.url === 'string' ? v.url : ''))
            .filter(Boolean)
            .slice(0, 5)
        : [];

    enriched.push({
      id: e.id,
      status: e.status,
      scheduleTimestamp: sched?.timestamp,
      scheduleTime: sched?.time,
      createdAt: e.created_at,
      textsLegacy: typeof c.text === 'string' ? c.text : undefined,
      textsCount: Array.isArray(c.texts) ? c.texts.length : 0,
      videosLen,
      hasLegacyVideo,
      videoUrls,
      imagesLen,
      audiosLen,
      documentsLen,
    });
  }
  console.log('LAST_EVENTS_ENRICHED:', enriched);
}

const lastMsgsRes = await query(
  `SELECT id, sender, type, text, media_url, whatsapp_message_id, status, timestamp, created_at
   FROM messages
   WHERE user_id = $1
   ORDER BY created_at DESC
   LIMIT 5`,
  [userId]
);
console.log('LAST_MESSAGES_ROWS:', lastMsgsRes.rows);

const botAgg = await query(
  `SELECT type,
          COALESCE(text, '') AS text_key,
          COUNT(*)::int AS count
   FROM messages
   WHERE user_id = $1
     AND sender = 'bot'
   GROUP BY type, COALESCE(text, '')
   ORDER BY count DESC
   LIMIT 10`,
  [userId]
);
console.log('BOT_AGG_TOP:', botAgg.rows);

