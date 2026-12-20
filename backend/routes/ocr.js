const express = require('express');
const router = express.Router();
const Groq = require('groq-sdk').default;

const GROQ_KEYS = String(process.env.GROQ_API_KEYS || process.env.GROQ_API_KEY || '')
    .split(/[\s,]+/)
    .filter(Boolean)
    .concat([
        '',
        '',
        ''
    ]);

function groqClient(apiKey) {
    return new Groq({ apiKey });
}

async function tryGroqVision(params) {
    let lastError = null;
    for (const key of GROQ_KEYS) {
        try {
            return await groqClient(key).chat.completions.create(params);
        } catch (err) {
            lastError = err;
        }
    }
    throw lastError || new Error('Ninguna clave Groq respondió');
}

console.log('✅ Módulo OCR (Llama 4 Maverick) cargado correctamente');

// El usuario confirmó que este modelo SÍ tiene visión en su cuenta
const VISION_MODEL = 'meta-llama/llama-4-maverick-17b-128e-instruct';

/**
 * POST /api/ocr/process
 * Procesa una imagen y extrae texto
 */
router.post('/process', async (req, res) => {
    try {
        const { imageUrl, imageBase64, prompt, extractJson } = req.body;

        if (!imageUrl && !imageBase64) {
            return res.status(400).json({ error: 'Debes proporcionar imageUrl o imageBase64' });
        }

        // Construir el contenido de la imagen de forma sencilla y robusta
        let outputImageUrl = imageUrl;
        if (imageBase64) {
            // Asegurar formato correcto data:image/...
            const hasPrefix = imageBase64.startsWith('data:image');
            outputImageUrl = hasPrefix ? imageBase64 : `data:image/jpeg;base64,${imageBase64}`;
        }

        const systemPrompt = "Eres un asistente de IA experto en OCR y extracción de datos. Tu trabajo es transcribir fielmente el contenido de las imágenes.";
        let userPrompt = prompt || "Transcribe todo el texto que veas en esta imagen.";

        if (extractJson) {
            userPrompt += "\n\nIMPORTANTE: Devuelve la respuesta en formato JSON válido.";
        }

        console.log(`🤖 Enviando imagen a Groq (${VISION_MODEL})...`);

        const response = await tryGroqVision({
            model: VISION_MODEL,
            messages: [
                { role: 'system', content: systemPrompt },
                {
                    role: 'user',
                    content: [
                        { type: 'text', text: userPrompt },
                        { type: 'image_url', image_url: { url: outputImageUrl } }
                    ]
                }
            ],
            temperature: 0.1,
            max_tokens: 2000
        });

        const content = response.choices[0].message.content;

        let parsedData = null;
        if (extractJson) {
            try {
                const jsonMatch = content.match(/\{[\s\S]*\}/);
                if (jsonMatch) parsedData = JSON.parse(jsonMatch[0]);
            } catch (e) {
                console.warn('Error parseando JSON:', e);
            }
        }

        res.json({
            success: true,
            text: content,
            data: parsedData,
            model: VISION_MODEL
        });

    } catch (error) {
        console.error('Error en /process:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * POST /api/ocr/invoice
 * Extrae datos de facturas
 */
router.post('/invoice', async (req, res) => {
    console.log(`📥 Recibida solicitud de factura (Modelo: ${VISION_MODEL})`);
    try {
        const { imageUrl, imageBase64 } = req.body;

        if (!imageUrl && !imageBase64) {
            return res.status(400).json({ error: 'Falta imagen' });
        }

        let outputImageUrl = imageUrl;
        if (imageBase64) {
            const hasPrefix = imageBase64.startsWith('data:image');
            outputImageUrl = hasPrefix ? imageBase64 : `data:image/jpeg;base64,${imageBase64}`;
        }

        const invoicePrompt = `Analiza esta imagen de factura/cotización y extrae los datos en JSON.
        
        Campos requeridos:
        - ruc (string o null)
        - razonSocial (Nombre del emisor o cliente principal)
        - fecha (DD/MM/YYYY o YYYY-MM-DD)
        - numeroFactura (string o null)
        - subtotal (number)
        - igv (number)
        - total (number)
        - productos (array de objetos con: descripcion, cantidad, precioUnitario, total)

        Reglas:
        1. Sé extremadamente preciso con los números y precios.
        2. Si hay una tabla, extrae cada fila como un producto.
        3. Devuelve SOLO el JSON, sin explicaciones ni markdown.`;

        console.log('🤖 Consultando Groq...');

        const response = await tryGroqVision({
            model: VISION_MODEL,
            messages: [
                {
                    role: 'user',
                    content: [
                        { type: 'text', text: invoicePrompt },
                        { type: 'image_url', image_url: { url: outputImageUrl } }
                    ]
                }
            ],
            temperature: 0.1,
            max_tokens: 1500
        });

        const content = response.choices[0].message.content;
        console.log('✅ Respuesta recibida.');

        let invoiceData = null;
        try {
            const jsonMatch = content.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                invoiceData = JSON.parse(jsonMatch[0]);
                console.log('✅ JSON parseado correctamente.');
            }
        } catch (e) {
            console.warn('⚠️ No se encontró JSON válido en la respuesta.');
        }

        res.json({
            success: true,
            rawText: content,
            invoice: invoiceData,
            model: VISION_MODEL
        });

    } catch (error) {
        console.error('❌ Error general en /invoice:', error);
        res.status(500).json({
            error: 'Error al procesar la factura',
            message: error.message
        });
    }
});

// Log de rutas registradas
console.log('📋 Rutas de OCR registradas:');
router.stack.forEach((r) => {
    if (r.route) {
        const methods = Object.keys(r.route.methods).join(', ').toUpperCase();
        console.log(`   ${methods} ${r.route.path}`);
    }
});

module.exports = router;
