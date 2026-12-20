-- ============================================
-- ESQUEMA INICIAL DE BASE DE DATOS
-- WhatsApp CRM - PostgreSQL
-- ============================================

-- Extensión para UUIDs
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- TABLA: users
-- Almacena los contactos/usuarios de WhatsApp
-- ============================================
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  phone VARCHAR(20) UNIQUE NOT NULL,
  name VARCHAR(255),
  email VARCHAR(255),
  status VARCHAR(50) DEFAULT 'Lead' CHECK (status IN ('Lead', 'Customer', 'Active', 'Churned')),
  kanban_status VARCHAR(50) DEFAULT 'new' CHECK (kanban_status IN ('new', 'interested', 'negotiating', 'closed')),
  tags TEXT[] DEFAULT '{}',
  avatar_url TEXT,
  is_bot_enabled BOOLEAN DEFAULT true,
  last_seen TIMESTAMP DEFAULT NOW(),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Índices para búsquedas rápidas
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);
CREATE INDEX IF NOT EXISTS idx_users_kanban_status ON users(kanban_status);
CREATE INDEX IF NOT EXISTS idx_users_last_seen ON users(last_seen DESC);

-- ============================================
-- TABLA: messages
-- Almacena el historial de mensajes
-- ============================================
CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  whatsapp_message_id VARCHAR(255) UNIQUE,
  sender VARCHAR(20) NOT NULL CHECK (sender IN ('user', 'bot', 'human')),
  type VARCHAR(50) DEFAULT 'text',
  text TEXT,
  media_url TEXT,
  mime_type VARCHAR(255),
  status VARCHAR(50) DEFAULT 'sent' CHECK (status IN ('sent', 'delivered', 'read', 'failed')),
  is_deleted BOOLEAN DEFAULT false,
  timestamp TIMESTAMP DEFAULT NOW(),
  created_at TIMESTAMP DEFAULT NOW()
);

-- Índices para consultas eficientes
CREATE INDEX IF NOT EXISTS idx_messages_user_id ON messages(user_id);
CREATE INDEX IF NOT EXISTS idx_messages_whatsapp_id ON messages(whatsapp_message_id);
CREATE INDEX IF NOT EXISTS idx_messages_timestamp ON messages(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_messages_status ON messages(status);

-- ============================================
-- TABLA: message_status
-- Historial de cambios de estado de mensajes
-- ============================================
CREATE TABLE IF NOT EXISTS message_status (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  whatsapp_message_id VARCHAR(255) NOT NULL,
  status VARCHAR(50) NOT NULL CHECK (status IN ('sent', 'delivered', 'read', 'failed')),
  timestamp TIMESTAMP DEFAULT NOW(),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_message_status_message_id ON message_status(message_id);
CREATE INDEX IF NOT EXISTS idx_message_status_whatsapp_id ON message_status(whatsapp_message_id);
CREATE INDEX IF NOT EXISTS idx_message_status_timestamp ON message_status(timestamp DESC);

-- ============================================
-- TABLA: settings
-- Configuración del sistema
-- ============================================
CREATE TABLE IF NOT EXISTS settings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  key VARCHAR(100) UNIQUE NOT NULL,
  value TEXT NOT NULL,
  description TEXT,
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Datos iniciales de configuración
INSERT INTO settings (key, value, description) VALUES
  ('welcome_message', '¡Hola! Bienvenido a nuestro servicio. ¿En qué puedo ayudarte?', 'Mensaje de bienvenida para nuevos contactos'),
  ('away_message', 'Gracias por contactarnos. Estamos fuera de horario de atención (Lunes a Viernes, 9:00 AM - 6:00 PM). Te responderemos pronto.', 'Mensaje de ausencia fuera de horario'),
  ('business_hours_start', '09:00', 'Hora de inicio de atención (formato HH:MM)'),
  ('business_hours_end', '18:00', 'Hora de fin de atención (formato HH:MM)'),
  ('business_days', '1,2,3,4,5', 'Días de la semana (1=Lunes, 7=Domingo)'),
  ('business_timezone', 'America/Lima', 'Zona horaria para horarios de negocio'),
  ('bot_enabled', 'true', 'Bot activo por defecto para nuevos contactos')
ON CONFLICT (key) DO NOTHING;

-- ============================================
-- FUNCIÓN: Actualizar updated_at automáticamente
-- ============================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Triggers para actualizar updated_at
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_settings_updated_at BEFORE UPDATE ON settings
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- VISTA: conversations_summary
-- Vista útil para obtener resumen de conversaciones
-- ============================================
CREATE OR REPLACE VIEW conversations_summary AS
SELECT 
  u.id,
  u.phone,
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
GROUP BY u.id, u.phone, u.name, u.email, u.status, u.kanban_status, u.tags, u.avatar_url, u.is_bot_enabled, u.last_seen;

