import { query } from './dist/config/database.js';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

async function checkSchema() {
  try {
    const res = await query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'messages'
    `);
    console.log('COLUMNS:', res.rows.map(r => r.column_name).join(', '));
  } catch (e) {
    console.error('ERROR:', e);
  } finally {
    process.exit();
  }
}

checkSchema();
