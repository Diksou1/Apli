import axios, { AxiosInstance } from 'axios';
import { logger } from '../utils/logger.js';
import { normalizePhoneNumber, isValidPhoneNumber, isValidMessage } from '../utils/validators.js';
import fs from 'fs';
import path from 'path';
import FormData from 'form-data';
import { getWhatsAppRuntimeConfig } from './whatsappConfigService.js';
import { normalizeWhatsAppCtaUrl } from '../utils/ctaUrl.js';

// Tipos para las respuestas de Meta API
interface SendMessageResponse {
  messaging_product: string;
  contacts: Array<{ input: string; wa_id: string }>;
  messages: Array<{ id: string }>;
}

interface MessageStatus {
  id: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  timestamp: string;
  recipient_id: string;
}

class WhatsAppService {
  private client: AxiosInstance;
  private phoneNumberId: string;
  private accessToken: string;
  private slotId: string;

  constructor(args: { phoneNumberId: string; accessToken: string; apiVersion: string; slotId?: string }) {
    this.phoneNumberId = args.phoneNumberId;
    this.accessToken = args.accessToken;
    this.slotId = args.slotId || 'slot-1';
    const META_API_BASE_URL = `https://graph.facebook.com/${args.apiVersion}`;

    this.client = axios.create({
      baseURL: META_API_BASE_URL,
      headers: {
        Authorization: `Bearer ${args.accessToken}`,
        'Content-Type': 'application/json',
      },
      timeout: 120000, // 2 min: subida de video/audio a Meta puede tardar
    });

    // Interceptor para logging
    this.client.interceptors.request.use(
      (config) => {
        logger.debug('Enviando request a Meta API', {
          url: config.url,
          method: config.method,
        });
        return config;
      },
      (error) => {
        logger.error('Error en request a Meta API', error);
        return Promise.reject(error);
      }
    );

    this.client.interceptors.response.use(
      (response) => {
        logger.debug('Respuesta de Meta API', {
          status: response.status,
          url: response.config.url,
        });
        return response;
      },
      (error) => {
        logger.error('Error en respuesta de Meta API', {
          status: error.response?.status,
          data: error.response?.data,
          url: error.config?.url,
        });
        return Promise.reject(error);
      }
    );
  }

  /**
   * Envía un mensaje de texto a un número de WhatsApp
   * @param to Número de teléfono (formato: 51987654321)
   * @param text Texto del mensaje
   * @returns ID del mensaje enviado
   */
  async sendTextMessage(to: string, text: string): Promise<string> {
    // Validaciones
    const normalizedPhone = normalizePhoneNumber(to);
    if (!isValidPhoneNumber(normalizedPhone)) {
      throw new Error(`Número de teléfono inválido: ${to}`);
    }

    if (!isValidMessage(text)) {
      throw new Error('El mensaje debe tener entre 1 y 4096 caracteres');
    }

    try {
      const url = `/${this.phoneNumberId}/messages`;

      const payload = {
        messaging_product: 'whatsapp',
        to: normalizedPhone,
        type: 'text',
        text: {
          body: text,
        },
      };

      logger.info('Enviando mensaje de texto', { to: normalizedPhone, textLength: text.length });

      const response = await this.client.post<SendMessageResponse>(url, payload);

      const messageId = response.data.messages[0]?.id;

      if (!messageId) {
        throw new Error('No se recibió message_id de Meta API');
      }

      logger.info('Mensaje enviado exitosamente', { messageId, to: normalizedPhone });

      return messageId;
    } catch (error: any) {
      logger.error('Error al enviar mensaje', {
        to: normalizedPhone,
        error: error.response?.data || error.message,
      });
      throw new Error(`Error al enviar mensaje: ${error.response?.data?.error?.message || error.message}`);
    }
  }

  /**
   * Obtiene información de un número de teléfono
   * @param phoneNumber Número de teléfono
   * @returns Información del contacto
   */
  async getPhoneNumberInfo(phoneNumber: string): Promise<any> {
    const normalizedPhone = normalizePhoneNumber(phoneNumber);

    try {
      const url = `/${normalizedPhone}`;
      const response = await this.client.get(url);
      return response.data;
    } catch (error: any) {
      logger.error('Error al obtener información del número', {
        phoneNumber: normalizedPhone,
        error: error.response?.data || error.message,
      });
      throw error;
    }
  }

