/**
 * Metadatos Gmail (internalDate + subject) para mostrar hora real y asunto real en CRM.
 */
import { Request, Response } from 'express';
import { getGmailMessageMetadata as getGmailMessageMetadataService } from '../services/gmailService.js';
import { logger } from '../utils/logger.js';

export const getGmailMessageMetadata = async (req: Request, res: Response): Promise<void> => {
  try {
    const { messageId } = req.params;
    if (!messageId) {
      res.status(400).json({ error: 'messageId requerido' });
      return;
    }
    const meta = await getGmailMessageMetadataService(messageId);
    res.json({
      internalDateMs: meta.internalDateMs,
      subject: meta.subject || '',
      threadId: meta.threadId || '',
    });
  } catch (e: any) {
    const msg = e?.response?.data?.error?.message || e?.message || String(e);
    logger.warn('gmail metadata', { messageId: req.params.messageId, msg });
    res.status(502).json({ error: msg });
  }
};
