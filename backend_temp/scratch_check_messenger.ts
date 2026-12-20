
import { pool } from './src/config/database.js';

async function check() {
  try {
    const res = await pool.query("SELECT * FROM settings WHERE key LIKE 'messenger_%'");
    console.log('Messenger Settings:', res.rows);
  } catch (error) {
    console.error(error);
  } finally {
    process.exit(0);
  }
}

check();
