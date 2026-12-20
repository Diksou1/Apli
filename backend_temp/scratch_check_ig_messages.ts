
import { pool } from './src/config/database.js';

async function checkMessages() {
  try {
    const res = await pool.query(`
      SELECT m.*, u.phone, u.channel 
      FROM messages m 
      JOIN users u ON m.user_id = u.id 
      WHERE u.channel = 'instagram' 
      ORDER BY m.timestamp DESC 
      LIMIT 10
    `);
    console.log('Recent Instagram Messages:', res.rows);
  } catch (error) {
    console.error('Check failed:', error);
  } finally {
    process.exit(0);
  }
}

checkMessages();
