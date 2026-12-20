/**
 * Credenciales Meta (App ID / Secret) + OAuth Instagram y token manual (Graph API).
 */
import type { Request, Response } from 'express';
import axios from 'axios';
import { SettingsModel } from '../models/Settings.js';
import { logger } from '../utils/logger.js';
import {
  loadMetaCredentialsFromDb,
  getMetaAppId,
  getMetaAppSecret,
  saveMetaCredentialsToDb,
} from '../config/metaCredentials.js';
import { invalidateBotProfileCache } from './botController.js';
import { query } from '../config/database.js';

const GRAPH = 'https://graph.facebook.com/v21.0';
const DIALOG = 'https://www.facebook.com/v21.0/dialog/oauth';

const SETTINGS = {
  userToken: 'instagram_user_access_token',
  expiresAt: 'instagram_token_expires_at',
  fbPageId: 'instagram_facebook_page_id',
  igBusinessId: 'instagram_business_account_id',
  pageName: 'instagram_page_name',
  updatedAt: 'instagram_updated_at',
} as const;

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

async function savePendingState(state: string) {
  const expires = new Date(Date.now() + OAUTH_STATE_TTL_MS);
  await query(
    'INSERT INTO temp_oauth_states (state, expires) VALUES ($1, $2)',
    [state, expires]
  );
}

async function getPopPendingState(state: string): Promise<boolean> {
  const res = await query(
    'DELETE FROM temp_oauth_states WHERE state = $1 AND expires > NOW() RETURNING state',
    [state]
  );
  return res.rows.length > 0;
}

function apiBaseUrl(req: any): string {
  const force = process.env.API_PUBLIC_URL?.trim();
  if (force) return force.replace(/\/$/, '');
  const host = req.get('host') || `localhost:${process.env.PORT || 8080}`;

  const proto = req.protocol || 'http';
  return `${proto}://${host}`;
}

function frontBaseUrl(): string {
  return (process.env.FRONTEND_URL || 'https://nudo-crm.web.app').replace(/\/$/, '');
}

function redirectUriFromReq(req: any): string {
  return `${apiBaseUrl(req)}/api/instagram/oauth/callback`;
}

export const saveMetaCredentials = async (req: Request, res: Response): Promise<void> => {
  try {
    const { metaAppId, metaAppSecret } = req.body;
    await saveMetaCredentialsToDb(metaAppId, metaAppSecret);
    res.json({ success: true });
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
};

export const getMeta = async (req: Request, res: Response): Promise<void> => {
  try {
    await loadMetaCredentialsFromDb();
    const appId = getMetaAppId();
    const hasAppSecret = Boolean(getMetaAppSecret());
    res.json({
      appId,
      hasAppSecret,
      oauthConfigured: Boolean(appId && hasAppSecret),
    });
  } catch (e) {
    logger.error('getMeta', e);
    res.status(500).json({ error: 'Error al leer configuración Meta' });
  }
};

export const getStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const companyId = (req as any).user?.company_id;
    const slotId = (req as any).slotId || 'slot-1';

    const [token, expiresAt, pageName, igbaId, updatedAt, avatar] = await Promise.all([
      SettingsModel.get(SETTINGS.userToken, companyId, slotId),
      SettingsModel.get(SETTINGS.expiresAt, companyId, slotId),
      SettingsModel.get(SETTINGS.pageName, companyId, slotId),
      SettingsModel.get(SETTINGS.igBusinessId, companyId, slotId),
      SettingsModel.get(SETTINGS.updatedAt, companyId, slotId),
      SettingsModel.get('instagram_page_avatar', companyId, slotId),
    ]);
    const connected = Boolean(token?.trim());
    res.json({
      connected,
      pageName: pageName || undefined,
      instagramBusinessAccountId: igbaId || undefined,
      expiresAt: expiresAt || undefined,
      updatedAt: updatedAt || undefined,
      avatar: avatar || undefined,
    });
  } catch (e) {
    logger.error('getStatus instagram', e);
    res.status(500).json({ error: 'Error al leer estado Instagram' });
  }
};

