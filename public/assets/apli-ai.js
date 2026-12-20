/**
 * Pool gratuito Apli: Groq + Cerebras + Gemini + NVIDIA + OpenRouter.
 * Intercepta el chat y el OCR del bundle live para rotar claves.
 */
(function () {
  const groq = [
    '',
    '',
    ''
  ]
  const cerebras = [
    '',
    '',
    '',
    ''
  ]
  const gemini = [
    '',
    '',
    ''
  ]
  const nvidia = [
    '',
    '',
    '',
    ''
  ]
  const openrouter = [
    '',
    '',
    '',
    ''
  ]

  const providers = [
    {
      name: 'groq',
      url: 'https://api.groq.com/openai/v1/chat/completions',
      keys: groq,
      // Llama 3.1/3.3 retirados 2026-08-16 → gpt-oss / qwen
      chat: [
        'openai/gpt-oss-20b',
        'openai/gpt-oss-120b',
        'qwen/qwen3.6-27b'
      ],
      vision: ['qwen/qwen3.8-27b']
    },
    {
      name: 'openrouter',
      url: 'https://openrouter.ai/api/v1/chat/completions',
      keys: openrouter,
      chat: [
        'openrouter/free',
        'google/gemma-3-27b-it:free',
        'meta-llama/llama-3.3-70b-instruct:free',
        'openai/gpt-oss-20b:free',
        'z-ai/glm-4.5-air:free'
      ],
      vision: [
        'openrouter/free',
        'google/gemma-3-27b-it:free'
      ]
    },
    {
      name: 'cerebras',
      url: 'https://api.cerebras.ai/v1/chat/completions',
      keys: cerebras,
      chat: ['llama-3.3-70b', 'llama3.1-8b'],
      vision: []
    },
    {
      name: 'nvidia',
      url: 'https://integrate.api.nvidia.com/v1/chat/completions',
      keys: nvidia,
      chat: ['meta/llama-3.1-70b-instruct', 'google/gemma-2-9b-it'],
      vision: [],
      noBrowser: true
    }
  ]

  var deadModels = Object.create(null)

  function hasImage(messages) {
    return (messages || []).some(function (m) {
      return Array.isArray(m && m.content) && m.content.some(function (p) {
        return p && (p.type === 'image_url' || p.image_url)
      })
    })
  }

  let rr = 0
  const jsonRes = (obj, status) => new Response(JSON.stringify(obj), { status: status || 200, headers: { 'Content-Type': 'application/json' } })
  const inBrowser = typeof window !== 'undefined' && typeof document !== 'undefined'
  // Declarar antes de openaiComplete (evita TDZ si algo llama durante el boot)
  const origFetch = window.fetch.bind(window)

  function toGeminiPayload(messages, temperature, maxTokens) {
    var system = ''
    var contents = []
    var hasImage = false
    ;(messages || []).forEach(function (m) {
      if (!m) return
      if (m.role === 'system') {
        system += (system ? '\n' : '') + (typeof m.content === 'string' ? m.content : '')
        return
      }
      var role = m.role === 'assistant' ? 'model' : 'user'
      var parts = []
      if (typeof m.content === 'string') {
        parts.push({ text: m.content })
      } else if (Array.isArray(m.content)) {
        m.content.forEach(function (part) {
          if (!part) return
          if (part.type === 'text' && part.text) parts.push({ text: part.text })
          else if (part.type === 'image_url' || part.image_url) {
            var url = (part.image_url && part.image_url.url) || part.url || ''
            var match = String(url).match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/)
            if (match) {
              hasImage = true
              parts.push({ inlineData: { mimeType: match[1], data: match[2] } })
            }
          }
        })
      }
      if (parts.length) contents.push({ role: role, parts: parts })
    })
    var payload = {
      contents: contents,
      generationConfig: {
        temperature: temperature == null ? 0.7 : temperature,
        maxOutputTokens: hasImage ? Math.max(maxTokens || 0, 4096) : (maxTokens || 2048)
      }
    }
    if (hasImage) payload.generationConfig.thinkingConfig = { thinkingLevel: 'low' }
    if (system) payload.systemInstruction = { parts: [{ text: system }] }
    return payload
  }

  async function geminiNativeComplete(payload) {
    // Modelos que suelen existir con claves AI Studio; 404/503 → siguiente
    var models = ['gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemini-flash-latest', 'gemini-3.5-flash']
    var body = toGeminiPayload(payload.messages, payload.temperature, payload.max_tokens)
    if (!body.contents.length) return null
    for (var m = 0; m < models.length; m++) {
      for (var k = 0; k < gemini.length; k++) {
        try {
          var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
          var timer = ctrl ? setTimeout(function () { try { ctrl.abort() } catch (e) {} }, 25000) : null
          var res = await origFetch(
            'https://generativelanguage.googleapis.com/v1beta/models/' + models[m] + ':generateContent?key=' + encodeURIComponent(gemini[k]),
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body),
              signal: ctrl ? ctrl.signal : undefined
            }
          )
          if (timer) clearTimeout(timer)
          if (!res.ok) continue
          var data = await res.json()
          var cand = data.candidates && data.candidates[0]
          var text = ((cand && cand.content && cand.content.parts) || [])
            .map(function (p) { return (p && p.thought) ? '' : (p.text || '') })
            .join('\n')
            .trim()
          if (text) return { text: text, model: models[m], provider: 'gemini-native' }
        } catch (e) {}
      }
    }
    return null
  }

  function pcm16ToWavUrl(b64, sampleRate) {
    var binary = atob(b64)
    var pcm = new Uint8Array(binary.length)
    for (var i = 0; i < binary.length; i++) pcm[i] = binary.charCodeAt(i) & 255
    var rate = sampleRate || 24000
    var header = new ArrayBuffer(44)
    var view = new DataView(header)
    function writeStr(offset, str) {
      for (var n = 0; n < str.length; n++) view.setUint8(offset + n, str.charCodeAt(n))
    }
    writeStr(0, 'RIFF')
    view.setUint32(4, 36 + pcm.length, true)
    writeStr(8, 'WAVE')
    writeStr(12, 'fmt ')
    view.setUint32(16, 16, true)
    view.setUint16(20, 1, true)
    view.setUint16(22, 1, true)
    view.setUint32(24, rate, true)
    view.setUint32(28, rate * 2, true)
    view.setUint16(32, 2, true)
    view.setUint16(34, 16, true)
    writeStr(36, 'data')
    view.setUint32(40, pcm.length, true)
    var wav = new Uint8Array(44 + pcm.length)
    wav.set(new Uint8Array(header), 0)
    wav.set(pcm, 44)
    var chunks = []
    for (var p = 0; p < wav.length; p += 0x8000) {
      chunks.push(String.fromCharCode.apply(null, wav.subarray(p, Math.min(p + 0x8000, wav.length))))
    }
    return 'data:audio/wav;base64,' + btoa(chunks.join(''))
  }

  window.__apliGeminiSpeak = async function (text) {
    var spoken = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 1200)
    if (!spoken) return null
    var models = ['gemini-3.8-flash-tts']
    var body = {
      contents: [{ role: 'user', parts: [{ text: spoken }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          languageCode: 'es-ES',
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } }
        }
      }
    }
    for (var m = 0; m < models.length; m++) {
      for (var k = 0; k < gemini.length; k++) {
        try {
          var res = await origFetch(
            'https://generativelanguage.googleapis.com/v1beta/models/' + models[m] + ':generateContent?key=' + encodeURIComponent(gemini[k]),
            { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
          )
          if (!res.ok) continue
          var data = await res.json()
          var parts = (((data.candidates || [])[0] || {}).content || {}).parts || []
          for (var p = 0; p < parts.length; p++) {
            var inline = parts[p] && parts[p].inlineData
            if (!inline || !inline.data) continue
            var mime = String(inline.mimeType || '')
            if (/mpeg|mp3|wav|ogg|webm/i.test(mime)) return 'data:' + (mime || 'audio/wav') + ';base64,' + inline.data
            var rate = 24000
            var rateMatch = mime.match(/rate=(\d+)/i)
            if (rateMatch) rate = Number(rateMatch[1]) || 24000
            return pcm16ToWavUrl(inline.data, rate)
          }
        } catch (eS) {}
      }
    }
    return null
  }

  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var done = false
      var t = setTimeout(function () {
        if (done) return
        done = true
        reject(new Error('timeout'))
      }, ms)
      promise.then(function (v) {
        if (done) return
        done = true
        clearTimeout(t)
        resolve(v)
      }, function (e) {
        if (done) return
        done = true
        clearTimeout(t)
        reject(e)
      })
    })
  }

  async function openaiComplete(kind, payload) {
    // Groq (modelos vigentes) → OpenRouter → Cerebras. Gemini nativo al final.
    const list = providers
      .filter(function (p) {
        if (!p.keys.length || !p[kind].length) return false
        if (p.noBrowser && inBrowser) return false
        return true
      })
      .slice()
      .sort(function (a, b) {
        var order = { groq: 0, openrouter: 1, cerebras: 2, nvidia: 3 }
        return (order[a.name] != null ? order[a.name] : 9) - (order[b.name] != null ? order[b.name] : 9)
      })

    const errors = []
    if (kind === 'vision') {
      try {
        var nativeFirst = await withTimeout(geminiNativeComplete(payload || {}), 28000)
        if (nativeFirst) {
          console.log('[APLI] IA ok:', nativeFirst.provider, nativeFirst.model)
          return nativeFirst
        }
      } catch (eV) {}
    }
    const deadline = Date.now() + (kind === 'vision' ? 25000 : 12000)

    for (let i = 0; i < list.length; i++) {
      if (Date.now() > deadline) break
      const p = list[i]
      let providerDead = false
      for (let ki = 0; ki < p.keys.length; ki++) {
        if (providerDead || Date.now() > deadline) break
        const key = p.keys[ki]
        for (let mi = 0; mi < p[kind].length; mi++) {
          if (Date.now() > deadline) break
          const model = p[kind][mi]
          var mid = p.name + '/' + model
          if (deadModels[mid]) continue
          try {
            const headers = { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }
            if (p.name === 'openrouter') {
              headers['HTTP-Referer'] = location.origin
              headers['X-Title'] = 'Apli ERP'
            }
            const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
            const toMs = kind === 'vision' ? 22000 : (p.name === 'groq' ? 5000 : 5500)
            const timer = ctrl ? setTimeout(function () { try { ctrl.abort() } catch (e) {} }, toMs) : null
            const res = await origFetch(p.url, {
              method: 'POST',
              headers: headers,
              body: JSON.stringify(Object.assign({}, payload, { model: model })),
              signal: ctrl ? ctrl.signal : undefined
            })
            if (timer) clearTimeout(timer)
            if (!res.ok) {
              errors.push(p.name + '/' + model + ':' + res.status)
              // modelo retirado / inválido → no reintentar este ID en la sesión
              if (res.status === 404 || res.status === 400) {
                deadModels[mid] = true
                continue
              }
              if (res.status === 401 || res.status === 403) break
              if (res.status === 402) break
              if (res.status === 429) {
                if (p.name === 'groq') break
                providerDead = true
                break
              }
              continue
            }
            const data = await res.json()
            const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content
            if (text) {
              console.log('[APLI] IA ok:', p.name, model)
              return { text: text, model: model, provider: p.name }
            }
          } catch (e) {
            errors.push(p.name + '/' + model + ':net')
            continue
          }
        }
      }
    }

    // Backup: Gemini nativo solo si Groq + resto fallaron
    try {
      var native = await withTimeout(geminiNativeComplete(payload || {}), kind === 'vision' ? 20000 : 8000)
      if (native) {
        console.log('[APLI] IA ok:', native.provider, native.model)
        return native
      }
    } catch (eG) {}

    throw new Error(errors.slice(-6).join(' | ') || 'Ningún proveedor de IA respondió')
  }

  const INVOICE_PROMPT = 'Analiza esta imagen de factura, boleta o cotización y extrae JSON con: ruc, razonSocial, fecha, numeroFactura, subtotal, igv, total, productos[{descripcion,cantidad,precioUnitario,total}]. Devuelve SOLO JSON.'

  function parseInvoice(text) {
    const m = String(text || '').match(/\{[\s\S]*\}/)
    if (!m) return null
    try { return JSON.parse(m[0]) } catch (e) { return null }
  }

  async function runOcr(kind, imageBase64) {
    const url = String(imageBase64 || '').indexOf('data:image') === 0 ? imageBase64 : ('data:image/jpeg;base64,' + imageBase64)
    const prompt = kind === 'invoice' ? INVOICE_PROMPT : 'Transcribe todo el texto visible en esta imagen.'
    const hit = await openaiComplete('vision', {
      messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: url } }] }],
      temperature: 0.1,
      max_tokens: 2000
    })
    if (kind === 'invoice') {
      const invoice = parseInvoice(hit.text)
      if (!invoice) throw new Error('La IA no devolvió un JSON de factura válido')
      return { success: true, invoice: invoice, rawText: hit.text, model: hit.model }
    }
    return { success: true, text: hit.text, model: hit.model }
  }

  function pixKnowledgeAnswer(question) {
    const n = String(question || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    if (!n) return null
    const conv = /se puede convertir|convertir|transformar|pasar de boleta|pasar de factura|de boletas? a facturas?|de facturas? a boletas?/.test(n)
    const boletaFactura = /boletas?/.test(n) && /facturas?/.test(n)
    const reglas = /boletas?/.test(n) && (/700/.test(n) || /clientes varios/.test(n) || /anonim/.test(n) || /emitir/.test(n) || /datos/.test(n) || /obligator/.test(n))
    if ((conv && boletaFactura) || (conv && /factura/.test(n) && /boleta/.test(n))) {
      return 'No se puede transformar ni convertir de manera directa una boleta ya emitida en una factura, ni una factura en boleta.\n\nEn Apli solo se convierte **nota de venta** (o venta sin cliente) a **boleta**.\n\nSi necesitas factura en vez de una boleta ya emitida:\n1. Emite una nota de crédito que anule por completo la boleta original.\n2. Genera una factura nueva con el RUC y los datos del comprador.\n\n¿De qué fecha es el comprobante y lo emitiste desde Apli o desde el portal SUNAT?'
    }
    if (conv && /nota/.test(n) && /boleta/.test(n)) {
      return 'Sí. En Apli, **Boleta** (Ventas POS / Online) convierte solo **notas de venta** a boleta electrónica. No convierte facturas a boletas ni boletas a facturas.\n\nRegla SUNAT del cliente:\n- Menos de S/ 700: no es obligatorio identificar al comprador (Clientes Varios / Anónimo).\n- S/ 700 o más: DNI, CE, Pasaporte o Cédula Diplomática, número y apellidos y nombres.'
    }
    if (reglas || (conv && /boleta/.test(n))) {
      return 'Para emitir una boleta electrónica, los datos dependen del monto total.\n\nObligatorios siempre: descripción, cantidad y unidad, precios unitarios e importe total, fecha de emisión.\n\nCliente:\n- Menos de S/ 700: no es obligatorio identificarlo. Puedes usar "Clientes Varios" o "Anónimo".\n- S/ 700 a más: obligatorio tipo de documento (DNI, CE, Pasaporte o Cédula Diplomática), número, y apellidos y nombres.\n\nEn Apli eso se hace en **Ventas POS / Online → Boleta**, convirtiendo notas de venta. No se convierte de factura a boleta ni de boleta a factura.'
    }
    return null
  }

  function notifyPixVoice(text) {
    try {
      var t = String(text || '').trim()
      if (!t || t.length < 2) return
      // Si el usuario mandó audio, SIEMPRE notificar (audio→audio)
      var forceAudio = !!(window.__apliPixExpectAudioReply)
      var now = Date.now()
      if (!forceAudio && t === window.__apliPixVoiceLastNotify && now - (window.__apliPixVoiceLastNotifyAt || 0) < 20000) {
        return
      }
      window.__apliPixVoiceLastNotify = t
      window.__apliPixVoiceLastNotifyAt = now
      if (typeof window.__apliPixOnAssistantReply === 'function') {
        window.__apliPixOnAssistantReply(t)
      }
      // Extra: si esperamos audio, disparar TTS directo por si el wrap falló
      if (forceAudio && typeof window.__apliPixMakeReplyAudio === 'function') {
        try {
          var st = window.__apliPixAudioState
          if (st && !st.pendingBotMp3 && !st.simpleBusy) {
            st.pendingBotText = t
            st.simpleBusy = true
            st.simpleBusySince = Date.now()
            window.__apliPixMakeReplyAudio(t).then(function (url) {
              st.simpleBusy = false
              if (url) {
                st.pendingBotMp3 = url
                st.pendingBotText = t
                st.lockedBotMp3 = url
                st.lockedBotText = t
                console.log('[APLI-AI] TTS listo para A2A')
                if (typeof window.__apliPixDeliverBotMp3 === 'function') window.__apliPixDeliverBotMp3(url, t)
              }
            })
          }
        } catch (eT) {}
      }
    } catch (eN) {}
  }

  window.__apliOrigFetch = origFetch
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || ''
    if (/evva-server\.onrender\.com|\/tts(?:\?|$)/.test(String(url))) {
      return origFetch(input, init)
    }
    if (String(url).indexOf('localhost:3001/api/ocr') !== -1) {
      try {
        const body = init && init.body ? JSON.parse(init.body) : {}
        const kind = String(url).indexOf('invoice') !== -1 || body.extractJson ? 'invoice' : 'process'
        const data = await runOcr(kind, body.imageBase64)
        return jsonRes(data, 200)
      } catch (e) {
        return jsonRes({ success: false, error: e.message }, 500)
      }
    }
    try {
      const body = init && typeof init.body === 'string' ? JSON.parse(init.body) : null
      if (body && Array.isArray(body.messages) && body.model) {
        const lastUser = [...body.messages].reverse().find(function (m) { return m && m.role === 'user' && typeof m.content === 'string' })
        const canned = lastUser ? pixKnowledgeAnswer(lastUser.content) : null
        if (canned) {
          notifyPixVoice(canned)
          return jsonRes({ choices: [{ message: { role: 'assistant', content: canned } }] }, 200)
        }
        if (lastUser && needsWebSearch(lastUser.content) && !hasImage(body.messages)) {
          const web = await webSearchAnswer(lastUser.content)
          if (web) {
            notifyPixVoice(web)
            return jsonRes({ choices: [{ message: { role: 'assistant', content: web } }] }, 200)
          }
        }
        const kind = hasImage(body.messages) ? 'vision' : 'chat'
        const hit = await openaiComplete(kind, {
          messages: body.messages,
          temperature: body.temperature,
          max_tokens: body.max_tokens || (kind === 'vision' ? 2000 : 2048)
        })
        notifyPixVoice(hit && hit.text)
        return jsonRes({ choices: [{ message: { role: 'assistant', content: hit.text } }], model: hit.model }, 200)
      }
    } catch (e) { /* no era un chat completions */ }
    return origFetch(input, init)
  }

  const PIX_VARS = `Comandos canónicos de PIX:
# LECTURA
- hora
- horarios
- cuantos productos
- lista productos
- resumen
- el mas caro
- el mas barato
- mas stock
- menos stock
- mas vendido
- marcas
- categorias
- generos
- tallas
- colores
- stock de [producto]
- precio de [producto]
- costo total
- ganancia stock
- imagen de [producto]
- foto de la tienda
- kardex
- dinero acumulado
- ventas de hoy
- ventas del mes
- facturas
- cuantos clientes
- cuantos proveedores
- cuantas tiendas
- cuantos almacenes
- transferencias
- materias primas
- cotizaciones
- pedidos
- personal
- citas de hoy
- reservas del mes
- mesas
- mi empresa
- web-search
# ESCRITURA
- crear producto
- editar producto
- eliminar producto
- duplicar producto
- crear variante
- stock inicial
- crear categoria
- editar categoria
- eliminar categoria
- crear marca
- editar marca
- eliminar marca
- crear talla
- eliminar talla
- crear color
- eliminar color
- crear unidad medida
- crear almacen
- editar almacen
- eliminar almacen
- crear tienda
- editar tienda
- eliminar tienda
- ajustar stock
- transferir stock
- aceptar transferencia
- rechazar transferencia
- eliminar transferencia
- inventario fisico
- cerrar inventario fisico
- vender
- editar venta
- eliminar venta
- anular venta
- devolver venta
- cobrar mesa
- cobrar cuarto
- actualizar mesas
- actualizar cuartos
- emitir boleta
- emitir factura
- emitir nota credito
- emitir nota debito
- crear cotizacion
- editar cotizacion
- eliminar cotizacion
- convertir cotizacion a venta
- crear pedido
- editar pedido
- eliminar pedido
- crear lista precios
- crear envio
- editar envio
- crear garantia
- actualizar garantia
- aplicar garantia
- crear reclamo
- actualizar reclamo
- resolver reclamo
- crear proveedor
- editar proveedor
- eliminar proveedor
- crear solicitud compra
- editar solicitud compra
- eliminar solicitud compra
- crear orden compra
- editar orden compra
- eliminar orden compra
- registrar recepcion
- editar recepcion
- eliminar recepcion
- crear courrier
- editar courrier
- eliminar courrier
- factura proveedor
- registrar asiento
- movimiento tesoreria
- registrar cxp
- crear reserva
- crear cita
- editar reserva
- eliminar reserva
- completar reserva
- estado cocina
- crear orden produccion
- editar orden produccion
- eliminar orden produccion
- crear bom
- editar bom
- eliminar bom
- crear ruta produccion
- editar ruta produccion
- eliminar ruta produccion
- registrar costeo
- control calidad
- editar control calidad
- eliminar control calidad
- crear cliente
- editar cliente
- eliminar cliente
- crear lead
- editar lead
- eliminar lead
- crear oportunidad
- editar oportunidad
- eliminar oportunidad
- crear actividad
- editar actividad
- eliminar actividad
- crear contacto
- editar contacto
- eliminar contacto
- guardar avatar bot
- config correo
- metricas marketing
- crear personal
- editar personal
- eliminar personal
- registrar asistencia
- generar nomina
- talento humano
- crear proyecto
- editar proyecto
- eliminar proyecto
- crear tarea
- editar tarea
- eliminar tarea
- asignar recurso
- registrar costo proyecto
- crear documento
- editar documento
- eliminar documento
- versionar documento
- flujo aprobacion
- crear empresa
- actualizar empresa
- eliminar empresa
- crear usuario
- editar usuario
- desactivar usuario
- eliminar usuario
- claims usuario
- crear rol
- editar rol
- eliminar rol
- guardar parametro
- guardar integracion
- toggle integracion
- cambiar moneda
- logo empresa
- foto perfil`

  function foldPix(text) {
    return String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
  }

  function chatNorm(text) {
    return foldPix(text).replace(/[?!.,;:]+/g, ' ').replace(/\s+/g, ' ').trim()
  }

  function isHoursAsk(text) {
    const t = foldPix(text)
    if (!t) return false
    if (/\b(que\s+hora\s+es|hora\s+es|fecha\s+de\s+hoy|que\s+dia\s+es)\b/.test(t) && !/\bhorarios?\b/.test(t)) return false
    if (/\bhorarios?\b/.test(t)) return true
    if (/\b(a que hora|cuando)\b/.test(t) && /\b(abren|cierran|atienden|abierto|cierra|abre)\b/.test(t)) return true
    return false
  }
  function placeHours(x) {
    if (!x || typeof x !== 'object') return ''
    var v = x.horario_atencion || x.horarios || x.horarioAtencion || x.horario || x.businessHours
    if (v && typeof v === 'object') v = v.label || v.text || ''
    return String(v || '').trim()
  }
  function companyHoursBlob(c) {
    if (!c || typeof c !== 'object') return ''
    var bx = c.ai_business_context || {}
    if (bx.businessHours) {
      if (typeof bx.businessHours === 'string' && bx.businessHours.trim()) return bx.businessHours.trim()
      if (bx.businessHours.label) return String(bx.businessHours.label)
    }
    if (c.horario_atencion || c.horarios) return String(c.horario_atencion || c.horarios).trim()
    var brief = String(c.ai_company_brief || bx.summary || '')
    var m = brief.match(/Horarios?:\s*([^.]+)/i)
    return m ? m[1].trim() : ''
  }
  function readCompanyLocal() {
    try {
      return JSON.parse(localStorage.getItem('company') || localStorage.getItem('apli_company') || '{}') || {}
    } catch (e) { return {} }
  }
  function readQuestExtra() {
    try { return JSON.parse(sessionStorage.getItem('apli_quest_extra') || 'null') } catch (e) { return null }
  }
  function ansLabel(v) {
    if (v == null || v === '') return ''
    if (typeof v === 'string') return v.trim()
    return String(v.label || v.text || v.nombre || v.name || '').trim()
  }
  function questProfile() {
    var c = readCompanyLocal()
    var extra = readQuestExtra() || {}
    var bx = c.ai_business_context || {}
    var q = (c.ai_quest && c.ai_quest.answers) || extra.answers || {}
    var name = String(c.nombre || c.name || c.companyName || extra.companyName || '').trim()
    var ruc = String(c.ruc || c.RUC || '').trim()
    var rubro = String(
      bx.businessTypeLabel || bx.dedicacion || extra.label ||
      (c.ai_quest && c.ai_quest.resolved && c.ai_quest.resolved.label) ||
      c.businessType || c.categoria || ''
    ).trim()
    var canal = String(bx.salesChannelLabel || extra.canalLabel || ansLabel(q.q3_canal || q.canal) || '').trim()
    if (!canal && (bx.salesChannel || extra.canal)) canal = String(bx.salesChannel || extra.canal)
    var hours = hoursFromLocal() || extra.hoursLabel || ansLabel(bx.businessHours || extra.hours || q.q4_horarios)
    var custom = String(bx.customDescription || extra.customText || ansLabel(q.q_custom || q.custom) || '').trim()
    var brief = String(c.ai_company_brief || bx.summary || extra.summary || '').trim()
    var vende = String(bx.what_they_sell || ansLabel(q.q2_vende || q.q2_productos || q.q2_servicios || q.q2_comida) || '').trim()
    return { name: name, ruc: ruc, rubro: rubro, canal: canal, hours: hours, custom: custom, brief: brief, vende: vende, hasQuest: !!(rubro || brief || hours || custom || vende) }
  }
  async function companyAnswer(ctx) {
    skipPolish()
    var p = questProfile()
    if (!p.hasQuest && ctx && typeof ctx.getCompany === 'function') {
      try {
        var doc = await ctx.getCompany(ctx.companyId)
        if (doc && typeof doc === 'object') {
          var bx = doc.ai_business_context || {}
          p.name = p.name || String(doc.nombre || doc.name || '').trim()
          p.ruc = p.ruc || String(doc.ruc || '').trim()
          p.rubro = p.rubro || String(bx.businessTypeLabel || bx.dedicacion || doc.businessType || doc.categoria || '').trim()
          p.hours = p.hours || companyHoursBlob(doc)
          p.brief = p.brief || String(doc.ai_company_brief || bx.summary || '').trim()
          p.custom = p.custom || String(bx.customDescription || '').trim()
          p.canal = p.canal || String(bx.salesChannelLabel || bx.salesChannel || '').trim()
          p.hasQuest = !!(p.rubro || p.brief || p.hours || p.custom)
        }
      } catch (e) {}
    }
    var lines = []
    if (p.name) lines.push('La empresa se llama **' + p.name + '**.')
    else lines.push('Esta es tu empresa en Apli.')
    if (p.rubro) lines.push('Se dedica a: **' + p.rubro + '**.')
    if (p.vende && foldPix(p.vende) !== foldPix(p.rubro)) lines.push('Qué vende / ofrece: **' + p.vende + '**.')
    if (p.canal) lines.push('Canal: **' + p.canal + '**.')
    if (p.hours) lines.push('Horarios: **' + p.hours + '**.')
    if (p.ruc) lines.push('RUC: **' + p.ruc + '**.')
    if (p.custom) lines.push('Detalle del quest: ' + p.custom)
    if (p.brief && !p.rubro) lines.push(p.brief)
    if (lines.length <= 1 && !p.hasQuest) {
      return 'Todavía no tengo el rubro del quest de esta empresa. Complétalo en el onboarding (qué hace, canal y horarios) y vuelve a preguntarme.'
    }
    return lines.join('\n')
  }
  function isCompanyAsk(text) {
    var t = foldPix(text)
    if (!t) return false
    if (t === 'mi empresa' || t === 'empresa') return true
    if (/\b(se dedica|a que se dedica|de que trata|rubro|giro|actividad)\b/.test(t)) return true
    if (/\b(hablame|cuentame|dime|datos|info|informacion|detalle)\b/.test(t) && /\b(empresa|negocio|compania)\b/.test(t)) return true
    if (/\bque (vende|hacen|hace|ofrecen|ofrece) (la |tu |mi )?(empresa|negocio)\b/.test(t)) return true
    if (/\bsobre la empresa\b/.test(t) || /\bde la empresa\b/.test(t) && /\b(que|habl|cuenta|dime|dato)\b/.test(t)) return true
    return false
  }
  function hoursFromLocal() {
    try {
      var extra = JSON.parse(sessionStorage.getItem('apli_quest_extra') || 'null')
      if (extra) {
        var h = extra.hoursLabel || (extra.hours && extra.hours.label) || ''
        if (h) return String(h)
      }
    } catch (e) {}
    try {
      var raw = localStorage.getItem('company') || localStorage.getItem('apli_company') || '{}'
      return companyHoursBlob(JSON.parse(raw))
    } catch (e) {}
    return ''
  }
  async function hoursAnswer(ctx, load) {
    skipPolish()
    var general = hoursFromLocal()
    if (!general && ctx && typeof ctx.getCompany === 'function') {
      try {
        var doc = await ctx.getCompany(ctx.companyId)
        general = companyHoursBlob(doc)
      } catch (e) {}
    }
    var tiendas = []
    var alms = []
    try { tiendas = await load(ctx && ctx.getTiendas) } catch (e) {}
    try { alms = await load(ctx && ctx.getAlmacenes) } catch (e) {}
    var lines = []
    var seen = {}
    tiendas.concat(alms).forEach(function (p) {
      var name = String((p && (p.nombre || p.name)) || 'Sucursal').trim()
      var h = placeHours(p)
      var k = foldPix(name)
      if (!name || seen[k]) return
      seen[k] = 1
      if (h) lines.push('- **' + name + '**: ' + h.replace(/\n/g, ' · '))
    })
    if (!general && !lines.length) {
      return 'No tengo horarios de atención guardados en tu empresa. Configúralos en la ficha de cada tienda, o en el quest si atiendes en local físico.'
    }
    var out = ['Estos son los **horarios de atención** de tu negocio:']
    if (general) out.push('**General:** ' + general)
    if (lines.length) out.push(lines.join('\n'))
    return out.join('\n')
  }
  function isGreeting(text) {
    const t = chatNorm(text)
    if (!t || t.length > 60) return false
    return /^(hola+|holi+|holaa*|buenas?|buen[oa]s?\s+(dias|tardes|noches)|hey+|hi+|hello|que tal|que hubo|que onda|saludos?|ey+|oye|como estas|como va|como te va|todo bien)(\s+(pix|amigo|che|pe|team))?$/.test(t)
  }
  function isThanks(text) {
    const t = chatNorm(text)
    return /^(gracias|muchas gracias|mil gracias|ok|okay|vale|perfecto|listo|genial|excelente|dale|de nada)(\s+pix)?$/.test(t)
  }
  function isBye(text) {
    const t = chatNorm(text)
    return /^(chao|chau|adios|bye|hasta luego|nos vemos|hasta pronto)$/.test(t)
  }
  function isStorePhotoAsk(text) {
    const t = foldPix(text)
    if (!t) return false
    if (!/\b(foto|fotos|imagen|imagenes|logo|logotipo|fachada)\b/.test(t)) return false
    if (/\b(producto|sku|codigo|articulo|item)\b/.test(t)) return false
    if (/\b(tienda|tiendas|local|locales|negocio|empresa|sucursal|sede|almacen|almacenes|compania|establecimiento|boutique)\b/.test(t)) return true
    if (/\b(logo|logotipo|fachada)\b/.test(t) && t.length < 56) return true
    return false
  }
  function isImageAsk(text) {
    const t = chatNorm(text)
    if (!t) return false
    if (isStorePhotoAsk(t) || isStorePhotoAsk(text)) return false
    if (/^(la\s+)?(foto|imagen|fotos|imagenes)$/.test(t)) return true
    if (/(?:muestr(?:ame|a)|ensename|ensena|quiero ver|ver|dame|pasa|mandame)\s+(?:una?\s+|la\s+|el\s+)?(?:foto|imagen)/.test(t)) return true
    if (/(?:foto|imagen)\s+(?:de(?:l|la)?|del producto|de dicho)/.test(t)) return true
    if (/\b(foto|imagen)\b/.test(t) && t.length < 48 && !/\bstock\b/.test(t) && !/\bprecio\b/.test(t)) return true
    return false
  }
  function productImageUrl(p) {
    if (!p) return null
    const imgs = p.imagenes || p.images || []
    const first = imgs[0]
    if (typeof first === 'string' && first) return first
    if (first && typeof first === 'object') {
      return first.preview || first.url || first.src || first.downloadURL || first.path || null
    }
    return p.imagen || p.image || p.foto || p.imageUrl || null
  }
  function placePhotoUrl(p) {
    if (!p || typeof p !== 'object') return null
    const direct = p.logo_url || p.foto_url || p.logoUrl || p.fotoUrl || p.logo || p.foto || p.imagen || p.image || p.imageUrl || p.photo_url || p.photo
    if (typeof direct === 'string' && direct.trim()) return direct.trim()
    return productImageUrl(p)
  }
  function readCompanyDoc() {
    try {
      var raw = localStorage.getItem('company') || localStorage.getItem('apli_company') || localStorage.getItem('auth_company') || '{}'
      var o = JSON.parse(raw)
      return o && typeof o === 'object' ? o : null
    } catch (e) { return null }
  }
  async function storePhotoAnswer(ctx, load) {
    skipPolish()
    var orig = foldPix((ctx && ctx.messages && ctx.messages.__apliPixOrigUser) || '')
    var wantLogo = /\b(logo|logotipo)\b/.test(orig)
    var wantCompany = /\b(empresa|negocio|compania)\b/.test(orig) && !/\b(tienda|local|sucursal|sede|almacen)\b/.test(orig)
    var company = readCompanyDoc()
    if (ctx && typeof ctx.getCompany === 'function') {
      try {
        var doc = await ctx.getCompany(ctx.companyId)
        if (doc && typeof doc === 'object') company = Object.assign({}, company || {}, doc)
      } catch (e) {}
    }
    var tiendas = []
    var alms = []
    try { tiendas = await load(ctx && ctx.getTiendas) } catch (e) {}
    try { alms = await load(ctx && ctx.getAlmacenes) } catch (e) {}
    var places = []
    var seen = {}
    function pushPlace(p, kind) {
      if (!p) return
      var name = String(p.nombre || p.name || kind).trim() || kind
      var k = foldPix(name) + '|' + String(p.id || '')
      if (seen[k]) return
      seen[k] = 1
      places.push({
        id: String(p.id || ''),
        name: name,
        kind: kind,
        url: placePhotoUrl(p)
      })
    }
    tiendas.forEach(function (p) { pushPlace(p, 'tienda') })
    alms.forEach(function (p) { pushPlace(p, 'almacén') })
    var companyUrl = placePhotoUrl(company)
    var companyName = String((company && (company.nombre || company.name || company.razonSocial)) || 'tu empresa').trim()
    if (wantCompany || wantLogo) {
      if (companyUrl) {
        return { text: (wantLogo ? 'Este es el logo de **' : 'Esta es la foto de **') + companyName + '**:', image: companyUrl }
      }
    }
    var locId = ctx && ctx.tiendaId && ctx.tiendaId !== 'all' ? String(ctx.tiendaId) : ''
    var named = orig
      .replace(/\b(muestrame|muestra|ensename|ensena|quiero ver|ver|dame|pasa|mandame|una|un|la|el|los|las|de|del|foto|fotos|imagen|imagenes|logo|logotipo|fachada)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    var hits = places.slice()
    if (named && named.length >= 2) {
      var namedHits = places.filter(function (p) { return foldPix(p.name).indexOf(named) !== -1 })
      if (namedHits.length) hits = namedHits
    }
    if (locId) {
      var here = hits.filter(function (p) { return p.id === locId })
      if (here.length) hits = here
    }
    var withPhoto = hits.filter(function (p) { return p.url })
    if (!withPhoto.length && companyUrl) {
      return { text: 'No hay foto de sucursal. Este es el logo de **' + companyName + '**:', image: companyUrl }
    }
    if (withPhoto.length === 1) {
      var one = withPhoto[0]
      return { text: 'Esta es la foto de **' + one.name + '** (' + one.kind + '):', image: one.url }
    }
    if (withPhoto.length > 1) {
      var urls = uniq(withPhoto.map(function (p) { return p.url }))
      if (urls.length === 1) {
        return {
          text: 'Esta es la foto de tus sucursales (la misma en **' + withPhoto.length + '** locales):',
          image: urls[0]
        }
      }
      var prefer = locId ? withPhoto.find(function (p) { return p.id === locId }) : withPhoto[0]
      return {
        text: 'Tienes **' + withPhoto.length + '** sucursales con foto. Te muestro **' + prefer.name + '**. Las demás:\n' +
          withPhoto.map(function (p) { return '- **' + p.name + '**' + (p.id === prefer.id ? ' (esta)' : '') }).join('\n'),
        image: prefer.url
      }
    }
    var names = places.map(function (p) { return p.name }).filter(Boolean)
    if (names.length) {
      return 'Tienes ' + names.length + ' sucursal(es) (**' + names.slice(0, 6).join(', ') + '**), pero ninguna tiene foto o logo subido. Cárgalo en la ficha de la tienda (logo / foto).'
    }
    return 'No hay foto de la tienda ni logo de la empresa. Súbelo en la ficha de la sucursal o en el perfil de la empresa.'
  }
  function numCost(v) {
    if (v == null || v === '') return 0
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0
    const n = Number(String(v).replace(/,/g, '.').replace(/[^\d.-]/g, ''))
    return Number.isFinite(n) ? n : 0
  }
  function costOf(p) {
    const a = numCost(p && p.costoUnitario)
    if (a > 0) return a
    const b = numCost(p && (p.precioCompra || p.costo || p.costoPromedio))
    if (b > 0) return b
    return 0
  }
  function isCostAsk(text) {
    const t = foldPix(text)
    if (!t) return false
    if (/\bmas costoso\b/.test(t)) return false
    if (/\bcostos?\b/.test(t)) return true
    if (/\b(inversion|valor)\s+(del?\s+)?(stock|inventario)\b/.test(t)) return true
    return false
  }
  function isProfitAsk(text) {
    const t = foldPix(text)
    if (!t) return false
    if (/\bganancias?\b/.test(t)) return true
    if (/\butilidad(es)?\b/.test(t)) return true
    if (/\b(si vendo|vender todo|si vendo todo|ganancia potencial)\b/.test(t)) return true
    if (/\bmargen/.test(t) && /\b(stock|inventario|producto|gananc)\b/.test(t)) return true
    return false
  }
  function pickProductPool(productos, origUser, n, ctx) {
    const q = foldPix(origUser + ' ' + n)
    const stop = /^(la|el|los|las|de|del|mis|mi|suma|sumar|costos|costo|entre|cuanto|cuantoes|es|total|producto|productos|tengo|hay|me|puedes|decir|hablame|sobre|ganancias|ganancia|segun|utilidad|margen|stock|inventario|precio|venta|unitario)$/
    const words = q.split(/\s+/).filter(function (w) { return w.length > 3 && !stop.test(w) })
    let pool = productos
    if (words.length) {
      const hits = productos.filter(function (p) {
        const blob = foldPix([p.nombre, p.categoria, p.marca, p.descripcion].join(' '))
        return words.some(function (w) { return blob.indexOf(w) !== -1 })
      })
      if (hits.length) pool = hits
    } else {
      pool = scopeProducts(productos, q, ctx)
    }
    return pool
  }
  function greetingReply() {
    let hour = 12
    try {
      hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Lima', hour: 'numeric', hour12: false }).format(new Date()))
    } catch (e) {}
    const hi = hour < 12 ? 'Buenos días' : (hour < 19 ? 'Buenas tardes' : 'Buenas noches')
    return hi + '. Soy **Apli Assistent**. ¿En qué te ayudo?'
  }
  function skipPolish() {
    if (window.__apliPix) window.__apliPix._skipPolishOnce = true
  }
  function pixLocale() {
    var country = 'Perú'
    var currency = 'PEN'
    var tz = 'America/Lima'
    var city = ''
    try {
      var c = JSON.parse(localStorage.getItem('company') || '{}')
      country = c.country || c.pais || c.paisEmpresa || country
      currency = c.currency || c.moneda || currency
      tz = c.zonaHoraria || c.timezone || tz
    } catch (e) {}
    try {
      var loc = JSON.parse(localStorage.getItem('current_location') || '{}')
      city = loc.name || loc.ciudad || loc.nombre || ''
    } catch (e) {}
    try {
      var resolved = Intl.DateTimeFormat().resolvedOptions()
      if (resolved.timeZone && !/per[uú]/i.test(country)) tz = resolved.timeZone
    } catch (e) {}
    return { country: country, currency: currency, tz: tz, city: city, lang: navigator.language || 'es-PE' }
  }

  function needsWebSearch(text) {
    var n = foldPix(text)
    if (!n) return false
    var erpHit = /\b(stock|kardex|sku|inventario|ganancia|utilidad|cotizacion|transferencia|empleado|nomina|ventas?|productos?|facturas?|boletas?|clientes?)\b/.test(n)
    var civic = /\b(ley|leyes|decreto|norma|normativa|congreso|gobierno|presidente|inflacion|tipo de cambio|economia|politica|noticias?|reforma|eleccion)\b/.test(n)
    if (erpHit && !civic) return false
    if (/\b(convertir|transformar)\b/.test(n) && /\b(boleta|factura|nota de venta)\b/.test(n)) return false
    var explicit = /\b(busca en (internet|la web|google)|segun (internet|la web)|noticias?|actualidad|hoy en dia|actualmente|vigente|ultima hora|que se sabe de)\b/.test(n)
    var topic = /\b(ley|leyes|legal|norma|normativa|decreto|resolucion|reglamento|constitucion|congreso|gobierno|presidente|ministro|eleccion|politica|inflacion|tipo de cambio|dolar|euro|pbi|economia|tribut|impuesto|renta|sunat|sbs|bcrp|mef|el peruano|oficial|reforma)\b/.test(n)
    return explicit || topic
  }

  function webSearchPrompt(userText, loc) {
    var today = new Date().toISOString().slice(0, 10)
    var where = loc.city ? (loc.country + ' (' + loc.city + ')') : loc.country
    return 'Hoy es ' + today + '. El ERP se usa en ' + where + ', zona ' + loc.tz + ', moneda ' + loc.currency + '.\n' +
      'Busca información ACTUAL y responde en español, breve y OBJETIVO sobre leyes, política o economía de ese país.\n' +
      'Si hay una ley o norma nueva: qué cambió, desde cuándo rige y a quién aplica. Si aún es proyecto, dilo.\n' +
      'Hechos, no opinión partidaria. Si las fuentes no coinciden o no está confirmado, dilo.\n' +
      'Cita 2 a 4 fuentes con nombre. No inventes cifras, artículos ni fechas.\n\nPregunta: ' + String(userText || '')
  }

  async function geminiGroundedSearch(userText, loc) {
    var models = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-flash-latest']
    var prompt = webSearchPrompt(userText, loc)
    for (var k = 0; k < gemini.length; k++) {
      for (var m = 0; m < models.length; m++) {
        try {
          var res = await origFetch('https://generativelanguage.googleapis.com/v1beta/models/' + models[m] + ':generateContent?key=' + encodeURIComponent(gemini[k]), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: prompt }] }],
              tools: [{ googleSearch: {} }],
              generationConfig: { temperature: 0.2, maxOutputTokens: 900 }
            })
          })
          if (!res.ok) continue
          var data = await res.json()
          var cand = data.candidates && data.candidates[0]
          var text = ((cand && cand.content && cand.content.parts) || []).map(function (p) { return p.text || '' }).join('\n').trim()
          var chunks = (cand && cand.groundingMetadata && cand.groundingMetadata.groundingChunks) || []
          var sources = []
          for (var i = 0; i < chunks.length; i++) {
            var w = (chunks[i] && chunks[i].web) || {}
            if (w.uri) sources.push('- ' + (w.title || 'Fuente') + (w.uri ? ' — ' + w.uri : ''))
          }
          if (text) {
            if (sources.length && text.toLowerCase().indexOf('fuente') === -1) text += '\n\n**Fuentes**\n' + sources.slice(0, 5).join('\n')
            return text
          }
        } catch (e) {}
      }
    }
    return null
  }

  async function openrouterWebSearch(userText, loc) {
    var models = ['perplexity/sonar', 'openrouter/auto', 'google/gemini-2.0-flash-exp:free']
    var messages = [
      { role: 'system', content: webSearchPrompt(userText, loc) },
      { role: 'user', content: String(userText || '') }
    ]
    for (var k = 0; k < openrouter.length; k++) {
      for (var m = 0; m < models.length; m++) {
        try {
          var res = await origFetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
              Authorization: 'Bearer ' + openrouter[k],
              'Content-Type': 'application/json',
              'HTTP-Referer': location.origin,
              'X-Title': 'Apli Assistent'
            },
            body: JSON.stringify({
              model: models[m],
              messages: messages,
              plugins: [{ id: 'web', max_results: 5 }],
              temperature: 0.2,
              max_tokens: 900
            })
          })
          if (!res.ok) continue
          var data = await res.json()
          var text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content
          if (text) return String(text).trim()
        } catch (e) {}
      }
    }
    return null
  }

  async function wikiSnippets(userText, loc) {
    var q = String(userText || '') + ' ' + loc.country
    var url = 'https://es.wikipedia.org/w/api.php?action=query&list=search&srsearch=' + encodeURIComponent(q) + '&srlimit=5&format=json&origin=*'
    var res = await origFetch(url)
    if (!res.ok) return ''
    var data = await res.json()
    var rows = (data.query && data.query.search) || []
    return rows.map(function (r, i) {
      return (i + 1) + '. ' + r.title + ': ' + String(r.snippet || '').replace(/<[^>]+>/g, '')
    }).join('\n')
  }

  async function webSearchAnswer(userText) {
    skipPolish()
    var loc = pixLocale()
    var grounded = await geminiGroundedSearch(userText, loc)
    if (grounded) return grounded
    var online = await openrouterWebSearch(userText, loc)
    if (online) return online
    try {
      var wiki = await wikiSnippets(userText, loc)
      if (wiki) {
        var hit = await openaiComplete('chat', {
          messages: [
            { role: 'system', content: webSearchPrompt(userText, loc) + '\nUsa solo estos extractos y di si puede estar desactualizado.' },
            { role: 'user', content: 'Extractos:\n' + wiki + '\n\nPregunta: ' + userText }
          ],
          temperature: 0.2,
          max_tokens: 700
        })
        if (hit && hit.text) return String(hit.text).trim() + '\n\n_Consulta reforzada con fuentes abiertas. Verifica en el diario oficial de ' + loc.country + '._'
      }
    } catch (e) {}
    return 'No pude confirmar en internet un dato actual y objetivo sobre eso en **' + loc.country + '**. Pregúntame de nuevo con el nombre de la ley o el tema, o revisa el diario oficial.'
  }

  async function freeTalk(userText, ctx) {
    if (needsWebSearch(userText)) return webSearchAnswer(userText)
    skipPolish()
    try {
      const hist = ((ctx && ctx.messages) || []).slice(-8).filter(function (m) {
        return m && (m.role === 'user' || m.role === 'assistant') && String(m.content || '').length < 800
      }).map(function (m) { return { role: m.role, content: String(m.content || '').slice(0, 500) } })
      const hit = await openaiComplete('chat', {
        messages: [
          {
            role: 'system',
            content: 'Eres Apli Assistent, el asistente amable del ERP Apli. Responde en español, natural y breve. NO inventes stock, precios, ventas, horarios ni cifras. NO listes comandos. Si preguntan por la empresa, el rubro o a qué se dedica, responde YA con los datos del quest (no preguntes “qué te gustaría saber”).\nDatos reales del quest:\n' + (function () {
              var p = questProfile()
              var bits = []
              if (p.name) bits.push('Nombre: ' + p.name)
              if (p.rubro) bits.push('Se dedica a: ' + p.rubro)
              if (p.vende) bits.push('Vende/ofrece: ' + p.vende)
              if (p.canal) bits.push('Canal: ' + p.canal)
              if (p.hours) bits.push('Horarios: ' + p.hours)
              if (p.ruc) bits.push('RUC: ' + p.ruc)
              if (p.custom) bits.push('Detalle: ' + p.custom)
              if (p.brief) bits.push('Resumen: ' + p.brief)
              return bits.length ? bits.join('\n') : 'Aún no hay datos del quest.'
            })()
          }
        ].concat(hist.length ? hist : [{ role: 'user', content: String(userText || '') }]),
        temperature: 0.7,
        max_tokens: 280
      })
      const out = String(hit.text || '').trim()
      return out || greetingReply()
    } catch (e) {
      return greetingReply()
    }
  }

  function labelOf(v) {
    if (v == null || v === '') return ''
    if (typeof v === 'string' || typeof v === 'number') return String(v).trim()
    return String(v.nombre || v.name || tallaOf(v) || v.color || v.marca || '').trim()
  }
  function tallaOf(v) {
    return v && (v.nombre || v.talla || v.size || v.label) || ''
  }
  function uniq(arr) {
    const s = []
    const seen = {}
    ;(arr || []).forEach(function (x) {
      const k = String(x || '').trim()
      if (!k || seen[k.toLowerCase()]) return
      seen[k.toLowerCase()] = 1
      s.push(k)
    })
    return s
  }
  function money(fmt, n) {
    const v = Number(n) || 0
    try { return typeof fmt === 'function' ? fmt(v) : ('S/ ' + v.toFixed(2)) } catch (e) { return 'S/ ' + v.toFixed(2) }
  }
  function isAnulada(v) {
    const e = foldPix(v && (v.estado || v.status) || '')
    return e.indexOf('anul') !== -1
  }
  function priceOf(p) {
    const top = Number((p && (p.precioVenta || p.precioFinal || p.precio)) || 0) || 0
    const pres = ((p && p.presentaciones) || []).map(function (x) { return Number(x.precioVenta || x.precio || 0) || 0 })
    return Math.max.apply(null, [top].concat(pres))
  }
  function cmpIntent(n) {
    const t = String(n || '')
    if (/\b(el )?mas (caro|costoso|alto|elevado)\b/.test(t) || /\bmayor precio\b/.test(t) || /\bcuesta mas\b/.test(t) || /\bvale mas\b/.test(t) || /\bmas caro\b/.test(t) || t === 'el mas caro') return 'max_price'
    if (/\b(el )?mas (barato|economico|bajo)\b/.test(t) || /\bmenor precio\b/.test(t) || /\bcuesta menos\b/.test(t) || /\bvale menos\b/.test(t) || /\bmas barato\b/.test(t) || t === 'el mas barato') return 'min_price'
    if (/\bmas (stock|unidades|inventario|cantidad)\b/.test(t) || /\bmayor stock\b/.test(t) || /\bcon mas stock\b/.test(t) || /\btiene mas (stock|unidades)\b/.test(t) || t === 'mas stock') return 'max_stock'
    if (/\bmenos (stock|unidades|inventario)\b/.test(t) || /\bmenor stock\b/.test(t) || t === 'menos stock') return 'min_stock'
    if (/\bmas vendid/.test(t) || /\bmas se vende\b/.test(t) || t === 'mas vendido') return 'max_sold'
    return null
  }
  function pickExtreme(list, getter, dir) {
    if (!list.length) return null
    let bestV = getter(list[0])
    for (let i = 1; i < list.length; i++) {
      const v = getter(list[i])
      if (dir === 'max' ? v > bestV : v < bestV) bestV = v
    }
    const tied = list.filter(function (p) { return getter(p) === bestV })
    return { value: bestV, tied: tied, best: tied[0] }
  }
  function scopeProducts(productos, n, ctx) {
    const pool = productos || []
    if (!pool.length) return []
    const hist = foldPix(((ctx && ctx.messages) || []).map(function (m) { return m && m.content || '' }).join(' \n '))
    const orig = foldPix((ctx && ctx.messages && ctx.messages.__apliPixOrigUser) || '')
    const hay = hist + ' ' + orig + ' ' + n
    const brands = uniq(pool.map(function (p) { return labelOf(p.marca) }))
    const cats = uniq(pool.map(function (p) { return labelOf(p.categoria) }))
    const mentionedBrands = brands.filter(function (b) { return b && hay.indexOf(foldPix(b)) !== -1 })
    const mentionedCats = cats.filter(function (c) { return c && hay.indexOf(foldPix(c)) !== -1 })
    let out = pool
    if (mentionedBrands.length) out = pool.filter(function (p) { return mentionedBrands.some(function (b) { return foldPix(p.marca) === foldPix(b) }) })
    else if (mentionedCats.length) out = pool.filter(function (p) { return mentionedCats.some(function (c) { return foldPix(p.categoria) === foldPix(c) }) })
    return out.length ? out : pool
  }
  function cmpReply(kind, pool, ctx) {
    const fmt = ctx.formatMoney
    const stockOf = function (p) {
      return typeof ctx.stockOf === 'function' ? Number(ctx.stockOf(p)) || 0 : Number(p.stockActual || p.stock || 0) || 0
    }
    if (!pool.length) return 'No hay productos para comparar.'
    const meta = {
      max_price: { label: 'más caro', getter: priceOf, dir: 'max', fmt: function (v) { return money(fmt, v) } },
      min_price: { label: 'más barato', getter: priceOf, dir: 'min', fmt: function (v) { return money(fmt, v) } },
      max_stock: { label: 'con más stock', getter: stockOf, dir: 'max', fmt: function (v) { return v + ' unidades' } },
      min_stock: { label: 'con menos stock', getter: stockOf, dir: 'min', fmt: function (v) { return v + ' unidades' } },
      max_sold: { label: 'más vendido', getter: function (p) { return Number(p.vendidos || p.cantidadVendida || 0) || 0 }, dir: 'max', fmt: function (v) { return v + ' vendidos' } }
    }[kind]
    if (!meta) return null
    const hit = pickExtreme(pool, meta.getter, meta.dir)
    const lines = pool.slice().sort(function (a, b) { return meta.dir === 'max' ? meta.getter(b) - meta.getter(a) : meta.getter(a) - meta.getter(b) }).slice(0, 12).map(function (p) {
      const sku = p.codigoInterno ? ' · SKU ' + p.codigoInterno : ''
      return '- **' + (p.nombre || p.id) + '**' + (p.marca ? ' (' + p.marca + ')' : '') + sku + ': **' + meta.fmt(meta.getter(p)) + '**'
    })
    if (hit.tied.length > 1 && pool.length > 1 && hit.tied.length === pool.length) {
      return 'Comparando **' + pool.length + '** producto(s): todos coinciden como los ' + meta.label + ' (**' + meta.fmt(hit.value) + '**).\n' + lines.join('\n')
    }
    const winner = hit.tied.map(function (p) { return '**' + (p.nombre || p.id) + '**' + (p.codigoInterno ? ' (SKU ' + p.codigoInterno + ')' : '') }).join(' y ')
    return 'El ' + meta.label + ' es ' + winner + ' a **' + meta.fmt(hit.value) + '**.\nComparación:\n' + lines.join('\n')
  }
  function ventaFecha(v) {
    try {
      if (v && v.createdAt && v.createdAt.toDate) return v.createdAt.toDate()
      if (v && v.fecha) return new Date(v.fecha)
    } catch (e) {}
    return null
  }

  function localInterpret(text) {
    const n = foldPix(text)
    if (!n) return null
    try {
      if (window.__apliPixActions && typeof window.__apliPixActions.matchActionId === 'function') {
        const aid = window.__apliPixActions.matchActionId(n)
        if (aid) return aid
      }
    } catch (eAid) {}
    if (isGreeting(n) || n === 'saludo') return 'saludo'
    if (isThanks(n)) return 'gracias'
    if (isBye(n)) return 'despedida'
    if (isHoursAsk(n) || n === 'horarios') return 'horarios'
    if (isCompanyAsk(n) || n === 'mi empresa') return 'mi empresa'
    if (isStorePhotoAsk(n) || n === 'foto tienda' || n === 'foto empresa' || n === 'logo empresa') return 'foto tienda'
    if ((/\b(que\s+hora|hora\s+es|fecha\s+de\s+hoy|que\s+dia\s+es)\b/.test(n) || n === 'hora' || n === 'fecha') && !/\bhorarios?\b/.test(n)) return 'hora'
    if (/\b(resumen|estado del (erp|sistema)|dame todo|que hay en el (erp|sistema))\b/.test(n)) return 'resumen'
    if (isProfitAsk(n) || n === 'ganancia stock') return 'ganancia stock'
    if (isCostAsk(n) || n === 'costo total') return 'costo total'
    const cmp = cmpIntent(n)
    if (cmp === 'max_price') return 'el mas caro'
    if (cmp === 'min_price') return 'el mas barato'
    if (cmp === 'max_stock') return 'mas stock'
    if (cmp === 'min_stock') return 'menos stock'
    if (cmp === 'max_sold') return 'mas vendido'
    if (isImageAsk(n) || n === 'imagen') return 'imagen'
    if (!/\bstock\b/.test(n) && !/\bprecio\b/.test(n) && !/\bvender\b/.test(n) && !/\bventa\b/.test(n)) {
      if (/\bmarcas?\b/.test(n)) return 'marcas'
      if (/\bcategorias?\b/.test(n) || /\brubros?\b/.test(n)) return 'categorias'
      if (/\bgeneros?\b/.test(n) || /\bedad\b/.test(n) && /\bgenero\b/.test(n)) return 'generos'
      if (/\btallas?\b/.test(n) || /\bsizes?\b/.test(n)) return 'tallas'
      if (/\bcolores?\b/.test(n)) return 'colores'
    }
    if (/\bkardex\b/.test(n) || /\bmovimientos\s+de\s+stock\b/.test(n)) return 'kardex'
    if (/\bdinero\s+acumulado\b/.test(n) || /\btotal\s+vendido\b/.test(n) || /\bcuanto\s+dinero\b/.test(n) || /\bcaja\b/.test(n) && /\b(total|acumulad|cuanto)\b/.test(n) || /\bfacturado\b/.test(n)) return 'dinero acumulado'
    if (/\b(convertir|transformar|se puede convertir|de boletas? a facturas?|de facturas? a boletas?)\b/.test(n)) return 'pix-knowledge-comprobantes'
    if (/\bboletas?\b/.test(n) && (/\b700\b/.test(n) || /\bemitir\b/.test(n) || /\bclientes varios\b/.test(n) || /\banonim/.test(n) || /\bdatos\b/.test(n))) return 'pix-knowledge-boleta'
    if (needsWebSearch(text) || needsWebSearch(n)) return 'web-search'
    if (/\bfacturas?\b/.test(n) && !/\bboletas?\b/.test(n)) return 'facturas'
    if (/\bcomprobantes?\b/.test(n) && !/\bconvert/.test(n)) return 'facturas'
    if (/\btransferencias?\b/.test(n)) return 'transferencias'
    if (/\bmaterias?\s+primas?\b/.test(n)) return 'materias primas'
    if (/\bcotizaciones?\b/.test(n)) return 'cotizaciones'
    if (/\bpedidos?\b/.test(n)) return 'pedidos'
    if (/\bpersonal\b/.test(n) || /\bempleados?\b/.test(n) || /\btrabajadores?\b/.test(n)) return 'personal'
    if (/\bque\s+productos\b/.test(n) || /\blista\s+de\s+productos\b/.test(n) || (/\bproductos\s+hay\b/.test(n) && !/\bcuant/.test(n))) return 'lista productos'
    // "dime el stock", "stock de mis productos", "cómo está el inventario"...
    if (
      /\bstock\b/.test(n) ||
      /\binventario\b/.test(n)
    ) {
      if (
        /\bproductos?\b/.test(n) ||
        /\bmis\b/.test(n) ||
        /\btengo\b/.test(n) ||
        /\bcatalogo\b/.test(n) ||
        /\btodo\b/.test(n) ||
        /\bgeneral\b/.test(n) ||
        /\bdisponible\b/.test(n) ||
        /\bcuant/.test(n) ||
        /\bdime\b/.test(n) ||
        /\bcomo esta\b/.test(n) ||
        /\bcomo va\b/.test(n) ||
        n === 'stock' ||
        n === 'inventario' ||
        /\bel stock\b/.test(n) ||
        /\bmi stock\b/.test(n)
      ) {
        return 'cuantos productos'
      }
    }
    if (/\bcuant[oa]s\s+productos\b/.test(n) || /\bproductos\s+tengo\b/.test(n) || /\btotal\s+de\s+productos\b/.test(n) || /\bcuant[oa]s\s+(?:items|articulos|skus)\b/.test(n) || (/\bcuanto\s+stock\s+tengo\b/.test(n) && !/\bstock\s+de\s+\S/.test(n))) {
      return 'cuantos productos'
    }
    if (/\bordenes?\s+de\s+compra\b/.test(n)) return 'ordenes compra'
    if (/\bordenes?\s+de\s+produccion\b/.test(n)) return 'ordenes produccion'
    if (/\bgarantias?\b/.test(n)) return 'garantias'
    if (/\benvios?\b/.test(n) || /\bcourriers?\b/.test(n)) return 'envios'
    if (/\breclamos?\b/.test(n)) return 'reclamos'
    if (/\bnominas?\b/.test(n)) return 'nominas'
    if (/\btesoreria\b/.test(n)) return 'tesoreria'
    if (/\bproyectos?\b/.test(n)) return 'proyectos'
    if (/\bcuant[oa]s\s+clientes\b/.test(n) || /\btotal\s+de\s+clientes\b/.test(n)) return 'cuantos clientes'
    if (/\bcuant[oa]s\s+proveedores\b/.test(n)) return 'cuantos proveedores'
    if (/\bcuantas\s+tiendas\b/.test(n) || /\bcuantos\s+locales\b/.test(n) || /\bcuantos\s+almacenes\b/.test(n)) return 'cuantas tiendas'
    if (/\bventas\s+(de\s+)?hoy\b/.test(n) || /\bcuanto\s+(hemos\s+)?vendido\s+hoy\b/.test(n)) return 'ventas de hoy'
    if (/\bventas\s+del\s+mes\b/.test(n)) return 'ventas del mes'
    if (/\bcitas\s+de\s+hoy\b/.test(n) || /\breservas\s+de\s+hoy\b/.test(n)) return 'citas de hoy'
    if (/\breservas\s+del\s+mes\b/.test(n)) return 'reservas del mes'
    const stock = n.match(/(?:stock|inventario)\s+(?:de\s+)?(.+)/) || n.match(/cuanto(?:s)?\s+(?:hay|queda|quedan)\s+(?:de\s+)?(.+)/)
    if (stock && stock[1] && !/\bproductos\b/.test(stock[1])) return 'stock de ' + stock[1].trim()
    const precio = n.match(/(?:precio)\s+(?:de\s+)?(.+)/) || n.match(/cuanto\s+(?:cuesta|vale)\s+(?:el|la|los|las)?\s*(.+)/)
    if (precio && precio[1]) return 'precio de ' + precio[1].trim()
    const img = n.match(/(?:imagen|foto)\s+(?:de\s+)?(.+)/)
    if (img && img[1]) return 'imagen de ' + img[1].trim()
    return null
  }

  async function interpretCommand(text) {
    const q = String(text || '').trim()
    if (!q) return null
    const local = localInterpret(q)
    if (local) return local
    if (needsWebSearch(q)) return 'web-search'
    if (/^(busca(?:r|me)?|encuentra|info(?:rmacion)? de|datos de|detalle de)\b/.test(foldPix(q)) && !needsWebSearch(q)) return q
    // Sin LLM lento: si parece ERP, no bloquear “Pensando…”
    const nq = foldPix(q)
    if (/\b(stock|inventario|producto|venta|precio|cliente|factura|boleta)\b/.test(nq)) {
      if (/\bstock\b|\binventario\b/.test(nq)) return 'cuantos productos'
      return null
    }
    try {
      const hit = await withTimeout(openaiComplete('chat', {
        messages: [
          {
            role: 'system',
            content: `Eres el traductor de Apli Assistent, el bot admin del ERP Apli. Devuelve SOLO un comando canónico, sin comillas. "suma de costos" o "costos de zapatillas" → costo total (NUNCA precio de). "ganancias según stock" o "utilidad del inventario" → ganancia stock. "de que marcas" → marcas. "cuántos productos tengo" → cuantos productos. "qué hora es" → hora. "horarios de atención / a qué hora abren / dime horarios" → horarios (NUNCA lo confundas con hora del reloj). "háblame de la empresa / a qué se dedica / datos de la empresa" → mi empresa. Saludo → saludo. Leyes, política, economía, tipo de cambio, decretos, noticias vigentes → web-search. Charla que no es del ERP ni de actualidad → CHARLA.\n${PIX_VARS}`
          },
          { role: 'user', content: q }
        ],
        temperature: 0,
        max_tokens: 80
      }), 5000)
      const cmd = String(hit.text || '').replace(/^["'`]+|["'`]+$/g, '').trim()
      if (!cmd || /^none$/i.test(cmd) || cmd.length > 180) return null
      if (/^charla$/i.test(cmd)) return q
      return cmd
    } catch (e) {
      return null
    }
  }

  function productCard(p, ctx) {
    const stock = typeof ctx.stockOf === 'function' ? ctx.stockOf(p) : (p.stockActual || p.stock || 0)
    const tallas = uniq((p.tallas || []).map(function (t) { return labelOf(t) || tallaOf(t) }))
    const colores = uniq((p.colores || []).map(labelOf))
    const edad = (p.edadMin || p.edadMax) ? ((p.edadMin || '?') + '–' + (p.edadMax || '?') + ' años') : ''
    return [
      '**' + (p.nombre || 'Producto') + '**',
      p.codigoInterno ? 'SKU: **' + p.codigoInterno + '**' : '',
      p.codigoBarra ? 'Código de barra: **' + p.codigoBarra + '**' : '',
      p.marca ? 'Marca: **' + p.marca + '**' : '',
      p.categoria ? 'Categoría: **' + p.categoria + '**' : '',
      p.genero ? 'Género: **' + p.genero + '**' : '',
      edad ? 'Edad: **' + edad + '**' : '',
      p.descripcion ? 'Descripción: ' + p.descripcion : '',
      'Stock: **' + stock + '**' + (p.stockMinimo != null && p.stockMinimo !== '' ? ' (mínimo ' + p.stockMinimo + ')' : ''),
      (p.precioVenta || p.precio) ? 'Precio venta: **' + money(ctx.formatMoney, p.precioVenta || p.precio) + '**' : '',
      p.precioCompra ? 'Precio compra: **' + money(ctx.formatMoney, p.precioCompra) + '**' : '',
      p.estado ? 'Estado: **' + p.estado + '**' : '',
      p.vendidos != null && p.vendidos !== '' ? 'Vendidos: **' + p.vendidos + '**' : '',
      tallas.length ? 'Tallas: **' + tallas.join(', ') + '**' : '',
      colores.length ? 'Colores: **' + colores.join(', ') + '**' : '',
      p.garantiaMeses ? 'Garantía: **' + p.garantiaMeses + ' meses**' : '',
      p.unidad ? 'Unidad: **' + p.unidad + '**' : ''
    ].filter(Boolean).join('\n')
  }

  async function answerFromErp(query, ctx) {
    const n = foldPix(query)
    if (!n || !ctx) return null
    const origUser = String((ctx.messages && ctx.messages.__apliPixOrigUser) || query || '')
    // Motor de acciones WRITE + wizard (preguntas obligatorias / omitir opcionales)
    try {
      if (window.__apliPixActions && typeof window.__apliPixActions.handle === 'function') {
        const acted = await window.__apliPixActions.handle(n, ctx, origUser)
        if (acted) {
          skipPolish()
          return acted
        }
      }
    } catch (eAct) {
      console.warn('[PIX] actions', eAct)
    }
    if (n === 'saludo' || isGreeting(n) || isGreeting(origUser)) {
      skipPolish()
      return greetingReply()
    }
    if (n === 'gracias' || isThanks(n) || isThanks(origUser)) {
      skipPolish()
      return 'Con gusto. Cuando quieras, pregúntame por stock, ventas, productos o lo que necesites del ERP.'
    }
    if (n === 'despedida' || isBye(n) || isBye(origUser)) {
      skipPolish()
      return 'Hasta luego. Aquí estaré cuando me necesites.'
    }
    if (n === 'web-search' || needsWebSearch(origUser) || needsWebSearch(n)) {
      skipPolish()
      return webSearchAnswer(origUser || query)
    }
    const cid = ctx.companyId
    const fmt = ctx.formatMoney
    const load = async function (fn) {
      if (typeof fn !== 'function') return []
      try {
        const r = await fn(cid)
        return Array.isArray(r) ? r : []
      } catch (e) { return [] }
    }
    const stockOf = function (p) {
      return typeof ctx.stockOf === 'function' ? Number(ctx.stockOf(p)) || 0 : Number(p.stockActual || p.stock || p.stockTotal || 0) || 0
    }
    try {
      if (n === 'pix-knowledge-comprobantes' || n === 'pix-knowledge-boleta') {
        if (window.__apliPix) window.__apliPix._skipPolishOnce = true
        return pixKnowledgeAnswer(origUser) || pixKnowledgeAnswer(n)
      }
      if (n === 'horarios' || isHoursAsk(n) || isHoursAsk(origUser)) {
        return hoursAnswer(ctx, load)
      }
      if (n === 'mi empresa' || isCompanyAsk(n) || isCompanyAsk(origUser)) {
        return companyAnswer(ctx)
      }
      if (n === 'foto tienda' || isStorePhotoAsk(n) || isStorePhotoAsk(origUser)) {
        return storePhotoAnswer(ctx, load)
      }
      if ((n === 'hora' || (/\bhora\b/.test(n) && !/\bhorarios?\b/.test(n) && n.length < 28) || n === 'fecha' || /\bque\s+dia\s+es\b/.test(n)) && !isHoursAsk(origUser)) {
        const now = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date())
        return 'Fecha y hora actuales (Perú): **' + now + '**.'
      }
      if (n === 'ganancia stock' || isProfitAsk(n) || isProfitAsk(origUser)) {
        const productos = await load(ctx.getProductos)
        const pool = pickProductPool(productos, origUser, n, ctx)
        if (!pool.length) return 'No hay productos para calcular la ganancia.'
        skipPolish()
        let totCosto = 0
        let totVenta = 0
        let totGan = 0
        let totUds = 0
        const lines = pool.map(function (p) {
          const c = costOf(p)
          const pv = priceOf(p)
          const u = stockOf(p)
          const ganU = pv - c
          const costoStock = c * u
          const ventaStock = pv * u
          const ganStock = ganU * u
          const margen = c > 0 ? ((ganU / c) * 100) : 0
          totCosto += costoStock
          totVenta += ventaStock
          totGan += ganStock
          totUds += u
          return [
            '**' + (p.nombre || p.id) + '**' + (p.codigoInterno ? ' · ' + p.codigoInterno : ''),
            '- Precio venta: **' + money(fmt, pv) + '**',
            '- Costo unitario: **' + money(fmt, c) + '**',
            '- Ganancia unitaria: **' + money(fmt, ganU) + '**' + (c > 0 ? ' (margen ' + margen.toFixed(1) + '%)' : ''),
            '- Stock: **' + u + '** uds',
            '- Costo en stock: ' + money(fmt, c) + ' × ' + u + ' = **' + money(fmt, costoStock) + '**',
            '- Si vendes el stock: ' + money(fmt, pv) + ' × ' + u + ' = **' + money(fmt, ventaStock) + '**',
            '- Ganancia según stock: ' + money(fmt, ganU) + ' × ' + u + ' = **' + money(fmt, ganStock) + '**'
          ].join('\n')
        })
        return 'Ganancia según stock (precio de venta − costo unitario) × unidades:\n\n' + lines.join('\n\n') +
          '\n\n**Totales (' + pool.length + ' producto' + (pool.length === 1 ? '' : 's') + ' · ' + totUds + ' uds)**\n' +
          '- Costo inventario: **' + money(fmt, totCosto) + '**\n' +
          '- Valor de venta del stock: **' + money(fmt, totVenta) + '**\n' +
          '- **Ganancia potencial: ' + money(fmt, totGan) + '**'
      }
      if (n === 'costo total' || isCostAsk(n) || isCostAsk(origUser)) {
        const productos = await load(ctx.getProductos)
        const pool = pickProductPool(productos, origUser, n, ctx)
        if (!pool.length) return 'No hay productos para calcular el costo.'
        skipPolish()
        let total = 0
        const lines = pool.map(function (p) {
          const c = costOf(p)
          const u = stockOf(p)
          const sub = c * u
          total += sub
          return '- **' + (p.nombre || p.id) + '**' + (p.codigoInterno ? ' · ' + p.codigoInterno : '') + ': costo unitario **' + money(fmt, c) + '** × stock **' + u + '** = **' + money(fmt, sub) + '**'
        })
        return 'Costo de inventario (costo unitario × unidades en stock, no precio de venta):\n' + lines.join('\n') + '\n\n**Costo total: ' + money(fmt, total) + '**'
      }
      if (/^(stock de |precio de |imagen de |foto de |vender |venta de |cotizar )/.test(n) && !isStorePhotoAsk(n) && !isStorePhotoAsk(origUser)) return null
      const productos = await load(ctx.getProductos)
      if (n === 'imagen' || isImageAsk(n) || isImageAsk(origUser)) {
        const hist = foldPix(((ctx.messages || []).map(function (m) { return m && m.content || '' }).join('\n')) + ' ' + origUser)
        let targets = []
        const bySku = productos.filter(function (p) {
          const sku = foldPix(p.codigoInterno || p.codigoBarra || '')
          return sku && hist.indexOf(sku) !== -1
        })
        if (bySku.length) targets = bySku
        if (!targets.length) targets = scopeProducts(productos, n, ctx)
        if (targets.length > 1) {
          const withImg = targets.filter(function (p) { return productImageUrl(p) })
          const sameName = uniq(targets.map(function (p) { return p.nombre || '' })).length === 1
          if (withImg.length === 1 || (sameName && withImg.length)) targets = [withImg[0]]
        }
        if (targets.length === 1) {
          const p = targets[0]
          const url = productImageUrl(p)
          skipPolish()
          if (!url) return 'El producto **' + (p.nombre || 'seleccionado') + '** no tiene imagen registrada en el catálogo.'
          return { text: 'Aquí tienes la foto de **' + p.nombre + '**' + (p.codigoInterno ? ' (SKU ' + p.codigoInterno + ')' : '') + ':', image: url }
        }
        if (targets.length > 1) {
          return 'Encontré **' + targets.length + '** productos. ¿De cuál quieres la foto?\n' + targets.slice(0, 8).map(function (p) {
            return '- **' + p.nombre + '**' + (p.codigoInterno ? ' · ' + p.codigoInterno : '') + (productImageUrl(p) ? '' : ' (sin foto)')
          }).join('\n')
        }
        return 'No encontré un producto para mostrar la foto. Dime el nombre o el SKU.'
      }
      const kind = cmpIntent(n) || cmpIntent(foldPix((ctx.messages && ctx.messages.__apliPixOrigUser) || ''))
      if (kind) return cmpReply(kind, scopeProducts(productos, n, ctx), ctx)
      if (n === 'resumen') {
        const ventas = (await load(ctx.getVentas)).filter(function (v) { return !isAnulada(v) })
        const sum = ventas.reduce(function (a, v) { return a + (Number(v.total) || 0) }, 0)
        const units = productos.reduce(function (a, p) { return a + stockOf(p) }, 0)
        const [clientes, proveedores, tiendas, almacenes, marcas, cats] = await Promise.all([
          load(ctx.getClientes), load(ctx.getProveedores), load(ctx.getTiendas), load(ctx.getAlmacenes), load(ctx.getMarcas), load(ctx.getCategorias)
        ])
        const now = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', dateStyle: 'full', timeStyle: 'short' }).format(new Date())
        return [
          'Resumen del ERP — **' + now + '**',
          '- Productos: **' + productos.length + '** (' + units + ' uds. en stock)',
          '- Marcas: **' + uniq(productos.map(function (p) { return labelOf(p.marca) }).concat(marcas.map(labelOf))).join(', ') + '**',
          '- Categorías: **' + uniq(productos.map(function (p) { return labelOf(p.categoria) }).concat(cats.map(labelOf))).join(', ') + '**',
          '- Ventas históricas: **' + ventas.length + '** por **' + money(fmt, sum) + '**',
          '- Clientes: **' + clientes.length + '** · Proveedores: **' + proveedores.length + '**',
          '- Tiendas: **' + tiendas.length + '** · Almacenes: **' + almacenes.length + '**'
        ].join('\n')
      }
      if (n === 'lista productos' || (/\bproductos\b/.test(n) && /\b(lista|cuales|cuáles|que hay)\b/.test(n))) {
        if (!productos.length) return 'No hay productos en el catálogo.'
        return 'Productos del catálogo (**' + productos.length + '**):\n' + productos.slice(0, 40).map(function (p) {
          return '- **' + (p.nombre || p.id) + '**' + (p.marca ? ' · ' + p.marca : '') + (p.categoria ? ' · ' + p.categoria : '') + ' · stock ' + stockOf(p)
        }).join('\n')
      }
      if (n === 'cuantos productos' || (/\bproductos\b/.test(n) && /\bcuant/.test(n)) || (/\bstock\b/.test(n) && /\bproductos?\b/.test(n))) {
        skipPolish()
        const units = productos.reduce(function (a, p) { return a + stockOf(p) }, 0)
        const marcas = uniq(productos.map(function (p) { return labelOf(p.marca) }))
        if (!productos.length) return 'No hay productos en el catálogo todavía.'
        const lines = productos.slice(0, 40).map(function (p) {
          return '- **' + (p.nombre || p.id) + '**' + (p.marca ? ' · ' + p.marca : '') + ' · stock **' + stockOf(p) + '**' + (priceOf(p) ? ' · ' + money(fmt, priceOf(p)) : '')
        })
        return 'Tienes **' + productos.length + '** productos y **' + units + '** unidades en stock' + (marcas.length ? ' (marcas: **' + marcas.join(', ') + '**)' : '') + ':\n' + lines.join('\n')
      }
      if (n === 'marcas' || /\bmarcas?\b/.test(n)) {
        const catalogMarcas = await load(ctx.getMarcas)
        const all = uniq(productos.map(function (p) { return labelOf(p.marca) }).concat(catalogMarcas.map(labelOf)))
        if (!all.length) return 'No hay marcas registradas en el catálogo todavía.'
        const lines = all.map(function (m) {
          const c = productos.filter(function (p) { return foldPix(p.marca) === foldPix(m) }).length
          return '- **' + m + '**' + (c ? ' (' + c + ' producto' + (c === 1 ? '' : 's') + ')' : '')
        })
        return 'Marcas en el ERP (**' + all.length + '**):\n' + lines.join('\n')
      }
      if (n === 'categorias' || /\bcategorias?\b/.test(n) || /\brubros?\b/.test(n)) {
        const catalogCats = await load(ctx.getCategorias)
        const all = uniq(productos.map(function (p) { return labelOf(p.categoria) }).concat(catalogCats.map(labelOf)))
        if (!all.length) return 'No hay categorías registradas todavía.'
        return 'Categorías en el ERP (**' + all.length + '**):\n' + all.map(function (m) { return '- **' + m + '**' }).join('\n')
      }
      if (n === 'generos' || /\bgeneros?\b/.test(n) || /\bedad\b/.test(n) && /\bgenero\b/.test(n)) {
        const all = uniq(productos.map(function (p) { return labelOf(p.genero) }))
        if (!all.length) return 'Los productos no tienen género cargado todavía.'
        const lines = all.map(function (g) {
          const c = productos.filter(function (p) { return foldPix(p.genero) === foldPix(g) }).length
          return '- **' + g + '**: ' + c + ' producto(s)'
        })
        return 'Género / público de tus productos:\n' + lines.join('\n')
      }
      if (n === 'tallas' || /\btallas?\b/.test(n)) {
        const catalog = await load(ctx.getTallas)
        const fromProd = []
        productos.forEach(function (p) { (p.tallas || []).forEach(function (t) { fromProd.push(labelOf(t) || tallaOf(t)) }) })
        const all = uniq(fromProd.concat(catalog.map(labelOf)))
        if (!all.length) return 'No hay tallas registradas todavía.'
        return 'Tallas en el ERP (**' + all.length + '**): ' + all.join(', ') + '.'
      }
      if (n === 'colores' || /\bcolores?\b/.test(n)) {
        const catalog = await load(ctx.getColores)
        const fromProd = []
        productos.forEach(function (p) { (p.colores || []).forEach(function (c) { fromProd.push(labelOf(c)) }) })
        const all = uniq(fromProd.concat(catalog.map(labelOf)))
        if (!all.length) return 'No hay colores registrados todavía.'
        return 'Colores en el ERP (**' + all.length + '**): ' + all.join(', ') + '.'
      }
      if (n === 'dinero acumulado' || n === 'ventas del mes' || n === 'ventas de hoy' || n === 'facturas') {
        const ventas = (await load(ctx.getVentas)).filter(function (v) { return !isAnulada(v) })
        const now = new Date()
        const startHoy = new Date(now.getFullYear(), now.getMonth(), now.getDate())
        const startMes = new Date(now.getFullYear(), now.getMonth(), 1)
        const sum = function (arr) { return arr.reduce(function (a, v) { return a + (Number(v.total) || 0) }, 0) }
        if (n === 'ventas de hoy') {
          const hoy = ventas.filter(function (v) { const d = ventaFecha(v); return d && d >= startHoy })
          return 'Hoy llevas **' + hoy.length + '** venta(s) por **' + money(fmt, sum(hoy)) + '** (sin anuladas).'
        }
        if (n === 'ventas del mes') {
          const mes = ventas.filter(function (v) { const d = ventaFecha(v); return d && d >= startMes })
          return 'Este mes llevas **' + mes.length + '** venta(s) por **' + money(fmt, sum(mes)) + '** (sin anuladas).'
        }
        if (n === 'dinero acumulado') {
          return 'Dinero acumulado en ventas (histórico, sin anuladas): **' + money(fmt, sum(ventas)) + '** en **' + ventas.length + '** comprobantes.'
        }
        const facts = ventas.filter(function (v) {
          const t = foldPix(v.tipoComprobante || v.comprobante || '')
          return t.indexOf('factura') !== -1 || t.indexOf('boleta') !== -1 || t === 'fe' || t === 'be'
        })
        const prov = await load(ctx.getFacturasProveedores)
        return 'Facturación de ventas: **' + facts.length + '** comprobantes (factura/boleta) por **' + money(fmt, sum(facts)) + '**. Facturas de proveedores: **' + prov.length + '**.'
      }
      if (n === 'kardex') {
        let movs = []
        try { movs = (await ctx.getKardex(null, cid)) || [] } catch (e) { movs = [] }
        if (!movs.length) return 'Aún no hay movimientos de kardex registrados.'
        const last = movs.slice(0, 8)
        const lines = last.map(function (m) {
          return '- ' + (m.fecha || '') + ' **' + (m.productoNombre || m.producto || m.tipo || 'Movimiento') + '**: ' + (m.tipo || m.movimiento || '') + ' ' + (m.cantidad != null ? m.cantidad : '')
        })
        return 'Últimos movimientos de kardex (**' + movs.length + '** en total):\n' + lines.join('\n')
      }
      if (n === 'transferencias') {
        const list = await load(ctx.getTransferencias)
        return list.length ? ('Hay **' + list.length + '** transferencia(s) registradas.') : 'No hay transferencias registradas.'
      }
      if (n === 'materias primas') {
        const list = await load(ctx.getMateriasPrimas)
        return list.length ? ('Materias primas: **' + list.length + '**.\n' + list.slice(0, 12).map(function (p) { return '- **' + (p.nombre || p.name || p.id) + '**' }).join('\n')) : 'No hay materias primas registradas.'
      }
      if (n === 'cotizaciones') {
        const list = await load(ctx.getCotizaciones)
        return 'Cotizaciones: **' + list.length + '**.'
      }
      if (n === 'pedidos') {
        const list = await load(ctx.getPedidos)
        return 'Pedidos: **' + list.length + '**.'
      }
      if (n === 'personal') {
        const list = await load(ctx.getPersonal)
        return list.length ? ('Personal registrado: **' + list.length + '**.') : 'No hay personal registrado.'
      }
      if (n === 'cuantas tiendas' || n === 'cuantos almacenes') {
        const tiendas = await load(ctx.getTiendas)
        const alms = await load(ctx.getAlmacenes)
        const names = uniq(tiendas.concat(alms).map(function (x) { return x.nombre || x.name }))
        return 'Tiendas/almacenes: **' + names.length + '**.\n' + names.map(function (m) { return '- **' + m + '**' }).join('\n')
      }
      const extraMap = [
        ['ordenes compra', ctx.getOrdenesCompra, 'Órdenes de compra'],
        ['ordenes produccion', ctx.getOrdenesProduccion, 'Órdenes de producción'],
        ['garantias', ctx.getGarantias, 'Garantías'],
        ['solicitudes compra', ctx.getSolicitudesCompra, 'Solicitudes de compra'],
        ['recepciones', ctx.getRecepciones, 'Recepciones'],
        ['envios', ctx.getEnvios, 'Envíos'],
        ['courriers', ctx.getCourriers, 'Courriers'],
        ['proyectos', ctx.getProyectos, 'Proyectos'],
        ['leads', ctx.getLeads, 'Leads'],
        ['reclamos', ctx.getReclamos, 'Reclamos'],
        ['nominas', ctx.getNominas, 'Nóminas'],
        ['tesoreria', ctx.getMovimientosTesoreria, 'Movimientos de tesorería']
      ]
      for (let i = 0; i < extraMap.length; i++) {
        const row = extraMap[i]
        if (n === row[0] || n.indexOf(row[0]) !== -1) {
          const list = await load(row[1])
          return row[2] + ': **' + list.length + '**.'
        }
      }
      const needle = n.replace(/^(busca(?:r|me)?|encuentra|info(?:rmacion)? de|datos de|detalle de|que hay de|producto )\s+/, '').trim()
      if (needle && needle.length >= 3 && typeof ctx.findProducts === 'function') {
        const hits = ctx.findProducts(productos, needle) || []
        if (hits.length === 1) return productCard(hits[0], ctx)
        if (hits.length > 1 && hits.length <= 10) {
          return 'Encontré **' + hits.length + '** productos:\n' + hits.map(function (p) {
            return '- **' + p.nombre + '**' + (p.marca ? ' · ' + p.marca : '') + ' · stock ' + stockOf(p) + ' · ' + money(fmt, priceOf(p))
          }).join('\n')
        }
      }
      if (/\b(cual|cuales|quien|cuanto|mas|menos|caro|barato|ese|esa|esos|estos|el otro|compar)\b/.test(n) && productos.length) {
        const pool = scopeProducts(productos, n, ctx)
        const facts = pool.slice(0, 20).map(function (p, idx) {
          return (idx + 1) + '. **' + (p.nombre || p.id) + '** | marca: ' + (p.marca || '-') + ' | categoría: ' + (p.categoria || '-') + ' | precio: ' + money(fmt, priceOf(p)) + ' | stock: ' + stockOf(p) + ' | vendidos: ' + (p.vendidos || 0)
        }).join('\n')
        return 'Datos reales del catálogo para responder con lógica (no inventes nada):\n' + facts
      }
    } catch (e) {
      return freeTalk(origUser, ctx)
    }
    return freeTalk(origUser, ctx)
  }

  async function rewriteMsgs(messages) {
    const arr = Array.isArray(messages) ? messages.slice() : []
    const last = arr.slice().reverse().find(function (m) { return m && m.role === 'user' })
    if (!last) return arr
    // Si hay wizard de acción en curso, NO reescribir el mensaje (son respuestas a preguntas)
    try {
      if (window.__apliPixActions && window.__apliPixActions.getPending && window.__apliPixActions.getPending()) {
        const keep = arr.slice()
        keep.__apliPixOrigUser = last.content
        return keep
      }
    } catch (ePend) {}
    const cmd = await interpretCommand(last.content)
    const out = cmd
      ? arr.map(function (m) { return m === last ? Object.assign({}, m, { content: cmd }) : m })
      : arr
    out.__apliPixOrigUser = last.content
    return out
  }

  async function polish(raw, originalMsgs) {
    if (window.__apliPix && window.__apliPix._skipPolishOnce) {
      window.__apliPix._skipPolishOnce = false
      return raw
    }
    const isObj = raw && typeof raw === 'object'
    const text = typeof raw === 'string' ? raw : (raw && raw.text) || ''
    if (!text) return raw
    // Respuestas ERP con datos: no pasar por LLM (evita “Pensando…” eterno)
    if (/\bstock\b/i.test(text) && (/\*\*/.test(text) || /unidades/i.test(text))) {
      notifyPixVoice(text)
      return raw
    }
    if (/venta\(s\)|S\/\s*\d/i.test(text) && text.length > 40) {
      notifyPixVoice(text)
      return raw
    }
    const last = Array.isArray(originalMsgs)
      ? ([].concat(originalMsgs).reverse().find(function (m) { return m && m.role === 'user' }) || {}).content
      : ''
    try {
      const hit = await withTimeout(openaiComplete('chat', {
        messages: [
          {
            role: 'system',
            content: 'Eres Apli Assistent, asistente admin del ERP Apli. Reescribe la RESPUESTA CRUDA del motor en un mensaje breve, natural y profesional en español. NO inventes cifras, nombres, stock ni totales. Conserva todos los datos exactos. Si el usuario saludó o charló, responde con calidez y NUNCA listes comandos ni digas que no reconoces una variable. Si la cruda ya muestra o anuncia una foto de producto, NO digas que no puedes mostrar imágenes. Si la cruda ya eligió el más caro/barato, conserva al ganador. NUNCA recicles ejemplos de "Stock de [producto]" si la cruda ya trae una respuesta útil.'
          },
          {
            role: 'user',
            content: 'Mensaje del usuario:\n' + String(last || '') + '\n\nRespuesta cruda de Apli Assistent:\n' + text
          }
        ],
        temperature: 0.4,
        max_tokens: 700
      }), 4500)
      const polished = String(hit.text || '').trim()
      const outText = polished || text
      notifyPixVoice(outText)
      if (isObj) return Object.assign({}, raw, { text: outText })
      return outText
    } catch (e) {
      notifyPixVoice(text)
      return raw
    }
  }

  // Envolver answerFromErp para voz en vivo
  var _answerFromErp = answerFromErp
  answerFromErp = function (cmd, ctx, origUser) {
    return Promise.resolve(_answerFromErp(cmd, ctx, origUser)).then(function (res) {
      try {
        var t = typeof res === 'string' ? res : (res && (res.text || res.message || res.respuesta)) || ''
        if (t) notifyPixVoice(t)
      } catch (eA) {}
      return res
    })
  }

  window.__apliAi = { openaiComplete: openaiComplete, runOcr: runOcr }
  window.__apliPix = { interpretCommand: interpretCommand, rewriteMsgs: rewriteMsgs, polish: polish, answerFromErp: answerFromErp, webSearchAnswer: webSearchAnswer, needsWebSearch: needsWebSearch, pixLocale: pixLocale }
  console.log('[APLI] pool IA: Groq gpt-oss/qwen → OpenRouter → Cerebras (modelos post ago-2026)')
  console.log('[APLI] PIX cerebro: variables + actions wizard + voz callback')
})()
