/**
 * Texto listo para WhatsApp (móvil): líneas claras y bloques monoespaciados
 * para que Cuenta / CCI se seleccionen y copien con menos esfuerzo.
 */
export interface BankPaymentTextInput {
  name: string;
  bank: string;
  cci?: string;
  accountNumber?: string;
  mode?: 'text' | 'url';
  linkType?: 'banca' | 'yape' | 'plin' | 'otros' | 'custom';
  phoneNumber?: string;
  /** Alias si el JSON llega en snake_case */
  phone_number?: string;
  /** Deep link alternativo p. ej. yape://send/51999999999 */
  url?: string;
  otherDetails?: string;
}

function trimLines(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function monoBlock(value: string): string {
  const v = value.replace(/\r/g, '').trim();
  if (!v) return '';
  return '```\n' + v + '\n```';
}

/** Un solo salto antes del pie (sin línea en blanco extra). */
export const BANK_TRANSFER_WHATSAPP_FOOTER =
  '\n_Cuando transfieras, envía tu comprobante por aquí._';

/** Parte 2 — Encabezado, beneficiario y banco (mensaje aparte). */
export function formatBankPaymentPart2Header(data: BankPaymentTextInput): string {
  if (data.mode === 'url') return '';

  const name = trimLines(data.name || '');
  const bank = trimLines(data.bank || '');
  return ['💰 Datos de pago', `Beneficiario: ${name}`, `Banco: ${bank}`].join('\n').trim();
}

/** Parte 3 — Solo número de cuenta en bloque monoespaciado. */
export function formatBankPaymentPart3Account(data: BankPaymentTextInput): string {
  if (data.mode === 'url') return '';
  const account = (data.accountNumber || '').replace(/\s/g, '').trim();
  if (!account) return '';
  return `Cuenta\n${monoBlock(account)}`;
}

/** Parte 4 — Solo CCI en bloque monoespaciado. */
export function formatBankPaymentPart4Cci(data: BankPaymentTextInput): string {
  if (data.mode === 'url') return '';
  const cci = (data.cci || '').replace(/\s/g, '').trim();
  if (!cci) return '';
  return `CCI\n${monoBlock(cci)}`;
}

/**
 * Dígitos Yape/Plin: phoneNumber, phone_number, cuenta (mismo campo a veces), o url yape://send/…
 */
export function resolveYapePlinPhoneDigits(data: BankPaymentTextInput): string {
  const fromStrDigits = (v: unknown) =>
    String(v ?? '')
      // Si viene con separadores tipo "999-888-777", lo limpiamos.
      .replace(/\D/g, '')
      .trim();
  let p = fromStrDigits(data.phoneNumber);
  if (!p) p = fromStrDigits(data.phone_number);
  if (!p) p = fromStrDigits(data.accountNumber);
  if (p) return p;
  const u = String(data.url || '').trim();
  const m = u.match(/^(yape|plin):\/\/send\/(\d+)/i);
  return m ? m[2] : '';
}

/** Asegura phoneNumber y modo texto cuando hay enlace Yape/Plin con datos dispersos. */
export function normalizeYapePlinPaymentData(data: BankPaymentTextInput): BankPaymentTextInput {
  const lt = String(data.linkType || '').toLowerCase();
  const bankLt = String(data.bank || '').toLowerCase();
  const effectiveLt = lt === 'yape' || lt === 'plin' ? lt : bankLt === 'yape' || bankLt === 'plin' ? bankLt : lt;
  if (effectiveLt !== 'yape' && effectiveLt !== 'plin') return data;
  const digits = resolveYapePlinPhoneDigits(data);
  if (!digits) return data;
  const mode = data.mode === 'url' ? 'text' : data.mode;
  return {
    ...data,
    // Si el JSON guardó "YAPE"/"Plin", lo normalizamos.
    linkType: effectiveLt as 'yape' | 'plin',
    phoneNumber: digits,
    mode: mode || 'text',
  };
}

/** Yape / Plin: solo texto (número), sin CCI/cuenta bancaria. */
function formatYapePlinPhonePart(data: BankPaymentTextInput): string {
  if (data.mode === 'url') return '';
  const phone = resolveYapePlinPhoneDigits(data);
  if (!phone) return '';
  const lt = String(data.linkType || '').toLowerCase();
  const bankLt = String(data.bank || '').toLowerCase();
  const effectiveLt = lt === 'yape' || lt === 'plin' ? lt : bankLt === 'yape' || bankLt === 'plin' ? bankLt : lt;
  const label = effectiveLt === 'plin' ? 'Número de Plin' : 'Número de Yape';
  return `${label}\n${monoBlock(phone)}`;
}

/** Construye los trozos de texto a enviar como mensajes separados (sin pie final). */
export function buildBankTransferTextParts(data: BankPaymentTextInput): string[] {
  const normalized = normalizeYapePlinPaymentData(data);
  if (normalized.mode === 'url') return [];

  const nLt = String(normalized.linkType || '').toLowerCase();
  if (nLt === 'yape' || nLt === 'plin') {
    const p2 = formatBankPaymentPart2Header(normalized);
    const pPhone = formatYapePlinPhonePart(normalized);
    return [p2, pPhone].filter((s) => s.length > 0);
  }

  if (String(data.linkType || '').toLowerCase() === 'otros') {
    const p2 = formatBankPaymentPart2Header(data);
    const notes = (data.otherDetails || '').replace(/\r\n/g, '\n').trim();
    if (!notes) return p2 ? [p2] : [];
    return [p2, notes].filter((s) => s.length > 0);
  }

  const p2 = formatBankPaymentPart2Header(data);
  const p3 = formatBankPaymentPart3Account(data);
  const p4 = formatBankPaymentPart4Cci(data);
  return [p2, p3, p4].filter((s) => s.length > 0);
}

/**
 * Un solo mensaje (legacy / pruebas). Preferir `buildBankTransferTextParts` + varios envíos.
 */
export function formatBankTransferWhatsAppText(data: BankPaymentTextInput): string {
  const prep =
    data.linkType === 'yape' || data.linkType === 'plin'
      ? normalizeYapePlinPaymentData(data)
      : data;
  if (prep.mode === 'url') return '';
  const parts = buildBankTransferTextParts(prep);
  if (parts.length === 0) return '';
  return (parts.join('\n') + BANK_TRANSFER_WHATSAPP_FOOTER).replace(/\n{3,}/g, '\n\n').trim();
}

/** Para guardar en BD el mismo mensaje sin repetir la imagen en la burbuja de texto. */
export function paymentFormatDataOnly(paymentFormat: {
  enabled: boolean;
  media?: { type: string; url: string; mime?: string };
  data: BankPaymentTextInput;
}): { enabled: boolean; data: BankPaymentTextInput } {
  return {
    enabled: paymentFormat.enabled,
    data: paymentFormat.data,
  };
}
