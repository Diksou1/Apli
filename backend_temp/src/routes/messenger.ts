import { Router } from 'express';
import {
  startOAuth,
  oauthCallback,
  getStatus,
  disconnect,
  saveManualConnection,
} from '../controllers/messengerOAuthController.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();

// OAuth login y status requieren auth (para saber qué empresa es)
router.get('/oauth/login', authMiddleware, startOAuth);
router.get('/status', authMiddleware, getStatus);
router.post('/disconnect', authMiddleware, disconnect);
router.post('/connection/manual', authMiddleware, saveManualConnection);

// El callback lo llama Meta sin token, el controlador usa el state para recuperar la empresa
router.get('/oauth/callback', oauthCallback);

export default router;
