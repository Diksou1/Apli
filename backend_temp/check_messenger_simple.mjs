
import { query } from './dist/config/database.js';

async function run() {
  try {
    const r = await query("SELECT key, value FROM settings WHERE key LIKE 'messenger_%' OR key LIKE 'whatsapp_%' OR key LIKE 'meta_%'");
    console.log("MESSENGER_DB_SETTINGS_START");
    console.log(JSON.stringify(r.rows, null, 2));
    console.log("MESSENGER_DB_SETTINGS_END");
  } catch (e) {
    console.error(e);
  } finally {
    process.exit(0);
  }
}
run();
