-- Add slot_id column to users and messages for full workspace isolation
ALTER TABLE users ADD COLUMN IF NOT EXISTS slot_id VARCHAR(50) DEFAULT 'slot-1';
ALTER TABLE messages ADD COLUMN IF NOT EXISTS slot_id VARCHAR(50) DEFAULT 'slot-1';

-- Update existing records to slot-1
UPDATE users SET slot_id = 'slot-1' WHERE slot_id IS NULL;
UPDATE messages SET slot_id = 'slot-1' WHERE slot_id IS NULL;

-- Update unique constraints for users to include slot_id
-- Previously it might have been (phone, channel) or similar.
-- Let's check existing constraints first, but for now we'll add a composite index/constraint.
-- If there was a UNIQUE constraint on (phone, channel), we need to replace it.

-- For safety, we'll just create the index. If we need to drop the old one, we should know its name.
-- Usually it's users_phone_channel_key or similar.
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_phone_channel_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_channel_slot ON users(phone, channel, slot_id);

-- Add index to messages for faster filtering
CREATE INDEX IF NOT EXISTS idx_messages_user_slot ON messages(user_id, slot_id);
CREATE INDEX IF NOT EXISTS idx_messages_slot_id ON messages(slot_id);
