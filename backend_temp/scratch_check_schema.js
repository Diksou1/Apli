import { query } from './src/config/database.js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

async function checkSchema() {
  try {
    const res = await query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'messages' 
      AND column_name = 'file_hash'
    `);
    if (res.rows.length > 0) {
      console.log('COLUMN_EXISTS');
    } else {
      console.log('COLUMN_MISSING');
    }
  } catch (e) {
    console.error(e);
  } finally {
    process.exit();
  }
}

checkSchema();
