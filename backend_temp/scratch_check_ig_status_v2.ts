
import { pool } from './src/config/database.js';

async function checkStatus() {
  try {
    const res = await pool.query("SELECT * FROM settings WHERE key LIKE 'instagram_%' OR key LIKE 'meta_%'");
    console.log('Detailed Instagram/Meta Settings:', res.rows);
  } catch (error) {
    console.error('Check failed:', error);
  } finally {
    process.exit(0);
  }
}

checkStatus();