  /**
   * Verifica el estado de un mensaje
   * @param messageId ID del mensaje
   * @returns Estado del mensaje
   */
  async getMessageStatus(messageId: string): Promise<MessageStatus | null> {
    try {
      // Nota: Meta no tiene un endpoint directo para esto,
      // los estados llegan vía webhook
      logger.debug('Consultando estado de mensaje', { messageId });
      // Esta función es principalmente para logging
      // Los estados reales se reciben vía webhook
      return null;
    } catch (error: any) {
      logger.error('Error al consultar estado', { messageId, error: error.message });
      return null;
    }
  }

  /**
   * Marca un mensaje como leído (opcional, para futuras implementaciones)
   * @param messageId ID del mensaje
   */
  async markAsRead(messageId: string): Promise<void> {
    try {
      const url = `/${this.phoneNumberId}/messages`;
      const payload = {
        messaging_product: 'whatsapp',
        status: 'read',
        message_id: messageId,
      };

      await this.client.post(url, payload);
      logger.info('Mensaje marcado como leído', { messageId });
    } catch (error: any) {
      logger.error('Error al marcar mensaje como leído', {
        messageId,
        error: error.response?.data || error.message,
      });
      throw error;
    }
  }

  /**
   * Envía un mensaje multimedia (imagen, video, audio, documento)
   * @param to Número de teléfono
   * @param type Tipo de media
   * @param mediaIdOrUrl ID de media en Meta o URL directa
   * @param caption Pie de foto/video (opcional)
   */
  async sendMediaMessage(to: string, type: 'image' | 'video' | 'audio' | 'document', mediaIdOrUrl: string, caption?: string): Promise<string> {
    const normalizedPhone = normalizePhoneNumber(to);

    // Meta no puede descargar URLs localhost; solo aceptar media_id o URLs públicas
    if (mediaIdOrUrl.startsWith('http') && (mediaIdOrUrl.includes('localhost') || mediaIdOrUrl.includes('127.0.0.1'))) {
      throw new Error('No se puede enviar media con URL localhost a WhatsApp. Sube el archivo a Meta primero (processLocalhostMedia).');
    }

    try {
      const url = `/${this.phoneNumberId}/messages`;
      const isUrl = mediaIdOrUrl.startsWith('http');

      const payload: any = {
        messaging_product: 'whatsapp',
        to: normalizedPhone,
        type: type === 'audio' ? 'audio' : type, // Meta usa 'audio' en el payload de mensaje incluso para notas de voz
        [type]: isUrl ? { link: mediaIdOrUrl } : { id: mediaIdOrUrl },
      };

      if (caption && (type === 'image' || type === 'video' || type === 'document')) {
        payload[type].caption = caption;
      }

      logger.info(`Enviando mensaje multimedia (${type})`, { to: normalizedPhone, isUrl });
      const response = await this.client.post<SendMessageResponse>(url, payload);
      logger.info('Respuesta de envío multimedia Meta:', response.data);
      return response.data.messages[0]?.id;
    } catch (error: any) {
      logger.error(`Error al enviar multimedia (${type})`, {
        to: normalizedPhone,
        error: error.response?.data || error.message,
      });
      throw new Error(`Error al enviar multimedia: ${error.response?.data?.error?.message || error.message}`);
    }
  }

