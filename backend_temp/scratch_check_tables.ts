
import { pool } from './src/config/database.js';

async function check() {
  try {
    const res = await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'");
    console.log('Tables:', res.rows.map(r => r.table_name));
  } catch (error) {
    console.error(error);
  } finally {
    process.exit(0);
  }
}

check();
