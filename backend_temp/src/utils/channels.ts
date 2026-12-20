export const SUPPORTED_CHANNELS = [
  'whatsapp',
  'telegram',
  'instagram',
  'messenger',
  'email',
  'sms',
  'tiktok',
  'leeme',
  'chatlive',
] as const;

export type SupportedChannel = (typeof SUPPORTED_CHANNELS)[number];

export const SEND_TEXT_CHANNELS = [
  'whatsapp',
  'telegram',
  'instagram',
  'messenger',
  'email',
  'sms',
] as const;

export const SEND_MEDIA_CHANNELS = [
  'whatsapp',
  'telegram',
  'instagram',
  'messenger',
  'sms',
] as const;

export function parseSupportedChannel(raw: unknown): SupportedChannel | null {
  const v = String(raw || '').trim().toLowerCase();
  if (!v) return null;
  return (SUPPORTED_CHANNELS as readonly string[]).includes(v) ? (v as SupportedChannel) : null;
}

