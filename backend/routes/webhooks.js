const express = require('express');
const router  = express.Router();
const axios   = require('axios');
const { Pool } = require('pg');
const Groq    = require('groq-sdk');

// ── Palabras clave de OBJECIONES ──────────────────────────
const OBJECTION_KEYWORDS = ['caro','muy caro','es caro','lo pienso','lo pensaré','lo voy a pensar','más barato','mas barato','muy costoso','no tengo','después','no sé','no se'];

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY || '' });
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

const userTextBuffers   = {};
const userTimeouts      = {};
const userFollowUpTimers = {};
let lastWebhookEvent    = null;

// ─────────────────────────────────────────────────────────
//  ENTRY POINT
// ─────────────────────────────────────────────────────────
router.post('/bot-crm', async (req, res) => {
  const CRM_URL = process.env.CRM_WEBHOOK_URL || 'http://localhost:3006/api/webhooks/bot-crm';
  const payload = req.body;

  if (payload.data?.sender === 'bot') return res.status(200).json({ status: 'ignored' });
  lastWebhookEvent = { _received_at: new Date().toISOString(), _status: '🔵_RECIBIDO', _payload_raw: payload };

  const userId = payload.data?.userId;
  const type   = payload.data?.type || 'text';
  if (!userId) return res.status(200).json({ status: 'ignored' });

  // Cancelar follow-up si el usuario vuelve a escribir
  if (userFollowUpTimers[userId]) {
    clearTimeout(userFollowUpTimers[userId]);
    delete userFollowUpTimers[userId];
  }

  if (type !== 'text') {
    await axios.post(CRM_URL, { action: 'signal', userId, response: '📦 Recibido. Un momento.' });
    return res.status(200).json({ status: 'processed_media' });
  }

  const text = payload.data?.text || '';
  if (!userTextBuffers[userId]) userTextBuffers[userId] = [];
  userTextBuffers[userId].push(text);

  if (userTimeouts[userId]) clearTimeout(userTimeouts[userId]);
  userTimeouts[userId] = setTimeout(() => processFlow(userId), 20000);

  res.status(200).json({ status: 'buffering' });
});

// ─────────────────────────────────────────────────────────
//  HELPERS DE SALUDO (24h)
// ─────────────────────────────────────────────────────────
function getGreetingByTime() {
  const now = new Date();
  const hour = now.getUTCHours() - 5; 
  const adjustedHour = hour < 0 ? 24 + hour : hour;

  if (adjustedHour >= 5 && adjustedHour < 12) return { text: "Buenos días", emoji: "☀️" };
  if (adjustedHour >= 12 && adjustedHour < 19) return { text: "Buenas tardes", emoji: "🌤️" };
  return { text: "Buenas noches", emoji: "🌙" };
}

async function getDailyGreeting(userId) {
  try {
    const res = await pool.query(
      `SELECT value FROM bot_context WHERE user_id = $1 AND key = 'last_greeting' LIMIT 1`,
      [userId]
    );
    
    const lastGreeting = res.rows[0]?.value;
    const now = new Date();
    
    if (lastGreeting) {
      const lastDate = new Date(lastGreeting);
      const diffMs = now - lastDate;
      const diffHours = diffMs / (1000 * 60 * 60);
      
      if (diffHours < 24) return null;
    }
    
    const g = getGreetingByTime();
    const greetingText = `¡Hola! ¿Qué tal? ${g.text} ${g.emoji}`;
    
    await pool.query(
      `INSERT INTO bot_context (user_id, key, value) VALUES ($1, 'last_greeting', $2)
       ON CONFLICT (user_id, key) DO UPDATE SET value = $2`,
      [userId, now.toISOString()]
    );
    
    return greetingText;
  } catch (err) {
    console.error('Error en getDailyGreeting:', err);
    return null;
  }
}


