-- ============================================
-- TABLAS PARA ETIQUETAS (LABELS)
-- ============================================

-- Tabla de etiquetas maestras
CREATE TABLE IF NOT EXISTS labels (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(100) NOT NULL UNIQUE,
  color VARCHAR(50) DEFAULT '#00A884', -- Verde WhatsApp por defecto
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Relación muchos a muchos entre usuarios y etiquetas
-- Aunque 'users' tiene un campo TEXT[] 'tags', usaremos esta tabla para mayor integridad
CREATE TABLE IF NOT EXISTS user_labels (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label_id UUID NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, label_id)
);

-- Trigger para actualizar updated_at en labels
CREATE TRIGGER update_labels_updated_at BEFORE UPDATE ON labels
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Insertar algunas etiquetas de ejemplo similares a WhatsApp Business
INSERT INTO labels (name, color) VALUES
  ('Nuevo cliente', '#00A884'),
  ('Nuevo pedido', '#F3BC1D'),
  ('Pago pendiente', '#FF7D00'),
  ('Pagado', '#D3EDFF'),
  ('Pedido finalizado', '#A6A6A6')
ON CONFLICT (name) DO NOTHING;
