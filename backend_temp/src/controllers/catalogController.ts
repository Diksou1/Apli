import { Request, Response } from 'express';
import { query } from '../config/database.js';
import { CatalogSyncService } from '../services/catalogSyncService.js';
import { logger } from '../utils/logger.js';

export const getCatalog = async (req: Request, res: Response) => {
  try {
    const { company_id } = (req as any).user;
    
    const result = await query(
      `SELECT id, name, description, stock, category, images, variations, sizes, colors, warranty, external_id, created_at, updated_at
       FROM products 
       WHERE company_id = $1 
       ORDER BY name ASC`,
      [company_id]
    );

    res.json({
      success: true,
      data: result.rows
    });
  } catch (error: any) {
    logger.error('Error al obtener catálogo:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

export const syncCatalog = async (req: Request, res: Response) => {
  try {
    const { company_id, slot_id } = (req as any).user;
    
    const result = await CatalogSyncService.syncFromERP(company_id, slot_id || 'slot-1');
    
    if (result.success) {
      res.json({
        success: true,
        message: `Sincronización completada. ${result.count} productos actualizados.`,
        count: result.count
      });
    } else {
      res.status(500).json({
        success: false,
        error: result.error || 'Error desconocido durante la sincronización'
      });
    }
  } catch (error: any) {
    logger.error('Error en controlador de sincronización:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};
