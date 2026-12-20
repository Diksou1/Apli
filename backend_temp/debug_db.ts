
import { query } from './src/config/database.js';
import dotenv from 'dotenv';
dotenv.config();

async function debug() {
    try {
        const users = await query('SELECT * FROM users');
        console.log('USERS:', JSON.stringify(users.rows, null, 2));

        const messages = await query('SELECT * FROM messages ORDER BY timestamp DESC LIMIT 5');
        console.log('LAST 5 MESSAGES:', JSON.stringify(messages.rows, null, 2));
    } catch (err) {
        console.error(err);
    }
}

debug();
