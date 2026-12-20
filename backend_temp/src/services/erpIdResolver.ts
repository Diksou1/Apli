import { query } from '../config/database.js';
import { SettingsModel } from '../models/Settings.js';

export async function resolveErpStoreId(companyId?: string | null, slotId = 'slot-1'): Promise<string | null> {
  if (!companyId) return null;

  const configured = await SettingsModel.get('erp_company_id', companyId, slotId);
  if (configured) return configured;

  try {
    const res = await query('SELECT iconos_company_id FROM companies WHERE id = $1 LIMIT 1', [companyId]);
    const iconosId = res.rows[0]?.iconos_company_id;
    return iconosId || companyId;
  } catch {
    return companyId;
  }
}
