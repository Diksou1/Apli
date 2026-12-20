-- Migration to add interactive and button columns to messages table
ALTER TABLE messages ADD COLUMN IF NOT EXISTS interactive JSONB;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS button JSONB;
