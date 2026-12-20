/**
 * Ruta de tracking de clicks para botones de enlace de Instagram.
 *
 * Flujo:
 *  1. Valida que la acción esté en la lista blanca (TRACK_ROUTES en .env o hardcoded).
 *  2. Busca al usuario por su PSID de Instagram usando findByExternalId (NO findByPhone).
 *  3. Si existe, guarda el click en messages con user_id interno correcto.
 *  4. Redirige al destino real.
 *
 * URL de ejemplo que se envía al usuario:
 *   https://tu-crm.com/track/comprar?uid=178414XXXXXX&ch=instagram
 */
import { Router, Request, Response } from 'express';
import { UserModel } from '../models/User.js';
import { MessageModel } from '../models/Message.js';
import { logger } from '../utils/logger.js';

const router = Router();

// ─────────────────────────────────────────────
// Tabla de rutas permitidas (lista blanca)
// Puedes moverlas a .env como JSON si quieres
// configurarlas sin redeployar.
// ─────────────────────────────────────────────
function getDestinos(): Record<string, string> {
  // Intentar leer desde env: TRACK_ROUTES='{"comprar":"https://...","soporte":"https://..."}'
  try {
    const raw = process.env.TRACK_ROUTES;
    if (raw) return JSON.parse(raw);
  } catch {
    logger.warn('TRACK_ROUTES en .env tiene formato JSON inválido. Usando rutas por defecto.');
  }
  // Rutas por defecto (modifica según tu negocio)
  return {
    comprar: 'https://tusitio.com/comprar',
    soporte: 'https://tusitio.com/soporte',
    info:    'https://tusitio.com/info',
  };
}

// GET /track/:action?uid=PSID_INSTAGRAM&ch=instagram
router.get('/:action', async (req: Request, res: Response) => {
  try {
    const action  = String(req.params.action || '').trim().toLowerCase();
    const uid     = String(req.query.uid || '').trim();
    const channel = String(req.query.ch  || 'instagram').trim().toLowerCase();

    const destinos     = getDestinos();
    const destinoFinal = destinos[action];

    // ✅ 1. Validar que la acción existe en lista blanca
    if (!destinoFinal) {
      logger.warn('Track: acción no permitida', { action, uid });
      return res.redirect(process.env.SITE_URL || 'https://tusitio.com');
    }

    // ✅ 2. Solo registrar si se envió uid
    if (uid) {
      // ✅ 3. Buscar usuario REAL por PSID (no normaliza teléfono)
      const user = await UserModel.findByExternalId(uid, channel);

      if (user) {
        // ✅ 4. Guardar click con user_id interno correcto + metadata completa
        await MessageModel.create({
          user_id:              user.id,           // ID interno de la BD ✅
          whatsapp_message_id:  `link-${Date.now()}-${action}`,
          sender:               'user',
          type:                 'link_click',
          text:                 action,
          status:               'clicked',
          timestamp:            new Date(),
          // Metadata útil para analytics (guardada en campo interactive)
          interactive: {
            type:        'link_click',
            source:      channel,
            external_id: uid,               // PSID original para referencia
            action:      action,
            destination: destinoFinal,
            clicked_at:  new Date().toISOString(),
          },
        });

        logger.info('🔥 Link click registrado', {
          userId:  user.id,
          name:    user.name,
          channel,
          action,
        });
      } else {
        // Usuario no encontrado: solo loguear, no crear datos huérfanos
        logger.warn('Track: usuario no encontrado en CRM', { uid, channel, action });
      }
    }

    // ✅ 5. Redirigir siempre al destino real
    return res.redirect(destinoFinal);

  } catch (err) {
    logger.error('Track: error inesperado', { error: err });
    return res.redirect(process.env.SITE_URL || 'https://tusitio.com');
  }
});

export default router;