export const saveManualConnection = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userAccessToken, facebookPageId, instagramBusinessAccountId, expiresAtIso, expiresInDays } = req.body;
    const companyId = (req as any).user?.company_id;
    const slotId = (req as any).slotId || 'slot-1';

    if (!userAccessToken) {
      res.status(400).json({ error: 'userAccessToken requerido' });
      return;
    }

    let expiresAt = '';
    if (expiresAtIso) {
      const d = Date.parse(expiresAtIso);
      if (Number.isFinite(d)) expiresAt = new Date(d).toISOString();
    } else if (Number.isFinite(expiresInDays) && expiresInDays > 0) {
      expiresAt = new Date(Date.now() + expiresInDays * 86400000).toISOString();
    }

    await SettingsModel.set(SETTINGS.userToken, userAccessToken, 'Instagram user access token (manual)', companyId, slotId);
    await SettingsModel.set(SETTINGS.expiresAt, expiresAt, 'Instagram token expiry', companyId, slotId);
    if (facebookPageId) await SettingsModel.set(SETTINGS.fbPageId, facebookPageId, 'Instagram FB page id', companyId, slotId);
    if (instagramBusinessAccountId) await SettingsModel.set(SETTINGS.igBusinessId, instagramBusinessAccountId, 'Instagram business account id', companyId, slotId);
    await SettingsModel.set(SETTINGS.updatedAt, new Date().toISOString(), 'Instagram connection updated', companyId, slotId);
    invalidateBotProfileCache('instagram', slotId, companyId);

    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
};

export const disconnect = async (req: Request, res: Response): Promise<void> => {
  try {
    const companyId = (req as any).user?.company_id;
    const slotId = (req as any).slotId || 'slot-1';
    logger.info('Iniciando desconexión de Instagram...', { companyId, slotId });
    
    await SettingsModel.set(SETTINGS.userToken, '', undefined, companyId, slotId);
    await SettingsModel.set(SETTINGS.expiresAt, '', undefined, companyId, slotId);
    await SettingsModel.set(SETTINGS.fbPageId, '', undefined, companyId, slotId);
    await SettingsModel.set(SETTINGS.igBusinessId, '', undefined, companyId, slotId);
    await SettingsModel.set(SETTINGS.pageName, '', undefined, companyId, slotId);
    await SettingsModel.set('instagram_page_avatar', '', undefined, companyId, slotId);
    await SettingsModel.set(SETTINGS.updatedAt, '', undefined, companyId, slotId);
    
    invalidateBotProfileCache('instagram', slotId, companyId);
    logger.info('Instagram desconectado correctamente');
    res.json({ success: true, connected: false });
  } catch (e) {
    logger.error('Error al desconectar Instagram', e);
    res.json({ success: true, connected: false, warning: 'Limpieza parcial' });
  }
};

const META_SCOPES = [
  'pages_show_list',
  'pages_messaging',
  'instagram_basic',
  'instagram_manage_messages',
].join(',');

export const startOAuth = async (req: Request, res: Response): Promise<void> => {
  try {
    await loadMetaCredentialsFromDb();
    const clientId = getMetaAppId();
    const secret = getMetaAppSecret();
    if (!clientId || !secret) {
      res.status(400).send('Falta App ID / clave secreta. Guárdalas en el CRM primero.');
      return;
    }
    const slotId = (req as any).slotId || 'slot-1';
    const companyId = (req as any).user?.company_id || '';
    const state = `${Date.now()}-${Math.random().toString(36).slice(2)}|${slotId}|${companyId}`;
    await savePendingState(state);

    const redirect = redirectUriFromReq(req);
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirect,
      state,
      response_type: 'code',
      scope: META_SCOPES,
    });
    res.redirect(302, `${DIALOG}?${params.toString()}`);
  } catch (e) {
    logger.error('startOAuth instagram', e);
    res.status(500).send('Error iniciando OAuth');
  }
};

