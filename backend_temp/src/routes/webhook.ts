/**
 * Rutas para webhooks de WhatsApp
 */
import { Router } from 'express';
import { verifyWebhook, handleWebhook } from '../controllers/webhookController.js';
import { verifyWebhookSignature } from '../middleware/webhookVerify.js';

const router = Router();

// GET: Verificación del webhook (Meta lo llama para verificar)
router.get('/', verifyWebhook);

// POST: Recibir eventos de WhatsApp (mensajes, estados, etc.)
// Solo verificar firma en producción o cuando esté configurado
router.post(
  '/',
  handleWebhook
);

export default router;

