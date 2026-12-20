const fs = require('fs');
const path = require('path');

const targetFile = path.resolve('../../BOT CRM/server/src/routes/saas.ts');
let content = fs.readFileSync(targetFile, 'utf8');

// I'll use regex just to avoid whitespace issues
const regex = /INSERT\s+INTO\s+labels\s+\(company_id,\s*name,\s*color\)\s*VALUES\s*\(\$1,\s*\$2,\s*\$3\)/g;
const replacement = "INSERT INTO labels (company_id, name, color) VALUES ($1, $2, $3) ON CONFLICT (company_id, name) DO NOTHING";

if (regex.test(content)) {
  content = content.replace(regex, replacement);
  fs.writeFileSync(targetFile, content, 'utf8');
  console.log("Successfully updated saas.ts with ON CONFLICT clause");
} else {
  console.log("Could not find the target string in saas.ts. Perhaps already updated or format mismatched.");
}
