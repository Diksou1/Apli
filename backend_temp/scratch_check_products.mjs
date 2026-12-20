import pkg from 'pg';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });
const { Pool } = pkg;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

const companyId = 'f50af455-c87d-4927-884d-1b020ea37edb';

async function checkProducts() {
  try {
    const res = await pool.query('SELECT * FROM products WHERE company_id = $1', [companyId]);
    console.log(`Found ${res.rows.length} products for company ${companyId}`);
    console.log(JSON.stringify(res.rows, null, 2));
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
}
checkProducts();
