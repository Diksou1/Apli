import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { pool } from '../config/database.js';

const getJwtSecret = () => process.env.JWT_SECRET || 'fallback_secret_for_dev_only_change_this';

export interface AuthRequest extends Request {
  user?: any;
  slotId?: string;
}

function isArpNativeNotification(req: Request): boolean {
  const key = String(req.headers['x-arp-key'] || '').trim();
  if (!key) return false;
  const p = String(req.path || req.originalUrl || '').split('?')[0];
  return /\/arp\/notification\/?$/.test(p);
}

export const authMiddleware = async (req: AuthRequest, res: Response, next: NextFunction) => {
  let token = '';
  const authHeader = req.headers.authorization;
  
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  } else if (req.query.token) {
    token = String(req.query.token);
  }

  // Capturar Slot ID de las cabeceras (o query como fallback)
  req.slotId = (req.headers['x-slot-id'] as string) || (req.query.slotId as string) || 'slot-1';

  if (!token) {
    // ARP nativo sube con x-arp-key (app cerrada, sin JWT). El controlador valida la clave.
    if (isArpNativeNotification(req)) {
      return next();
    }
    return res.status(401).json({ error: 'No autorizado. Token requerido.' });
  }

  try {
    const decoded: any = jwt.verify(token, getJwtSecret());
    req.user = decoded;

    next();
  } catch (error) {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }
};


