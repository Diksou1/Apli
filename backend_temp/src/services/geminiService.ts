/**
 * Servicio de Gemini AI - Adaptado para backend Node.js
 * Versión backend del servicio existente en el frontend
 */
// @ts-ignore - El paquete @google/genai puede tener tipos incompletos
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import path from 'path';
import { SERVER_ROOT } from '../serverRoot.js';
import { logger } from '../utils/logger.js';
import { AI_KEYS } from '../utils/aiKeyPool.js';

dotenv.config({ path: path.join(SERVER_ROOT, '.env') });

// Inicializar cliente de Gemini
const getAIClient = () => {
      const apiKey = AI_KEYS.gemini[0] || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY no está configurada en las variables de entorno');
  }
  return new GoogleGenAI({ apiKey });
};

/**
 * Obtiene respuesta del bot usando Gemini con soporte para herramientas (AI Automation)
 * @param history Historial de conversación
 * @param systemInstruction Instrucciones del sistema
 * @returns Respuesta del bot
 */
export const getBotResponse = async (
  history: { role: string; text: string }[],
  systemInstruction: string
): Promise<string | null> => {
  return "Disconnected from AI brain.";
};

/**
 * Obtiene sugerencia de respuesta para agente humano
 */
export const getSuggestedReply = async (chatHistory: string): Promise<string | null> => {
  try {
    const ai = getAIClient();

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: [
        {
          parts: [
            {
              text: `Based on this chat history, suggest a professional and helpful reply for a human support agent to send. Return only the suggested text.\n\nHistory:\n${chatHistory}`,
            },
          ],
        },
      ],
      config: {
        temperature: 0.5,
      },
    });

    return response.text ?? null;
  } catch (error) {
    logger.error('Error al obtener sugerencia de respuesta', error);
    return null;
  }
};

/**
 * Obtiene insights del usuario basado en sus mensajes
 */
export const getUserInsights = async (userMessages: string[]): Promise<{
  summary: string;
  sentiment: string;
  suggestedTags: string[];
} | null> => {
  try {
    const ai = getAIClient();

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: [
        {
          parts: [
            {
              text: `Analyze these user messages and provide a brief summary of their sentiment, needs, and potential tags (max 3 tags). Format as JSON with keys: summary, sentiment, suggestedTags (array).\n\nMessages:\n${userMessages.join('\n')}`,
            },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
      },
    });

    const jsonStr = response.text?.trim() || '{}';
    return JSON.parse(jsonStr);
  } catch (error) {
    logger.error('Error al obtener insights del usuario', error);
    return null;
  }
};

