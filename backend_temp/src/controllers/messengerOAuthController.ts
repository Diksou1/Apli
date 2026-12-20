/**
 * Credenciales Meta (App ID / Secret) + OAuth Messenger y token manual (Graph API).
 */
import type { Request, Response } from 'express';
import axios from 'axios';
import { SettingsModel } from '../models/Settings.js';
import { logger } from '../utils/logger.js';
import {
  loadMetaCredentialsFromDb,
  getMetaAppId,
  getMetaAppSecret,
} from '../config/metaCredentials.js';
import { invalidateBotProfileCache } from './botController.js';
import { query } from '../config/database.js';

const GRAPH = 'https://graph.facebook.com/v21.0';
const DIALOG = 'https://www.facebook.com/v21.0/dialog/oauth';

const SETTINGS = {
  userToken: 'messenger_user_access_token',
  expiresAt: 'messenger_token_expires_at',
  fbPageId: 'messenger_facebook_page_id',
  pageName: 'messenger_page_name',
  updatedAt: 'messenger_updated_at',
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
  return (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
}

function redirectUriFromReq(req: any): string {
  return `${apiBaseUrl(req)}/api/messenger/oauth/callback`;
}

export const getStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const companyId = (req as any).user?.company_id;
    const slotId = (req as any).slotId || 'slot-1';

    const [token, expiresAt, pageName, updatedAt, avatar] = await Promise.all([
      SettingsModel.get(SETTINGS.userToken, companyId, slotId),
      SettingsModel.get(SETTINGS.expiresAt, companyId, slotId),
      SettingsModel.get(SETTINGS.pageName, companyId, slotId),
      SettingsModel.get(SETTINGS.updatedAt, companyId, slotId),
      SettingsModel.get('messenger_page_avatar', companyId, slotId),
    ]);
    const connected = Boolean(token?.trim());
    res.json({
      connected,
      pageName: pageName || undefined,
      expiresAt: expiresAt || undefined,
      updatedAt: updatedAt || undefined,
      avatar: avatar || undefined,
    });
  } catch (e) {
    logger.error('getStatus messenger', e);
    res.status(500).json({ error: 'Error al leer estado Messenger' });
  }
};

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
    const scope = ['pages_show_list', 'pages_messaging'].join(',');
    
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirect,
      state,
      response_type: 'code',
      scope,
    });
    res.redirect(302, `${DIALOG}?${params.toString()}`);
  } catch (e) {
    logger.error('startOAuth messenger', e);
    res.status(500).send('Error iniciando OAuth');
  }
};

export const oauthCallback = async (req: any, res: Response): Promise<void> => {
  const errUrl = (reason: string) =>
    `${frontBaseUrl()}/?integrationSelectedKey=messenger&meta_oauth=error&reason=${encodeURIComponent(reason)}`;

  try {
    const code = String(req.query.code || '').trim();
    const state = String(req.query.state || '').trim();
    if (!code || !state) {
      res.redirect(302, errUrl('missing_code'));
      return;
    }
    
    const [stateToken, slotId = 'slot-1', companyId = ''] = state.split('|');
    const valid = await getPopPendingState(state);
    if (!valid) {
      logger.warn('Messenger OAuth: State inválido o expirado');
    }

    await loadMetaCredentialsFromDb();
    const clientId = getMetaAppId();
    const clientSecret = getMetaAppSecret();
    const redirect = redirectUriFromReq(req);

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
          await SettingsModel.set(SETTINGS.expiresAt, new Date(expMs).toISOString(), 'Messenger token expiry', companyId, slotId);
        }
      }
    } catch (ex) {
      logger.warn('Intercambio a long-lived token Messenger fallido', ex);
    }

    await SettingsModel.set(SETTINGS.userToken, accessToken, 'Messenger user access token (OAuth)', companyId, slotId);

    try {
      const { data: accounts } = await axios.get<{
        data?: Array<{ id: string; name: string; access_token?: string }>;
      }>(`${GRAPH}/me/accounts`, { params: { access_token: accessToken } });
      const pages = accounts?.data || [];
      
      if (pages.length > 0) {
        const p = pages[0];
        const pageToken = p.access_token || accessToken;
        
        try {
          const { data: pInfo } = await axios.get(`${GRAPH}/${p.id}`, {
            params: { fields: 'name,picture.type(large)', access_token: pageToken }
          });
          
          await SettingsModel.set(SETTINGS.pageName, pInfo.name || p.name || '', 'Messenger page name', companyId, slotId);
          if (pInfo.picture?.data?.url) {
            await SettingsModel.set('messenger_page_avatar', pInfo.picture.data.url, 'Messenger page avatar', companyId, slotId);
          }
        } catch (infoErr) {
          logger.warn('No se pudo obtener info extendida de la página Messenger', infoErr);
          await SettingsModel.set(SETTINGS.pageName, p.name || '', 'Messenger page name');
        }

        await SettingsModel.set(SETTINGS.fbPageId, p.id, 'Messenger FB page id', companyId, slotId);
        
        try {
           await axios.post(`${GRAPH}/${p.id}/subscribed_apps`, {
             subscribed_fields: 'messages,messaging_postbacks,messaging_optins,message_deliveries,message_reads'
           }, { params: { access_token: pageToken } });
        } catch (subErr) {
           logger.warn('Suscripción fallida', subErr);
        }
      }
    } catch (ex) {
      logger.warn('No se pudieron resolver páginas para Messenger', ex);
    }

    await SettingsModel.set(SETTINGS.updatedAt, new Date().toISOString(), 'Messenger connection updated', companyId, slotId);
    invalidateBotProfileCache('messenger', slotId, companyId);

    res.send(`
      <html>
        <body style="font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; background: #111; color: white; text-align: center;">
          <div style="padding: 20px; border-radius: 20px; border: 1px solid #0084FF; background: #1a1a1a;">
            <h2 style="color: #0084FF;">¡Conexión Exitosa!</h2>
            <p>Sincronizando con el CRM...</p>
            <script>
              if (window.opener) window.opener.postMessage({ type: 'META_OAUTH_SUCCESS' }, '*');
              setTimeout(() => { window.close(); }, 1500);
            </script>
          </div>
        </body>
      </html>
    `);
  } catch (e: unknown) {
    logger.error('oauthCallback messenger', e);
    res.send('<html><body>Error en la conexión</body></html>');
  }
};

