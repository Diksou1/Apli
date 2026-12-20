
import pkg from 'pg';
const { Pool } = pkg;
import dotenv from 'dotenv';
dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function check() {
  const res = await pool.query("SELECT * FROM settings WHERE key LIKE 'twilio%'");
  console.log(JSON.stringify(res.rows, null, 2));
}

check().catch(console.error).finally(() => pool.end());
