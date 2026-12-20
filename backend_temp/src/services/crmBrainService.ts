import { query } from '../config/database.js';
import { logger } from '../utils/logger.js';
import { UserModel } from '../models/User.js';
import { LabelModel } from '../models/Label.js';
import { triggerConversationEndEvents } from './schedulerService.js';
import { syncKanbanLabel } from './kanbanLabelService.js';
import { OutboundWebhookService } from './outboundWebhookService.js';

function normalizeText(text: string): string {
  return text.toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, ''); // Quitar tildes
}

export const processCrmBrain = async (userId: string, messageText: string, sender: 'user' | 'bot') => {
  const rawText = messageText;
  const text = normalizeText(rawText);
  
  // Variables de la "Mente del CRM"
  const keywordsNuevoPedido = ['precio', 'comprar', 'tallas', 'medida'];
  const keywordsCerrado = ['gracias', 'muchas gracias', 'bendiciones', 'dios los bendiga', 'estoy agradecido'];
  
  // VARIABLES DE ALERTAS
  const keywordsModerada = ['ayuda', 'quiero saber', 'conocer', 'entender', 'aprender'];
  
  const keywordsUrgente = [
    'solucion', 'problema', 'comunicarme con ustedes', 'hablar con un asesor', 
    'llama a un humano', 'nesecito atencion', 'nadie atiende', 'nesecito solucion'
  ];

  const keywordsCritico = [
    // Cancelaciones
    'cancelar el pedido', 'cancelar la compra', 'canlcelar', 'canselar', 'cancelr', 'ya no lo quiero', 'no quiero',
    // Insultos / Desconfianza
    'estafadores', 'estafador', 'stafadores', 'stafador', 'stafa', 'mentirosos', 'mentiroso', 'mentira',
    // Atención
    'pesima atencion', 'pessima', 'atencion pesima', 'nunca solucionan', 'mal servicio',
    // Dinero / Reembolso
    'devuelvanme mi dinero', 'devuelvanme', 'devuelbanme', 'debolver', 'dinero', 
    'reembolso', 'rembolso', 'reinbolso', 'reembolzar', 'rebolso'
  ];

  // PRIORIDAD 1: CRITICO (Rojo)
  const isCritico = keywordsCritico.some(k => text.includes(normalizeText(k)));
  if (isCritico) {
    await updateKanbanStatus(userId, 'critical');
    return;
  }

  // PRIORIDAD 2: URGENTE (Naranja)
  const isUrgente = keywordsUrgente.some(k => text.includes(normalizeText(k)));
  if (isUrgente) {
    await updateKanbanStatus(userId, 'urgent');
    return;
  }

  // PRIORIDAD 3: MODERADA (Amarillo)
  const isModerada = keywordsModerada.some(k => text.includes(normalizeText(k)));
  if (isModerada) {
    await updateKanbanStatus(userId, 'moderate');
    return;
  }

  // 1. Detección de NUEVO PEDIDO
  const containsNuevoPedidoKeywords = keywordsNuevoPedido.some(k => text.includes(normalizeText(k)));
  // Simulación de búsqueda de Producto (Lógica ERP)
  const productPattern = /producto\s*=\s*(.+)/i;
  const isProductMatch = productPattern.test(rawText);

  if (containsNuevoPedidoKeywords || isProductMatch) {
    await updateKanbanStatus(userId, 'new_order');
    return;
  }

  // 2. Detección de PEDIDO FINALIZADO
  const isPaidFull = text.includes('pago completo 100%');
  const hasGratitude = text.includes('gracias') || text.includes('muchas gracias');

  if (isPaidFull && hasGratitude) {
    await updateKanbanStatus(userId, 'finished_order');
    return;
  }

  // 3. Detección de CERRADO
  const isCerrado = keywordsCerrado.some(k => text.includes(normalizeText(k)));
  if (isCerrado) {
    await updateKanbanStatus(userId, 'closed');
    return;
  }

  // 4. VARIABLES DEL ERP PARA PAGOS, CLIENTES Y OFERTAS
  if (rawText.includes('$pago%pendiente')) {
    await updateKanbanStatus(userId, 'pending_payment');
    return;
  }
  if (rawText.includes('$pagado$')) {
    await updateKanbanStatus(userId, 'paid');
    return;
  }
  if (rawText.includes('$deudor$')) {
    await updateKanbanStatus(userId, 'debtor');
    return;
  }

  // Clientes
  if (rawText.includes('$nuevo%cliente')) {
    await updateKanbanStatus(userId, 'new_client');
    return;
  }
  if (rawText.includes('$cliente$')) {
    await updateKanbanStatus(userId, 'client');
    return;
  }
  if (rawText.includes('$antiguo%cliente')) {
    await updateKanbanStatus(userId, 'old_client');
    return;
  }

  // Ofertas
  if (rawText.includes('$poca%oferta$')) {
    await updateKanbanStatus(userId, 'low_qty');
    return;
  }
  if (rawText.includes('$modera%oferta$')) {
    await updateKanbanStatus(userId, 'med_qty');
    return;
  }
  if (rawText.includes('&mucha%oferta$')) {
    await updateKanbanStatus(userId, 'high_qty');
    return;
  }

  // Pedidos
  if (rawText.includes('$nuevo%pedido')) {
    await updateKanbanStatus(userId, 'new_order');
    return;
  }
  if (rawText.includes('$pedido%finalizado')) {
    await updateKanbanStatus(userId, 'finished_order');
    return;
  }
};

async function updateKanbanStatus(userId: string, status: string) {
  try {
    const user = await UserModel.findById(userId);
    if (!user) return;

    await UserModel.update(userId, { kanban_status: status as any });
    logger.info(`CRM BRAIN: Usuario ${userId} movido a ${status}`);

    // Sincronizar etiquetas basadas en el estado Kanban
    await syncKanbanLabel(userId, status);

    // Notificar al ERP del cambio de estado
    OutboundWebhookService.notifyStatusChange(userId, status).catch(err => {
      logger.error('Error al notificar cambio de estado al ERP:', err);
    });

    if (status === 'closed') {
      triggerConversationEndEvents(user);
    }
  } catch (error) {
    logger.error('CRM BRAIN ERROR:', error);
  }
}
