/**
 * OAuth2 Gmail: login y callback para obtener refresh_token en settings.
 */
import { Request, Response } from 'express';
import crypto from 'crypto';
import axios from 'axios';
import { SettingsModel } from '../models/Settings.js';
import { logger } from '../utils/logger.js';

const DEFAULT_GMAIL_REDIRECT_URI = ''; // Debe configurarse en Settings del CRM
const DEFAULT_GMAIL_SCOPES =
  'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.modify';

const GOOGLE_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token';

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const pendingOAuthStates = new Map<string, number>();

function cleanupPendingStates(): void {
  const now = Date.now();
  for (const [k, exp] of pendingOAuthStates) {
    if (exp < now) pendingOAuthStates.delete(k);
  }
}

function normalizeScopes(raw: string): string {
  return String(raw || '')
    .split(/[\s\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' ');
}

function frontendSuccessUrl(): string {
  const base = (process.env.FRONTEND_ORIGIN || 'https://nudo-crm.web.app').replace(/\/$/, '');
  return `${base}/?gmail_connected=1&settings_tab=integrations&integrationSelectedKey=email`;
}

function frontendErrorUrl(code: string, detail?: string): string {
  const base = (process.env.FRONTEND_ORIGIN || 'https://nudo-crm.web.app').replace(/\/$/, '');
  const q = new URLSearchParams({
    gmail_error: '1',
    settings_tab: 'integrations',
    integrationSelectedKey: 'email',
    reason: code,
  });
  if (detail) q.set('detail', detail.slice(0, 300));
  return `${base}/?${q.toString()}`;
}

/**
 * GET /api/gmail/oauth/login — redirige a la pantalla de consentimiento de Google.
 */
export const gmailOAuthLogin = async (_req: Request, res: Response): Promise<void> => {
  try {
    const [clientId, redirectUri, scopes] = await Promise.all([
      SettingsModel.get('gmail_client_id'),
      SettingsModel.get('gmail_redirect_uri'),
      SettingsModel.get('gmail_scopes'),
    ]);

    const cid = String(clientId || '').trim();
    if (!cid) {
      res.redirect(302, frontendErrorUrl('missing_client_id'));
      return;
    }

    const redir = String(redirectUri || '').trim() || DEFAULT_GMAIL_REDIRECT_URI;
    const scope = normalizeScopes(scopes || DEFAULT_GMAIL_SCOPES);

    cleanupPendingStates();
    const state = crypto.randomBytes(24).toString('hex');
    pendingOAuthStates.set(state, Date.now() + OAUTH_STATE_TTL_MS);

    const params = new URLSearchParams({
      client_id: cid,
      redirect_uri: redir,
      response_type: 'code',
      scope,
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state,
    });

    const url = `${GOOGLE_AUTH}?${params.toString()}`;
    logger.info('Gmail OAuth: redirigiendo a Google');
    res.redirect(302, url);
  } catch (e) {
    logger.error('Gmail OAuth login', e);
    res.redirect(302, frontendErrorUrl('login_failed'));
  }
};

/**
 * GET /api/gmail/oauth/callback — intercambia code por tokens y guarda refresh_token.
 */
export const gmailOAuthCallback = async (req: Request, res: Response): Promise<void> => {
  try {
    const qErr = String(req.query.error || '').trim();
    if (qErr) {
      logger.warn('Gmail OAuth callback error from Google', { error: qErr });
      res.redirect(302, frontendErrorUrl(qErr === 'access_denied' ? 'access_denied' : 'google_error', qErr));
      return;
    }

    const code = String(req.query.code || '').trim();
    const state = String(req.query.state || '').trim();
    if (!code || !state) {
      res.redirect(302, frontendErrorUrl('missing_code'));
      return;
    }

    cleanupPendingStates();
    const exp = pendingOAuthStates.get(state);
    if (!exp || exp < Date.now()) {
      res.redirect(302, frontendErrorUrl('invalid_state'));
      return;
    }
    pendingOAuthStates.delete(state);

    const [clientId, clientSecret, redirectUri] = await Promise.all([
      SettingsModel.get('gmail_client_id'),
      SettingsModel.get('gmail_client_secret'),
      SettingsModel.get('gmail_redirect_uri'),
    ]);

    const cid = String(clientId || '').trim();
    const secret = String(clientSecret || '').trim();
    const redir = String(redirectUri || '').trim() || DEFAULT_GMAIL_REDIRECT_URI;

    if (!cid || !secret) {
      res.redirect(302, frontendErrorUrl('missing_credentials'));
      return;
    }

    const body = new URLSearchParams({
      code,
      client_id: cid,
      client_secret: secret,
      redirect_uri: redir,
      grant_type: 'authorization_code',
    });

    const { data } = await axios.post<{
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      error?: string;
      error_description?: string;
    }>(GOOGLE_TOKEN, body.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });

    const refresh = String(data.refresh_token || '').trim();
    if (!refresh) {
      logger.warn('Gmail OAuth: respuesta sin refresh_token (prueba de nuevo con prompt=consent o revoca acceso en Google)');
      res.redirect(302, frontendErrorUrl('no_refresh_token'));
      return;
    }

    await SettingsModel.set('gmail_refresh_token', refresh, 'Gmail OAuth Refresh Token');
    logger.info('Gmail OAuth: refresh_token guardado');
    res.redirect(302, frontendSuccessUrl());
  } catch (e: any) {
    const apiMsg = e?.response?.data?.error_description || e?.response?.data?.error || e?.message || String(e);
    logger.error('Gmail OAuth callback', { apiMsg, data: e?.response?.data });
    res.redirect(302, frontendErrorUrl('token_exchange_failed', apiMsg));
  }
};
