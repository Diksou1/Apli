import { pool } from './src/config/database.js';

async function checkMessages() {
    try {
        const result = await pool.query(`
            SELECT m.*, u.name 
            FROM messages m 
            JOIN users u ON m.user_id = u.id 
            ORDER BY m.created_at DESC 
            LIMIT 10
        `);
        console.log('Last 10 messages:');
        result.rows.forEach(msg => {
            console.log(`ID: ${msg.id}, Sender: ${msg.sender}, Type: ${msg.type}, Status: ${msg.status}, WA_ID: ${msg.whatsapp_message_id}, User: ${msg.name}`);
        });
        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

checkMessages();