  /**
   * Sube un archivo a Meta para obtener un media_id
   * @param filePath Ruta local del archivo
   * @param type Tipo de media según Meta (audio, image, video, document, sticker)
   * @param mimeType MIME type real del archivo
   */
  async uploadMedia(filePath: string, type: 'audio' | 'document' | 'image' | 'video' | 'sticker' | 'voice', mimeType: string): Promise<string> {
    try {
      const url = `/${this.phoneNumberId}/media`;
      const form = new FormData();
      form.append('messaging_product', 'whatsapp');

      // Meta es muy estricto con el MIME type limpio para audios
      let cleanMime = mimeType.split(';')[0].trim();

      // Forzar MIME compatible si detectamos formatos del browser
      if (type === 'audio' || type === 'voice') {
        if (cleanMime.includes('mp4') || cleanMime.includes('m4r') || cleanMime.includes('m4a')) {
          cleanMime = 'audio/mp4';
        } else if (cleanMime.includes('mpeg') || cleanMime.includes('mp3')) {
          cleanMime = 'audio/mpeg';
        } else if (cleanMime.includes('ogg') || cleanMime.includes('opus')) {
          cleanMime = 'audio/ogg';
        } else if (cleanMime.includes('webm')) {
          // Si el browser mandó webm y no hemos convertido, intentamos que Meta lo acepte como audio plano
          cleanMime = 'audio/ogg';
        }
      }

      // Adjuntar archivo con metadatos de nombre y tipo
      const fileExt = cleanMime === 'audio/mp4' ? 'm4a' : (cleanMime === 'audio/mpeg' ? 'mp3' : (cleanMime === 'audio/ogg' ? 'ogg' : 'bin'));
      form.append('file', fs.createReadStream(filePath), {
        filename: path.basename(filePath).includes('.') ? path.basename(filePath) : `${path.basename(filePath)}.${fileExt}`,
        contentType: cleanMime,
      });

      // PUNTO CRÍTICO: Meta espera la CATEGORÍA de media (image, audio, video, document, sticker)
      // en el campo 'type' al subir, NO el MIME type completo (aunque lo detecte por el filename/content-type).
      const metaCategory = (type === 'voice' ? 'audio' : type);
      form.append('type', metaCategory);

      const response = await this.client.post(url, form, {
        headers: {
          ...form.getHeaders(),
        },
      });

      const mediaId = response.data.id;
      logger.info('Upload a Meta exitoso', { mediaId, type, cleanMime });

      // DIAGNÓSTICO (Punto 4 de tu sugerencia): Verificar qué vió Meta realmente
      try {
        const info = await this.client.get(`/${mediaId}`);
        logger.info('Diagnóstico de Media en Meta:', {
          id: info.data.id,
          mime_type: info.data.mime_type,
          file_size: info.data.file_size,
          sha256: info.data.sha256
        });
      } catch (diagError) {
        logger.warn('No se pudo obtener diagnóstico inmediato de media', diagError);
      }

      return mediaId;
    } catch (error: any) {
      const metaError = error.response?.data?.error?.message || error.message;
      logger.error('Error al subir media a Meta', {
        errorMessage: metaError,
        fullError: error.response?.data,
        type,
        mime: mimeType,
      });
      throw new Error(`WhatsApp Media Error: ${metaError}`);
    }
  }

