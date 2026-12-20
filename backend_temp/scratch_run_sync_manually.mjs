import pkg from 'pg';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import axios from 'axios';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });
const { Pool } = pkg;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

const companyId = 'f50af455-c87d-4927-884d-1b020ea37edb';
const firebaseApiKey = 'AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA';
const projectId = 'cubic-9dfb1';

async function runSync() {
  console.log(`Starting manual sync for ${companyId}...`);
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/companies/${companyId}/products?key=${firebaseApiKey}`;
  
  try {
    const response = await axios.get(url);
    const documents = response.data.documents || [];
    console.log(`Found ${documents.length} products in Firestore.`);
    
    for (const doc of documents) {
      const fields = doc.fields;
      const name = fields.nombre?.stringValue || '';
      const externalId = doc.name.split('/').pop();
      console.log(`Processing ${name} (ID: ${externalId})...`);
      
      const stock = parseInt(fields.stock?.integerValue || '0', 10);
      const category = fields.categoria?.stringValue || 'General';
      const description = fields.descripcion?.stringValue || '';
      
      // Simular guardado
      try {
        const queryText = `
          INSERT INTO products (
            company_id, name, description, stock, category, 
            external_id, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, NOW())
          ON CONFLICT (external_id) DO UPDATE SET
            name = EXCLUDED.name,
            updated_at = NOW()
          RETURNING id
        `;
        const res = await pool.query(queryText, [companyId, name, description, stock, category, externalId]);
        console.log(`Saved product. Local ID: ${res.rows[0].id}`);
      } catch (dbErr) {
        console.error('Database Error:', dbErr.message);
      }
    }
  } catch (err) {
    console.error('Sync Error:', err.message);
  } finally {
    await pool.end();
  }
}

runSync();
