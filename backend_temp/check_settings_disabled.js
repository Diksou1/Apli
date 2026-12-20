
import { query } from './src/config/database.js';

async function check() {
  const res = await query("SELECT * FROM settings WHERE key = 'whatsapp_disabled'");
  console.log(JSON.stringify(res.rows, null, 2));
  process.exit(0);
}

check();
