-- ============================================
-- Adds messaging channel to users to prevent mixing
-- ============================================

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS channel VARCHAR(50) NOT NULL DEFAULT 'whatsapp';

-- Remove previous "phone" uniqueness to allow same phone across channels.
-- Postgres default constraint name for "phone UNIQUE" is typically: users_phone_key
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'users_phone_key'
  ) THEN
    ALTER TABLE users DROP CONSTRAINT users_phone_key;
  END IF;
END $$;

-- New unique constraint: phone is unique per channel
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_channel_unique
  ON users(phone, channel);

CREATE INDEX IF NOT EXISTS idx_users_channel
  ON users(channel);

-- Update view to include channel (non-breaking change)
CREATE OR REPLACE VIEW conversations_summary AS
SELECT
  u.id,
  u.phone,
  u.channel,
  u.name,
  u.email,
  u.status,
  u.kanban_status,
  u.tags,
  u.avatar_url,
  u.is_bot_enabled,
  u.last_seen,
  COUNT(m.id) as message_count,
  MAX(m.timestamp) as last_message_time,
  (SELECT text FROM messages WHERE user_id = u.id ORDER BY timestamp DESC LIMIT 1) as last_message_text,
  (SELECT sender FROM messages WHERE user_id = u.id ORDER BY timestamp DESC LIMIT 1) as last_message_sender
FROM users u
LEFT JOIN messages m ON u.id = m.user_id
GROUP BY
  u.id, u.phone, u.channel, u.name, u.email, u.status, u.kanban_status, u.tags, u.avatar_url, u.is_bot_enabled, u.last_seen;

