
import { query } from './src/config/database.js';
import dotenv from 'dotenv';
dotenv.config();

async function migrate() {
    try {
        console.log('Iniciando migración...');

        // Agregar columnas de multimedia a messages
        await query(`
      ALTER TABLE messages 
      ADD COLUMN IF NOT EXISTS type VARCHAR(50) DEFAULT 'text',
      ADD COLUMN IF NOT EXISTS media_url TEXT,
      ADD COLUMN IF NOT EXISTS mime_type VARCHAR(100);
    `);

        console.log('✅ Migración completada con éxito');
    } catch (err) {
        console.error('❌ Error en migración:', err);
    }
}

migrate();
