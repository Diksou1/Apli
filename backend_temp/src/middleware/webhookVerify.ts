/**
 * Middleware para verificar la firma de los webhooks de Meta
 * Meta envía un hash SHA256 en el header X-Hub-Signature-256
 */
import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { logger } from '../utils/logger.js';
import { getWhatsAppRuntimeConfig } from '../services/whatsappConfigService.js';

/**
 * Verifica la firma del webhook de Meta
 * Meta usa HMAC SHA256 con el App Secret
 */
export const verifyWebhookSignature = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const signature = req.headers['x-hub-signature-256'] as string;
    
    if (!signature) {
      logger.warn('Webhook sin firma', { headers: req.headers });
      res.status(401).json({ error: 'Missing signature' });
      return;
    }

    // Meta envía la firma como "sha256=HASH"
    const hash = signature.replace('sha256=', '');
    
    // Calcular el hash esperado usando el rawBody si está disponible
    const payload = (req as any).rawBody ? (req as any).rawBody : JSON.stringify(req.body);
    const cfg = await getWhatsAppRuntimeConfig();
    const expectedHash = crypto
      .createHmac('sha256', cfg.appSecret)
      .update(payload)
      .digest('hex');

    // Comparar hashes (timing-safe comparison)
    const isValid = crypto.timingSafeEqual(
      Buffer.from(hash, 'hex'),
      Buffer.from(expectedHash, 'hex')
    );

    if (!isValid) {
      logger.warn('Firma de webhook inválida', {
        received: hash.substring(0, 10) + '...',
        expected: expectedHash.substring(0, 10) + '...',
      });
      res.status(401).json({ error: 'Invalid signature' });
      return;
    }

    logger.debug('Firma de webhook verificada correctamente');
    next();
  } catch (error) {
    logger.error('Error al verificar firma de webhook', error);
    res.status(500).json({ error: 'Signature verification failed' });
  }
};

