import { query } from './src/config/database.js';
async function test() {
  try {
    const res = await query(
      `INSERT INTO settings (key, value, description)
       VALUES ('test_key', 'test_value', 'test_desc')
       ON CONFLICT (key) 
       DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
       RETURNING *`
    );
    console.log('Success:', res.rows[0]);
  } catch (e) {
    console.error('FAILED:', e.message);
  } finally {
    process.exit();
  }
}
test();
