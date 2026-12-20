import { UserModel } from './src/models/User.js';
import { MessageModel } from './src/models/Message.js';
import { SettingsModel } from './src/models/Settings.js';
import { logger } from './src/utils/logger.js';

async function test() {
  try {
    console.log('--- INICIANDO TEST DESDE ARCHIVO ---');
    
    // Actualizar URL
    await SettingsModel.set('erp_webhook_url', 'https://cherilyn-untruckled-tiesha.ngrok-free.dev/api/webhooks/bot-crm');
    
    const user = await UserModel.findOrCreate({
      phone: '51999888777',
      name: 'Cliente Test ERP',
      channel: 'whatsapp'
    });
    
    console.log('Enviando mensaje...');
    const message = await MessageModel.create({
      user_id: user.id,
      sender: 'user',
      text: 'CONFIRMACIÓN FINAL: Este mensaje debe llegar al Blueprint de Cerebro a través de ngrok.',
      timestamp: new Date()
    });
    
    console.log('--- TEST COMPLETADO CON ÉXITO ---');
    process.exit(0);
  } catch (err) {
    console.error('Error en test:', err);
    process.exit(1);
  }
}

test();
