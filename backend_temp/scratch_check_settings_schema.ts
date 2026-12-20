
import { query } from './src/config/database.js';
import dotenv from 'dotenv';
dotenv.config();

async function check() {
  try {
    const res = await query("SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'settings'::regclass");
    console.log(JSON.stringify(res.rows, null, 2));
    
    const indexRes = await query("SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'settings'");
    console.log(JSON.stringify(indexRes.rows, null, 2));
  } catch (err) {
    console.error(err);
  } finally {
    process.exit();
  }
}

check();
