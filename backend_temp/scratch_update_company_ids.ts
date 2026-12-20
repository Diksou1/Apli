
import { pool } from './src/config/database.js';

async function update() {
  try {
    const res = await pool.query("UPDATE messages SET company_id = '6098c48c-18b6-4f4d-a7bd-bcfb4c5db26b' WHERE company_id IS NULL");
    console.log('Updated rows:', res.rowCount);
  } catch (error) {
    console.error(error);
  } finally {
    process.exit(0);
  }
}

update();
