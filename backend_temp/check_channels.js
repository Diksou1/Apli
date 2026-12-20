
import { query } from './src/config/database.js';

async function check() {
  const res = await query('SELECT id, type, external_id, name, slot_id, status FROM channels');
  console.log(JSON.stringify(res.rows, null, 2));
  process.exit(0);
}

check();
