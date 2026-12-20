/**
 * Conocimiento completo para ENCARGADO DE ATENCIÓN:
 * empresa, rubro, tiendas (dirección/horarios), garantías por producto.
 */
import axios from 'axios';
import { query } from '../config/database.js';
import { SettingsModel } from '../models/Settings.js';
import { logger } from '../utils/logger.js';
import { completeChat } from '../utils/aiKeyPool.js';

const DEFAULT_API_KEY = process.env.FIREBASE_API_KEY || 'AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA';
const DEFAULT_PROJECT = process.env.FIREBASE_PROJECT_ID || 'cubic-9dfb1';

function mapFs(v: any): any {
  if (v == null || typeof v !== 'object') return null;
  if (v.stringValue != null) return v.stringValue;
  if (v.integerValue != null) return Number(v.integerValue);
  if (v.doubleValue != null) return Number(v.doubleValue);
  if (v.booleanValue != null) return v.booleanValue;
  if (v.mapValue?.fields) {
    const out: any = {};
    for (const [k, val] of Object.entries(v.mapValue.fields)) out[k] = mapFs(val);
    return out;
  }
  if (v.arrayValue?.values) return v.arrayValue.values.map(mapFs);
  return null;
}

function hoursBlob(obj: any): string {
  if (!obj) return '';
  if (typeof obj === 'string') return obj.trim();
  if (obj.label) return String(obj.label).trim();
  if (obj.texto) return String(obj.texto).trim();
  try {
    const days = obj.days || obj.dias;
    const start = obj.start || obj.inicio || obj.from;
    const end = obj.end || obj.fin || obj.to;
    if (start && end) {
      const d = Array.isArray(days) ? days.join(',') : '';
      return `${d ? d + ' ' : ''}${start}-${end}`.trim();
    }
  } catch {
    /* ignore */
  }
  return '';
}

export type EncargadoKnowledge = {
  companyName: string;
  rubro: string;
  canal: string;
  brief: string;
  ruc: string;
  hoursGlobal: string;
  stores: Array<{ name: string; address: string; phone: string; hours: string }>;
  warranties: Array<{ product: string; warranty: string }>;
  rawText: string;
};

function isPlaceholderCompanyName(name: string): boolean {
  const n = String(name || '').trim();
  if (!n) return true;
  return /^empresa de\s+/i.test(n);
}

function pickBestCompanyName(...candidates: Array<string | null | undefined>): string {
  const cleaned = candidates
    .map((c) => String(c || '').trim())
    .filter((c) => c && !isPlaceholderCompanyName(c));
  return cleaned[0] || '';
}

