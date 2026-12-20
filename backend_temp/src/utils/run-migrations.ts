import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool, query } from '../config/database.js';
import { logger } from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runMigrations() {
    try {
        logger.info('Iniciando migraciones...');

        const migrationsDir = path.join(__dirname, '../../migrations');
        const migrationFiles = fs
          .readdirSync(migrationsDir)
          .filter((f) => f.endsWith('.sql'))
          .sort(); // Ejecuta 001, 002, 003, etc.

        for (const file of migrationFiles) {
          const migrationPath = path.join(migrationsDir, file);
          const sql = fs.readFileSync(migrationPath, 'utf8');
          logger.info(`Ejecutando migración: ${file}`);
          // Nota: pooled query ejecuta todo el string como una sola transacción si es posible
          await pool.query(sql);
        }

        logger.info('✅ Migraciones completadas con éxito');
        process.exit(0);
    } catch (error) {
        logger.error('❌ Error ejecutando migraciones:', error);
        process.exit(1);
    }
}

runMigrations();
