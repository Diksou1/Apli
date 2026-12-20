/**
 * Envío de respuestas vía Gmail API (OAuth2 refresh token).
 * Credenciales: variables de entorno o tabla settings (gmail_client_id, gmail_client_secret, gmail_refresh_token).
 */
import axios from 'axios';
import { SettingsModel } from '../models/Settings.js';
import { logger } from '../utils/logger.js';

const GMAIL_API = 'https://gmail.googleapis.com/gmail/v1';

async function getCredentials(companyId?: string, slotId: string = 'slot-1'): Promise<{
  clientId: string;
  clientSecret: string;
  refreshToken: string;
} | null> {
  const clientId =
    process.env.GMAIL_CLIENT_ID?.trim() || (await SettingsModel.get('gmail_client_id', companyId, slotId))?.trim();
  const clientSecret =
    process.env.GMAIL_CLIENT_SECRET?.trim() || (await SettingsModel.get('gmail_client_secret', companyId, slotId))?.trim();
  const refreshToken =
    process.env.GMAIL_REFRESH_TOKEN?.trim() || (await SettingsModel.get('gmail_refresh_token', companyId, slotId))?.trim();

  if (!clientId || !clientSecret || !refreshToken) {
    return null;
  }
  return { clientId, clientSecret, refreshToken };
}

let cachedAccessTokens = new Map<string, { token: string; exp: number }>();

async function getAccessToken(companyId?: string, slotId: string = 'slot-1'): Promise<string> {
  const creds = await getCredentials(companyId, slotId);
  if (!creds) {
    throw new Error(
      'Gmail no configurado: define GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET y GMAIL_REFRESH_TOKEN (o guarda gmail_* en settings).'
    );
  }

  const now = Math.floor(Date.now() / 1000);
  const cached = cachedAccessTokens.get(slotId);
  if (cached && cached.exp > now + 60) {
    return cached.token;
  }

  const body = new URLSearchParams({
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    refresh_token: creds.refreshToken,
    grant_type: 'refresh_token',
  });

  const { data } = await axios.post<{
    access_token: string;
    expires_in: number;
  }>('https://oauth2.googleapis.com/token', body.toString(), {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  });

  const exp = now + (data.expires_in || 3600);
  cachedAccessTokens.set(slotId, { token: data.access_token, exp });
  return data.access_token;
}

function getHeader(
  headers: { name?: string; value?: string }[] | undefined,
  name: string
): string {
  if (!headers) return '';
  const h = headers.find((x) => (x.name || '').toLowerCase() === name.toLowerCase());
  return (h?.value || '').trim();
}

/** Parte MIME de Gmail (payload o hijo); el Subject a veces no está en la raíz en multipart. */
type GmailPayloadPart = {
  headers?: { name?: string; value?: string }[];
  parts?: GmailPayloadPart[];
};

function subjectFromGmailPayload(payload: GmailPayloadPart | undefined): string {
  if (!payload) return '';
  const fromRoot = getHeader(payload.headers, 'Subject');
  if (fromRoot) return fromRoot;
  if (Array.isArray(payload.parts)) {
    for (const p of payload.parts) {
      const s = subjectFromGmailPayload(p);
      if (s) return s;
    }
  }
  return '';
}

function parseEmailFromFromHeader(from: string): string {
  const m = from.match(/<([^>]+)>/);
  if (m) return m[1].trim();
  return from.trim();
}

function replySubject(orig: string): string {
  const s = (orig || '').trim();
  if (!s) return 'Re: (sin asunto)';
  if (/^re:\s/i.test(s)) return s;
  return `Re: ${s}`;
}

function encodeMimeSubject(s: string): string {
  if (/^[\x00-\x7F]*$/.test(s)) return s;
  return `=?UTF-8?B?${Buffer.from(s, 'utf8').toString('base64')}?=`;
}

