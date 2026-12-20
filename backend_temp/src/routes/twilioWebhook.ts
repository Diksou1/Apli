import { Router } from 'express';
import { handleTwilioWebhook } from '../controllers/twilioWebhookController.js';

const router = Router();

// Twilio envía POST con x-www-form-urlencoded
router.post('/', handleTwilioWebhook);

export default router;
