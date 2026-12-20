import { Router } from 'express';
import {
  startOAuth,
  oauthCallback,
  getMeta,
  getStatus,
  disconnect,
  debugConnection,
  saveMetaCredentials,
  saveManualConnection,
} from '../controllers/instagramOAuthController.js';

const router = Router();

router.get('/meta', getMeta);
router.post('/credentials', saveMetaCredentials);
router.post('/connection/manual', saveManualConnection);
router.get('/oauth/login', startOAuth);
router.get('/oauth/callback', oauthCallback);
router.get('/status', getStatus);
router.post('/disconnect', disconnect);
router.get('/debug', debugConnection);

export default router;
