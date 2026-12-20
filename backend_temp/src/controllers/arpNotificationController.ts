/**
 * ARP: notificaciones Yape del celular del dueño (app Android).
 *  POST /api/arp/device-key    (JWT dueño)
 *  POST /api/arp/notification  (JWT o x-arp-key) — ruta pública, el auth no debe bloquearla.
 */
import axios from 'axios';
import jwt from 'jsonwebtoken';
import { Request, Response } from 'express';
import { query } from '../config/database.js';
import { logger } from '../utils/logger.js';
import { SettingsModel } from '../models/Settings.js';
import { parseYapeNotification, buildNotificationUniqueId, formatSolesChat } from '../utils/yapeNotificationParser.js';
import {
  saveNotification,
  reconcilePendingCaptures,
  getOrCreateDeviceKey,
  companyForDeviceKey,
  paymentDateKey,
} from '../services/arpRegistryService.js';
import { resolveErpStoreId } from '../services/erpIdResolver.js';

const DEFAULT_PROJECT = process.env.FIREBASE_PROJECT_ID || 'cubic-9dfb1';
const OWNER_ROLES = new Set(['owner', 'superadmin', 'super_admin', 'dueño', 'dueno', 'admin']);

function decodeJwt(req: Request) {
  const h = String(req.headers.authorization || '');
  if (!h.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(h.slice(7), process.env.JWT_SECRET || 'fallback_secret_for_dev_only_change_this') as any;
  } catch {
    return null;
  }
}

async function mirrorToFirestore(erpCompanyId, crmCompanyId, rec) {
  let apiKey = process.env.FIREBASE_API_KEY || '';
  let projectId = DEFAULT_PROJECT;
  try {
    const [k, p] = await Promise.all([
      SettingsModel.get('firebase_api_key', crmCompanyId || undefined, 'slot-1'),
      SettingsModel.get('erp_project_id', crmCompanyId || undefined, 'slot-1'),
    ]);
    if (k) apiKey = k;
    if (p) projectId = p;
  } catch { /* defaults */ }
  if (!apiKey) return;

  const fields: any = {
    uniqueId: { stringValue: rec.uniqueId },
    fullName: { stringValue: rec.fullName || '' },
    monto: { doubleValue: Number(rec.monto) },
    paymentAt: { stringValue: new Date(rec.paymentAt).toISOString() },
    rawNotification: { stringValue: String(rec.rawText || '').slice(0, 2000) },
    source: { stringValue: 'arp-android' },
    createdAt: { timestampValue: new Date().toISOString() },
  };
  fields.codigoSeguridad = rec.codigoSeguridad ? { stringValue: rec.codigoSeguridad } : { nullValue: null };
  fields.telefono = rec.telefono ? { stringValue: rec.telefono } : { nullValue: null };
  if (rec.numeroOperacion) fields.numeroOperacion = { stringValue: rec.numeroOperacion };

  const url =
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/` +
    `companies/${encodeURIComponent(erpCompanyId)}/arp_payments/${encodeURIComponent(rec.uniqueId)}?key=${apiKey}`;
  await axios.patch(url, { fields }, { timeout: 10000 });
}

async function notifyCustomerVerified(capture, notification) {
  try {
    if (!capture.whatsapp_user_id) return;
    const u = (await query(`SELECT id, phone, channel, company_id, slot_id FROM users WHERE id = $1`, [capture.whatsapp_user_id])).rows[0];
    if (!u || !u.phone || (u.channel && u.channel !== 'whatsapp')) return;
    const slotId = u.slot_id || 'slot-1';
    const companyId = u.company_id || notification.crmCompanyId;
    const text = `✅ Pago verificado: S/ ${formatSolesChat(notification.monto)} recibido. ¡Gracias!`;
    const { getWhatsAppService } = await import('../services/whatsappService.js');
    const { MessageModel } = await import('../models/Message.js');
    const wa = await getWhatsAppService(companyId, slotId);
    const messageId = await wa.sendTextMessage(u.phone, text);
    await MessageModel.create({
      user_id: u.id,
      whatsapp_message_id: messageId,
      sender: 'bot',
      text,
      status: 'sent',
      timestamp: new Date(),
      company_id: companyId,
      slot_id: slotId,
    });
  } catch (err: any) {
    logger.warn('arp: no se pudo avisar al cliente del pago verificado', err?.message || err);
  }
}

export const handleArpDeviceKey = async (req: Request, res: Response): Promise<void> => {
  const user = decodeJwt(req);
  if (!user?.company_id) {
    res.status(401).json({ ok: false, error: 'Token requerido' });
    return;
  }
  if (!OWNER_ROLES.has(String(user.role || '').toLowerCase())) {
    res.status(403).json({ ok: false, error: 'Solo el dueño' });
    return;
  }
  try {
    const deviceKey = await getOrCreateDeviceKey(user.company_id);
    res.json({ ok: true, deviceKey });
  } catch (err) {
    logger.error('arp device-key error', err);
    res.status(500).json({ ok: false });
  }
};

export const handleArpNotification = async (req: Request, res: Response): Promise<void> => {
  try {
    let crmCompanyId: string | null = null;
    const user = decodeJwt(req);
    if (user?.company_id) crmCompanyId = String(user.company_id);
    if (!crmCompanyId) crmCompanyId = await companyForDeviceKey(String(req.headers['x-arp-key'] || ''));
    if (!crmCompanyId) {
      res.status(401).json({ ok: false, error: 'No autorizado' });
      return;
    }

    const body = req.body || {};
    const raw = String(body.raw || body.text || '').trim();
    if (!raw) {
      res.status(400).json({ ok: false, error: 'raw requerido' });
      return;
    }

    const parsed = parseYapeNotification(raw);
    const d: any = parsed.data || {};
    if (!d.monto || d.monto <= 0) {
      res.status(200).json({ ok: false, ignored: true, reason: 'sin monto' });
      return;
    }

    const postedMs = Number(body.postedAt || body.ts || 0);
    const paymentAt = d.hasExplicitDate
      ? new Date(d.paymentAt)
      : postedMs > 1e12 && postedMs < Date.now() + 5 * 60 * 1000
        ? new Date(postedMs)
        : new Date();

    const erpCompanyId = (await resolveErpStoreId(crmCompanyId, 'slot-1')) || crmCompanyId;
    const uniqueId = buildNotificationUniqueId(raw, paymentDateKey(paymentAt));
    const rec = {
      uniqueId,
      crmCompanyId,
      erpCompanyId,
      fullName: d.fullName || 'Pagador Yape',
      monto: d.monto,
      codigoSeguridad: d.codigoSeguridad || null,
      telefono: d.telefono || null,
      numeroOperacion: d.numeroOperacion || null,
      rawText: raw,
      paymentAt,
    };

    const saved = await saveNotification(rec);
    if (saved.created) {
      mirrorToFirestore(erpCompanyId, crmCompanyId, rec).catch((err) =>
        logger.warn('arp: espejo Firestore falló', err?.message || err)
      );
      const verified = await reconcilePendingCaptures({ ...rec, id: saved.id });
      for (const cap of verified) notifyCustomerVerified(cap, rec);
    }
    res.json({ ok: true, id: saved.id, uniqueId, duplicate: !saved.created });
  } catch (err) {
    logger.error('arp notification error', err);
    res.status(500).json({ ok: false });
  }
};
