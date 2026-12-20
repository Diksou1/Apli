require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

async function main() {
  try {
    console.log("Checking duplicates...");
    const res = await pool.query(`
      SELECT company_id, name, COUNT(*)
      FROM labels
      GROUP BY company_id, name
      HAVING COUNT(*) > 1;
    `);
    
    if (res.rows.length > 0) {
      console.log("Found duplicates per company:", res.rows);
      for (const row of res.rows) {
          console.log("Deleting duplicates for", row.name, "company:", row.company_id);
          await pool.query(`
            DELETE FROM labels 
            WHERE id IN (
              SELECT id FROM labels 
              WHERE company_id = $1 AND name = $2 
              OFFSET 1
            )
          `, [row.company_id, row.name]);
      }
    } else {
      console.log("No duplicates found per company.");
    }

    console.log("Dropping labels_name_key global constraint...");
    await pool.query('ALTER TABLE labels DROP CONSTRAINT IF EXISTS labels_name_key;');
    
    console.log("Adding unique_label_per_company constraint...");
    await pool.query('ALTER TABLE labels DROP CONSTRAINT IF EXISTS unique_label_per_company;');
    await pool.query('ALTER TABLE labels ADD CONSTRAINT unique_label_per_company UNIQUE (company_id, name);');
    
    console.log("Creating index idx_labels_company_id...");
    await pool.query('CREATE INDEX IF NOT EXISTS idx_labels_company_id ON labels(company_id);');

    console.log("Database constraints updated successfully!");
  } catch(e) {
    console.error("Database error details:", e);
  } finally {
    await pool.end();
  }
}
main();
