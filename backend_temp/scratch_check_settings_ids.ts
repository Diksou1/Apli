
import { pool } from './src/config/database.js';

async function check() {
  try {
    const res = await pool.query("SELECT * FROM settings WHERE value IN ('17841457111577495', '714463765088903')");
    console.log('Settings:', res.rows);
  } catch (error) {
    console.error(error);
  } finally {
    process.exit(0);
  }
}

check();
