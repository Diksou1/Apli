
import { pool } from './src/config/database.js';

async function check() {
  try {
    const res = await pool.query("SELECT * FROM messages WHERE created_at >= '2026-04-26T00:00:00Z'");
    console.log('Messages today:', res.rows);
  } catch (error) {
    console.error(error);
  } finally {
    process.exit(0);
  }
}

check();