function toBase64UrlRaw(email: string): string {
  return Buffer.from(email, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function normalizeGmailId(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  return s.replace(/^gmail:/i, '').replace(/^message:/i, '').trim();
}

export interface SendReplyParams {
  gmailMessageId: string;
  bodyText: string;
  /** HTML del cuerpo (editor enriquecido). Si viene, se envía multipart/alternative con texto plano + HTML. */
  bodyHtml?: string;
  /** Asunto mostrado en el CRM (cabecera del hilo) */
  fallbackSubject: string;
  /** Destinatario si no se puede leer From del mensaje original */
  toEmailFallback: string | null;
}

export interface SendReplyResult {
  gmailMessageId: string;
  threadId: string;
}

/**
 * Responde en el mismo hilo de Gmail usando users.messages.send.
 */
export async function sendReplyInThread(params: SendReplyParams, companyId?: string, slotId: string = 'slot-1'): Promise<SendReplyResult> {
  const accessToken = await getAccessToken(companyId, slotId);
  const baseMessageId = normalizeGmailId(params.gmailMessageId);

  const md = ['From', 'To', 'Subject', 'Message-ID', 'References', 'Reply-To'];
  const qp = new URLSearchParams({ format: 'metadata' });
  md.forEach((h) => qp.append('metadataHeaders', h));

  const { data: msg } = await axios.get<{
    threadId?: string;
    payload?: { headers?: { name: string; value: string }[] };
  }>(`${GMAIL_API}/users/me/messages/${encodeURIComponent(baseMessageId)}?${qp.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const headers = msg.payload?.headers || [];
  const from = getHeader(headers, 'From');
  const replyTo = getHeader(headers, 'Reply-To');
  const messageId = getHeader(headers, 'Message-ID');
  const references = getHeader(headers, 'References');
  const subject =
    getHeader(headers, 'Subject') || subjectFromGmailPayload(msg.payload as GmailPayloadPart | undefined);

  const to =
    (replyTo && parseEmailFromFromHeader(replyTo)) ||
    (from && parseEmailFromFromHeader(from)) ||
    params.toEmailFallback;

  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    throw new Error('No se pudo determinar el correo del destinatario para la respuesta.');
  }

  const subj = replySubject(subject || params.fallbackSubject);
  const inReplyTo = messageId || `<${baseMessageId}@gmail.invalid>`;
  const refLine = references ? `${references} ${inReplyTo}`.trim() : inReplyTo;

  const toB64Lines = (s: string) => {
    const b64 = Buffer.from(s, 'utf8').toString('base64');
    const lines: string[] = [];
    for (let i = 0; i < b64.length; i += 76) {
      lines.push(b64.slice(i, i + 76));
    }
    return lines.join('\r\n');
  };

  const htmlTrim = params.bodyHtml?.trim();
  const useHtml = Boolean(htmlTrim && htmlTrim.length > 0);

  let mime: string;
  if (useHtml) {
    const boundary = `bnd_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
    const plainB64 = toB64Lines(params.bodyText);
    const htmlWrapped = `<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body>${htmlTrim}</body></html>`;
    const htmlB64 = toB64Lines(htmlWrapped);
    mime = [
      `To: ${to}`,
      `Subject: ${encodeMimeSubject(subj)}`,
      `In-Reply-To: ${inReplyTo}`,
      `References: ${refLine}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      plainB64,
      '',
      `--${boundary}`,
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      htmlB64,
      '',
      `--${boundary}--`,
    ].join('\r\n');
  } else {
    const bodyB64 = toB64Lines(params.bodyText);
    mime = [
      `To: ${to}`,
      `Subject: ${encodeMimeSubject(subj)}`,
      `In-Reply-To: ${inReplyTo}`,
      `References: ${refLine}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      bodyB64,
    ].join('\r\n');
  }

  const raw = toBase64UrlRaw(mime);

  const sendBody: { threadId?: string; raw: string } = {
    raw,
  };
  if (msg.threadId) {
    sendBody.threadId = msg.threadId;
  }

  const { data: sent } = await axios.post<{ id: string; threadId?: string }>(
    `${GMAIL_API}/users/me/messages/send`,
    sendBody,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    }
  );

  logger.info('Gmail reply enviado', { id: sent.id, threadId: sent.threadId });

  return {
    gmailMessageId: sent.id,
    threadId: sent.threadId || msg.threadId || '',
  };
}

/**
 * Fecha/hora real del mensaje en Gmail (epoch ms), campo internalDate de la API.
 * @see https://developers.google.com/gmail/api/reference/rest/v1/users.messages
 */
export async function getGmailMessageInternalDateMs(gmailMessageId: string, companyId?: string, slotId: string = 'slot-1'): Promise<number | null> {
  const meta = await getGmailMessageMetadata(gmailMessageId, companyId, slotId);
  return meta.internalDateMs;
}

export async function getGmailMessageMetadata(gmailMessageId: string, companyId?: string, slotId: string = 'slot-1'): Promise<{
  internalDateMs: number | null;
  subject: string;
  threadId: string;
}> {
  const accessToken = await getAccessToken(companyId, slotId);
  const baseMessageId = normalizeGmailId(gmailMessageId);
  const qp = new URLSearchParams({ format: 'metadata' });
  qp.append('metadataHeaders', 'Subject');

  const parseMs = (raw: unknown): number | null => {
    if (raw === undefined || raw === null) return null;
    const n = parseInt(String(raw), 10);
    return Number.isFinite(n) ? n : null;
  };

  try {
    const { data } = await axios.get<{
      internalDate?: string;
      threadId?: string;
      payload?: { headers?: { name?: string; value?: string }[] };
    }>(
      `${GMAIL_API}/users/me/messages/${encodeURIComponent(baseMessageId)}?${qp.toString()}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    return {
      internalDateMs: parseMs(data.internalDate),
      subject: subjectFromGmailPayload(data.payload as GmailPayloadPart | undefined),
      threadId: String(data.threadId || ''),
    };
  } catch {
    // Fallback: algunos registros guardan threadId en lugar de messageId.
    const { data } = await axios.get<{
      id?: string;
      messages?: Array<{
        internalDate?: string;
        payload?: { headers?: { name?: string; value?: string }[] };
      }>;
    }>(`${GMAIL_API}/users/me/threads/${encodeURIComponent(baseMessageId)}?${qp.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    const messages = Array.isArray(data.messages) ? data.messages : [];
    const subject =
      messages
        .map((m) => subjectFromGmailPayload(m.payload as GmailPayloadPart | undefined))
        .find((s) => Boolean(s && s.trim())) || '';
    const internalDateMs = messages
      .map((m) => parseMs(m.internalDate))
      .filter((n): n is number => n !== null)
      .reduce<number | null>((mx, n) => (mx === null || n > mx ? n : mx), null);

    return {
      internalDateMs,
      subject,
      threadId: String(data.id || baseMessageId || ''),
    };
  }
}

/**
 * Dirección de la cuenta autorizada (Gmail API users.getProfile).
 * @see https://developers.google.com/gmail/api/reference/rest/v1/users/getProfile
 */
export async function getGmailAccountEmailAddress(companyId?: string, slotId: string = 'slot-1'): Promise<string | null> {
  try {
    const accessToken = await getAccessToken(companyId, slotId);
    const { data } = await axios.get<{ emailAddress?: string }>(`${GMAIL_API}/users/me/profile`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const email = String(data.emailAddress || '').trim();
    return email || null;
  } catch (e) {
    logger.warn('Gmail users.getProfile', { err: e instanceof Error ? e.message : String(e) });
    return null;
  }
}
