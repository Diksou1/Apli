import pkg from 'pg';
const { Client } = pkg;
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

/**
 * Script para limpiar referencias hardcodeadas a localhost:3001 en la base de datos
 * y convertirlas en rutas relativas que el CRM pueda resolver dinámicamente.
 */
async function sanitize() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
        console.error('❌ DATABASE_URL no está definida en el .env');
        process.exit(1);
    }

    const client = new Client({ 
        connectionString,
        ssl: connectionString.includes('neon.tech') ? { rejectUnauthorized: false } : false
    });

    try {
        await client.connect();
        console.log('🚀 Conectado a la base de datos. Iniciando limpieza...');

        // 1. Limpiar tabla de mensajes
        const msgRes = await client.query(`
            UPDATE messages 
            SET media_url = REPLACE(media_url, 'http://localhost:3001', '')
            WHERE media_url LIKE '%localhost:3001%'
            RETURNING id;
        `);
        console.log(`✅ Mensajes actualizados: ${msgRes.rowCount}`);

        // 2. Limpiar tabla de usuarios (avatars)
        const userRes = await client.query(`
            UPDATE users 
            SET avatar_url = REPLACE(avatar_url, 'http://localhost:3001', '')
            WHERE avatar_url LIKE '%localhost:3001%'
            RETURNING id;
        `);
        console.log(`✅ Usuarios actualizados: ${userRes.rowCount}`);

        // 3. Limpiar tabla de settings
        const settingsRes = await client.query(`
            UPDATE settings 
            SET value = REPLACE(value, 'http://localhost:3001', '')
            WHERE value LIKE '%localhost:3001%'
            RETURNING key;
        `);
        console.log(`✅ Configuraciones actualizadas: ${settingsRes.rowCount}`);

        console.log('✨ Proceso de sanitización completado con éxito.');
    } catch (err) {
        console.error('❌ Error durante la sanitización:', err);
    } finally {
        await client.end();
        process.exit(0);
    }
}

sanitize();