// ─────────────────────────────────────────────────────────
//  FLUJO PRINCIPAL
// ─────────────────────────────────────────────────────────
async function processFlow(userId) {
  const CRM_URL = process.env.CRM_WEBHOOK_URL || 'http://localhost:3006/api/webhooks/bot-crm';
  try {
    const currentMessage = (userTextBuffers[userId] || []).join(' ');
    lastWebhookEvent._status = 'CEREBRO_EJECUTANDO';

    // ── 1. MEMORIA + lastProduct ─────────────────────────────────────
    const historyRows = await pool.query(
      `SELECT sender, text FROM messages WHERE user_id = $1 ORDER BY timestamp DESC LIMIT 10`,
      [userId]
    );
    const historyText   = historyRows.rows.reverse().map(m => `${m.sender}: ${m.text}`).join('\n');

    // Leer lastProduct guardado (FIX #2)
    const lastProductRow = await pool.query(
      `SELECT value FROM bot_context WHERE user_id = $1 AND key = 'lastProduct' LIMIT 1`,
      [userId]
    ).catch(() => ({ rows: [] }));
    const lastProduct = lastProductRow.rows[0]?.value || '';

    // ── 2. CLASIFICADOR ROBUSTO CON CONTEXTO ──────────────────────────
    let intencion  = null;
    let producto   = '';
    let sentimiento = 'neutro';

    try {
      const classification = await groq.chat.completions.create({
        messages: [
          {
            role: 'system',
            content: `Analiza el mensaje del usuario considerando el contexto de la conversación previa.
Devuelve SIEMPRE JSON válido:
{ 
  "intencion": "COMPRAR|CONSULTA|SOPORTE|SALUDO|CIERRE", 
  "producto": "nombre detectado o vacío", 
  "sentimiento": "positivo|neutro|negativo",
  "razonamiento": "breve explicación del porqué"
}
Si el usuario dice algo corto como "Si", "Dale", "Precio", mira el historial para saber a qué se refiere.`
          },
          { role: 'user', content: `HISTORIAL:\n${historyText}\n\nMENSAJE ACTUAL: ${currentMessage}` }
        ],
        model: 'llama-3.3-70b-versatile',
        response_format: { type: 'json_object' }
      });

      const parsed = JSON.parse(classification.choices[0].message.content);

      // VALIDADOR JSON
      if (!parsed.intencion || !['COMPRAR','CONSULTA','SOPORTE','SALUDO','CIERRE'].includes(parsed.intencion)) {
        throw new Error('intencion inválida');
      }
      intencion   = parsed.intencion;
      producto    = parsed.producto  || '';
      sentimiento = parsed.sentimiento || 'neutro';
    } catch (e) {
      console.error('❌ Clasificador JSON inválido — fallback activado:', e.message);
      await axios.post(CRM_URL, { action: 'signal', userId, response: 'Te leo 👀 ¿Qué necesitas exactamente?' });
      return cleanup(userId);
    }

    // ── 3. LEAD SCORING (FIX #3) ────────────────────────────────────
    const hotKeywords = ['precio','cuánto cuesta','cuanto cuesta','tiene stock','hay stock','disponible','cuanto vale'];
    const isHotLead   = hotKeywords.some(k => currentMessage.toLowerCase().includes(k));
    const leadScore   = intencion === 'COMPRAR' ? 50
                      : intencion === 'CONSULTA' ? 30
                      : intencion === 'SOPORTE'  ? 10 : 0;

    // Guardar tracking event (FIX #5)
    await trackEvent(userId, { intencion, producto, sentimiento, leadScore, isHotLead, currentMessage }).catch(() => {});

    // ── 4. ESCALAMIENTO A HUMANO (FIX #4) ───────────────────────────
    if (intencion === 'SOPORTE' && sentimiento === 'negativo') {
      await sendSequential(CRM_URL, userId, [
        'Te entiendo, disculpa el inconveniente 🙏',
        'Te paso con un asesor ahora mismo 👨‍💻',
        'Un momento, ya te atendemos.'
      ], true);
      return cleanup(userId);
    }

    // ── 5. ROUTER PRINCIPAL ──────────────────────────────────────────

    // FIX #2 — usar lastProduct de memoria si producto está vacío
    const searchTerm = producto.trim() || lastProduct;

    if (['COMPRAR', 'CONSULTA', 'SOPORTE'].includes(intencion) && searchTerm !== '') {

      // ERP SEARCH
      let erpResult = null;
      const db = await pool.query(
        'SELECT name, price, stock FROM products WHERE name ILIKE $1 LIMIT 1',
        [`%${searchTerm}%`]
      );
      if (db.rows.length > 0) erpResult = db.rows[0];

      // Guardar producto actual en contexto si encontramos uno nuevo (FIX #2)
      if (producto.trim()) {
        await pool.query(
          `INSERT INTO bot_context (user_id, key, value) VALUES ($1, 'lastProduct', $2)
           ON CONFLICT (user_id, key) DO UPDATE SET value = $2`,
          [userId, producto.trim()]
        ).catch(() => {});
      }

      // FIX #2 — Guardar lastProduct cuando ERP lo encuentra
      if (erpResult) {
        await pool.query(
          `INSERT INTO bot_context (user_id, key, value) VALUES ($1, 'lastProduct', $2)
           ON CONFLICT (user_id, key) DO UPDATE SET value = $2`,
          [userId, erpResult.name]
        ).catch(() => {});
      }

      // FIX #1 — POST-ERP: fallback PERSUASIVO si no encontró
      if (!erpResult) {
        await sendSequential(CRM_URL, userId, [
          'No tengo ese exacto 🤔',
          'pero tengo uno muy parecido que está saliendo bastante 👀',
          '¿quieres que te muestre?'
        ]);
        scheduleFollowUp(CRM_URL, userId);
        return cleanup(userId);
      }

      // FIX #4 — DETECTOR DE OBJECIONES (antes del hot lead)
      const hasObjection = OBJECTION_KEYWORDS.some(k => currentMessage.toLowerCase().includes(k));
      if (hasObjection) {
        await sendSequential(CRM_URL, userId, [
          'mira, entiendo 👀',
          `este tiene la mejor relación calidad-precio del mercado`,
          '¿quieres que te explique por qué vale la pena?'
        ], true);
        scheduleFollowUp(CRM_URL, userId);
        return cleanup(userId);
      }

      // HOT LEAD — respuesta directa urgente
      if (isHotLead) {
        await sendSequential(CRM_URL, userId, [
          '🔥 justo ese producto está disponible',
          `precio: S/.${erpResult.price} · stock: ${erpResult.stock} uni`,
          '¿te lo aparto ahora mismo?'
        ], true);
        scheduleFollowUp(CRM_URL, userId);
        return cleanup(userId);
      }

      // IA VENTAS EXPERTA
      // FIX #3 — LeadScore inyectado en el prompt de ventas
      const erpInfo     = `${erpResult.name}, S/.${erpResult.price}, stock: ${erpResult.stock}`;
      const toneByScore = leadScore >= 40
        ? 'El cliente tiene ALTA intención. Sé MÁS DIRECTO al cierre. Usa urgencia (ej: "quedan pocas unidades").'
        : 'El cliente está explorando. Sé más consultivo, genera curiosidad antes de cerrar.';
      const salesPrompt = `Eres un asesor comercial experto en cerrar ventas por WhatsApp.
Objetivo: Responder corto, usar datos del ERP, generar interés, terminar SIEMPRE con una pregunta.
Estilo: Natural, cercano, persuasivo.
Prohibido: párrafos largos, respuestas genéricas.
${toneByScore}
ERP: ${erpInfo}
Historial:\n${historyText}`;

      const generation = await groq.chat.completions.create({
        messages: [
          { role: 'system', content: salesPrompt },
          { role: 'user',   content: currentMessage }
        ],
        model: 'llama-3.3-70b-versatile'
      });
      const smartResponse = generation.choices[0].message.content;

      // SPLITTER INTELIGENTE
      if (smartResponse.length > 120) {
        // HUMANIZADOR PRO v4 — FIX #6 (prompt completo + typing var)
        const humanPrompt = `Convierte el mensaje en conversación real de WhatsApp.

Reglas:
- 1 a 4 mensajes (NO siempre varios).
- 5 a 12 palabras por mensaje.
- Lenguaje natural (humano, no perfecto).
- Puede usar muletillas: "mira", "te comento", "justo", "dale".
- Máximo 1 emoji en toda la secuencia.
- Puede haber pausas mentales (ej: "mm", "a ver").

Comportamiento:
- 30% → 1 mensaje directo
- 40% → 2 mensajes
- 30% → 3-4 mensajes

Estructura:
1. Enganche (opcional, ej: "mira 👀" o "te cuento algo")
2. Información
3. Refuerzo
4. CTA obligatorio (pregunta SIEMPRE)

Formato JSON:
{ "mensajes": ["msg1", "msg2"] }`;

        const hum = await groq.chat.completions.create({
          messages: [
            { role: 'system', content: humanPrompt },
            { role: 'user',   content: smartResponse }
          ],
          model: 'llama-3.1-8b-instant',
          response_format: { type: 'json_object' }
        });
        const { mensajes } = JSON.parse(hum.choices[0].message.content);
        
        // Inyectar saludo si corresponde
        const greeting = await getDailyGreeting(userId);
        if (greeting && mensajes.length > 0) {
          mensajes[0] = `${greeting}\n\n${mensajes[0]}`;
        }
        
        await sendSequential(CRM_URL, userId, mensajes, true);
      } else {
        await axios.post(CRM_URL, { action: 'signal', userId, signal: '$bot%typing' });
        await sleep(rand(1500, 2500));
        
        let finalResponse = smartResponse;
        const greeting = await getDailyGreeting(userId);
        if (greeting) {
          finalResponse = `${greeting}\n\n${smartResponse}`;
        }
        
        await axios.post(CRM_URL, { action: 'signal', userId, response: finalResponse });
      }

      scheduleFollowUp(CRM_URL, userId);

    } else if (['COMPRAR', 'CONSULTA', 'SOPORTE'].includes(intencion) && searchTerm === '') {
      let msg = 'Te leo 👀\n¿Qué producto te interesa?';
      const greeting = await getDailyGreeting(userId);
      if (greeting) msg = `${greeting}\n\n${msg}`;
      await axios.post(CRM_URL, { action: 'signal', userId, response: msg });
    } else if (intencion === 'SALUDO') {
      const greeting = await getDailyGreeting(userId);
      const response = greeting || '¡Hola de nuevo! 😊 ¿En qué puedo ayudarte?';
      await axios.post(CRM_URL, { action: 'signal', userId, response });
    } else if (intencion === 'CIERRE') {
      await axios.post(CRM_URL, { action: 'signal', userId, response: '¡De nada! 🤝' });
    } else {
      let msg = 'Te leo 👀\n¿estás buscando algo en específico o quieres recomendaciones?';
      const greeting = await getDailyGreeting(userId);
      if (greeting) msg = `${greeting}\n\n${msg}`;
      await axios.post(CRM_URL, { action: 'signal', userId, response: msg });
    }

    cleanup(userId);
  } catch (err) {
    console.error('❌ Error Flow:', err);
    cleanup(userId);
  }
}