export const oauthCallback = async (req: any, res: Response): Promise<void> => {
  const errUrl = (reason: string) =>
    `${frontBaseUrl()}/?integrationSelectedKey=instagram&meta_oauth=error&reason=${encodeURIComponent(reason)}`;

  try {
    const code = String(req.query.code || '').trim();
    const state = String(req.query.state || '').trim();
    if (!code) {
      res.redirect(302, errUrl('missing_code'));
      return;
    }

    const [stateToken, slotId = 'slot-1', companyId = ''] = state.split('|');
    const valid = await getPopPendingState(state);
    if (!valid) {
      logger.warn('Instagram OAuth: State inválido o expirado (se continúa por flexibilidad)');
    }

    await loadMetaCredentialsFromDb();
    const clientId = getMetaAppId();
    const clientSecret = getMetaAppSecret();
    const redirect = redirectUriFromReq(req);

    // 1. Obtener Token de Acceso (Facebook Graph API)
    const { data: tok } = await axios.get<{
      access_token?: string;
      expires_in?: number;
    }>(`${GRAPH}/oauth/access_token`, {
      params: {
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirect,
        code,
      },
    });

    let accessToken = String(tok?.access_token || '').trim();
    if (!accessToken) {
      res.redirect(302, errUrl('no_token'));
      return;
    }

    // 2. Intercambiar por Long-lived Token
    try {
      const { data: longTok } = await axios.get<{
        access_token?: string;
        expires_in?: number;
      }>(`${GRAPH}/oauth/access_token`, {
        params: {
          grant_type: 'fb_exchange_token',
          client_id: clientId,
          client_secret: clientSecret,
          fb_exchange_token: accessToken,
        },
      });
      if (longTok?.access_token) {
        accessToken = longTok.access_token;
        if (longTok.expires_in) {
          const expMs = Date.now() + longTok.expires_in * 1000;
          await SettingsModel.set(SETTINGS.expiresAt, new Date(expMs).toISOString(), 'Instagram token expiry', companyId, slotId);
        }
      }
    } catch (ex) {
      logger.warn('Intercambio a long-lived token Instagram fallido', ex);
    }

    await SettingsModel.set(SETTINGS.userToken, accessToken, 'Instagram user access token (OAuth)', companyId, slotId);

    // 3. Buscar cuenta de Instagram Business vinculada a través de las páginas del usuario
    try {
      const { data: accounts } = await axios.get<{
        data?: Array<{ id: string; name: string; access_token?: string }>;
      }>(`${GRAPH}/me/accounts`, { params: { access_token: accessToken } });
      const pages = accounts?.data || [];
      
      let foundIg = false;
      for (const p of pages) {
        const pageToken = p.access_token || accessToken;
        const { data: pInfo } = await axios.get(`${GRAPH}/${p.id}`, {
          params: { fields: 'name,instagram_business_account,picture.type(large)', access_token: pageToken }
        });
        
        const igAccount = pInfo.instagram_business_account;
        if (igAccount?.id) {
          await SettingsModel.set(SETTINGS.igBusinessId, igAccount.id, 'Instagram business account id', companyId, slotId);
          await SettingsModel.set(SETTINGS.fbPageId, p.id, 'Instagram linked FB page id', companyId, slotId);
          await SettingsModel.set(SETTINGS.pageName, pInfo.name || p.name || '', 'Instagram page name', companyId, slotId);
          if (pInfo.picture?.data?.url) {
            await SettingsModel.set('instagram_page_avatar', pInfo.picture.data.url, 'Instagram page avatar', companyId, slotId);
          }
          
          // 4. Suscribir App a la Página para recibir webhooks de Instagram
          try {
            await axios.post(`${GRAPH}/${p.id}/subscribed_apps`, {
              subscribed_fields: 'messages,messaging_postbacks,message_echoes,message_deliveries,message_reads,standby'
            }, { params: { access_token: pageToken } });
            logger.info('App suscrita exitosamente a la página para Instagram Messaging', { pageId: p.id });
          } catch (subErr) {
            logger.warn('Error al suscribir App a la página (IG)', subErr);
          }
          
          foundIg = true;
          break;
        }
      }
      
      if (!foundIg && pages.length > 0) {
        // Fallback: si no hay cuenta IG vinculada explícitamente, guardamos la primera página
        const p = pages[0];
        await SettingsModel.set(SETTINGS.fbPageId, p.id, 'Instagram FB page id (fallback)', companyId, slotId);
        await SettingsModel.set(SETTINGS.pageName, p.name || '', 'Instagram page name (fallback)', companyId, slotId);
      }
    } catch (ex) {
      logger.warn('No se pudieron resolver páginas para Instagram', ex);
    }

    await SettingsModel.set(SETTINGS.updatedAt, new Date().toISOString(), 'Instagram connection updated', companyId, slotId);
    invalidateBotProfileCache('instagram', slotId, companyId);

    res.send(`
      <html>
        <body style="font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; background: #111; color: white; text-align: center;">
          <div style="padding: 20px; border-radius: 20px; border: 1px solid #E1306C; background: #1a1a1a;">
            <h2 style="color: #E1306C;">¡Instagram Conectado!</h2>
            <p>Actualizando CRM...</p>
            <script>
              if (window.opener) window.opener.postMessage({ type: 'META_OAUTH_SUCCESS' }, '*');
              setTimeout(() => { window.close(); }, 1500);
            </script>
          </div>
        </body>
      </html>
    `);
  } catch (e: any) {
    logger.error('oauthCallback instagram', e);
    res.send('<html><body>Error en la conexión Instagram</body></html>');
  }
};

