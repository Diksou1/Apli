-- Add slot_id column to settings and channels
ALTER TABLE settings ADD COLUMN IF NOT EXISTS slot_id VARCHAR(50) DEFAULT 'slot-1';
ALTER TABLE channels ADD COLUMN IF NOT EXISTS slot_id VARCHAR(50) DEFAULT 'slot-1';

-- Update existing records to slot-1
UPDATE settings SET slot_id = 'slot-1' WHERE slot_id IS NULL;
UPDATE channels SET slot_id = 'slot-1' WHERE slot_id IS NULL;

-- Update unique constraints to include slot_id
-- For settings, it was (company_id, key). Now (company_id, slot_id, key).
ALTER TABLE settings DROP CONSTRAINT IF EXISTS idx_settings_company_key;
DROP INDEX IF EXISTS idx_settings_company_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_settings_company_slot_key ON settings(company_id, slot_id, key);

-- For channels, we might want to allow same type in different slots
-- Currently there's no unique constraint on (company_id, type) but it's used in queries.
-- We should probably add one if we want isolation.
CREATE INDEX IF NOT EXISTS idx_channels_company_slot ON channels(company_id, slot_id);
