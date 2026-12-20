import axios from 'axios';
import { query } from '../config/database.js';
import { SettingsModel } from '../models/Settings.js';
import { logger } from '../utils/logger.js';
import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import os from 'os';

export class CatalogSyncService {
  /**
   * Sincroniza el catálogo desde el ERP (Firestore REST API)
   */
  static async syncFromERP(companyId: string, slotId: string = 'slot-1'): Promise<{ success: boolean; count: number; error?: string }> {
    try {
      // 1. Obtener configuración
      const companyRes = await query('SELECT iconos_company_id FROM companies WHERE id = $1', [companyId]);
      const dbIconosId = companyRes.rows[0]?.iconos_company_id;

      const erpCompanyId = await SettingsModel.get('erp_company_id', companyId, slotId) || dbIconosId || companyId;
      logger.info(`Usando erpCompanyId: ${erpCompanyId} (CRM ID: ${companyId}, DB ID: ${dbIconosId})`);

      const firebaseApiKey = await SettingsModel.get('firebase_api_key', companyId, slotId) || 'AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA';
      const projectId = await SettingsModel.get('erp_project_id', companyId, slotId) || 'cubic-9dfb1';

      logger.info(`Iniciando sincronización desde ERP. Proyecto: ${projectId}, Empresa: ${erpCompanyId}`);

      // 2. Fetch de productos vía REST API
      const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/companies/${erpCompanyId}/products?key=${firebaseApiKey}`;
      
      const response = await axios.get(url);
      const documents = response.data.documents || [];

      logger.info(`Se encontraron ${documents.length} productos en el ERP`);

      // Fetch stock real desde stock_almacen
      const stockMap: Record<string, number> = {};
      try {
        const stockQueryUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents:runQuery?key=${firebaseApiKey}`;
        const stockResponse = await axios.post(stockQueryUrl, {
          structuredQuery: {
            from: [{ collectionId: 'stock_almacen' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'companyId' },
                op: 'EQUAL',
                value: { stringValue: erpCompanyId }
              }
            }
          }
        });
        
        if (Array.isArray(stockResponse.data)) {
          for (const item of stockResponse.data) {
            if (item.document && item.document.fields) {
              const pId = item.document.fields.productoId?.stringValue;
              const qty = parseInt(item.document.fields.cantidad?.integerValue || '0', 10);
              if (pId) {
                stockMap[pId] = (stockMap[pId] || 0) + qty;
              }
            }
          }
        }
        logger.info(`Se obtuvieron stocks reales de ${Object.keys(stockMap).length} productos desde stock_almacen`);
      } catch (stockErr: any) {
        logger.error(`Error obteniendo stock_almacen: ${stockErr.message}`);
      }

      let syncCount = 0;

