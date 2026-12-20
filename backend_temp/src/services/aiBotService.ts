import { query } from '../config/database.js';
import { logger } from '../utils/logger.js';
import { completeChat } from '../utils/aiKeyPool.js';

export class AiBotService {
  /**
   * Procesa el mensaje con IA. Solo responde a temas de productos, stock o precio.
   * Si no tiene relación, devuelve null.
   */
  static async handleMessage(messageText: string): Promise<{ answer: string, send_image_of: string | null } | null> {
    try {
      const res = await query('SELECT name, price, stock, variations FROM products');
      const products = res.rows;

      const catalogInfo = products.map(p => {
        let text = `- ${p.name} | Precio Unitario: S/${p.price || 0} | Stock: ${p.stock || 0} unidades.`;
        if (p.variations && Array.isArray(p.variations) && p.variations.length > 0) {
          text += ` Presentaciones: ` + p.variations.map((v: any) => `${v.presentacion} (Cant: ${v.cantidad}, Precio: S/${v.precioVenta || v.precioUnitario})`).join(', ');
        }
        return text;
      }).join('\n');

      const systemPrompt = `Eres un asistente de ventas estricto. Tu ÚNICO propósito es responder consultas sobre PRODUCTOS, PRECIOS y STOCK de nuestro catálogo.
REGLAS ESTRICTAS:
1. NO DEBES SALUDAR EN ABSOLUTO (nada de "Hola", "Buenos días", "¡Claro!").
2. Si el usuario pregunta algo ajeno a productos, precios o stock, responde ÚNICA y EXCLUSIVAMENTE con la palabra: IGNORE_MESSAGE
3. Responde directamente la información solicitada de forma amable pero directa.
4. Si el usuario pide una FOTO, IMAGEN o VER el producto, identifica el nombre exacto del producto del catálogo.

DEBES RESPONDER ÚNICAMENTE EN FORMATO JSON VÁLIDO:
{
  "answer": "Tu respuesta de texto aquí",
  "send_image_of": "Nombre exacto del producto si pidió foto, de lo contrario null"
}

CATÁLOGO ACTUAL:
${catalogInfo}`;

      const { text: aiResponseRaw } = await completeChat({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: messageText }
        ],
        temperature: 0.1,
        max_tokens: 600,
        json: true
      });

      const aiResponse = String(aiResponseRaw || '').trim();

      if (!aiResponse || aiResponse.includes('IGNORE_MESSAGE')) {
        return null;
      }

      try {
        const parsed = JSON.parse(aiResponse);
        return {
          answer: parsed.answer || '',
          send_image_of: parsed.send_image_of || null
        };
      } catch (e) {
        if (aiResponse.startsWith('{')) throw e;
        return { answer: aiResponse, send_image_of: null };
      }
    } catch (error: any) {
      logger.error('Error en AiBotService:', error.response?.data || error.message);
      return null;
    }
  }
}
