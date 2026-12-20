import pkg from 'pg';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';

const { Pool } = pkg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function run() {
  try {
    const sqlPath = path.join(__dirname, 'migrations', '005_saas_multiempresa.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    
    console.log('Running 005_saas_multiempresa.sql...');
    await pool.query(sql);
    console.log('Migration successful!');
  } catch (err) {
    console.error('Error running migration:', err);
  } finally {
    await pool.end();
  }
}

run();
