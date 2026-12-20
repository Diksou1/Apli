/**
 * META_APP_ID / META_APP_SECRET: prioridad = BD (settings) > server/.env
 */
import { SettingsModel } from '../models/Settings.js';
import { logger } from '../utils/logger.js';

const KEYS = {
  appId: 'meta_app_id',
  appSecret: 'meta_app_secret',
} as const;

let cachedAppId = '';
let cachedAppSecret = '';

export async function loadMetaCredentialsFromDb(): Promise<void> {
  try {
    cachedAppId = (await SettingsModel.get(KEYS.appId))?.trim() || '';
    cachedAppSecret = (await SettingsModel.get(KEYS.appSecret))?.trim() || '';
  } catch (e) {
    logger.error('loadMetaCredentialsFromDb', e);
  }
}

export function getMetaAppId(): string {
  return cachedAppId || process.env.META_APP_ID || process.env.INSTAGRAM_APP_ID || '';
}

export function getMetaAppSecret(): string {
  return cachedAppSecret || process.env.META_APP_SECRET || process.env.INSTAGRAM_APP_SECRET || '';
}

/** Guarda credenciales desde el CRM y recarga en memoria. */
export async function saveMetaCredentialsToDb(appId: string, appSecret: string): Promise<void> {
  const id = appId.trim();
  if (!id) throw new Error('App ID es obligatorio');
  let sec = appSecret.trim();
  if (!sec) {
    const existing = getMetaAppSecret();
    if (!existing) throw new Error('App Secret es obligatorio');
    sec = existing;
  }
  await SettingsModel.set(KEYS.appId, id, 'Meta App ID');
  await SettingsModel.set(KEYS.appSecret, sec, 'Meta App Secret');
  await loadMetaCredentialsFromDb();
}