  /**
   * Descarga un archivo multimedia desde Meta y lo sube a GCS
   * @param mediaId ID de media
   * @param fileName Nombre sugerido para el archivo
   * @returns Objeto con mediaUrl, size y hash
   */
  async downloadMedia(mediaId: string, fileName: string): Promise<{ mediaUrl: string; size: number; hash: string }> {
    const os = await import('os');
    const tempPath = path.join(os.tmpdir(), `wa_dl_${Date.now()}_${fileName}`);
    try {
      // 1. Obtener la URL de descarga
      const infoResponse = await this.client.get(`/${mediaId}`);
      const downloadUrl = infoResponse.data.url;
      const mimeType = infoResponse.data.mime_type;

      // 2. Descargar el archivo a un archivo temporal usando streams (mejor para videos grandes)
      const writer = fs.createWriteStream(tempPath);
      const downloadResponse = await axios.get(downloadUrl, {
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
        },
        responseType: 'stream',
      });

      downloadResponse.data.pipe(writer);

      await new Promise<void>((resolve, reject) => {
        writer.on('finish', () => resolve());
        writer.on('error', (err) => reject(err));
      });

      // 3. Subir a Google Cloud Storage
      const { uploadFileToStorage } = await import('./storageService.js');
      
      // Determinar el tipo para la carpeta
      let type = 'document';
      if (mimeType.startsWith('image/')) type = 'image';
      else if (mimeType.startsWith('video/')) type = 'video';
      else if (mimeType.startsWith('audio/')) type = 'audio';

      const result = await uploadFileToStorage(
        {
          path: tempPath,
          originalname: fileName,
          mimetype: mimeType
        },
        type,
        this.slotId
      );

      logger.info('Multimedia descargado de Meta y subido a GCS', { mediaId, mediaPath: result.destination });

      return { mediaUrl: result.destination, size: result.size, hash: result.hash };
    } catch (error: any) {
      logger.error('Error al descargar multimedia de Meta', {
        mediaId,
        error: error.response?.data || error.message,
      });
      throw error;
    } finally {
      // Limpiar archivo temporal
      if (fs.existsSync(tempPath)) {
        try { fs.unlinkSync(tempPath); } catch (e) {}
      }
    }
  }

  /**
   * Envía un mensaje interactivo (botones, listas, catálogo)
   * @param to Número de teléfono
   * @param interactive Objeto interactivo según Meta API
   */
  async sendInteractiveMessage(to: string, interactive: any): Promise<string> {
    const normalizedPhone = normalizePhoneNumber(to);
    const interactiveForMeta = this.cloneInteractiveWithNormalizedCtaUrl(interactive);

    try {
      const url = `/${this.phoneNumberId}/messages`;

      const payload = {
        messaging_product: 'whatsapp',
        to: normalizedPhone,
        type: 'interactive',
        interactive: interactiveForMeta,
      };

      logger.info('Solicitando envío de mensaje interactivo a Meta', { 
        to: normalizedPhone, 
        type: interactiveForMeta.type,
        buttonCount: interactiveForMeta.action?.buttons?.length,
        hasBody: !!interactiveForMeta.body?.text,
        ctaUrlPreview:
          interactiveForMeta.type === 'cta_url' && interactiveForMeta.action?.parameters?.url
            ? String(interactiveForMeta.action.parameters.url).slice(0, 120)
            : undefined,
      });
      
      const response = await this.client.post<SendMessageResponse>(url, payload);
      logger.info('Respuesta exitosa de Meta para mensaje interactivo', { messageId: response.data.messages[0]?.id });
      return response.data.messages[0]?.id;
    } catch (error: any) {
      const errorData = error.response?.data || error.message;
      logger.error('Error al enviar mensaje interactivo a Meta', {
        to: normalizedPhone,
        error: errorData,
        payload: JSON.stringify(interactiveForMeta).substring(0, 500) // Log parcial del payload para debug
      });
      throw new Error(`Error Meta API: ${errorData.error?.message || error.message}`);
    }
  }

  /**
   * Clona el interactivo y lo adapta a lo que exige la Graph API de Meta.
   * - Botón llamada: `cta_call` no es válido; debe ser `VOICE_CALL` y `action.name` = `voice_call`.
   * - CTA URL: normaliza `parameters.url`.
   */
  private cloneInteractiveWithNormalizedCtaUrl(interactive: any): any {
    if (!interactive || typeof interactive !== 'object') return interactive;
    try {
      const clone = JSON.parse(JSON.stringify(interactive));

      // Nota: "cta_call" ya no llega desde el frontend (el botón de llamada
      // se construye como cta_url con url = "tel:+NUMERO" desde PollCreator
      // y CampaignCreator). Este bloque es por seguridad para payloads heredados.
      if (clone.type === 'cta_call') {
        clone.type = 'cta_url';
        if (clone.action) {
          clone.action.name = 'cta_url';
          // Convertir phone_number → url tel: si existe
          if (clone.action.parameters?.phone_number && !clone.action.parameters?.url) {
            clone.action.parameters.url = `tel:${clone.action.parameters.phone_number}`;
            delete clone.action.parameters.phone_number;
          }
        }
      }

      if (
        clone.type === 'cta_url' &&
        clone.action?.parameters &&
        typeof clone.action.parameters.url === 'string'
      ) {
        const before = clone.action.parameters.url;
        const after = normalizeWhatsAppCtaUrl(before);
        clone.action.parameters.url = after;
        if (before !== after) {
          logger.info('CTA URL normalizada para Meta', {
            antes: String(before).slice(0, 160),
            despues: String(after).slice(0, 160),
          });
        }
        if (!after.trim()) {
          logger.warn('CTA URL vacía tras normalizar; Meta puede rechazar el mensaje', {
            raw: String(before).slice(0, 200),
          });
        }
      }
      return clone;
    } catch {
      return interactive;
    }
  }

  /**
   * Obtiene detalles del número de teléfono (nombre verificado, etc)
   */
  async getPhoneNumberDetails(): Promise<any> {
    try {
      const response = await this.client.get(`/${this.phoneNumberId}`);
      return response.data;
    } catch (error: any) {
      logger.error('Error al obtener detalles del teléfono:', error.response?.data || error.message);
      throw error;
    }
  }

  /**
   * Obtiene el perfil de negocio de WhatsApp
   */
  async getBusinessProfile(): Promise<any> {
    try {
      const url = `/${this.phoneNumberId}/whatsapp_business_profile`;
      const params = {
        fields: 'about,address,description,email,profile_picture_url,websites,vertical'
      };

      const response = await this.client.get(url, { params });
      return response.data;
    } catch (error: any) {
      logger.error('Error al obtener perfil de negocio:', error.response?.data || error.message);
      throw error;
    }
  }
  /**
   * Envía un mensaje basado en una plantilla (Template) de WhatsApp
   * Útil para iniciar conversaciones fuera de la ventana de 24 horas.
   * @param to Número de teléfono
   * @param templateName Nombre de la plantilla (ej: 'hello_world')
   * @param languageCode Código de idioma (ej: 'en_US' o 'es')
   * @param components Componentes variables (opcional)
   */
  async sendTemplateMessage(to: string, templateName: string, languageCode: string = 'es', components: any[] = []): Promise<string> {
    const normalizedPhone = normalizePhoneNumber(to);

    try {
      const url = `/${this.phoneNumberId}/messages`;

      const payload = {
        messaging_product: 'whatsapp',
        to: normalizedPhone,
        type: 'template',
        template: {
          name: templateName,
          language: {
            code: languageCode,
          },
          components: components.length > 0 ? components : undefined
        },
      };

      logger.info('Enviando plantilla de WhatsApp', { to: normalizedPhone, template: templateName });

      const response = await this.client.post<SendMessageResponse>(url, payload);

      const messageId = response.data.messages[0]?.id;

      if (!messageId) {
        throw new Error('No se recibió message_id de Meta API');
      }

      return messageId;
    } catch (error: any) {
      logger.error('Error al enviar plantilla', {
        to: normalizedPhone,
        error: error.response?.data || error.message,
      });
      throw new Error(`Error al enviar plantilla: ${error.response?.data?.error?.message || error.message}`);
    }
  }
}

import { ChannelModel } from '../models/Channel.js';

export async function getWhatsAppService(companyId: string, slotId: string = 'slot-1'): Promise<WhatsAppService> {
  // Buscar el canal de WhatsApp en la base de datos
  const channels = await ChannelModel.findAll(companyId, slotId);
  const whatsappChannel = channels.find(c => c.type === 'whatsapp');

  if (!whatsappChannel) {
    throw new Error('No hay configurado un canal de WhatsApp');
  }

  if (whatsappChannel.status !== 'active') {
    throw new Error('El canal de WhatsApp no está activo');
  }

  if (!whatsappChannel.external_id || !whatsappChannel.access_token) {
    throw new Error('Configuración de WhatsApp incompleta (faltan credenciales)');
  }

  const cfg = await getWhatsAppRuntimeConfig(undefined, slotId); // Para la versión del API global si no está en el canal

  return new WhatsAppService({
    phoneNumberId: whatsappChannel.external_id,
    accessToken: whatsappChannel.access_token,
    apiVersion: whatsappChannel.settings?.apiVersion || cfg.apiVersion || 'v22.0',
    slotId
  });
}

