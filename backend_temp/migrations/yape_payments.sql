-- ============================================================
--  Tabla: yape_payments
--  Almacena los registros de pagos Yape recibidos desde IRISIA
-- ============================================================

CREATE TABLE IF NOT EXISTS yape_payments (
  id               SERIAL       PRIMARY KEY,

  -- ID único que envía IRISIA (para deduplicación)
  unique_id        TEXT         UNIQUE,

  -- Referencia al usuario del CRM
  user_id          UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  -- Datos del pago
  full_name        TEXT         NOT NULL,
  monto            NUMERIC(10,2) NOT NULL CHECK (monto > 0),
  telefono         TEXT,

  -- Fecha/hora del pago (según IRISIA)
  payment_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

  -- Notificación original en texto plano
  raw_notification TEXT,

  -- Auditoría
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Índices para búsquedas frecuentes
CREATE INDEX IF NOT EXISTS idx_yape_payments_user_id   ON yape_payments(user_id);
CREATE INDEX IF NOT EXISTS idx_yape_payments_payment_at ON yape_payments(payment_at DESC);
CREATE INDEX IF NOT EXISTS idx_yape_payments_unique_id  ON yape_payments(unique_id);

-- Comentarios
COMMENT ON TABLE  yape_payments              IS 'Registros de pagos Yape recibidos desde la app IRISIA';
COMMENT ON COLUMN yape_payments.unique_id    IS 'ID de evento IRISIA — usado para deduplicación';
COMMENT ON COLUMN yape_payments.monto        IS 'Monto en soles (S/.)';
COMMENT ON COLUMN yape_payments.telefono     IS 'Número de celular del pagador (si IRISIA lo provee)';
