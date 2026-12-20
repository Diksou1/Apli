import { Router } from 'express';
import { telegramWebhook } from '../controllers/telegramController.js';

const router = Router();

// Telegram webhooks son POST JSON.
router.post('/', telegramWebhook);

export default router;

