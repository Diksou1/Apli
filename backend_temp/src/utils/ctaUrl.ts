/**
 * WhatsApp Cloud API: `cta_url` exige `parameters.url` http(s) bien formada.
 * Corrige pegados con espacios, saltos de línea, caracteres invisibles, sin esquema, etc.
 */
export function normalizeWhatsAppCtaUrl(raw: string | undefined | null): string {
  if (raw == null) return '';
  let s = String(raw)
    .replace(/\u200B|\uFEFF|\u2060/g, '')
    .replace(/\r\n/g, '')
    .replace(/\n/g, '')
    .trim();
  if (!s) return '';
  s = s.replace(/^['"<([{]+|['")\]}>]+$/g, '').trim();
  if (!s) return '';

  const lower = s.toLowerCase();
  if (lower.startsWith('http://') || lower.startsWith('https://')) {
    return s;
  }
  if (/^(yape|plin):\/\//i.test(s)) {
    return s;
  }
  if (s.startsWith('//')) {
    return `https:${s}`;
  }
  if (/^[\w.-]+\.[a-zA-Z]{2,}/.test(s)) {
    return `https://${s}`;
  }
  return s;
}
