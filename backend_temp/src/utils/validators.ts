/**
 * Utilidades de validación
 */

/**
 * Valida formato de número de teléfono de WhatsApp
 * Formato esperado: código de país + número (ej: 51987654321)
 */
export const isValidPhoneNumber = (phone: string): boolean => {
  if (!phone) return false;
  const cleaned = phone.replace(/\D/g, '');
  return cleaned.length >= 10 && cleaned.length <= 15;
};

/**
 * Normaliza número de teléfono a formato estándar (solo dígitos)
 */
export const normalizePhoneNumber = (phone: string): string => {
  return phone.replace(/\D/g, '');
};

/**
 * Valida que el texto no esté vacío
 */
export const isValidMessage = (text: string): boolean => {
  return text.trim().length > 0 && text.trim().length <= 4096;
};

/**
 * Valida formato de email (opcional)
 */
export const isValidEmail = (email: string): boolean => {
  if (!email) return true; // Email es opcional
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};

