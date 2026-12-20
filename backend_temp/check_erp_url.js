import { query } from './src/config/database.js';

async function checkSettings() {
  try {
    const result = await query('SELECT key, value FROM settings WHERE key = $1', ['erp_webhook_url']);
    console.log('ERP Webhook URL in database:', result.rows[0]?.value);
  } catch (err) {
    console.error('Error checking settings:', err);
  } finally {
    process.exit(0);
  }
}

checkSettings();
