import { query } from './src/config/database.js';
async function check() {
  try {
    console.log('--- Constraints ---');
    const res = await query("SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'settings'::regclass");
    console.log(JSON.stringify(res.rows, null, 2));
    console.log('--- Indexes ---');
    const indexes = await query("SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'settings'");
    console.log(JSON.stringify(indexes.rows, null, 2));
  } catch (e) {
    console.error(e);
  } finally {
    process.exit();
  }
}
check();
