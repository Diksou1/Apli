
import { pool } from './src/config/database.js';

async function checkStatus() {
  try {
    const res = await pool.query("SELECT * FROM settings WHERE key IN ('instagram_user_access_token', 'instagram_page_id', 'instagram_business_account_id', 'meta_webhook_verify_token')");
    console.log('Instagram Settings:', res.rows);
    
    const channels = await pool.query("SELECT * FROM channels WHERE type = 'instagram'");
    console.log('Instagram Channels:', channels.rows);
  } catch (error) {
    console.error('Check failed:', error);
  } finally {
    process.exit(0);
  }
}

checkStatus();
