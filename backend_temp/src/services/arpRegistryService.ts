/**
 * Registro ARP unificado en Neon + fallback Firestore (ERP ARP UI).
 */
import axios from "axios";
import crypto from "crypto";
import { query } from "../config/database.js";
import { logger } from "../utils/logger.js";
import { SettingsModel } from "../models/Settings.js";

export const NOTIFICATION_SOURCE = "arp-android";

const DEFAULT_API_KEY = process.env.FIREBASE_API_KEY || "AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA";
const DEFAULT_PROJECT = process.env.FIREBASE_PROJECT_ID || "cubic-9dfb1";

let tableReady = false;

function paymentDateKey(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  // Día calendario America/Lima
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(d);
  const y = parts.find((p) => p.type === "year")?.value;
  const m = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  if (!y || !m || !day) return null;
  return `${y}-${m}-${day}`;
}

function mapFirestoreValue(v) {
  if (!v || typeof v !== "object") return null;
  if (v.stringValue != null) return v.stringValue;
  if (v.integerValue != null) return parseInt(v.integerValue, 10);
  if (v.doubleValue != null) return parseFloat(v.doubleValue);
  if (v.booleanValue != null) return v.booleanValue;
  if (v.timestampValue != null) return v.timestampValue;
  return null;
}

export async function ensureArpRegistryTable() {
  if (tableReady) return;
  await query(`
    CREATE TABLE IF NOT EXISTS arp_payments_registry (
      id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      unique_id          TEXT UNIQUE,
      crm_company_id     VARCHAR(128),
      erp_company_id     VARCHAR(128),
      source             VARCHAR(32) NOT NULL DEFAULT 'arp-manual',
      whatsapp_user_id   UUID REFERENCES users(id) ON DELETE SET NULL,
      full_name          TEXT,
      monto              NUMERIC(10,2) NOT NULL CHECK (monto > 0),
      codigo_seguridad   TEXT,
      telefono           TEXT,
      numero_operacion   TEXT,
      raw_text           TEXT,
      payment_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      vision_model       TEXT,
      arp_match_id       UUID REFERENCES arp_payments_registry(id) ON DELETE SET NULL,
      arp_match_status   VARCHAR(32),
      created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_arp_registry_erp ON arp_payments_registry(erp_company_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_arp_registry_codigo ON arp_payments_registry(codigo_seguridad)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_arp_registry_crm ON arp_payments_registry(crm_company_id)`);
  await query(`
    CREATE TABLE IF NOT EXISTS arp_device_keys (
      crm_company_id  VARCHAR(128) PRIMARY KEY,
      device_key      TEXT NOT NULL UNIQUE,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  tableReady = true;
}

export async function getOrCreateDeviceKey(crmCompanyId) {
  await ensureArpRegistryTable();
  const existing = await query(`SELECT device_key FROM arp_device_keys WHERE crm_company_id = $1`, [String(crmCompanyId)]);
  if (existing.rows[0]?.device_key) return existing.rows[0].device_key;
  const key = crypto.randomBytes(24).toString("hex");
  await query(
    `INSERT INTO arp_device_keys (crm_company_id, device_key) VALUES ($1, $2)
     ON CONFLICT (crm_company_id) DO NOTHING`,
    [String(crmCompanyId), key]
  );
  const again = await query(`SELECT device_key FROM arp_device_keys WHERE crm_company_id = $1`, [String(crmCompanyId)]);
  return again.rows[0]?.device_key || key;
}

export async function companyForDeviceKey(deviceKey) {
  if (!deviceKey) return null;
  await ensureArpRegistryTable();
  const r = await query(`SELECT crm_company_id FROM arp_device_keys WHERE device_key = $1`, [String(deviceKey)]);
  return r.rows[0]?.crm_company_id || null;
}

export async function saveNotification(record) {
  await ensureArpRegistryTable();
  const ins = await query(
    `INSERT INTO arp_payments_registry
      (unique_id, crm_company_id, erp_company_id, source, full_name, monto,
       codigo_seguridad, telefono, numero_operacion, raw_text, payment_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     ON CONFLICT (unique_id) DO NOTHING
     RETURNING id`,
    [
      record.uniqueId,
      record.crmCompanyId || null,
      record.erpCompanyId || null,
      NOTIFICATION_SOURCE,
      record.fullName || null,
      record.monto,
      record.codigoSeguridad || null,
      record.telefono || null,
      record.numeroOperacion || null,
      record.rawText || null,
      record.paymentAt || new Date()
    ]
  );
  if (ins.rows[0]?.id) {
    logger.info(`arpRegistry: notificación nueva monto=${record.monto} code=${record.codigoSeguridad || "-"}`);
    return { id: String(ins.rows[0].id), created: true };
  }
  const ex = await query(`SELECT id FROM arp_payments_registry WHERE unique_id = $1`, [record.uniqueId]);
  return { id: String(ex.rows[0]?.id || ""), created: false };
}

export async function reconcilePendingCaptures(_record?: any) {
  return [];
}

export async function saveArpRegistryPayment(record, match) {
  await ensureArpRegistryTable();
  const uniqueId = record.uniqueId || `arp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const rows = await query(
    `INSERT INTO arp_payments_registry
      (unique_id, crm_company_id, erp_company_id, source, whatsapp_user_id,
       full_name, monto, codigo_seguridad, telefono, numero_operacion,
       raw_text, payment_at, vision_model, arp_match_id, arp_match_status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
     ON CONFLICT (unique_id) DO UPDATE SET
       monto = EXCLUDED.monto,
       codigo_seguridad = EXCLUDED.codigo_seguridad,
       full_name = EXCLUDED.full_name,
       raw_text = EXCLUDED.raw_text,
       arp_match_id = EXCLUDED.arp_match_id,
       arp_match_status = EXCLUDED.arp_match_status
     RETURNING id`,
    [
      uniqueId,
      record.crmCompanyId || null,
      record.erpCompanyId || null,
      record.source,
      record.whatsappUserId || null,
      record.fullName || null,
      record.monto,
      record.codigoSeguridad || null,
      record.telefono || null,
      record.numeroOperacion || null,
      record.rawText || null,
      record.paymentAt || new Date(),
      record.visionModel || null,
      match?.match?.id || null,
      match?.status || null
    ]
  );
  const id = String(rows.rows[0]?.id || "");
  logger.info(`arpRegistry: guardado source=${record.source} monto=${record.monto} id=${id}`);
  return id;
}

function scoreMatch(row, opts) {
  const code = String(opts.codigoSeguridad || "").trim();
  const rowCode = String(row.codigo_seguridad || row.codigoSeguridad || "").trim();
  if (code && rowCode && code !== rowCode) return null;

  const monto = opts.monto != null ? Number(opts.monto) : null;
  const rowMonto = Number(row.monto);
  const montoOk = monto == null || Math.abs(rowMonto - monto) < 0.05;

  const wantDay = paymentDateKey(opts.paymentAt);
  const rowDay = paymentDateKey(row.payment_at || row.paymentAt || row.fecha || row.created_at);
  const fechaOk = !wantDay || !rowDay || wantDay === rowDay;

  if (code && rowCode && montoOk && fechaOk) {
    return {
      status: "matched",
      match: {
        id: row.id || row.uniqueId || null,
        monto: rowMonto,
        codigoSeguridad: rowCode,
        fullName: row.full_name || row.fullName || null,
        source: row.source || "arp-manual",
        paymentAt: row.payment_at || row.paymentAt || null,
        uniqueId: row.unique_id || row.uniqueId || null
      }
    };
  }
  if (code && rowCode && !montoOk) {
    return {
      status: "codigo_monto_mismatch",
      match: {
        id: row.id || null,
        monto: rowMonto,
        codigoSeguridad: rowCode,
        fullName: row.full_name || row.fullName || null,
        source: row.source || "arp-manual"
      }
    };
  }
  if (code && rowCode) {
    return {
      status: "codigo_only",
      match: {
        id: row.id || null,
        monto: rowMonto,
        codigoSeguridad: rowCode,
        fullName: row.full_name || row.fullName || null,
        source: row.source || "arp-manual"
      }
    };
  }
  return null;
}

async function findInNeon(erpCompanyId, opts) {
  await ensureArpRegistryTable();
  const code = String(opts.codigoSeguridad || "").trim();
  const monto = opts.monto != null ? Number(opts.monto) : null;
  if (!code && !monto) return { status: "no_match" };

  const params = [];
  let where = `source IN ('arp-manual', 'arp-firestore')`;
  if (erpCompanyId) {
    params.push(erpCompanyId);
    where += ` AND (erp_company_id = $${params.length} OR erp_company_id IS NULL)`;
  }
  if (code) {
    params.push(code);
    where += ` AND codigo_seguridad = $${params.length}`;
  }

  const rows = await query(
    `SELECT id, unique_id, monto, codigo_seguridad, full_name, source, payment_at, created_at
     FROM arp_payments_registry
     WHERE ${where}
     ORDER BY created_at DESC
     LIMIT 20`,
    params
  );

  const list = rows.rows || [];
  if (!list.length) return { status: "no_match" };

  for (const row of list) {
    const scored = scoreMatch(row, opts);
    if (scored?.status === "matched") return scored;
  }
  for (const row of list) {
    const scored = scoreMatch(row, opts);
    if (scored) return scored;
  }
  return { status: "no_match" };
}

async function getFirebaseConfig(crmCompanyId, slotId = "slot-1") {
  const [apiKeyRaw, projectIdRaw] = await Promise.all([
    SettingsModel.get("firebase_api_key", crmCompanyId, slotId),
    SettingsModel.get("erp_project_id", crmCompanyId, slotId)
  ]);
  return {
    apiKey: apiKeyRaw || DEFAULT_API_KEY,
    projectId: projectIdRaw || DEFAULT_PROJECT
  };
}

/**
 * Busca en Firestore companies/{erpId}/arp_payments (lo que muestra el ERP ARP).
 */
async function findInFirestore(erpCompanyId, crmCompanyId, opts) {
  if (!erpCompanyId && !crmCompanyId) return { status: "no_match" };
  const code = String(opts.codigoSeguridad || "").trim();
  if (!code) return { status: "no_match" };

  const companyIds = [...new Set([erpCompanyId, crmCompanyId].filter(Boolean))];
  const { apiKey, projectId } = await getFirebaseConfig(crmCompanyId || erpCompanyId, "slot-1");

  for (const companyId of companyIds) {
    try {
      const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents:runQuery?key=${apiKey}`;
      const res = await axios.post(
        url,
        {
          structuredQuery: {
            from: [{ collectionId: "arp_payments" }],
            where: {
              fieldFilter: {
                field: { fieldPath: "codigoSeguridad" },
                op: "EQUAL",
                value: { stringValue: code }
              }
            },
            orderBy: [{ field: { fieldPath: "paymentAt" }, direction: "DESCENDING" }],
            limit: 10
          },
          // parent path for subcollection under company
          // runQuery with parent:
        },
        {
          timeout: 8000,
          // Firestore REST: parent goes in URL for collection group? For subcollection:
          // POST .../documents/companies/{id}:runQuery
        }
      );
      // Wrong URL structure - fix below
      void res;
    } catch {
      /* try alternate */
    }

    try {
      const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/companies/${companyId}:runQuery?key=${apiKey}`;
      const res = await axios.post(
        url,
        {
          structuredQuery: {
            from: [{ collectionId: "arp_payments" }],
            where: {
              fieldFilter: {
                field: { fieldPath: "codigoSeguridad" },
                op: "EQUAL",
                value: { stringValue: code }
              }
            },
            limit: 15
          }
        },
        { timeout: 10000 }
      );

      const docs = (res.data || [])
        .map((row) => row.document)
        .filter(Boolean)
        .map((doc) => {
          const f = doc.fields || {};
          const uniqueId = String(doc.name || "").split("/").pop() || "";
          return {
            id: uniqueId,
            uniqueId,
            unique_id: uniqueId,
            full_name: mapFirestoreValue(f.fullName) || mapFirestoreValue(f.pagador) || mapFirestoreValue(f.nombre),
            fullName: mapFirestoreValue(f.fullName) || mapFirestoreValue(f.pagador),
            monto: mapFirestoreValue(f.monto) || mapFirestoreValue(f.amount),
            codigo_seguridad: mapFirestoreValue(f.codigoSeguridad) || mapFirestoreValue(f.codigo_seguridad),
            codigoSeguridad: mapFirestoreValue(f.codigoSeguridad),
            payment_at: mapFirestoreValue(f.paymentAt) || mapFirestoreValue(f.fecha) || mapFirestoreValue(f.createdAt),
            paymentAt: mapFirestoreValue(f.paymentAt) || mapFirestoreValue(f.fecha),
            source: "arp-firestore",
            created_at: mapFirestoreValue(f.createdAt)
          };
        });

      if (!docs.length) continue;

      for (const row of docs) {
        const scored = scoreMatch(row, opts);
        if (scored?.status === "matched") {
          // Mirror into Neon for next lookups
          try {
            await saveArpRegistryPayment(
              {
                uniqueId: `fs_${companyId}_${row.uniqueId || code}_${row.monto}`,
                crmCompanyId: crmCompanyId || undefined,
                erpCompanyId: companyId,
                source: "arp-firestore",
                fullName: row.full_name || undefined,
                monto: Number(row.monto) || Number(opts.monto) || 0,
                codigoSeguridad: code,
                paymentAt: row.payment_at ? new Date(row.payment_at) : new Date(),
                rawText: `firestore arp_payments ${row.uniqueId}`
              },
              scored
            );
          } catch (err) {
            logger.warn("arpRegistry: mirror firestore→neon falló", err);
          }
          logger.info("arpRegistry: match Firestore ARP", {
            companyId,
            code,
            monto: row.monto,
            paymentAt: row.payment_at
          });
          return scored;
        }
      }
      for (const row of docs) {
        const scored = scoreMatch(row, opts);
        if (scored) {
          logger.info("arpRegistry: parcial Firestore ARP", { status: scored.status, companyId, code });
          return scored;
        }
      }
    } catch (err) {
      logger.warn("arpRegistry: query Firestore ARP falló", {
        companyId,
        err: err?.message || err
      });
    }
  }
  return { status: "no_match" };
}

/** Busca pago ARP: Neon primero, luego Firestore (ERP). */
export async function findArpRegistryMatch(erpCompanyId, opts: any = {}) {
  const neon = await findInNeon(erpCompanyId, opts);
  if (neon.status === "matched") return neon;

  const firestore = await findInFirestore(erpCompanyId, opts.crmCompanyId, opts);
  if (firestore.status === "matched") return firestore;

  // Preferir parcial de Neon o Firestore
  if (neon.status !== "no_match") return neon;
  return firestore;
}

export async function deleteUnverifiedVisionCapture(opts) {
  await ensureArpRegistryTable();
  const code = String(opts.codigoSeguridad || "").trim();
  const params = [opts.whatsappUserId];
  let where = `source = 'vision-whatsapp' AND whatsapp_user_id = $1 AND arp_match_id IS NULL`;
  if (code) {
    params.push(code);
    where += ` AND codigo_seguridad = $${params.length}`;
  }
  if (opts.erpCompanyId) {
    params.push(opts.erpCompanyId);
    where += ` AND (erp_company_id = $${params.length} OR erp_company_id IS NULL)`;
  }
  const result = await query(`DELETE FROM arp_payments_registry WHERE ${where}`, params);
  const n = result.rowCount || 0;
  if (n) logger.info(`arpRegistry: eliminadas ${n} capturas vision sin match`);
  return n;
}

export async function updateArpRegistryFullName(registryId, fullName) {
  await ensureArpRegistryTable();
  if (!registryId || !fullName) return { uniqueId: null, erpCompanyId: null };
  const result = await query(
    `UPDATE arp_payments_registry
     SET full_name = $2
     WHERE id = $1
     RETURNING unique_id, erp_company_id`,
    [registryId, fullName]
  );
  const row = result.rows?.[0];
  return {
    uniqueId: row?.unique_id || null,
    erpCompanyId: row?.erp_company_id || null
  };
}

export { paymentDateKey };
