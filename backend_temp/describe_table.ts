
import { query } from './src/config/database.js';
import dotenv from 'dotenv';
dotenv.config();

async function describeTable() {
    try {
        const res = await query(`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_name = 'scheduled_events';
    `);
        console.log('COLUMNS_SCHEDULED_EVENTS:', JSON.stringify(res.rows, null, 2));
    } catch (err) {
        console.error(err);
    }
}

describeTable();
