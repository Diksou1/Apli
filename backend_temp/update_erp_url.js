import { query } from './src/config/database.js';

async function updateErpUrl() {
  try {
    const publicUrl = (process.env.API_PUBLIC_URL || 'http://localhost:8080').replace(/\/$/, '');
    const newUrl = `${publicUrl}/api/webhooks/bot-crm`;

    await query('UPDATE settings SET value = $1 WHERE key = $2', [newUrl, 'erp_webhook_url']);
    
    // Si no existe, insertarlo
    const check = await query('SELECT key FROM settings WHERE key = $1', ['erp_webhook_url']);
    if (check.rows.length === 0) {
      await query('INSERT INTO settings (key, value) VALUES ($1, $2)', ['erp_webhook_url', newUrl]);
    }
    
    console.log('ERP Webhook URL updated successfully to:', newUrl);
  } catch (err) {
    console.error('Error updating settings:', err);
  } finally {
    process.exit(0);
  }
}

updateErpUrl();
