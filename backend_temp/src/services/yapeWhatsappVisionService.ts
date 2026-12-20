/**
 * Pipeline: imagen WhatsApp (comprobante Yape) → OCR → ARP → respuesta.
 */
import axios from 'axios';
import { logger } from '../utils/logger.js';
import { completeVision } from '../utils/aiKeyPool.js';
import {
  parseYapeNotification,
  formatSolesChat,
  parsePaymentDate,
  buildYapeUniqueId,
} from '../utils/yapeNotificationParser.js';
import {
  saveArpRegistryPayment,
  findArpRegistryMatch,
} from './arpRegistryService.js';
import { resolveErpStoreId } from './erpIdResolver.js';
import { getSignedUrl } from './storageService.js';
import { SettingsModel } from '../models/Settings.js';

const DEFAULT_API_KEY = process.env.FIREBASE_API_KEY || 'AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA';
const DEFAULT_PROJECT = process.env.FIREBASE_PROJECT_ID || 'cubic-9dfb1';

const OCR_PROMPT = `Eres un OCR experto en comprobantes Yape (Perú).
Lee la imagen y responde SOLO JSON válido:
{
  "isYape": true,
  "rawText": "transcripción completa del texto visible",
  "monto": 12.5,
  "fullName": "nombre del pagador",
  "codigoSeguridad": "277",
  "numeroOperacion": "25850277",
  "telefono": null,
  "fecha": "13/09/2026 18:27"
}
Reglas:
- Si NO es comprobante/notificación Yape: {"isYape": false, "rawText": "..."}.
- codigoSeguridad: quita espacios (ej. "2 7 7" → "277").
- monto: número decimal sin "S/".
- No inventes datos que no se vean.`;

function toDataUrl(buffer: Buffer, mime: string): string {
  const safe = mime && mime.startsWith('image/') ? mime : 'image/jpeg';
  return `data:${safe};base64,${buffer.toString('base64')}`;
}

async function loadImageAsDataUrl(mediaUrl: string, mimeType?: string): Promise<string> {
  if (!mediaUrl) throw new Error('Sin mediaUrl');
  if (mediaUrl.startsWith('data:image')) return mediaUrl;

  if (mediaUrl.startsWith('http://') || mediaUrl.startsWith('https://')) {
    const res = await axios.get(mediaUrl, { responseType: 'arraybuffer', timeout: 20000 });
    const mime = String(res.headers['content-type'] || mimeType || 'image/jpeg').split(';')[0];
    return toDataUrl(Buffer.from(res.data), mime);
  }

  // Ruta GCS interna → URL firmada
  const signed = await getSignedUrl(mediaUrl);
  const res = await axios.get(signed, { responseType: 'arraybuffer', timeout: 20000 });
  const mime = String(res.headers['content-type'] || mimeType || 'image/jpeg').split(';')[0];
  return toDataUrl(Buffer.from(res.data), mime);
}

function extractJson(text: string): any | null {
  const raw = String(text || '').trim();
  try {
    return JSON.parse(raw);
  } catch {
    const m = raw.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try {
      return JSON.parse(m[0]);
    } catch {
      return null;
    }
  }
}

