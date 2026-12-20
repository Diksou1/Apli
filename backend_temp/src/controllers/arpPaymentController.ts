/**
 * Registro de pagos ARP (sync desde ERP / apli-gestion).
 */
import { Request, Response } from 'express';
import { saveArpRegistryPayment } from '../services/arpRegistryService.js';
import { parsePaymentDate } from '../utils/yapeNotificationParser.js';
import { logger } from '../utils/logger.js';

export const handleArpPaymentRegister = async (req: Request, res: Response): Promise<void> => {
  try {
    const body = req.body || {};
    const monto = Number(body.monto);
    if (!monto || Number.isNaN(monto) || monto <= 0) {
      res.status(400).json({ ok: false, error: 'monto requerido' });
      return;
    }

    const rawText = body.raw || body.rawNotification || body.raw_text;
    const paymentAt = body.paymentAt
      ? new Date(body.paymentAt)
      : parsePaymentDate(rawText) || new Date();

    const rawCompanyId = body.companyId || body.erpCompanyId || body.erp_company_id;
    let erpCompanyId = rawCompanyId;
    let crmNeonId = body.crmCompanyId || body.crm_company_id || null;

    if (rawCompanyId) {
      const { query } = await import('../config/database.js');
      const companyRow = await query(
        `SELECT id, iconos_company_id FROM companies
         WHERE id::text = $1 OR iconos_company_id = $1 LIMIT 1`,
        [String(rawCompanyId)]
      );
      if (companyRow.rows[0]) {
        crmNeonId = String(companyRow.rows[0].id);
        erpCompanyId = companyRow.rows[0].iconos_company_id || crmNeonId;
      }
    }

    const id = await saveArpRegistryPayment({
      uniqueId: body.uniqueId || body.unique_id,
      crmCompanyId: crmNeonId || undefined,
      erpCompanyId: erpCompanyId || undefined,
      source: 'arp-manual',
      fullName: body.fullName || body.full_name,
      monto,
      codigoSeguridad: body.codigoSeguridad || body.codigo_seguridad || null,
      telefono: body.telefono || null,
      rawText,
      paymentAt,
    }, undefined);

    res.status(200).json({ ok: true, id });
  } catch (err) {
    logger.error('arpPaymentRegister error', err);
    res.status(500).json({ ok: false, error: 'Error al registrar en Neon' });
  }
};
