import { sendSMS } from './src/services/twilioService.js';
import { SettingsModel } from './src/models/Settings.js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

async function testSend() {
  const result = await sendSMS('+51984530905', 'Prueba de CRM Twilio');
  console.log('Resultado:', result);
}

testSend().catch(console.error);
