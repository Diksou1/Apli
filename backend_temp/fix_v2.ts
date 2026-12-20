import { query } from './src/config/database.js';
import { logger } from './src/utils/logger.js';

async function fixDatabase() {
    try {
        logger.info('Iniciando corrección de base de datos...');

        // 1. Agregar columna file_name a la tabla messages si no existe
        await query(`
      ALTER TABLE messages 
      ADD COLUMN IF NOT EXISTS file_name VARCHAR(255);
    `);
        logger.info('Columna file_name verificada/agregada a messages');

        // 1.5 Dropear la vista que depende de las columnas
        await query(`DROP VIEW IF EXISTS conversations_summary;`);
        logger.info('Vista conversations_summary dropeada temporalmente');

        // 2. Cambiar tipos de datos de TIMESTAMP a TIMESTAMPTZ para manejo de zonas horarias
        // Tabla: users
        await query(`ALTER TABLE users ALTER COLUMN last_seen TYPE TIMESTAMPTZ;`);
        await query(`ALTER TABLE users ALTER COLUMN created_at TYPE TIMESTAMPTZ;`);
        await query(`ALTER TABLE users ALTER COLUMN updated_at TYPE TIMESTAMPTZ;`);

        // Tabla: messages
        await query(`ALTER TABLE messages ALTER COLUMN timestamp TYPE TIMESTAMPTZ;`);
        await query(`ALTER TABLE messages ALTER COLUMN created_at TYPE TIMESTAMPTZ;`);

        // Tabla: message_status
        await query(`ALTER TABLE message_status ALTER COLUMN timestamp TYPE TIMESTAMPTZ;`);
        await query(`ALTER TABLE message_status ALTER COLUMN created_at TYPE TIMESTAMPTZ;`);

        // Tabla: settings
        await query(`ALTER TABLE settings ALTER COLUMN updated_at TYPE TIMESTAMPTZ;`);

        logger.info('Tipos de datos actualizados a TIMESTAMPTZ para soporte de zonas horarias');

        // 3. Establecer la zona horaria a Lima por defecto en la base de datos
        // Nota: neondb es el nombre por defecto en Neon
        await query(`ALTER DATABASE neondb SET timezone TO 'America/Lima';`);
        await query(`SET timezone TO 'America/Lima';`);
        logger.info('Zona horaria establecida a America/Lima');

        // 3.5 Recrear la vista
        await query(`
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
    `);
        logger.info('Vista conversations_summary recreada');

        logger.info('Corrección de base de datos finalizada con éxito');
        process.exit(0);
    } catch (error) {
        logger.error('Error al corregir la base de datos:', error);
        process.exit(1);
    }
}

fixDatabase();
