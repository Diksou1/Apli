import { LabelModel } from '../models/Label.js';
import { logger } from '../utils/logger.js';

export const STATUS_TO_LABEL: Record<string, { name: string; color: string }> = {
  new_order: { name: 'NUEVO PEDIDO', color: '#3498db' },
  finished_order: { name: 'PEDIDO FINALIZADO', color: '#A6A6A6' },
  closed: { name: 'CERRADO', color: '#ff0000' },
  moderate: { name: 'MODERADA', color: '#f1c40f' },
  urgent: { name: 'URGENTE', color: '#e67e22' },
  critical: { name: 'CRITICO', color: '#e74c3c' },
  pending_payment: { name: 'PAGO PENDIENTE', color: '#FF7D00' },
  paid: { name: 'PAGADO', color: '#2ECC71' },
  debtor: { name: 'DEUDOR', color: '#9B59B6' },
  new_client: { name: 'NUEVOS CLIENTES', color: '#3498db' },
  client: { name: 'CLIENTES', color: '#1abc9c' },
  old_client: { name: 'ANTIGUOS CLIENTES', color: '#95a5a6' },
  low_qty: { name: 'CANTIDAD BAJA', color: '#f39c12' },
  med_qty: { name: 'CANTIDAD MODERADA', color: '#d35400' },
  high_qty: { name: 'CANTIDAD ALTA', color: '#c0392b' }
};

const KANBAN_LABEL_NAMES = Object.values(STATUS_TO_LABEL).map(l => l.name);

/**
 * Garantiza que todas las etiquetas de Kanban existan en la base de datos.
 * Útil para inicializar la lista de etiquetas que ve el usuario.
 */
export async function ensureAllKanbanLabelsExist(): Promise<void> {
  try {
    for (const info of Object.values(STATUS_TO_LABEL)) {
      const existing = await LabelModel.findByName(info.name);
      if (!existing) {
        await LabelModel.create({
          name: info.name,
          color: info.color
        });
        logger.info(`Sincronización Kanban: Etiqueta inicial '${info.name}' creada`);
      }
    }
  } catch (error) {
    logger.error('Error al asegurar etiquetas de Kanban:', error);
  }
}

/**
 * Sincroniza las etiquetas de un usuario basándose en su estado Kanban.
 * Si el estado tiene una etiqueta asociada, se asegura de que el usuario la tenga
 * y elimina cualquier otra etiqueta que pertenezca a la gestión de estados Kanban.
 */
export async function syncKanbanLabel(userId: string, kanbanStatus: string): Promise<void> {
  try {
    // 1. Obtener todas las etiquetas actuales del usuario
    const userLabels = await LabelModel.findByUserId(userId);
    
    // 2. Identificar la etiqueta que corresponde al nuevo estado
    const targetInfo = STATUS_TO_LABEL[kanbanStatus];
    
    // 3. Quitar etiquetas antiguas de Kanban que el usuario ya no debería tener
    // Solo quitamos las que están en nuestra lista de KANBAN_LABEL_NAMES
    // Pero NO quitamos la que queremos poner (si ya la tiene)
    for (const label of userLabels) {
      if (KANBAN_LABEL_NAMES.includes(label.name)) {
        // Si es una etiqueta de Kanban pero no es la que corresponde al nuevo estado, la quitamos
        if (!targetInfo || label.name !== targetInfo.name) {
          await LabelModel.removeFromUser(userId, label.id);
          logger.info(`Sincronización Kanban: Etiqueta '${label.name}' removida del usuario ${userId}`);
        }
      }
    }

    if (targetInfo) {
      // Buscar si la etiqueta ya existe en el sistema
      let labelEntity = await LabelModel.findByName(targetInfo.name);
      
      // Si no existe, la creamos
      if (!labelEntity) {
        labelEntity = await LabelModel.create({
          name: targetInfo.name,
          color: targetInfo.color
        });
        logger.info(`Sincronización Kanban: Etiqueta '${targetInfo.name}' creada en el sistema`);
      }

      // Si el usuario no la tiene aún, se la asignamos
      const alreadyHasIt = userLabels.some(l => l.name === targetInfo.name);
      if (!alreadyHasIt) {
        await LabelModel.assignToUser(userId, labelEntity.id);
        logger.info(`Sincronización Kanban: Etiqueta '${targetInfo.name}' asignada al usuario ${userId}`);
      }
    }
  } catch (error) {
    logger.error(`Error al sincronizar etiquetas Kanban para usuario ${userId}:`, error);
  }
}
