-- Migración 010: Añadir slot_id a scheduled_events
-- Permite aislar eventos programados por slot

ALTER TABLE scheduled_events ADD COLUMN slot_id VARCHAR(50) DEFAULT 'slot-1';

-- Crear índice para búsquedas por slot
CREATE INDEX idx_scheduled_events_slot_id ON scheduled_events(slot_id);
CREATE INDEX idx_scheduled_events_status_slot ON scheduled_events(status, slot_id);
