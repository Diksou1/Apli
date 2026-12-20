
import { pool } from './src/config/database.js';

async function check() {
  try {
    const res = await pool.query("SELECT * FROM settings WHERE key = 'whatsapp_verify_token'");
    console.log('Verify Token in DB:', res.rows);
  } catch (error) {
    console.error('Check failed:', error);
  } finally {
    process.exit(0);
  }
}

check();
