/**
 * Controlador para recibir pagos de Yape desde la app IRISIA
 */
import { Request, Response } from 'express';
import { UserModel } from '../models/User.js';
import { MessageModel } from '../models/Message.js';
import { OutboundWebhookService } from '../services/outboundWebhookService.js';
import { logger } from '../utils/logger.js';
import { query } from '../config/database.js';

interface IrisiaPayload {
  uniqueId?: string;
  nombres_apellidos?: string;
  monto?: number;
  fecha_hora?: string;
  raw?: string;
  timestamp?: number;
  telefono?: string;
  nombre?: string;
  apellido?: string;
}

function getIrisiaExpectedKey(): string {
  return String(process.env.IRISIA_INGEST_KEY || process.env.IRISIA_KEY || process.env.YAPE_INGEST_KEY || '').trim();
}

function getIrisiaProvidedKey(req: Request): string {
  const headerKey = String(req.get('x-irisia-key') || req.get('x-irisia_key') || '').trim();
  if (headerKey) return headerKey;
  const auth = String(req.get('authorization') || '').trim();
  const m = auth.match(/^Bearer\s+(.+)$/i);
  return (m?.[1] || '').trim();
}

function isAuthorizedIrisia(req: Request): boolean {
  const expected = getIrisiaExpectedKey();
  if (!expected) return true;
  const provided = getIrisiaProvidedKey(req);
  return !!provided && provided === expected;
}

function buildVirtualPhone(payload: IrisiaPayload): string {
  if (payload.telefono) {
    const digits = payload.telefono.replace(/\D/g, '');
    return digits.startsWith('51') ? digits : `51${digits}`;
  }
  return `yape_${payload.uniqueId || Date.now()}`;
}

function buildFullName(payload: IrisiaPayload): string {
  if (payload.nombres_apellidos?.trim()) return payload.nombres_apellidos.trim();
  const parts = [payload.nombre, payload.apellido].filter(Boolean);
  return parts.join(' ') || 'Cliente Yape';
}

const _seenIds = new Set<string>();
const _seenOrder: string[] = [];
const MAX_SEEN = 500;

function alreadyProcessed(uid: string): boolean { return _seenIds.has(uid); }
function markAsProcessed(uid: string): void {
  if (_seenIds.has(uid)) return;
  _seenIds.add(uid);
  _seenOrder.push(uid);
  if (_seenOrder.length > MAX_SEEN) _seenIds.delete(_seenOrder.shift()!);
}

export const handleYapePayment = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!isAuthorizedIrisia(req)) return void res.status(401).json({ status: 'error', message: 'Unauthorized' });
    const payload = req.body as IrisiaPayload;
    const validation = validatePayload(payload);
    if (!validation.ok) return void res.status(400).json({ status: 'error', message: validation.reason });

    if (payload.uniqueId) {
      if (alreadyProcessed(payload.uniqueId)) return void res.status(409).json({ status: 'duplicate' });
      try {
        const dup = await query('SELECT 1 FROM messages WHERE whatsapp_message_id = $1 LIMIT 1', [`yape_${payload.uniqueId}`]);
        if (dup?.rows?.length) return void res.status(409).json({ status: 'duplicate' });
      } catch {}
      markAsProcessed(payload.uniqueId);
    }

    const fullName = buildFullName(payload), phone = buildVirtualPhone(payload), monto = Number(payload.monto);
    const paymentAt = payload.fecha_hora ? new Date(payload.fecha_hora.replace(' ', 'T')) : payload.timestamp ? new Date(payload.timestamp) : new Date();

    let user = await UserModel.findByPhone(phone, 'yape');
    if (!user) {
      user = await UserModel.create({ phone, channel: 'yape', name: fullName, status: 'Customer', kanban_status: 'paid', is_bot_enabled: false });
    } else {
      await UserModel.update(user.id, { name: fullName, kanban_status: 'paid', status: 'Customer' });
      await UserModel.updateLastSeen(user.id);
    }

    const internalText = `💚 *Pago Yape recibido*\n👤 Cliente: ${fullName}\n💰 Monto: S/. ${monto.toFixed(2)}\n📅 Fecha: ${payload.fecha_hora || paymentAt.toLocaleString('es-PE')}`;
    let savedMessage = await MessageModel.create({ user_id: user.id, whatsapp_message_id: `yape_${payload.uniqueId || Date.now()}`, sender: 'user', type: 'text', text: internalText, status: 'delivered', timestamp: paymentAt });

    await upsertYapePayment({ uniqueId: payload.uniqueId, userId: user.id, fullName, monto, paymentAt, raw: payload.raw, telefono: payload.telefono });
    OutboundWebhookService.forwardMessage(savedMessage).catch(() => {});

    res.status(200).json({ status: 'ok', userId: user.id });
  } catch (error: any) { res.status(500).json({ status: 'error' }); }
};

function validatePayload(p: IrisiaPayload): { ok: boolean; reason?: string } {
  if (!p.uniqueId?.trim()) return { ok: false, reason: 'uniqueId requerido' };
  if (!(p.nombres_apellidos?.trim() || (p.nombre && p.apellido))) return { ok: false, reason: 'nombre requerido' };
  if (!p.monto || isNaN(Number(p.monto)) || Number(p.monto) <= 0) return { ok: false, reason: 'monto requerido' };
  return { ok: true };
}

async function upsertYapePayment(data: any): Promise<void> {
  try {
    await query(`INSERT INTO yape_payments (unique_id, user_id, full_name, monto, telefono, payment_at, raw_notification) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (unique_id) DO UPDATE SET monto = EXCLUDED.monto, payment_at = EXCLUDED.payment_at`, [data.uniqueId || null, data.userId, data.fullName, data.monto, data.telefono || null, data.paymentAt, data.raw || null]);
  } catch {}
}
