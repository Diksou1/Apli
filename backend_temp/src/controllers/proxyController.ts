import type { Request, Response } from 'express';
import { logger } from '../utils/logger.js';

/**
 * Proxy para cargar medios externos (como cdn.fbsbx.com) y evitar errores de CORS
 * permitiendo que el navegador lea los bytes para ondas de audio (waveform).
 */
export const proxyMedia = async (req: Request, res: Response): Promise<void> => {
  try {
    const { url } = req.query;
    if (!url) {
       res.status(400).json({ error: 'La URL es requerida' });
       return;
    }

    const targetUrl = String(url);
    
    // Validar que sea una URL válida
    try {
      new URL(targetUrl);
    } catch {
      res.status(400).json({ error: 'URL inválida' });
      return;
    }

    logger.info('Proxying media request', { targetUrl });

    // En Node 18+ fetch está disponible globalmente. 
    // Usamos un timeout corto para no bloquear el event loop.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(targetUrl, { signal: controller.signal });
      clearTimeout(timeout);

      if (!response.ok) {
        logger.warn('Fallo al obtener medio externo', { status: response.status, targetUrl });
        res.status(response.status).json({ error: 'Error al obtener medio externo' });
        return;
      }

      const contentType = response.headers.get('content-type');
      if (contentType) {
        res.setHeader('Content-Type', contentType);
      }
      
      // Cachear por 1 hora
      res.setHeader('Cache-Control', 'public, max-age=3600');
      
      // Enviar como stream para mayor eficiencia si es posible, 
      // pero fetch de node 18 devuelve un Response con body ReadableStream.
      // Convertimos a arrayBuffer para simplicidad en Express.
      const arrayBuffer = await response.arrayBuffer();
      res.status(200).send(Buffer.from(arrayBuffer));
    } catch (fetchError: any) {
      clearTimeout(timeout);
      throw fetchError;
    }
  } catch (error: any) {
    if (error.name === 'AbortError') {
      res.status(504).json({ error: 'Tiempo de espera agotado' });
    } else {
      logger.error('Proxy media error', { error: error.message, url: req.query.url });
      res.status(500).json({ error: 'Error interno del proxy' });
    }
  }
};