      for (const doc of documents) {
        try {
          const fields = doc.fields;
          const externalId = doc.name.split('/').pop(); // ID del documento
          
          // Extraer campos (Firestore REST format)
          const name = fields.nombre?.stringValue || '';
          const description = fields.descripcion?.stringValue || '';
          const erpStock = parseInt(fields.stock?.integerValue || fields.stock?.doubleValue || '0', 10);
          const stock = stockMap[externalId] !== undefined ? stockMap[externalId] : erpStock;
          const price = parseFloat(fields.precio?.integerValue || fields.precio?.doubleValue || fields.precioVenta?.integerValue || fields.precioVenta?.doubleValue || '0');
          const category = fields.categoria?.stringValue || 'General';
          const warranty = fields.garantia?.stringValue || (fields.garantiaMeses?.integerValue ? `${fields.garantiaMeses.integerValue} meses` : '');
          
          // Imágenes
          const rawImages = fields.imagenes?.arrayValue?.values?.map((v: any) => this.mapFirestoreValue(v)) || [];
          const processedImages = await this.processImages(rawImages);

          // Variaciones, tallas, colores (JSON)
          const variations = fields.presentaciones?.arrayValue?.values?.map((v: any) => this.mapFirestoreValue(v)) || [];
          const sizes = fields.tallas?.arrayValue?.values?.map((v: any) => this.mapFirestoreValue(v)) || [];
          const colors = fields.colores?.arrayValue?.values?.map((v: any) => this.mapFirestoreValue(v)) || [];

          logger.info(`Procesando producto: ${name} (ID: ${externalId})`);
          
          // Upsert en PostgreSQL
          const result = await query(
            `INSERT INTO products (
              company_id, name, description, stock, price, category, 
              warranty, images, variations, sizes, colors, external_id,
              updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW())
            ON CONFLICT (external_id) DO UPDATE SET
              name = EXCLUDED.name,
              description = EXCLUDED.description,
              stock = EXCLUDED.stock,
              price = EXCLUDED.price,
              category = EXCLUDED.category,
              warranty = EXCLUDED.warranty,
              images = EXCLUDED.images,
              variations = EXCLUDED.variations,
              sizes = EXCLUDED.sizes,
              colors = EXCLUDED.colors,
              updated_at = NOW()
            RETURNING id`,
            [
              companyId, name, description, stock, price, category,
              warranty, JSON.stringify(processedImages), 
              JSON.stringify(variations), JSON.stringify(sizes), JSON.stringify(colors),
              externalId
            ]
          );

          logger.info(`Producto sincronizado con éxito: ${name}. Local ID: ${result.rows[0]?.id}`);
          syncCount++;
        } catch (itemError: any) {
          logger.error(`Error sincronizando producto ${doc.name}:`, { 
            message: itemError.message, 
            stack: itemError.stack 
          });
        }
      }

      return { success: true, count: syncCount };
    } catch (error: any) {
      logger.error('Error general en sincronización de catálogo:', error);
      return { success: false, count: 0, error: error.message };
    }
  }

  /**
   * Procesa las imágenes: las convierte a WebP liviano si están en Base64 o URL
   */
  private static async processImages(images: any[]): Promise<any[]> {
    const processed = [];
    
    for (const img of images) {
      const imgData = img;
      if (!imgData) continue;
      const urlOrBase64 = imgData.preview || imgData.url;
      
      if (!urlOrBase64) continue;

      try {
        // Si es base64, procesar
        if (urlOrBase64.startsWith('data:image')) {
          const base64Data = urlOrBase64.split(';base64,').pop();
          const buffer = Buffer.from(base64Data, 'base64');
          
          // Optimizar con Sharp
          const optimizedBuffer = await sharp(buffer)
            .webp({ quality: 60 }) // Muy liviano pero visible
            .resize(800, 800, { fit: 'inside', withoutEnlargement: true })
            .toBuffer();
          
          const optimizedBase64 = `data:image/webp;base64,${optimizedBuffer.toString('base64')}`;
          processed.push({ ...imgData, preview: optimizedBase64, original_type: 'webp_optimized' });
        } else {
          // Si es una URL externa, la dejamos así o podríamos descargarla y optimizarla
          // Por ahora, solo optimizamos las que vienen como base64 (que es lo que el ERP parece usar para previews)
          processed.push(imgData);
        }
      } catch (err) {
        logger.warn('Error optimizando imagen, usando original:', err);
        processed.push(imgData);
      }
    }

    return processed;
  }

  /**
   * Mapea valores complejos de la API REST de Firestore a objetos JS simples
   */
  private static mapFirestoreValue(value: any): any {
    if (!value) return null;
    if (value.stringValue !== undefined) return value.stringValue;
    if (value.integerValue !== undefined) return parseInt(value.integerValue, 10);
    if (value.doubleValue !== undefined) return parseFloat(value.doubleValue);
    if (value.booleanValue !== undefined) return value.booleanValue;
    if (value.mapValue !== undefined) {
      const obj: any = {};
      for (const [k, v] of Object.entries(value.mapValue.fields || {})) {
        obj[k] = this.mapFirestoreValue(v);
      }
      return obj;
    }
    if (value.arrayValue !== undefined) {
      return (value.arrayValue.values || []).map((v: any) => this.mapFirestoreValue(v));
    }
    return null;
  }
}
