import { Request, Response } from 'express';
import { processCrmBrain } from '../services/crmBrainService.js';
import { UserModel } from '../models/User.js';
import { logger } from '../utils/logger.js';

/**
 * Controlador para señales directas del ERP
 */
export const handleErpSignal = async (req: Request, res: Response) => {
  try {
    const { userId, phone, channel, signal } = req.body;

    if (!signal) {
      return res.status(400).json({ error: 'La señal (signal) es requerida' });
    }

    const slotId = (req as any).slotId || 'slot-1';
    let user = null;
    if (userId) {
      user = await UserModel.findById(userId);
    } else if (phone && channel) {
      user = await UserModel.findByPhone(phone, channel, slotId);
    }

    if (!user) {
      return res.status(404).json({ error: 'Usuario no encontrado para la señal' });
    }

    logger.info(`ERP SIGNAL: Recibida señal '${signal}' para usuario ${user.id}`);

    // Procesamos la señal directamente a través del CRM Brain
    // Como es una señal directa, la tratamos como un 'mensaje' del bot pero sin guardarlo
    await processCrmBrain(user.id, signal, 'bot');

    return res.json({ 
      success: true, 
      message: 'Señal procesada correctamente',
      userId: user.id,
      signal: signal
    });

  } catch (error) {
    logger.error('Error al manejar señal ERP:', error);
    return res.status(500).json({ error: 'Error interno al procesar la señal' });
  }
};