// ─────────────────────────────────────────────────────────
//  FIX #5 — TRACKING DE EVENTOS
// ─────────────────────────────────────────────────────────
async function trackEvent(userId, data) {
  await pool.query(
    `INSERT INTO bot_events (user_id, intencion, producto, sentimiento, lead_score, is_hot, message, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,NOW())`,
    [userId, data.intencion, data.producto, data.sentimiento, data.leadScore, data.isHotLead, data.currentMessage]
  );
}

// ─────────────────────────────────────────────────────────
//  FOLLOW-UP AUTOMÁTICO (3 min)
// ─────────────────────────────────────────────────────────
function scheduleFollowUp(CRM_URL, userId) {
  if (userFollowUpTimers[userId]) clearTimeout(userFollowUpTimers[userId]);
  userFollowUpTimers[userId] = setTimeout(async () => {
    try {
      await sendSequential(CRM_URL, userId, [
        'Oye 👀',
        '¿te quedaste con alguna duda?',
        '¿o quieres que te recomiende algo mejor?'
      ], true);
    } catch (_) {}
    delete userFollowUpTimers[userId];
  }, 3 * 60 * 1000);
}

// ─────────────────────────────────────────────────────────
//  HELPERS — FIX #6 micro-optimización delays no uniformes
// ─────────────────────────────────────────────────────────
async function sendSequential(CRM_URL, userId, mensajes, withInitialDelay = false) {
  console.log(`🧠 CEREBRO: Iniciando secuencia de envío para usuario ${userId} a ${CRM_URL}`);
  if (withInitialDelay) await sleep(rand(800, 2000)); // simular lectura

  for (const msg of mensajes) {
    const typingMs  = rand(1200, 2500);  // 40-90 wpm simulado
    const delayMs   = rand(1800, 4700);  // delay no-uniforme entre ideas (FIX #6)

    try {
      console.log(`🧠 CEREBRO: Enviando typing signal...`);
      await axios.post(CRM_URL, { action: 'signal', userId, signal: '$bot%typing' });
      await sleep(typingMs);
      
      console.log(`🧠 CEREBRO: Enviando respuesta: "${msg.substring(0, 30)}..."`);
      const res = await axios.post(CRM_URL, { action: 'signal', userId, response: msg });
      console.log(`🧠 CEREBRO: Respuesta enviada. Status: ${res.status}`);
      
      await sleep(delayMs);
    } catch (err) {
      console.error(`❌ CEREBRO: Error enviando a CRM:`, err.message);
      if (err.response) console.error(`❌ CEREBRO: Detalle del error:`, err.response.data);
    }
  }
}

function rand(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function sleep(ms)       { return new Promise(r => setTimeout(r, ms)); }
function cleanup(userId) {
  delete userTextBuffers[userId];
  delete userTimeouts[userId];
  if (lastWebhookEvent) lastWebhookEvent._status = 'COMPLETADO';
}

router.get('/last-event', (req, res) => res.json(lastWebhookEvent || { message: 'Inactivo.' }));
module.exports = router;
