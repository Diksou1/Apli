
import { query } from './src/config/database.js';
import dotenv from 'dotenv';
dotenv.config();

async function check() {
  try {
    const res = await query("SELECT company_id, slot_id, key, value FROM settings WHERE company_id = '6098c48c-18b6-4f4d-a7bd-bcfb4c5db26b' AND key LIKE '%messenger%'");
    console.log(JSON.stringify(res.rows, null, 2));
  } catch (err) {
    console.error(err);
  } finally {
    process.exit();
  }
}

check();