export async function buildEncargadoKnowledge(
  companyId?: string | null,
  slotId = 'slot-1'
): Promise<EncargadoKnowledge> {
  const empty: EncargadoKnowledge = {
    companyName: '',
    rubro: '',
    canal: '',
    brief: '',
    ruc: '',
    hoursGlobal: '',
    stores: [],
    warranties: [],
    rawText: '',
  };
  if (!companyId) return empty;

  let companyName = '';
  let neonName = '';
  let iconosName = '';
  let ruc = '';
  let rubro = '';
  let canal = '';
  let brief = '';
  let hoursCrm = '';
  let hoursFs = '';
  const stores: EncargadoKnowledge['stores'] = [];
  const warranties: EncargadoKnowledge['warranties'] = [];

  try {
    const crow = await query(
      `SELECT name, iconos_company_id, iconos_company_name FROM companies WHERE id::text = $1 OR iconos_company_id = $1 LIMIT 1`,
      [String(companyId)]
    );
    if (crow.rows[0]) {
      neonName = String(crow.rows[0].name || '').trim();
      iconosName = String(crow.rows[0].iconos_company_name || '').trim();
      // Preferir nombre ERP/comercial (TABAS), no el placeholder "Empresa de {dueño}"
      companyName = pickBestCompanyName(iconosName, neonName);
    }
  } catch (err: any) {
    logger.warn('encargadoKnowledge: companies', err?.message || err);
  }

  try {
    const hours = await SettingsModel.getBusinessHours(companyId, slotId);
    if (hours?.start && hours?.end) {
      const days = Array.isArray(hours.days) ? hours.days.join(',') : '';
      // Evitar "Días 1,2,3,4,5" — eso es interno; PIX usa etiqueta Firestore
      const dayNumsOnly = days && /^[\d,\s]+$/.test(days);
      hoursCrm = dayNumsOnly
        ? `Lun-Vie ${hours.start}-${hours.end}`
        : `${days ? 'Días ' + days + ' · ' : ''}${hours.start}-${hours.end}`;
    }
  } catch {
    /* ignore */
  }

  // Productos + garantías (Neon catálogo CRM)
  try {
    const prods = await query(
      `SELECT name, warranty, description FROM products
       WHERE (company_id::text = $1 OR company_id IS NULL)
         AND COALESCE(warranty, '') <> ''
       ORDER BY name ASC LIMIT 80`,
      [String(companyId)]
    );
    for (const p of prods.rows || []) {
      const product = String(p.name || '').trim();
      const warranty = String(p.warranty || '').trim();
      if (!product || !warranty || product.length < 3) continue;
      warranties.push({ product, warranty });
    }
    if (!warranties.length) {
      const all = await query(
        `SELECT name, warranty FROM products
         WHERE company_id::text = $1 AND COALESCE(warranty,'') <> ''
         ORDER BY name ASC LIMIT 80`,
        [String(companyId)]
      );
      for (const p of all.rows || []) {
        const product = String(p.name || '').trim();
        const warranty = String(p.warranty || '').trim();
        if (!product || !warranty || product.length < 3) continue;
        warranties.push({ product, warranty });
      }
    }
  } catch (err: any) {
    logger.warn('encargadoKnowledge: products', err?.message || err);
  }

  // Firestore: ficha empresa + tiendas (misma fuente que PIX)
  try {
    let erpId: string = companyId;
    try {
      const { resolveErpStoreId } = await import('./erpIdResolver.js');
      erpId = (await resolveErpStoreId(companyId, slotId)) || companyId;
    } catch {
      /* optional */
    }
    const apiKey =
      (await SettingsModel.get('firebase_api_key', companyId, slotId)) || DEFAULT_API_KEY;
    const projectId =
      (await SettingsModel.get('erp_project_id', companyId, slotId)) || DEFAULT_PROJECT;

    const companyIds = [...new Set([erpId, companyId].filter(Boolean).map(String))];

    for (const cid of companyIds) {
      try {
        const docUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/companies/${encodeURIComponent(cid)}?key=${apiKey}`;
        const docRes = await axios.get(docUrl, { timeout: 10000 });
        const f = docRes.data?.fields || {};
        const fsName = String(mapFs(f.nombre) || mapFs(f.name) || mapFs(f.companyName) || '').trim();
        companyName = pickBestCompanyName(fsName, companyName, iconosName, neonName);
        ruc = ruc || String(mapFs(f.ruc) || mapFs(f.RUC) || '').trim();
        const bx = mapFs(f.ai_business_context) || {};
        const quest = mapFs(f.ai_quest) || {};
        rubro =
          rubro ||
          String(
            bx.businessTypeLabel ||
              bx.dedicacion ||
              quest?.resolved?.label ||
              mapFs(f.businessType) ||
              mapFs(f.categoria) ||
              ''
          ).trim();
        canal = canal || String(bx.salesChannelLabel || bx.salesChannel || '').trim();
        brief =
          brief ||
          String(mapFs(f.ai_company_brief) || bx.summary || bx.customDescription || '').trim();
        hoursFs =
          hoursFs ||
          hoursBlob(bx.businessHours) ||
          hoursBlob(mapFs(f.horarios)) ||
          hoursBlob(mapFs(f.horario_atencion)) ||
          '';
      } catch {
        /* next id */
      }

      // tiendas subcollection
      try {
        const tiendasUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/companies/${encodeURIComponent(cid)}/tiendas?key=${apiKey}&pageSize=30`;
        const tRes = await axios.get(tiendasUrl, { timeout: 10000 });
        for (const doc of tRes.data?.documents || []) {
          const f = doc.fields || {};
          const name = String(mapFs(f.nombre) || mapFs(f.name) || mapFs(f.storeName) || 'Tienda').trim();
          const address = String(
            mapFs(f.direccion) || mapFs(f.address) || mapFs(f.ubicacion) || mapFs(f.location) || ''
          ).trim();
          const phone = String(mapFs(f.telefono) || mapFs(f.phone) || mapFs(f.celular) || '').trim();
          const hours =
            hoursBlob(mapFs(f.horarios)) ||
            hoursBlob(mapFs(f.businessHours)) ||
            String(mapFs(f.horario) || '').trim();
          if (name || address) stores.push({ name, address, phone, hours });
        }
      } catch {
        /* no tiendas */
      }

      // almacenes a veces guardan sede
      try {
        const almUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/companies/${encodeURIComponent(cid)}/almacenes?key=${apiKey}&pageSize=20`;
        const aRes = await axios.get(almUrl, { timeout: 10000 });
        for (const doc of aRes.data?.documents || []) {
          const f = doc.fields || {};
          const name = String(mapFs(f.nombre) || mapFs(f.name) || '').trim();
          const address = String(mapFs(f.direccion) || mapFs(f.address) || '').trim();
          const phone = String(mapFs(f.telefono) || mapFs(f.phone) || '').trim();
          const hours = hoursBlob(mapFs(f.horarios)) || String(mapFs(f.horario) || '').trim();
          const tipo = String(mapFs(f.tipo) || '').toLowerCase();
          if ((tipo.includes('tienda') || address) && (name || address)) {
            if (!stores.some((s) => s.name === name && s.address === address)) {
              stores.push({ name: name || 'Sede', address, phone, hours });
            }
          }
        }
      } catch {
        /* ignore */
      }
    }
  } catch (err: any) {
    logger.warn('encargadoKnowledge: firestore', err?.message || err);
  }

  const hoursGlobal = hoursFs || hoursCrm;

  const lines: string[] = [];
  lines.push(`Empresa: ${companyName || 'Sin nombre'}`);
  if (ruc) lines.push(`RUC: ${ruc}`);
  if (rubro) lines.push(`A qué se dedica: ${rubro}`);
  if (canal) lines.push(`Canal de atención: ${canal}`);
  if (brief) lines.push(`Resumen: ${brief}`);
  if (hoursGlobal) lines.push(`Horario general: ${hoursGlobal}`);
  if (stores.length) {
    lines.push('Tiendas / sedes físicas:');
    for (const s of stores.slice(0, 12)) {
      lines.push(
        `- ${s.name}${s.address ? ' · Dirección: ' + s.address : ''}${s.phone ? ' · Tel: ' + s.phone : ''}${s.hours ? ' · Horario: ' + s.hours : ''}`
      );
    }
  } else {
    lines.push('Tiendas físicas: (sin direcciones cargadas en Firestore todavía)');
  }
  if (warranties.length) {
    lines.push('Garantías por producto:');
    for (const w of warranties.slice(0, 60)) {
      lines.push(`- ${w.product}: ${w.warranty}`);
    }
  } else {
    lines.push('Garantías: (sin garantías cargadas en catálogo todavía)');
  }

  return {
    companyName,
    rubro,
    canal,
    brief,
    ruc,
    hoursGlobal,
    stores,
    warranties,
    rawText: lines.join('\n'),
  };
}

/**
 * Genera respuesta del Encargado con conocimiento de la empresa.
 * Natural, como un humano de atención — sin volcar ficha si no preguntan.
 */
export async function generateEncargadoReply(opts: {
  customerText: string;
  decisionReason: string;
  rude: boolean;
  nonsenseBurst: boolean;
  companyId?: string | null;
  slotId?: string;
  strike?: number;
  chatContext?: string;
}): Promise<string> {
  const knowledge = await buildEncargadoKnowledge(opts.companyId, opts.slotId || 'slot-1');
  const strike = Math.max(1, Math.min(5, opts.strike || 1));
  const askedCompany =
    /\b(horario|horarios|direccion|dirección|ubicacion|ubicación|tienda|garantia|garantía|reclamo|donde|llegar)\b/i.test(
      opts.customerText || ''
    );

  let toneBlock = 'Atiende como un encargado humano, natural, empático e inteligente (estilo ChatGPT).';
  if (opts.rude || opts.nonsenseBurst) {
    if (strike >= 3) {
      toneBlock = `STRIKE ${strike}/3 — AVISO FINAL.
El cliente insiste en insultos o basura. Debes:
1) Avisar con claridad que esta conversación está TOTALMENTE REGISTRADA y seguida por GERENCIA.
2) Advertir que si sigue con mensajes malos o fuera de lugar será BLOQUEADO.
3) Dejar la puerta abierta a un reclamo/pedido real, con respeto.
Sé firme, breve y serio. No uses plantillas corporativas.`;
    } else if (strike === 2) {
      toneBlock = `STRIKE 2/3 — Segunda llamada de atención.
Dale la razón en la molestia si aplica, cálmalo, pero deja claro que no es necesario dialogar con insultos.
Invítalo a explicar el problema real (producto/pedido/reclamo). Sin listar horarios ni ficha de empresa.`;
    } else {
      toneBlock = `STRIKE 1/3 — Primera intervención.
El cliente está malcriado o mandando cosas fuera de lugar.
Calma la situación, dale la razón en lo que sea válido ("entiendo que estés molesto"),
y llévalo al camino: no hace falta hablar así para resolver.
Pide en una frase qué necesita. NO sueltes nombre+horario+garantías si no preguntó.`;
    }
  }

  const system = `Eres el ENCARGADO DE ATENCIÓN de WhatsApp (humano de la empresa, NO eres PIX ni un robot).
${toneBlock}

ESTILO (obligatorio):
- Español peruano natural, como ChatGPT conversando.
- UNA sola respuesta clara y concisa (máx 4-5 líneas cortas).
- NUNCA uses esta plantilla ni variantes:
  "Hola, te atiende el encargado… Somos X. Horario: … ¿Me dices el producto…?"
- NO te presentes cada vez. NO listes empresa/horario/dirección/garantías salvo que el cliente LO PIDA o el asunto lo requiera.
- No digas que eres IA.
- Termina con una pregunta útil o un siguiente paso concreto (excepto en strike 3, donde el aviso es lo principal).

DATOS INTERNOS (úsalos solo si hacen falta; el cliente ${askedCompany ? 'SÍ preguntó por empresa/horario/garantía' : 'NO preguntó por ficha — no la vuelques'}):
${knowledge.rawText || 'Sin ficha cargada.'}`;

  try {
    const { text } = await completeChat({
      messages: [
        { role: 'system', content: system },
        {
          role: 'user',
          content:
            `Strike: ${strike}\nMotivo: ${opts.decisionReason}\n` +
            (opts.chatContext ? `Contexto reciente:\n${opts.chatContext}\n\n` : '') +
            `Último mensaje del cliente: ${opts.customerText || '(sin texto / media)'}`,
        },
      ],
      temperature: 0.55,
      max_tokens: 280,
    });
    const out = String(text || '').trim();
    if (out) return out;
  } catch (err: any) {
    logger.warn('encargadoKnowledge: AI falló, fallback', err?.message || err);
  }

  // Fallback natural (sin dump corporativo)
  if (opts.rude || opts.nonsenseBurst) {
    if (strike >= 3) {
      return (
        'Esta conversación queda *totalmente registrada* y es revisada por gerencia. ' +
        'Si sigues con insultos o mensajes fuera de lugar, *te bloquearemos*. ' +
        'Si tienes un pedido o reclamo real, escríbelo con respeto y te ayudo.'
      );
    }
    if (strike === 2) {
      return (
        'Te entiendo si estás molesto. Pero así no vamos a avanzar. ' +
        'Cuéntame qué pasó con tu compra o qué necesitas, sin insultos, y lo resolvemos.'
      );
    }
    return (
      'Ok, veo que estás molesto — tienes derecho a una respuesta clara. ' +
      'No hace falta hablar así: dime qué producto o reclamo es y te atiendo.'
    );
  }

  if (askedCompany) {
    const bits: string[] = [];
    if (knowledge.companyName) bits.push(`Somos *${knowledge.companyName}*.`);
    if (/\bhorario/i.test(opts.customerText || '') && knowledge.hoursGlobal) {
      bits.push(`Horario: ${knowledge.hoursGlobal}`);
    }
    if (/\b(direccion|dirección|tienda|donde|ubicacion)/i.test(opts.customerText || '') && knowledge.stores[0]?.address) {
      bits.push(`Tienda: ${knowledge.stores[0].name} — ${knowledge.stores[0].address}`);
    }
    bits.push('¿Qué más necesitas exactamente?');
    return bits.join('\n');
  }

  return 'Dime en una frase qué necesitas y te ayudo al toque.';
}
