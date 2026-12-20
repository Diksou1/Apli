-- ==========================================
-- MIGRACIÓN 005: ARQUITECTURA SAAS MULTIEMPRESA
-- ==========================================

-- 1. SISTEMA DE PLANES
CREATE TABLE IF NOT EXISTS plans (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(50) NOT NULL UNIQUE, -- ej: basic, pro, agency
  price DECIMAL(10, 2) NOT NULL DEFAULT 0,
  max_users INT DEFAULT 1,
  max_messages INT DEFAULT 1000,
  max_products INT DEFAULT 50,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Insertar planes por defecto
INSERT INTO plans (name, price, max_users, max_messages, max_products) 
VALUES 
  ('basic', 70.00, 1, 5000, 100),
  ('pro', 150.00, 5, 20000, 500)
ON CONFLICT (name) DO NOTHING;

-- 2. EMPRESAS (COMPANIES)
CREATE TABLE IF NOT EXISTS companies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  plan_id UUID REFERENCES plans(id),
  name VARCHAR(255) NOT NULL,
  status VARCHAR(50) DEFAULT 'active' CHECK (status IN ('active', 'trial', 'suspended', 'cancelled')),
  trial_ends_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 3. USUARIOS DEL SISTEMA (ADMINS/AGENTES)
-- Nota: La tabla 'users' actual es para contactos de WhatsApp.
-- Creamos 'system_users' para los dueños/agentes del sistema.
CREATE TABLE IF NOT EXISTS system_users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name VARCHAR(255),
  role VARCHAR(50) DEFAULT 'agent' CHECK (role IN ('owner', 'admin', 'agent')),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 4. AÑADIR COMPANY_ID A LAS TABLAS EXISTENTES DEL CRM & ERP
-- Contactos de WhatsApp (Tabla users actual)
ALTER TABLE users ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE CASCADE;

-- Mensajes y estados
ALTER TABLE messages ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE CASCADE;
ALTER TABLE message_status ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE CASCADE;

-- Configuraciones (Settings) - Ahora cada empresa tiene su config
ALTER TABLE settings ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE CASCADE;
-- Eliminar la restricción global unique en settings.key para permitir keys únicas por empresa
ALTER TABLE settings DROP CONSTRAINT IF EXISTS settings_key_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_settings_company_key ON settings(company_id, key);

-- Etiquetas
ALTER TABLE labels ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE CASCADE;

-- Pagos Yape
-- ALTER TABLE yape_payments ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES companies(id) ON DELETE CASCADE;

-- 5. TABLAS DEL ERP (Si no existen, las creamos preparadas para SaaS)
CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  price DECIMAL(10, 2) NOT NULL,
  stock INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bot_events (
  id SERIAL PRIMARY KEY,
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  user_id UUID,
  intencion VARCHAR(50),
  producto VARCHAR(255),
  sentimiento VARCHAR(50),
  lead_score INT,
  is_hot BOOLEAN,
  message TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bot_context (
  company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
  user_id UUID,
  key VARCHAR(50),
  value TEXT,
  updated_at TIMESTAMP DEFAULT NOW(),
  PRIMARY KEY (company_id, user_id, key)
);

-- 6. ÍNDICES DE RENDIMIENTO (Claves en SaaS)
CREATE INDEX IF NOT EXISTS idx_users_company ON users(company_id);
CREATE INDEX IF NOT EXISTS idx_messages_company ON messages(company_id);
CREATE INDEX IF NOT EXISTS idx_products_company ON products(company_id);
CREATE INDEX IF NOT EXISTS idx_bot_events_company ON bot_events(company_id);
CREATE INDEX IF NOT EXISTS idx_system_users_company_id ON system_users(company_id);
CREATE INDEX IF NOT EXISTS idx_companies_plan_id ON companies(plan_id);

-- 7. SUSCRIPCIONES
CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID REFERENCES companies(id),
  plan_id UUID REFERENCES plans(id),
  status VARCHAR(50), -- active, cancelled
  current_period_end TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);