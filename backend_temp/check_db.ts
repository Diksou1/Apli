import { pool } from './src/config/database.js';

async function checkDb() {
    const users = await pool.query('SELECT * FROM users');
    const messages = await pool.query('SELECT * FROM messages');
    const settings = await pool.query('SELECT * FROM settings');

    console.log('Users:', users.rows);
    console.log('Messages:', messages.rows);
    console.log('Settings:', settings.rows);

    process.exit(0);
}

checkDb();
