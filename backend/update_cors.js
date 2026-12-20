const fs = require('fs');
const path = require('path');

const targetFile = path.resolve('../../BOT CRM/server/.env');
let content = fs.readFileSync(targetFile, 'utf8');

// Buscamos la linea CORS_ORIGIN y le añadimos tu app
const corsLine = "CORS_ORIGIN=http://localhost:3000,http://localhost:3005,http://localhost:5173";
const targetCorsRegex = /CORS_ORIGIN=.*/g;

if (targetCorsRegex.test(content)) {
  content = content.replace(targetCorsRegex, "CORS_ORIGIN=http://localhost:3000,http://localhost:3005,http://localhost:5173,https://cubic-9dfb1.web.app");
  fs.writeFileSync(targetFile, content, 'utf8');
  console.log("CORS updated successfully!");
} else {
  console.log("Could not find CORS_ORIGIN");
}
