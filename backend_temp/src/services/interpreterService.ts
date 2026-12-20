/**
 * EL INTERPRETE — orquestador PIX vs Encargado de Atención.
 * Debounce/coalesce: 1 respuesta por ráfaga de mensajes (no 1 por mensaje).
 */
import { query } from '../config/database.js';
import { logger } from '../utils/logger.js';
import { UserModel } from '../models/User.js';
import { MessageModel } from '../models/Message.js';
import { processCrmBrain } from './crmBrainService.js';

const TAG_INTERPRETER_PAUSE = 'interpreter_pause';
const TAG_STRIKE_PREFIX = 'encargado_strike:';
const TAG_CLAIM_PREFIX = 'encargado_claim:';
const REPLY_COOLDOWN_MS = 25_000;
const COALESCE_MS = 2_800;

/** Candado en memoria (misma instancia Cloud Run) */
const memoryClaim = new Map<string, number>();
/** Buffer: varios mensajes del cliente → 1 sola respuesta */
const coalesceBuf = new Map<
  string,
  {
    timer: ReturnType<typeof setTimeout>;
    texts: string[];
    decision: InterpreterDecision;
    user: any;
    companyId: string | null;
    slotId: string;
  }
>();

function normalize(text: string): string {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

const RUDE = [
  'concha de tu madre', 'conchatumadre', 'ctm', 'tmr', 'ptm', 'puta', 'puto',
  'mierda', 'maricon', 'hijueputa', 'hijo de puta', 'la concha', 'imbecil',
  'estupido', 'idiota', 'pendejo', 'weon de mierda', 'weon qliao', 'qliao',
  'vete a la mierda', 'chupame', 'come mierda', 'carajo', 'malparido',
  'tonto', 'estafador', 'estafa', 'ladron', 'ladrón', 'basura', 'inutil',
  'inútil', 'payaso', 'robot de mierda', 'me aburres', 'aburres',
  'sonso', 'mongol', 'calla', 'callate', 'cállate', 'imbecil', 'brujo',
  'huevon', 'huevón', 'gil', 'boludo', 'tarado', 'retrasado', 'asco',
  'mentiroso', 'mentirosos', 'mentira', 'mienten', 'engano', 'fraude',
  'estafan', 'ladrones', 'ratero', 'sinverguenza', 'pesima', 'pesimo',
  'mal servicio', 'denuncia', 'indignado', 'indignada',
];

const COMMERCIAL = [
  'precio', 'cuanto', 'cuánto', 'costo', 'vale', 'stock', 'disponible',
  'talla', 'color', 'comprar', 'pedido', 'quiero', 'llevo', 'dame',
  'catalogo', 'catálogo', 'producto', 'pago', 'yape', 'plin', 'boleta',
  'factura', 'envio', 'envío', 'delivery', 'reclamo', 'garantia', 'garantía',
  'horario', 'direccion', 'dirección', 'tienda', 'local', 'whatsapp',
  'cotizar', 'cotizacion', 'cotización', 'oferta', 'descuento',
];

const NONSENSE_ONLY = /^(?:[.\-_|!?\s]|oe|ola|hola|q|k|d|ok|ya|no|si|sí|tmr|xd+|jaja+|jeje+|aaa+|eee+|mmm+|robot)$/i;

export type InterpreterRoute = 'pix' | 'encargado' | 'veopago';

export type InterpreterDecision = {
  route: InterpreterRoute;
  reason: string;
  rude: boolean;
  nonsenseBurst: boolean;
  strike?: number;
};

async function countRecentUserMessages(userId: string, windowMs = 90_000): Promise<{ count: number; shortSpam: number }> {
  try {
    const since = new Date(Date.now() - windowMs);
    const res = await query(
      `SELECT text FROM messages
       WHERE user_id = $1 AND sender = 'user' AND timestamp >= $2
       ORDER BY timestamp DESC LIMIT 12`,
      [userId, since]
    );
    const rows = res.rows || [];
    let shortSpam = 0;
    for (const r of rows) {
      const t = String(r.text || '').trim();
      if (!t || t.length <= 3 || NONSENSE_ONLY.test(t) || /^archivo\s+/i.test(t)) shortSpam++;
    }
    return { count: rows.length, shortSpam };
  } catch {
    return { count: 0, shortSpam: 0 };
  }
}

function looksCommercial(n: string): boolean {
  return COMMERCIAL.some((k) => n.includes(normalize(k)));
}

function looksRude(n: string): boolean {
  if (!n) return false;
  if (/\brobot\b/.test(n) && !looksCommercial(n)) return true;
  return RUDE.some((k) => n.includes(normalize(k)));
}

/** Pide un humano ya: el encargado toma el chat, no el bot de ventas. */
function looksNeedsHuman(n: string): boolean {
  if (!n) return false;
  return (
    /\b(humano|asesor|asesora)\b/.test(n) ||
    /\b(persona real|alguien real|alguien de verdad)\b/.test(n) ||
    /\b(urgente|urgencia|emergencia)\b/.test(n) ||
    /\bhablar con (alguien|una persona|un asesor|un humano|el encargado|ustedes)\b/.test(n) ||
    /\b(pasame|pasenme|comunicame|comuniquenme) con\b/.test(n) ||
    /\bno quiero (el |un )?(bot|robot)\b/.test(n) ||
    /\bnecesito (un humano|una persona|un asesor|ayuda urgente|que me atiendan)\b/.test(n) ||
    /\b(que me atienda|atiendame) (una persona|alguien|un humano|el encargado)\b/.test(n)
  );
}

function looksLikePaymentProof(n: string): boolean {
  if (!n) return false;
  if (/\b(precio|cuanto cuesta|cuanto sale|cuanto es|aceptan yape|tienen yape|numero de yape|cuenta yape|como pago|como yapear)\b/.test(n)) {
    return false;
  }
  return (
    /\b(ya (te )?pague|te yapee|yapee|ahi (te )?(mande|va)|comprobante|captura|pagar con yape|pague con yape)\b/.test(n) ||
    /\b(yapeo|yapeaste|yapearon|codigo de seguridad)\b/.test(n) ||
    /\bcodigo \d{3}\b/.test(n)
  );
}

const VEOPAGO_ACK =
  '✅ *VEOPAGO* está comparando tu pago con las notificaciones de Yape que llegan al celular. ' +
  'Cuando el código, el monto y el nombre coincidan, PIX registra la venta con el producto, el detalle, el monto y quién pagó.';

function looksLikeSalesBrochure(text: string): boolean {
  const n = normalize(text);
  if (!n) return false;
  return (
    n.includes('nos dedicamos') ||
    n.includes('atendemos por') ||
    n.includes('horario de atencion') ||
    n.includes('preguntame por productos') ||
    n.includes('precios o disponibilidad') ||
    (n.includes('somos ') && (n.includes('horario') || n.includes('dedicamos')))
  );
}

function hasTag(tags: any, tag: string): boolean {
  if (!Array.isArray(tags)) return false;
  return tags.map(String).includes(tag);
}

function getStrike(tags: string[]): number {
  for (const t of tags) {
    const m = String(t).match(/^encargado_strike:(\d+)$/);
    if (m) return Math.min(5, Number(m[1]) || 0);
  }
  return 0;
}

function getClaimMs(tags: string[]): number {
  for (const t of tags) {
    const m = String(t).match(/^encargado_claim:(\d+)$/);
    if (m) return Number(m[1]) || 0;
  }
  return 0;
}

function setStrikeTags(tags: string[], strike: number): string[] {
  const next = tags.filter((t) => !String(t).startsWith(TAG_STRIKE_PREFIX));
  if (strike > 0) next.push(`${TAG_STRIKE_PREFIX}${strike}`);
  return next;
}

function setClaimTags(tags: string[], ms: number): string[] {
  const next = tags.filter((t) => !String(t).startsWith(TAG_CLAIM_PREFIX));
  next.push(`${TAG_CLAIM_PREFIX}${ms}`);
  return next;
}

/** Reserva el turno de respuesta. false = otro mensaje ya se quedó con el turno. */
function tryClaimReplySlot(userId: string, tags: string[], force = false): { ok: boolean; tags: string[] } {
  const now = Date.now();
  const mem = memoryClaim.get(userId) || 0;
  const dbClaim = getClaimMs(tags);
  const last = Math.max(mem, dbClaim);
  if (!force && last && now - last < REPLY_COOLDOWN_MS) {
    return { ok: false, tags };
  }
  memoryClaim.set(userId, now);
  return { ok: true, tags: setClaimTags(tags, now) };
}

async function recentChatSnippet(userId: string, limit = 8): Promise<string> {
  try {
    const res = await query(
      `SELECT sender, text FROM messages
       WHERE user_id = $1
       ORDER BY timestamp DESC LIMIT $2`,
      [userId, limit]
    );
    return (res.rows || [])
      .reverse()
      .map((r: any) => `${r.sender === 'user' ? 'Cliente' : 'Encargado'}: ${String(r.text || '').slice(0, 200)}`)
      .join('\n');
  } catch {
    return '';
  }
}

export async function interpretIncoming(opts: {
  userId: string;
  text: string;
  messageType?: string;
}): Promise<InterpreterDecision> {
  const text = String(opts.text || '').trim();
  const n = normalize(text);
  const type = opts.messageType || 'text';

  if (['image', 'video', 'audio', 'sticker', 'document'].includes(type) && (!n || /^archivo\s+/i.test(n))) {
    return { route: 'pix', reason: 'media_passthrough', rude: false, nonsenseBurst: false };
  }

  if (looksRude(n)) {
    return { route: 'encargado', reason: 'rude_language', rude: true, nonsenseBurst: false };
  }

  if (looksNeedsHuman(n)) {
    return { route: 'encargado', reason: 'human_urgent', rude: false, nonsenseBurst: false };
  }

  if (looksLikePaymentProof(n)) {
    return { route: 'veopago', reason: 'payment_validation', rude: false, nonsenseBurst: false };
  }

  const { count, shortSpam } = await countRecentUserMessages(opts.userId);
  const thisShort = !text || text.length <= 3 || NONSENSE_ONLY.test(text);
  const shortSpamNow = shortSpam + (thisShort ? 1 : 0);
  const countNow = count + (text ? 1 : 0);
  const nonsenseBurst = shortSpamNow >= 3 || (countNow >= 4 && shortSpamNow >= 2 && thisShort);

  if (nonsenseBurst && !looksCommercial(n)) {
    return { route: 'encargado', reason: 'nonsense_burst', rude: false, nonsenseBurst: true };
  }

  if (thisShort && !looksCommercial(n) && text.length > 0 && text.length < 8) {
    if (/^(hola|ola|oe|buenas|buenos dias|buenas tardes|buenas noches)\b/.test(n)) {
      return { route: 'pix', reason: 'greeting', rude: false, nonsenseBurst: false };
    }
  }

  if (/\b(webada|huevada|mierda|tu madre)\b/.test(n) && !looksCommercial(n.replace(/webada|huevada|mierda/g, ''))) {
    return { route: 'encargado', reason: 'hostile_offtopic', rude: true, nonsenseBurst: false };
  }

  if (
    /\b(garantia|garantias|reclamo|reclamos|devolucion|devoluciones|cambio de producto)\b/.test(n) ||
    /\b(horario|horarios|direccion|ubicacion|tienda fisica|local fisico)\b/.test(n) ||
    /\b(donde (estan|queda|estan ubicados)|donde queda|como llego|como llegar)\b/.test(n)
  ) {
    return { route: 'encargado', reason: 'company_kb_query', rude: false, nonsenseBurst: false };
  }

  return { route: 'pix', reason: 'commercial_or_normal', rude: false, nonsenseBurst: false };
}

function encargadoFallback(decision: InterpreterDecision): string {
  const strike = decision.strike || 1;
  if (decision.rude || decision.nonsenseBurst) {
    if (strike >= 3) {
      return (
        'Te atiende el *encargado de atención*. Esta conversación queda *totalmente registrada* y es revisada por gerencia. ' +
        'Si sigues con insultos o mensajes fuera de lugar, *te bloquearemos*. ' +
        'Si tienes un pedido o reclamo real, escríbelo con respeto y te ayudo.'
      );
    }
    if (strike === 2) {
      return (
        'Te atiende el *encargado de atención*. Te entiendo si estás molesto, pero así no vamos a avanzar. ' +
        'Cuéntame qué pasó con tu compra o qué necesitas, sin insultos, y lo resolvemos.'
      );
    }
    return (
      'Te atiende el *encargado de atención*. Veo que estás molesto y por eso paso yo, no el bot. ' +
      'Dime qué pasó con tu compra o tu reclamo, sin insultos, y lo resolvemos.'
    );
  }
  if (decision.reason === 'human_urgent') {
    return (
      'Te atiende el *encargado de atención*. Dejé al asistente automático a un lado. ' +
      'Dime en una frase qué necesitas con urgencia y lo veo ahora.'
    );
  }
  return 'Dime en una frase qué necesitas (producto, reclamo, horario o dirección) y te ayudo.';
}

export async function applyInterpreterGate(opts: {
  user: any;
  text: string;
  messageType?: string;
  companyId?: string | null;
  slotId?: string;
}): Promise<{ decision: InterpreterDecision; handledByEncargado: boolean; skipReply?: boolean }> {
  const user = opts.user;
  let tags: string[] = Array.isArray(user.tags) ? [...user.tags.map(String)] : [];
  // Refresco tags por si otro webhook concurrente ya reclamó
  try {
    const fresh = await UserModel.findById(user.id);
    if (fresh?.tags) tags = [...fresh.tags.map(String)];
  } catch {
    /* keep */
  }
  const alreadyPaused = hasTag(tags, TAG_INTERPRETER_PAUSE);
  const type = opts.messageType || 'text';
  const n = normalize(opts.text || '');

  let decision = await interpretIncoming({
    userId: user.id,
    text: opts.text,
    messageType: opts.messageType,
  });

  // Imágenes/stickers NUNCA cuentan como hostiles: Yape OCR y multimedia deben pasar.
  // (Antes hostile_media bloqueaba comprobantes Yape tras un insulto.)

  // Ya con Encargado + mensaje agresivo corto → siempre rude
  if (alreadyPaused && looksRude(n)) {
    decision = {
      route: 'encargado',
      reason: 'rude_language',
      rude: true,
      nonsenseBurst: false,
    };
  } else if (alreadyPaused && looksNeedsHuman(n)) {
    decision = {
      route: 'encargado',
      reason: 'human_urgent',
      rude: false,
      nonsenseBurst: false,
    };
  }

  if (alreadyPaused && decision.route === 'pix' && decision.reason !== 'media_passthrough') {
    const clearBuy =
      looksCommercial(n) &&
      /(precio|stock|pedido|comprar|catalogo|catálogo|talla|disponible|yape|pago)/i.test(n);
    if (!clearBuy) {
      decision = {
        route: 'encargado',
        reason: 'stay_encargado_kb',
        rude: looksRude(n),
        nonsenseBurst: false,
      };
    }
  }

  if (decision.route === 'veopago') {
    logger.info('INTERPRETE → VEOPAGO', { userId: user.id, reason: decision.reason });
    return { decision, handledByEncargado: true, skipReply: false };
  }

  if (decision.route === 'encargado') {
    let strike = getStrike(tags);
    const hostile = decision.rude || decision.nonsenseBurst || decision.reason === 'hostile_media';
    if (hostile) {
      strike = Math.min(5, strike + 1);
      tags = setStrikeTags(tags, strike);
    }
    decision.strike = hostile ? strike : getStrike(tags) || 1;

    if (!hasTag(tags, TAG_INTERPRETER_PAUSE)) tags.push(TAG_INTERPRETER_PAUSE);

    const firstTouch = !alreadyPaused;
    const mustWarn = hostile && strike === 3;
    // Claim atómico YA (memoria + tag) — evita 2 respuestas en carrera
    const claim = tryClaimReplySlot(user.id, tags, firstTouch || mustWarn);
    tags = claim.tags;
    const skipReply = !claim.ok;

    await UserModel.update(user.id, {
      is_bot_enabled: false,
      tags,
      kanban_status: (strike >= 3 || decision.rude ? 'critical' : 'urgent') as any,
    });
    try {
      await processCrmBrain(user.id, decision.rude ? 'pesima atencion' : 'ayuda', 'bot');
    } catch {
      /* ignore */
    }
    logger.info('INTERPRETE → ENCARGADO', {
      userId: user.id,
      reason: decision.reason,
      rude: decision.rude,
      strike: decision.strike,
      skipReply,
      claimOk: claim.ok,
    });
    // skipReply=false → sendEncargadoReply hará coalesce; si claim falló, silenciar
    return { decision, handledByEncargado: true, skipReply };
  }

  if (hasTag(tags, TAG_INTERPRETER_PAUSE) && decision.reason !== 'greeting') {
    const nextTags = tags
      .filter((t) => t !== TAG_INTERPRETER_PAUSE)
      .filter((t) => !String(t).startsWith(TAG_STRIKE_PREFIX))
      .filter((t) => !String(t).startsWith(TAG_CLAIM_PREFIX));
    memoryClaim.delete(user.id);
    await UserModel.update(user.id, { is_bot_enabled: true, tags: nextTags });
    logger.info('INTERPRETE → PIX reactivado', { userId: user.id, reason: decision.reason });
  }

  return { decision, handledByEncargado: false };
}

async function flushEncargadoReply(buf: {
  texts: string[];
  decision: InterpreterDecision;
  user: any;
  companyId: string | null;
  slotId: string;
}): Promise<void> {
  const user = buf.user;
  const slotId = buf.slotId;
  const companyId = buf.companyId;
  const strike = buf.decision.strike || 1;
  const customerText = buf.texts.filter(Boolean).join('\n') || '(sin texto)';
  const chatCtx = await recentChatSnippet(user.id);

  // Si el burst tiene insultos, forzar tono rude en la respuesta
  const burstRude = buf.texts.some((t) => looksRude(normalize(t))) || buf.decision.rude;
  const burstHuman = buf.texts.some((t) => looksNeedsHuman(normalize(t))) || buf.decision.reason === 'human_urgent';
  const decision: InterpreterDecision = {
    ...buf.decision,
    rude: burstRude || buf.decision.rude,
    nonsenseBurst: buf.decision.nonsenseBurst || buf.texts.length >= 3,
    route: burstRude ? 'encargado' : buf.decision.route,
    reason: burstRude
      ? buf.decision.reason
      : buf.decision.route === 'veopago'
        ? 'payment_validation'
        : burstHuman
          ? 'human_urgent'
          : buf.decision.reason,
  };

  const handoff = decision.rude || decision.nonsenseBurst || decision.reason === 'human_urgent';
  let reply = '';
  if (decision.route === 'veopago') {
    reply = VEOPAGO_ACK;
  } else if (handoff) {
    // Problemático o pide humano: el encargado responde directo. Nunca la ficha de ventas.
    reply = encargadoFallback(decision);
  } else {
    try {
      const { generateEncargadoReply } = await import('./encargadoKnowledgeService.js');
      reply = await generateEncargadoReply({
        customerText,
        decisionReason: decision.reason,
        rude: decision.rude,
        nonsenseBurst: decision.nonsenseBurst,
        companyId,
        slotId,
        strike,
        chatContext: chatCtx,
      });
    } catch (err: any) {
      logger.warn('INTERPRETE: knowledge reply falló', err?.message || err);
      reply = encargadoFallback(decision);
    }
  }
  if (decision.route !== 'veopago' && (!reply || looksLikeSalesBrochure(reply))) reply = encargadoFallback(decision);

  try {
    const { sendBotTextToUser } = await import('./channelOutboundService.js');
    const messageId = await sendBotTextToUser({
      user,
      text: reply,
      companyId,
      slotId,
    });
    if (messageId) {
      await MessageModel.create({
        user_id: user.id,
        whatsapp_message_id: messageId,
        sender: 'bot',
        text: reply,
        status: 'sent',
        timestamp: new Date(),
        company_id: companyId,
        slot_id: slotId,
      });
    }
    // Renovar claim al enviar (empieza cooldown desde el envío real)
    memoryClaim.set(user.id, Date.now());
  } catch (err: any) {
    logger.error('INTERPRETE: fallo envío Encargado', err?.message || err);
  }
}

/**
 * Encola la respuesta: espera COALESCE_MS por si llegan más mensajes seguidos.
 * Solo 1 respuesta por ráfaga.
 */
export async function sendEncargadoReply(opts: {
  user: any;
  decision: InterpreterDecision;
  companyId?: string | null;
  slotId?: string;
  customerText?: string;
  skipReply?: boolean;
}): Promise<void> {
  const user = opts.user;
  const userId = String(user.id);

  // Si no ganó el claim, igual acumular texto en buffer existente (si hay)
  const existing = coalesceBuf.get(userId);
  if (opts.skipReply) {
    if (existing && opts.customerText) {
      existing.texts.push(String(opts.customerText || ''));
      if (opts.decision.rude) existing.decision.rude = true;
      if (opts.decision.strike && (opts.decision.strike || 0) > (existing.decision.strike || 0)) {
        existing.decision.strike = opts.decision.strike;
      }
      logger.info('INTERPRETE: coalesce append (silenced)', { userId, n: existing.texts.length });
    } else {
      logger.info('INTERPRETE: Encargado silence (cooldown)', { userId });
    }
    return;
  }

  if (existing) {
    clearTimeout(existing.timer);
    existing.texts.push(String(opts.customerText || ''));
    if (opts.decision.rude) existing.decision.rude = true;
    if (opts.decision.nonsenseBurst) existing.decision.nonsenseBurst = true;
    if ((opts.decision.strike || 0) >= (existing.decision.strike || 0)) {
      existing.decision = { ...existing.decision, ...opts.decision };
    }
    existing.timer = setTimeout(() => {
      const buf = coalesceBuf.get(userId);
      coalesceBuf.delete(userId);
      if (buf) flushEncargadoReply(buf).catch((e) => logger.error('flush Encargado', e));
    }, COALESCE_MS);
    coalesceBuf.set(userId, existing);
    logger.info('INTERPRETE: coalesce reset timer', { userId, n: existing.texts.length });
    return;
  }

  const entry = {
    timer: setTimeout(() => {
      const buf = coalesceBuf.get(userId);
      coalesceBuf.delete(userId);
      if (buf) flushEncargadoReply(buf).catch((e) => logger.error('flush Encargado', e));
    }, COALESCE_MS),
    texts: [String(opts.customerText || '')],
    decision: { ...opts.decision },
    user,
    companyId: (opts.companyId || user.company_id || null) as string | null,
    slotId: opts.slotId || user.slot_id || 'slot-1',
  };
  coalesceBuf.set(userId, entry);
  logger.info('INTERPRETE: coalesce start', { userId });
}
