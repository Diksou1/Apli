
import { pool } from './src/config/database.js';

async function check() {
  try {
    const res = await pool.query("SELECT * FROM settings WHERE key = 'instagram_user_access_token'");
    console.log('Token:', res.rows[0]);
  } catch (error) {
    console.error(error);
  } finally {
    process.exit(0);
  }
}

check();
