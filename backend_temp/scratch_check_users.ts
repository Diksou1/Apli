
import { pool } from './src/config/database.js';

async function check() {
  try {
    const res = await pool.query("SELECT * FROM users WHERE phone = '17841457111577495' OR id = 'da103ebb-e6d4-46a6-8387-896d0fee752a'");
    console.log('Users:', res.rows);
  } catch (error) {
    console.error(error);
  } finally {
    process.exit(0);
  }
}

check();
