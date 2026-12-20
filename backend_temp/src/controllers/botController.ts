/**
 * Controlador para información del Bot
 */
import { Request, Response } from 'express';
import { getWhatsAppService } from '../services/whatsappService.js';
import { getGmailAccountEmailAddress } from '../services/gmailService.js';
import { logger } from '../utils/logger.js';
import { SettingsModel } from '../models/Settings.js';
import { ChannelModel } from '../models/Channel.js';

const CACHE_DURATION = 1000 * 60 * 5; // 5 min — perfil casi nunca cambia (era 30s)

type CachedEntry = { payload: Record<string, unknown>; at: number };
const profileCache = new Map<string, CachedEntry>();

function cacheGet(key: string, companyId: string, slotId: string = 'slot-1'): Record<string, unknown> | null {
  const compositeKey = `${companyId}:${slotId}:${key}`;
  const e = profileCache.get(compositeKey);
  if (e && Date.now() - e.at < CACHE_DURATION) return e.payload;
  return null;
}

function cacheSet(key: string, payload: Record<string, unknown>, companyId: string, slotId: string = 'slot-1'): void {
  profileCache.set(`${companyId}:${slotId}:${key}`, { payload, at: Date.now() });
}

const META_IG_PROFILE_CACHE_KEY = 'meta_ig_profile';
const META_MESSENGER_PROFILE_CACHE_KEY = 'meta_messenger_profile';

function invalidateMetaProfileCaches(companyId: string, slotId: string = 'slot-1'): void {
  profileCache.delete(`${companyId}:${slotId}:${META_IG_PROFILE_CACHE_KEY}`);
  profileCache.delete(`${companyId}:${slotId}:${META_MESSENGER_PROFILE_CACHE_KEY}`);
}

/** Tras conectar/desconectar o cambiar credenciales, forzar lectura fresca. */
export function invalidateBotProfileCache(
  channel: 'whatsapp' | 'email' | 'instagram' | 'messenger' | 'telegram' | 'sms' | 'all' = 'all',
  slotId: string = 'slot-1',
  companyId?: string
): void {
  if (!companyId) return;
  const prefix = `${companyId}:${slotId}`;
  if (channel === 'all' || channel === 'whatsapp') profileCache.delete(`${prefix}:whatsapp`);
  if (channel === 'all' || channel === 'email') profileCache.delete(`${prefix}:email`);
  if (channel === 'all' || channel === 'instagram' || channel === 'messenger') invalidateMetaProfileCaches(companyId, slotId);
  if (channel === 'all' || channel === 'telegram') profileCache.delete(`${prefix}:telegram`);
  if (channel === 'all' || channel === 'sms') profileCache.delete(`${prefix}:sms`);
}

const GRAPH_V = 'https://graph.facebook.com/v21.0';

type IgProfileFields = {
  username?: string;
  name?: string;
  profile_picture_url?: string;
  biography?: string;
  followers_count?: number;
};

type PagePictureFields = {
  name?: string;
  picture?: { data?: { url?: string } };
};

type GraphPageAccount = {
  id: string;
  name: string;
  access_token?: string;
  instagram_business_account?: (IgProfileFields & { id?: string }) | { id: string };
};