async function mirrorToFirestoreArp(opts: {
  erpCompanyId: string;
  uniqueId: string;
  fullName: string;
  monto: number;
  codigoSeguridad?: string | null;
  telefono?: string | null;
  numeroOperacion?: string | null;
  paymentAt: Date | string;
  rawText?: string;
  source: string;
  crmCompanyId?: string | null;
}): Promise<void> {
  const companyId = opts.erpCompanyId;
  if (!companyId) return;

  let apiKey = DEFAULT_API_KEY;
  let projectId = DEFAULT_PROJECT;
  try {
    const [k, p] = await Promise.all([
      SettingsModel.get('firebase_api_key', opts.crmCompanyId || undefined, 'slot-1'),
      SettingsModel.get('erp_project_id', opts.crmCompanyId || undefined, 'slot-1'),
    ]);
    if (k) apiKey = k;
    if (p) projectId = p;
  } catch {
    /* defaults */
  }

  const docId = String(opts.uniqueId || `vision_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  const paymentAt =
    opts.paymentAt instanceof Date ? opts.paymentAt.toISOString() : new Date(opts.paymentAt).toISOString();

  const fields: Record<string, any> = {
    uniqueId: { stringValue: opts.uniqueId },
    fullName: { stringValue: opts.fullName || '' },
    monto: { doubleValue: Number(opts.monto) },
    paymentAt: { timestampValue: paymentAt },
    createdAt: { timestampValue: new Date().toISOString() },
    source: { stringValue: opts.source },
  };
  if (opts.codigoSeguridad) fields.codigoSeguridad = { stringValue: String(opts.codigoSeguridad) };
  if (opts.telefono) fields.telefono = { stringValue: String(opts.telefono) };
  if (opts.numeroOperacion) fields.numeroOperacion = { stringValue: String(opts.numeroOperacion) };
  if (opts.rawText) fields.rawText = { stringValue: String(opts.rawText).slice(0, 2000) };

  const url =
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/` +
    `companies/${encodeURIComponent(companyId)}/arp_payments/${encodeURIComponent(docId)}?key=${apiKey}`;

  await axios.patch(url, { fields }, { timeout: 10000 });
  logger.info('arp vision: espejo Firestore OK', { companyId, docId });
}

export type YapeVisionResult = {
  handled: boolean;
  reply?: string;
  registryId?: string;
  matchStatus?: string;
};

/**
 * Procesa una imagen de WhatsApp. Si no es Yape, handled=false (sin respuesta).
 */
export async function processYapeWhatsappImage(opts: {
  userId: string;
  companyId?: string | null;
  slotId?: string;
  mediaUrl?: string;
  mimeType?: string;
}): Promise<YapeVisionResult> {
  const { userId, companyId, mediaUrl, mimeType } = opts;
  const slotId = opts.slotId || 'slot-1';

  if (!mediaUrl) return { handled: false };

  let dataUrl: string;
  try {
    dataUrl = await loadImageAsDataUrl(mediaUrl, mimeType);
  } catch (err: any) {
    logger.error('arp vision: no se pudo leer imagen', err?.message || err);
    return {
      handled: true,
      reply: 'Recibí tu imagen, pero no pude leerla. ¿Puedes reenviarla más nítida?',
    };
  }

  let visionText = '';
  let visionModel = '';
  try {
    const vision = await completeVision({
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: OCR_PROMPT },
            { type: 'image_url', image_url: { url: dataUrl } },
          ],
        },
      ],
      temperature: 0.1,
      max_tokens: 1200,
    });
    visionText = vision.text;
    visionModel = `${vision.provider}/${vision.model}`;
  } catch (err: any) {
    logger.error('arp vision: OCR falló', err?.message || err);
    return {
      handled: true,
      reply: 'Recibí tu comprobante, pero el OCR falló momentáneamente. Reenvíalo en unos segundos.',
    };
  }

  const json = extractJson(visionText);
  if (json && json.isYape === false) {
    logger.info('arp vision: imagen no es Yape', { userId });
    return { handled: false };
  }

  const rawForParse =
    (json && (json.rawText || json.raw)) ||
    visionText ||
    '';

  // Preferir campos del JSON de visión si vienen completos
  let parsed = parseYapeNotification(
    [
      'Yape',
      json?.fullName ? `De: ${json.fullName}` : '',
      json?.monto != null ? `S/ ${json.monto}` : '',
      json?.codigoSeguridad ? `Código de seguridad: ${String(json.codigoSeguridad).replace(/\s+/g, '')}` : '',
      json?.numeroOperacion ? `Número de operación: ${json.numeroOperacion}` : '',
      json?.telefono ? `Celular: ${json.telefono}` : '',
      json?.fecha ? `Fecha: ${json.fecha}` : '',
      rawForParse,
    ]
      .filter(Boolean)
      .join('\n')
  );

  if (!parsed.ok && json?.isYape && json.monto && json.fullName) {
    const code = json.codigoSeguridad ? String(json.codigoSeguridad).replace(/\s+/g, '').toUpperCase() : null;
    parsed = {
      ok: true,
      errors: [],
      data: {
        monto: Number(json.monto),
        fullName: String(json.fullName).trim(),
        telefono: json.telefono || null,
        codigoSeguridad: code,
        numeroOperacion: json.numeroOperacion || null,
        paymentAt: (parsePaymentDate(String(json.fecha || '')) || new Date()).toISOString(),
        hasExplicitDate: !!json.fecha,
        raw: rawForParse,
        source: 'ocr',
        uniqueId: '',
      },
    };
    parsed.data.uniqueId = buildYapeUniqueId(parsed.data, rawForParse);
  }

  if (!parsed.ok) {
    const looksYape =
      json?.isYape === true ||
      /yape|yapearon|comprobante|operaci[oó]n|seguridad/i.test(rawForParse + visionText);
    if (!looksYape) return { handled: false };
    logger.warn('arp vision: Yape incompleto', { errors: parsed.errors, userId });
    return {
      handled: true,
      reply:
        'Recibí tu captura de Yape, pero no pude leer todos los datos (monto/nombre). ' +
        '¿Puedes reenviar la captura completa y bien enfocada?',
    };
  }

  const data = parsed.data;
  const erpCompanyId = companyId ? await resolveErpStoreId(companyId, slotId) : null;

  let match: any = { status: 'no_match' };
  try {
    match = await findArpRegistryMatch(erpCompanyId || companyId, {
      codigoSeguridad: data.codigoSeguridad,
      monto: data.monto,
      paymentAt: data.paymentAt,
      crmCompanyId: companyId,
    });
  } catch (err: any) {
    logger.warn('arp vision: match falló', err?.message || err);
  }

  let registryId = '';
  try {
    registryId = await saveArpRegistryPayment(
      {
        uniqueId: data.uniqueId,
        crmCompanyId: companyId || undefined,
        erpCompanyId: erpCompanyId || companyId || undefined,
        source: 'vision-whatsapp',
        whatsappUserId: userId,
        fullName: data.fullName,
        monto: data.monto,
        codigoSeguridad: data.codigoSeguridad || null,
        telefono: data.telefono || null,
        numeroOperacion: data.numeroOperacion || null,
        rawText: data.raw,
        paymentAt: data.paymentAt ? new Date(data.paymentAt) : new Date(),
        visionModel,
      },
      match
    );
  } catch (err: any) {
    logger.error('arp vision: save Neon falló', err?.message || err);
  }

  // Espejo a Firestore para que /crm/arp muestre el pago
  if (erpCompanyId || companyId) {
    try {
      await mirrorToFirestoreArp({
        erpCompanyId: String(erpCompanyId || companyId),
        crmCompanyId: companyId,
        uniqueId: data.uniqueId,
        fullName: data.fullName,
        monto: data.monto,
        codigoSeguridad: data.codigoSeguridad,
        telefono: data.telefono,
        numeroOperacion: data.numeroOperacion,
        paymentAt: data.paymentAt,
        rawText: data.raw,
        source: 'vision-whatsapp',
      });
    } catch (err: any) {
      logger.warn('arp vision: espejo Firestore falló', err?.message || err);
    }
  }

  const soles = formatSolesChat(data.monto);
  const codePart = data.codigoSeguridad ? ` · código ${data.codigoSeguridad}` : '';
  const matchPart =
    match?.status === 'matched'
      ? '\n✅ Cruce con notificación ARP: OK.'
      : match?.status === 'partial'
        ? '\n⚠️ Cruce ARP parcial (revisar en ARP).'
        : '\n📌 Registrado en ARP (pendiente de cruce con notificación del celular).';

  return {
    handled: true,
    registryId,
    matchStatus: match?.status || 'no_match',
    reply:
      `💚 Comprobante Yape recibido\n` +
      `👤 ${data.fullName}\n` +
      `💰 S/ ${soles}${codePart}` +
      matchPart,
  };
}
