
import { query } from './src/config/database.js';
import dotenv from 'dotenv';
dotenv.config();

async function check() {
  try {
    const res = await query("SELECT company_id, slot_id, key, value FROM settings WHERE company_id = 'f50af455-c87d-4927-884d-1b020ea37edb' AND key LIKE '%messenger%'");
    console.log(JSON.stringify(res.rows, null, 2));
  } catch (err) {
    console.error(err);
  } finally {
    process.exit();
  }
}

check();
