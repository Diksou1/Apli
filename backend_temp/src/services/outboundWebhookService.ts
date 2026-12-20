import axios from 'axios';
import { logger } from '../utils/logger.js';
import { SettingsModel } from '../models/Settings.js';
import { UserModel } from '../models/User.js';
import { Message } from '../models/Message.js';
import { updateLastAiEvent } from '../controllers/aiAutomationController.js';
import { resolveErpStoreId } from './erpIdResolver.js';

/**
 * Reenvía mensajes al ERP / monitor Cerebro.
 * Siempre incluye companyId (IDST). Con PIX_LOCAL_MODE el bot responde en el CRM
 * y el reenvío al ERP es opcional (solo si hay ERP_WEBHOOK_URL).
 */
export class OutboundWebhookService {
  static async forwardMessage(message: Message): Promise<void> {
    try {
      const slotId = (message as any).slot_id || 'slot-1';
      const user = await UserModel.findById(message.user_id);
      if (!user) return;

      const companyId = (message as any).company_id || user.company_id || null;
      const erpStoreId = companyId ? await resolveErpStoreId(companyId, slotId) : null;

      if (!user.is_bot_enabled) {
        logger.info(`OUTBOUND WEBHOOK: Bot en PAUSA para usuario ${user.id}, ignorando reenvío`);
        return;
      }
      const tags = Array.isArray((user as any).tags) ? (user as any).tags.map(String) : [];
      if (tags.includes('interpreter_pause')) {
        logger.info(`OUTBOUND WEBHOOK: Encargado/interpreter_pause — no reenviar al ERP`, {
          userId: user.id,
        });
        return;
      }
      if (message.sender === 'bot') {
        logger.debug(`OUTBOUND WEBHOOK: Mensaje del bot (${message.id}), ignorando`);
        return;
      }

      const payload = {
        event: 'message_created',
        data: {
          id: message.id,
          userId: message.user_id,
          phone: user.phone,
          channel: user.channel,
          sender: message.sender,
          type: message.type,
          text: message.text,
          media_url: message.media_url,
          timestamp: message.timestamp,
          is_bot_enabled: user.is_bot_enabled,
          companyId: erpStoreId || companyId,
          company_id: erpStoreId || companyId,
          crmCompanyId: companyId,
          tiendaId: erpStoreId || companyId,
          metadata: {
            whatsapp_message_id: message.whatsapp_message_id,
            interactive: (message as any).interactive,
          },
        },
      };

      // Cerebro IA siempre ve la señal (aunque no haya ERP)
      updateLastAiEvent(payload);

      const erpUrl =
        process.env.ERP_WEBHOOK_URL ||
        (await SettingsModel.get('erp_webhook_url', companyId, slotId));

      // PIX local: no reenviar al ERP (evita respuestas IDST falsas del ERP)
      if (process.env.PIX_LOCAL_MODE !== 'false' && !process.env.ERP_FORCE_FORWARD) {
        logger.info('OUTBOUND WEBHOOK: PIX_LOCAL_MODE — solo monitor Cerebro', {
          messageId: message.id,
          companyId: erpStoreId || companyId,
        });
        return;
      }

      if (!erpUrl) {
        logger.info('OUTBOUND WEBHOOK: sin ERP_WEBHOOK_URL — solo monitor Cerebro');
        return;
      }

      if (!erpStoreId && !companyId) {
        logger.warn('OUTBOUND WEBHOOK: sin companyId/IDST — no se reenvía al ERP');
        return;
      }

      logger.info(`OUTBOUND WEBHOOK: Enviando mensaje ${message.id} al ERP`, {
        url: erpUrl,
        companyId: erpStoreId || companyId,
        crmCompanyId: companyId,
      });

      const response = await axios.post(erpUrl, payload, {
        timeout: 8000,
        headers: {
          'Content-Type': 'application/json',
          'X-CRM-Source': 'bot-crm',
        },
      });

      if (response.status >= 200 && response.status < 300) {
        logger.info(`OUTBOUND WEBHOOK: Mensaje ${message.id} sincronizado con éxito`);
      } else {
        logger.warn(`OUTBOUND WEBHOOK: ERP status ${response.status}`, { data: response.data });
      }
    } catch (error: any) {
      logger.error('Error en reenvío de mensaje al ERP:', error.message);
    }
  }

  static async notifyStatusChange(userId: string, status: string): Promise<void> {
    try {
      const user = await UserModel.findById(userId);
      if (!user) return;
      const slotId = user.slot_id || 'slot-1';
      const companyId = user.company_id;
      if (process.env.PIX_LOCAL_MODE !== 'false' && !process.env.ERP_FORCE_FORWARD) return;

      const erpUrl =
        process.env.ERP_WEBHOOK_URL ||
        (await SettingsModel.get('erp_webhook_url', companyId, slotId));
      if (!erpUrl) return;

      await axios.post(
        erpUrl,
        {
          event: 'user_status_changed',
          data: {
            userId,
            phone: user.phone,
            channel: user.channel,
            newStatus: status,
            timestamp: new Date(),
            companyId: await resolveErpStoreId(companyId, slotId),
            crmCompanyId: companyId,
          },
        },
        { timeout: 3000 }
      );
      logger.info(`OUTBOUND WEBHOOK: Cambio de estado de ${userId} notificado al ERP`);
    } catch (error: any) {
      logger.error('Error notifying status change to ERP:', error.message);
    }
  }
}
