import pkg from 'pg';
import dotenv from 'dotenv';
import path from 'path';
import bcrypt from 'bcrypt';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });
const { Pool } = pkg;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function run() {
  try {
    const passwordHash = await bcrypt.hash('Dikson@123', 10);
    await pool.query('UPDATE system_users SET password_hash = $1 WHERE email = $2', [
      passwordHash, 'acunajeampier970@gmail.com'
    ]);
    console.log('Password reset a Dikson@123 para acunajeampier970@gmail.com');
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
}
run();