export const linkAccessToken = async (accessToken: string, companyId?: string, slotId: string = 'slot-1'): Promise<void> => {
  try {
    const { data: accounts } = await axios.get<{
      data?: Array<{ id: string; name: string; access_token?: string }>;
    }>(`${GRAPH}/me/accounts`, { params: { access_token: accessToken } });
    const pages = accounts?.data || [];
    
    if (pages.length > 0) {
      const p = pages[0];
      const pageToken = p.access_token || accessToken;
      
      const { data: pInfo } = await axios.get(`${GRAPH}/${p.id}`, {
        params: { fields: 'name,picture.type(large)', access_token: pageToken }
      });
      
      await SettingsModel.set(SETTINGS.userToken, accessToken, 'Messenger user access token (Linked)', companyId, slotId);
      await SettingsModel.set(SETTINGS.pageName, pInfo.name || p.name || '', 'Messenger page name', companyId, slotId);
      if (pInfo.picture?.data?.url) {
        await SettingsModel.set('messenger_page_avatar', pInfo.picture.data.url, 'Messenger page avatar', companyId, slotId);
      }
      await SettingsModel.set(SETTINGS.fbPageId, p.id, 'Messenger FB page id', companyId, slotId);
      
      // 3. Suscribir App a la Página para recibir webhooks
      try {
        await axios.post(`${GRAPH}/${p.id}/subscribed_apps`, {
          subscribed_fields: 'messages,messaging_postbacks,messaging_optins,message_deliveries,message_reads,standby'
        }, { params: { access_token: pageToken } });
      } catch (subErr) {
        logger.warn('Error al suscribir App a la página (Messenger link)', subErr);
      }

      await SettingsModel.set(SETTINGS.updatedAt, new Date().toISOString(), 'Messenger connection updated', companyId, slotId);
      invalidateBotProfileCache('messenger', slotId, companyId);
    } else {
      throw new Error('No se encontraron páginas vinculadas');
    }
  } catch (e: any) {
    logger.error('linkAccessToken messenger', e.message);
    throw e;
  }
};

export const disconnect = async (req: Request, res: Response): Promise<void> => {
  try {
    const companyId = (req as any).user?.company_id;
    const slotId = (req as any).slotId || 'slot-1';
    logger.info('Iniciando desconexión de Messenger...', { companyId, slotId });
    
    await SettingsModel.set(SETTINGS.userToken, '', undefined, companyId, slotId);
    await SettingsModel.set(SETTINGS.expiresAt, '', undefined, companyId, slotId);
    await SettingsModel.set(SETTINGS.fbPageId, '', undefined, companyId, slotId);
    await SettingsModel.set(SETTINGS.pageName, '', undefined, companyId, slotId);
    await SettingsModel.set('messenger_page_avatar', '', undefined, companyId, slotId);
    await SettingsModel.set(SETTINGS.updatedAt, '', undefined, companyId, slotId);
    
    invalidateBotProfileCache('messenger', slotId, companyId);
    logger.info('Messenger desconectado correctamente');
    res.json({ success: true, connected: false });
  } catch (e) {
    logger.error('Error al desconectar Messenger', e);
    // Devolvemos éxito de todos modos para que el UI se limpie
    res.json({ success: true, connected: false, warning: 'Limpieza parcial' });
  }
};

export const saveManualConnection = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userAccessToken, facebookPageId, expiresAtIso, expiresInDays } = req.body;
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

    await SettingsModel.set(SETTINGS.userToken, userAccessToken, 'Messenger user access token (manual)', companyId, slotId);
    await SettingsModel.set(SETTINGS.expiresAt, expiresAt, 'Messenger token expiry', companyId, slotId);
    if (facebookPageId) await SettingsModel.set(SETTINGS.fbPageId, facebookPageId, 'Messenger FB page id', companyId, slotId);
    await SettingsModel.set(SETTINGS.updatedAt, new Date().toISOString(), 'Messenger connection updated', companyId, slotId);
    invalidateBotProfileCache('messenger', slotId, companyId);

    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
};