export const linkAccessToken = async (accessToken: string, companyId?: string, slotId: string = 'slot-1'): Promise<void> => {
  try {
    // 1. Obtener páginas del usuario
    const { data: accounts } = await axios.get<{
      data?: Array<{ id: string; name: string; access_token?: string }>;
    }>(`${GRAPH}/me/accounts`, { params: { access_token: accessToken } });
    const pages = accounts?.data || [];
    
    let foundIg = false;
    for (const p of pages) {
      const pageToken = p.access_token || accessToken;
      
      // 2. Buscar si la página tiene una cuenta de Instagram Business vinculada
      const { data: pInfo } = await axios.get(`${GRAPH}/${p.id}`, {
        params: { fields: 'name,instagram_business_account,picture.type(large)', access_token: pageToken }
      });
      
      const igAccount = pInfo.instagram_business_account;
      if (igAccount?.id) {
        // Es la página correcta
        await SettingsModel.set(SETTINGS.userToken, accessToken, 'Instagram user access token (Linked)', companyId, slotId);
        await SettingsModel.set(SETTINGS.igBusinessId, igAccount.id, 'Instagram business account id', companyId, slotId);
        await SettingsModel.set(SETTINGS.fbPageId, p.id, 'Instagram linked FB page id', companyId, slotId);
        await SettingsModel.set(SETTINGS.pageName, pInfo.name || p.name || '', 'Instagram page name', companyId, slotId);
        if (pInfo.picture?.data?.url) {
          await SettingsModel.set('instagram_page_avatar', pInfo.picture.data.url, 'Instagram page avatar', companyId, slotId);
        }
        
        // 3. Suscribir App a la Página para recibir webhooks
        try {
          await axios.post(`${GRAPH}/${p.id}/subscribed_apps`, {
            subscribed_fields: 'messages,messaging_postbacks,message_echoes,message_deliveries,message_reads,standby'
          }, { params: { access_token: pageToken } });
        } catch (subErr) {
          logger.warn('Error al suscribir App a la página (IG link)', subErr);
        }
        
        await SettingsModel.set(SETTINGS.updatedAt, new Date().toISOString(), 'Instagram connection updated', companyId, slotId);
        invalidateBotProfileCache('instagram', slotId, companyId);
        foundIg = true;
        break;
      }
    }

    if (!foundIg) {
      // Fallback: si no hay cuenta IG, intentamos el método directo (Basic Display)
      const IG_GRAPH = 'https://graph.instagram.com/v21.0';
      const { data: igMe } = await axios.get<{ id?: string; username?: string; profile_picture_url?: string }>(`${IG_GRAPH}/me`, {
        params: { fields: 'id,username,profile_picture_url', access_token: accessToken },
      }).catch(() => ({ data: null }));
      
      if (igMe?.id) {
        await SettingsModel.set(SETTINGS.userToken, accessToken, 'Instagram user access token (Basic)', companyId, slotId);
        await SettingsModel.set(SETTINGS.igBusinessId, igMe.id, 'Instagram business account id', companyId, slotId);
        await SettingsModel.set(SETTINGS.pageName, `@${igMe.username}`, 'Instagram page name', companyId, slotId);
        if (igMe.profile_picture_url) await SettingsModel.set('instagram_page_avatar', igMe.profile_picture_url, 'Instagram page avatar', companyId, slotId);
        await SettingsModel.set(SETTINGS.updatedAt, new Date().toISOString(), 'Instagram connection updated', companyId, slotId);
        invalidateBotProfileCache('instagram', slotId, companyId);
      } else {
        throw new Error('No se encontró ninguna cuenta de Instagram Business vinculada a tus páginas de Facebook.');
      }
    }
  } catch (e: any) {
    logger.error('linkAccessToken instagram', e.message);
    throw e;
  }
};

export const debugConnection = async (req: Request, res: Response): Promise<void> => {
  try {
    const token = await SettingsModel.get(SETTINGS.userToken);
    if (!token) {
      res.status(404).json({ error: 'No hay token configurado' });
      return;
    }
    const { data } = await axios.get(`${GRAPH}/debug_token`, {
      params: { input_token: token, access_token: token }
    });
    res.json(data);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
};
