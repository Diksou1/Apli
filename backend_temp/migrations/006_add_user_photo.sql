-- ==========================================
-- MIGRACIÓN 006: AGREGAR FOTO DE PERFIL A USUARIOS
-- ==========================================

ALTER TABLE system_users ADD COLUMN IF NOT EXISTS photo_url TEXT;
