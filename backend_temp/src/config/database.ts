/**
 * Configuración de conexión a PostgreSQL
 */
import pg from 'pg';
import dotenv from 'dotenv';
import path from 'path';
import { SERVER_ROOT } from '../serverRoot.js';

dotenv.config({ path: path.join(SERVER_ROOT, '.env') });

const { Pool } = pg;

// Crear pool de conexiones
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error('❌ ERROR FATAL: DATABASE_URL no está definida en el entorno.');
}

export const pool = new Pool({
  connectionString: connectionString,
  // Forzamos SSL para Neon/Supabase
  ssl: connectionString?.includes('localhost') ? false : { rejectUnauthorized: false },
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 12000,
});

// Función para probar la conexión
export const testConnection = async (): Promise<boolean> => {
  const attempts = 4;
  const delayMs = 2000;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const client = await pool.connect();
      await client.query('SELECT NOW()');
      client.release();
      console.log('✅ Conexión a PostgreSQL exitosa');
      return true;
    } catch (error) {
      console.error(`❌ Error conectando a PostgreSQL (intento ${attempt}/${attempts}):`, error);
      if (attempt < attempts) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  return false;
};

// Función para ejecutar queries
export const query = async (text: string, params?: any[]) => {
  const start = Date.now();
  try {
    const res = await pool.query(text, params);
    const duration = Date.now() - start;
    console.log('Query ejecutada', {
      text,
      duration,
      rows: res.rowCount,
      result: text.includes('COUNT') ? res.rows[0] : '...'
    });
    return res;
  } catch (error) {
    console.error('Error en query:', { text, error });
    throw error;
  }
};