function avatarFallback(label: string, hex: string) {
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(label)}&background=${hex}&color=fff&size=128`;
}

function payloadFromIgUserFields(
  data: IgProfileFields,
  pageNameHint: string
): Record<string, unknown> {
  const username = String(data.username || '').trim();
  const name = String(data.name || username || pageNameHint || 'Instagram').trim();
  const display = username ? `@${username}` : name;
  const aboutParts = [data.biography ? String(data.biography) : ''];
  if (typeof data.followers_count === 'number')
    aboutParts.push(`${data.followers_count.toLocaleString()} seguidores`);
  return {
    name: display,
    about: aboutParts.filter(Boolean).join(' · ') || 'Cuenta Instagram conectada',
    avatar: String(data.profile_picture_url || '').trim() || avatarFallback(name, 'E4405F'),
    phoneNumber: '',
    address: '',
    description: data.biography ? String(data.biography) : '',
    email: '',
    websites: [] as string[],
    vertical: '',
  };
}

/** Instagram Business suele exigir el token de la **página**, no el de usuario, para foto y username. */
async function fetchInstagramUserProfile(
  igUserId: string,
  accessToken: string,
  nameHint = ''
): Promise<Record<string, unknown> | null> {
  try {
    const url = new URL(`${GRAPH_V}/${igUserId}`);
    url.searchParams.set(
      'fields',
      'username,name,profile_picture_url,biography,followers_count'
    );
    url.searchParams.set('access_token', accessToken);
    const r = await fetch(url.toString());
    const data = (await r.json()) as IgProfileFields & { error?: { message?: string } };
    const hasData = !!(data.username || data.name || data.profile_picture_url);
    if (r.ok && !data.error && hasData) {
      return payloadFromIgUserFields(data, nameHint);
    }
    if (data.error?.message) {
      logger.warn('Graph IG user', { igUserId, message: data.error.message });
    }
  } catch (e) {
    logger.warn('fetchInstagramUserProfile', e);
  }
  return null;
}

async function fetchFacebookPageProfile(
  pageId: string,
  accessToken: string,
  pageNameHint: string
): Promise<Record<string, unknown> | null> {
  try {
    const url = new URL(`${GRAPH_V}/${pageId}`);
    url.searchParams.set('fields', 'name,picture.type(large)');
    url.searchParams.set('access_token', accessToken);
    const r = await fetch(url.toString());
    const data = (await r.json()) as PagePictureFields & { error?: { message?: string } };
    if (r.ok && !data.error && data.name) {
      const name = String(data.name);
      return {
        name,
        about:
          pageNameHint && pageNameHint !== name
            ? `${name} · ${pageNameHint}`
            : 'Página conectada (Facebook / Meta)',
        avatar: data.picture?.data?.url || avatarFallback(name, '0084FF'),
        phoneNumber: '',
        address: '',
        description: '',
        email: '',
        websites: [] as string[],
        vertical: '',
      };
    }
  } catch (e) {
    logger.warn('fetchFacebookPageProfile', e);
  }
  return null;
}

/** Páginas del usuario + page access tokens (válidos para Instagram Graph). */
async function fetchManagedPages(userToken: string): Promise<GraphPageAccount[]> {
  try {
    const url = new URL(`${GRAPH_V}/me/accounts`);
    url.searchParams.set(
      'fields',
      'id,name,access_token,instagram_business_account{username,name,profile_picture_url,biography,followers_count}'
    );
    url.searchParams.set('limit', '50');
    url.searchParams.set('access_token', userToken);
    const r = await fetch(url.toString());
    const body = (await r.json()) as { data?: GraphPageAccount[]; error?: { message?: string } };
    if (!r.ok || body.error) {
      if (body.error?.message) logger.warn('me/accounts', { message: body.error.message });
      return [];
    }
    return body.data || [];
  } catch (e) {
    logger.warn('fetchManagedPages', e);
    return [];
  }
}

function igAccountId(p: GraphPageAccount): string {
  const ig = p.instagram_business_account;
  if (ig && typeof ig === 'object' && 'id' in ig && ig.id) return String(ig.id).trim();
  return '';
}

function scorePageForSelection(
  p: GraphPageAccount,
  fbPageId: string,
  igBusinessId: string
): number {
  let score = 0;
  if (fbPageId && p.id === fbPageId) score += 100;
  if (igBusinessId && igAccountId(p) === igBusinessId) score += 80;
  if (igAccountId(p)) score += 20;
  if (p.access_token) score += 5;
  return score;
}

/** Perfil Instagram / Messenger desde token e IDs guardados tras OAuth o token manual. */
async function buildMetaInstagramProfilePayload(companyId?: string, slotId: string = 'slot-1'): Promise<Record<string, unknown> | null> {
  const userToken = ((await SettingsModel.get('instagram_user_access_token', companyId, slotId)) || '').trim();
  if (!userToken) return null;

  const igBusinessId = ((await SettingsModel.get('instagram_business_account_id', companyId, slotId)) || '').trim();
  const pageName = ((await SettingsModel.get('instagram_page_name', companyId, slotId)) || '').trim();
  const fbPageId = ((await SettingsModel.get('instagram_facebook_page_id', companyId, slotId)) || '').trim();

  const pages = await fetchManagedPages(userToken);
  if (pages.length > 0) {
    const ordered = [...pages].sort(
      (a, b) =>
        scorePageForSelection(b, fbPageId, igBusinessId) -
        scorePageForSelection(a, fbPageId, igBusinessId)
    );

    for (const p of ordered) {
      const pageToken = (p.access_token || '').trim();
      if (!pageToken) continue;

      const igNode = p.instagram_business_account;
      if (igNode && typeof igNode === 'object' && 'username' in igNode) {
        const igFields = igNode as IgProfileFields;
        if (igFields.username || igFields.name || igFields.profile_picture_url) {
          return payloadFromIgUserFields(igFields, pageName || p.name);
        }
      }

      const igId = igAccountId(p) || igBusinessId;
      if (igId) {
        const igPayload = await fetchInstagramUserProfile(
          igId,
          pageToken,
          pageName || p.name
        );
        if (igPayload) return igPayload;
      }

      const pagePayload = await fetchFacebookPageProfile(p.id, pageToken, pageName || p.name);
      if (pagePayload) return pagePayload;
    }
  }

  if (igBusinessId) {
    const igPayload = await fetchInstagramUserProfile(igBusinessId, userToken, pageName);
    if (igPayload) return igPayload;
  }

  if (fbPageId) {
    const pagePayload = await fetchFacebookPageProfile(fbPageId, userToken, pageName);
    if (pagePayload) return pagePayload;
  }

  const savedAvatar = (await SettingsModel.get('instagram_page_avatar', companyId, slotId)) || '';
  if (pageName) {
    return {
      name: pageName,
      about: 'Cuenta conectada y lista.',
      avatar: savedAvatar || avatarFallback(pageName, 'E4405F'),
      phoneNumber: '',
      address: '',
      description: '',
      email: '',
      websites: [] as string[],
      vertical: '',
    };
  }

  return {
    name: 'Instagram / Meta',
    about: 'Token guardado; reconecta con OAuth para enlazar página e Instagram Business.',
    avatar: avatarFallback('IG', 'E4405F'),
    phoneNumber: '',
    address: '',
    description: '',
    email: '',
    websites: [] as string[],
    vertical: '',
  };
}

/**
 * Perfil para Messenger: identidad de la **página** (foto azul / nombre de página), no la cuenta IG Business.
 */
async function buildMetaMessengerProfilePayload(companyId?: string, slotId: string = 'slot-1'): Promise<Record<string, unknown> | null> {
  const userToken = ((await SettingsModel.get('messenger_user_access_token', companyId, slotId)) || '').trim();
  if (!userToken) return null;

  const pageName = ((await SettingsModel.get('messenger_page_name', companyId, slotId)) || '').trim();
  const fbPageId = ((await SettingsModel.get('messenger_facebook_page_id', companyId, slotId)) || '').trim();

  const pages = await fetchManagedPages(userToken);
  if (pages.length > 0) {
    const ordered = [...pages].sort(
      (a, b) =>
        scorePageForSelection(b, fbPageId, '') - scorePageForSelection(a, fbPageId, '')
    );

    for (const p of ordered) {
      const pageToken = (p.access_token || '').trim();
      if (!pageToken) continue;
      const pagePayload = await fetchFacebookPageProfile(p.id, pageToken, pageName || p.name);
      if (pagePayload) return pagePayload;
    }
  }

  if (fbPageId) {
    const pagePayload = await fetchFacebookPageProfile(fbPageId, userToken, pageName);
    if (pagePayload) return pagePayload;
  }

  const savedAvatar = (await SettingsModel.get('messenger_page_avatar', companyId, slotId)) || '';
  if (pageName) {
    return {
      name: pageName,
      about: 'Página de Messenger activa.',
      avatar: savedAvatar || avatarFallback(pageName, '0084FF'),
      phoneNumber: '',
      address: '',
      description: '',
      email: '',
      websites: [] as string[],
      vertical: '',
    };
  }

  return {
    name: 'Messenger',
    about: 'Token guardado; enlaza la página de Facebook para ver nombre y foto.',
    avatar: avatarFallback('Messenger', '0084FF'),
    phoneNumber: '',
    address: '',
    description: '',
    email: '',
    websites: [] as string[],
    vertical: '',
  };
}

async function buildTelegramBotProfilePayload(companyId?: string, slotId: string = 'slot-1'): Promise<Record<string, unknown> | null> {
  const [botUsername, botName] = await Promise.all([
    SettingsModel.get('telegram_bot_username', companyId, slotId),
    SettingsModel.get('telegram_bot_name', companyId, slotId),
  ]);
  const u = String(botUsername || '').trim();
  const n = String(botName || '').trim();
  if (!u && !n) return null;

  const display = u ? `@${u}` : n || 'Telegram Bot';
  return {
    name: display,
    about: 'Bot Telegram conectado',
    avatar: avatarFallback(u ? `@${u}` : display, '26A5E4'),
    phoneNumber: '',
    address: '',
    description: '',
    email: '',
    websites: [] as string[],
    vertical: '',
  };
}

async function buildTwilioProfilePayload(companyId?: string, slotId: string = 'slot-1'): Promise<Record<string, unknown> | null> {
  const phone = await SettingsModel.get('twilio_phone_number', companyId, slotId);
  if (!phone) return null;

  return {
    name: 'SMS / Twilio',
    about: 'Twilio conectado',
    avatar: avatarFallback('SMS', 'F22F46'),
    phoneNumber: String(phone).trim(),
    address: '',
    description: '',
    email: '',
    websites: [] as string[],
    vertical: '',
  };
}

/**
 * Perfil según canal: WhatsApp (Meta) o Email (Gmail API getProfile).
 */
export const getBotProfile = async (req: Request, res: Response): Promise<void> => {
  const slotId = (req as any).slotId || 'slot-1';
  const companyId = (req as any).user?.company_id;
  const channel = String(req.query.channel || 'whatsapp').toLowerCase();

  if (!companyId) {
    res.status(401).json({ error: 'Contexto de empresa no encontrado' });
    return;
  }

  const apiPublic =
    (process.env.API_PUBLIC_URL || '').trim().replace(/\/$/, '') ||
    `${req.protocol}://${req.get('host')}`;

  if (channel === 'email') {
    try {
      const hit = cacheGet('email', companyId, slotId);
      if (hit) {
        res.json(hit);
        return;
      }

      const emailAddr = await getGmailAccountEmailAddress();
      if (!emailAddr) {
        res.status(404).json({ error: 'Gmail no conectado o token inválido' });
        return;
      }

      const localPart = emailAddr.includes('@') ? emailAddr.split('@')[0] : emailAddr;
      const payload = {
        name: emailAddr,
        about: 'Cuenta Gmail conectada al CRM',
        avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(localPart)}&background=EA4335&color=fff`,
        phoneNumber: '',
        address: '',
        description: '',
        email: emailAddr,
        websites: [] as string[],
        vertical: '',
        channel: 'email',
        id: emailAddr,
      };

      cacheSet('email', payload, companyId, slotId);
      res.json(payload);
    } catch (error: any) {
      logger.error('Error al obtener perfil Gmail:', error.message);
      res.status(500).json({ error: 'Error al obtener perfil Gmail' });
    }
    return;
  }

  if (channel === 'instagram' || channel === 'messenger') {
    try {
      const cacheKey =
        channel === 'messenger' ? META_MESSENGER_PROFILE_CACHE_KEY : META_IG_PROFILE_CACHE_KEY;
      const hit = cacheGet(cacheKey, companyId, slotId);
      if (hit) {
        res.json({ ...hit, channel });
        return;
      }
      const base =
        channel === 'messenger'
          ? await buildMetaMessengerProfilePayload(companyId, slotId)
          : await buildMetaInstagramProfilePayload(companyId, slotId);
      if (!base) {
        res.json({ 
          connected: false,
          channel,
          name: channel === 'instagram' ? 'Instagram' : 'Messenger',
          about: 'Cuenta no conectada',
          avatar: avatarFallback(channel === 'instagram' ? 'IG' : 'MSG', channel === 'instagram' ?'E4405F' : '0084FF')
        });
        return;
      }
      cacheSet(cacheKey, base, companyId, slotId);
      res.json({ ...base, channel, id: base.phoneNumber || base.id || '' });
    } catch (error: any) {
      logger.error('Error al obtener perfil Instagram/Messenger:', error.message);
      res.status(500).json({ error: 'Error al obtener perfil Instagram/Messenger' });
    }
    return;
  }

  if (channel === 'telegram') {
    try {
      if (req.query.refresh === 'true') {
        profileCache.delete(`${companyId}:${slotId}:telegram`);
      }
      
      const hit = cacheGet('telegram', companyId, slotId);
      if (hit && req.query.refresh !== 'true') {
        res.json({ ...hit, channel: 'telegram' });
        return;
      }
      
      const base = await buildTelegramBotProfilePayload(companyId, slotId);
      if (!base) {
        res.json({ 
          connected: false,
          channel: 'telegram',
          name: 'Telegram Bot',
          about: 'Bot no conectado',
          avatar: avatarFallback('TG', '26A5E4')
        });
        return;
      }
      
      const payload = {
        ...base,
        avatar: `${apiPublic}/api/telegram/bot/avatar`,
        id: base.name,
      };
      cacheSet('telegram', payload, companyId, slotId);
      res.json({ ...payload, channel: 'telegram' });
    } catch (error: any) {
      logger.error('Error al obtener perfil Telegram:', error.message);
      res.status(500).json({ error: 'Error al obtener perfil Telegram' });
    }
    return;
  }

  if (channel === 'sms') {
    try {
      const hit = cacheGet('sms', companyId, slotId);
      if (hit) {
        res.json({ ...hit, channel: 'sms' });
        return;
      }
      const base = await buildTwilioProfilePayload(companyId, slotId);
      if (!base) {
        res.status(404).json({ error: 'Twilio no conectado' });
        return;
      }
      cacheSet('sms', base, companyId, slotId);
      res.json({ ...base, channel: 'sms', id: base.phoneNumber });
    } catch (error: any) {
      logger.error('Error al obtener perfil Twilio:', error.message);
      res.status(500).json({ error: 'Error al obtener perfil Twilio' });
    }
    return;
  }

  if (channel !== 'whatsapp') {
    res.status(404).json({ error: `Perfil no disponible para canal '${channel}'` });
    return;
  }

  try {
    const whatsappDisabled = (await SettingsModel.get('whatsapp_disabled', companyId, slotId)) ?? 'true';
    if (whatsappDisabled === 'true') {
      const channels = await ChannelModel.findAll(companyId, slotId);
      const hasActiveChannel = channels.some(c => c.type === 'whatsapp' && c.status === 'active');
      
      if (hasActiveChannel) {
        logger.info('Auto-habilitando WhatsApp al detectar canal activo pero deshabilitado en settings');
        await SettingsModel.set('whatsapp_disabled', 'false', 'Autocorregido por detección de canal activo', companyId, slotId);
      } else {
        res.json({
          connected: false,
          channel: 'whatsapp',
          name: 'WhatsApp',
          about: 'Sin cuenta conectada',
          avatar: avatarFallback('WA', '00a884'),
          phoneNumber: ''
        });
        return;
      }
    }

    const hit = cacheGet('whatsapp', companyId, slotId);
    if (hit) {
      res.json(hit);
      return;
    }

    let whatsappService;
    try {
      whatsappService = await getWhatsAppService(companyId, slotId);
    } catch (err: any) {
      // Si no hay canal configurado, devolvemos estado desconectado en lugar de fallar con 500
      res.json({
        connected: false,
        channel: 'whatsapp',
        name: 'WhatsApp',
        about: 'Sin cuenta conectada',
        avatar: avatarFallback('WA', '00a884'),
        phoneNumber: ''
      });
      return;
    }

    const channels = await ChannelModel.findAll(companyId, slotId);
    const whatsappChannel = channels.find(c => c.type === 'whatsapp');

    if (whatsappChannel && whatsappChannel.external_id === 'pending_id') {
      try {
        const { default: axios } = await import('axios');
        const meUrl = `https://graph.facebook.com/v21.0/me?fields=whatsapp_business_accounts&access_token=${whatsappChannel.access_token}`;
        const meR = await axios.get(meUrl);
        
        const wabaIds: string[] = [];
        if (meR.data?.whatsapp_business_accounts?.data) {
          meR.data.whatsapp_business_accounts.data.forEach((acc: any) => wabaIds.push(acc.id));
        }
        
        let resolved = false;
        for (const wabaId of wabaIds) {
          const phonesUrl = `https://graph.facebook.com/v21.0/${wabaId}/phone_numbers?access_token=${whatsappChannel.access_token}`;
          const phonesR = await axios.get(phonesUrl);
          const firstPhone = phonesR.data?.data?.[0];

          if (firstPhone && firstPhone.id) {
            const realPhoneId = firstPhone.id;
            const displayPhone = String(firstPhone.display_phone_number || '').trim();
            let verifiedName = String(firstPhone.verified_name || '').trim();
            
            if (!verifiedName || verifiedName === 'WhatsApp Business') {
                const appUrl = `https://graph.facebook.com/v21.0/1868394237179539?fields=name&access_token=${whatsappChannel.access_token}`;
                const appR = await axios.get(appUrl).catch(() => null);
                if (appR?.data?.name) verifiedName = appR.data.name;
            }
            
            if (!verifiedName) verifiedName = 'Iconos';

            const { query } = await import('../config/database.js');
            await query(
              'UPDATE channels SET external_id = $1, name = $2, updated_at = NOW() WHERE id = $3',
              [realPhoneId, verifiedName, whatsappChannel.id]
            );
            
            logger.info('Canal WhatsApp resuelto con éxito desde /me', { realPhoneId });
            invalidateBotProfileCache('whatsapp', slotId, companyId);
            
            res.json({
                name: verifiedName,
                about: 'Cuenta vinculada (Sincronizada)',
                avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(verifiedName)}&background=00a884&color=fff`,
                phoneNumber: displayPhone,
                address: '',
                description: '',
                email: '',
                websites: [],
                vertical: '',
                channel: 'whatsapp',
                id: displayPhone,
            });
            resolved = true;
            break;
          }
        }
        if (resolved) return;
      } catch (err: any) {
        logger.warn('Fallo en búsqueda profunda de IDs', { error: err.response?.data || err.message });
      }
    }

    const phoneDetails = await whatsappService.getPhoneNumberDetails();
    let profileData: any = null;
    try {
      profileData = await whatsappService.getBusinessProfile();
    } catch (e: any) {
      logger.warn('WhatsApp business profile falló; usando fallback');
      profileData = null;
    }

    const displayPhone = String(phoneDetails?.display_phone_number || '').trim();
    const verifiedName = String(phoneDetails?.verified_name || '').trim();
    const profile = profileData?.data?.[0] || {};

    const payload = {
        name: verifiedName || profile.name || displayPhone || 'WhatsApp Business',
        about: profile.about || 'Disponible',
        avatar: profile.profile_picture_url || 
               `https://ui-avatars.com/api/?name=${encodeURIComponent(verifiedName || 'WA')}&background=00a884&color=fff&size=128`,
        phoneNumber: displayPhone || 'Número no disponible',
        address: profile.address || '',
        description: profile.description || '',
        email: profile.email || '',
        websites: profile.websites || [],
        vertical: profile.vertical || '',
        channel: 'whatsapp',
        id: displayPhone || whatsappChannel?.id || '',
    };

    cacheSet('whatsapp', payload, companyId, slotId);
    res.json(payload);
  } catch (error: any) {
    const metaMsg = error?.response?.data?.error?.message || error?.message || 'Error desconocido';
    logger.error('Error crítico al obtener perfil del bot:', metaMsg);
    res.status(500).json({ error: 'Error al obtener perfil del bot', details: metaMsg });
  }
};
