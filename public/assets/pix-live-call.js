/**
 * PIX voz en vivo — simple y estable.
 * Hablar → mic real (MediaRecorder + Whisper) → PIX → EVVA → volver a escuchar.
 * UI de llamada estilo ChatGPT Voz; al colgar vuelve al chat con la transcripción.
 */
(function () {
  if (window.__apliPixLiveCallV50) return
  window.__apliPixLiveCallV50 = true
  for (var _v = 34; _v <= 49; _v++) window['__apliPixLiveCallV' + _v] = true
  window.__apliPixLiveCall = true
  window.__apliPixLiveCallActive = false

  var IS_MOBILE = (function () {
    try {
      return /Android|iPhone|iPad|iPod|Mobile|webOS|Opera Mini/i.test(navigator.userAgent || '') ||
        ((navigator.maxTouchPoints || 0) > 1 && Math.min(screen.width, screen.height) < 900)
    } catch (e) {
      return false
    }
  })()

  // v50: latencias agresivas — TTFT bajo + corte de silencio corto + playback rápido
  var UTTER_SILENCE_MS = IS_MOBILE ? 520 : 380
  var UTTER_MIN_CHARS = 2
  var EVVA_URL = (function () {
    try {
      return localStorage.getItem('apli_evva_url') || 'https://evva-server.onrender.com'
    } catch (e) {
      return 'https://evva-server.onrender.com'
    }
  })()
  var TTS_SPEED = (function () {
    try { return localStorage.getItem('apli_evva_speed') || 'muy_rapida' } catch (e) { return 'muy_rapida' }
  })()
  var EVVA_WAIT_MS = 5500
  var PLAYBACK_RATE = 1.22
  var Rec = window.SpeechRecognition || window.webkitSpeechRecognition
  var GROQ_STT = window.__apliPixGroqSttKeys || [
    '',
    '',
    ''
  ]
  var VAD_RMS = 0.005
  var VAD_SILENCE_MS = IS_MOBILE ? 420 : 320
  var VAD_MIN_SPEECH_MS = 120
  var CHUNK_MS = 2800
  // Barge-in (full-duplex): umbral más alto + continuidad, para no confundir eco del TTS
  var BARGE_RMS = IS_MOBILE ? 0.022 : 0.016
  var BARGE_HOLD_MS = 160
  var BARGE_GRACE_MS = 260
  var REPLY_STABLE_MS = 120
  var LISTEN_GAP_MS = 40
  window.__apliPixGroqSttKeys = GROQ_STT
  var CHUNK_PEAK_MIN = 0.005

  function getSelectedVoice() {
    try {
      return window.__apliPixEvvaVoice || localStorage.getItem('apli_evva_voice') || ''
    } catch (e) {
      return ''
    }
  }

  function getSelectedVoiceName() {
    try {
      return localStorage.getItem('apli_evva_voice_name') || getSelectedVoice() || 'Voz Evva'
    } catch (e2) {
      return 'Voz Evva'
    }
  }

  function applyEvvaVoice(id, nombre) {
    var vid = String(id || '').trim()
    if (!vid) return Promise.resolve(false)
    var label = String(nombre || '').trim()
    if (!label && state.voiceList && state.voiceList.length) {
      for (var i = 0; i < state.voiceList.length; i++) {
        if (state.voiceList[i].id === vid) {
          label = state.voiceList[i].nombre || vid
          break
        }
      }
    }
    try {
      localStorage.setItem('apli_evva_voice', vid)
      if (label) localStorage.setItem('apli_evva_voice_name', label)
      window.__apliPixEvvaVoice = vid
    } catch (e) {}
    syncVoiceSelectUi()
    return fetch(EVVA_URL + '/voice', {
      method: 'POST',
      mode: 'cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voice: vid, voz: vid, voice_id: vid, nombre: label || undefined })
    })
      .then(function (r) { return r.json().catch(function () { return { ok: r.ok } }) })
      .then(function (data) {
        if (data && data.nombre) {
          try { localStorage.setItem('apli_evva_voice_name', String(data.nombre)) } catch (eN) {}
        }
        console.log('[PIX voz] voz Evva =', vid, (data && data.nombre) || label)
        syncVoiceSelectUi()
        return true
      })
      .catch(function (err) {
        console.warn('[PIX voz] no pude fijar voz Evva', err)
        return false
      })
  }

  function loadEvvaVoices() {
    return fetch(EVVA_URL + '/voices', { method: 'GET', mode: 'cors', cache: 'no-store' })
      .then(function (r) { return r.json() })
      .then(function (data) {
        var list = (data && data.voices) || []
        state.voiceList = Array.isArray(list) ? list : []
        var cur = getSelectedVoice()
        if (!cur && data && data.activa) {
          applyEvvaVoice(data.activa, '')
        } else if (cur) {
          applyEvvaVoice(cur, getSelectedVoiceName())
        }
        syncVoiceSelectUi()
        return state.voiceList
      })
      .catch(function (err) {
        console.warn('[PIX voz] /voices fail', err)
        return []
      })
  }

  function syncVoiceSelectUi() {
    var sels = document.querySelectorAll('[data-apli-voice-select]')
    if (!sels.length) return
    var cur = getSelectedVoice()
    Array.prototype.forEach.call(sels, function (sel) {
      if (state.voiceList && state.voiceList.length && sel.options.length !== state.voiceList.length) {
        var keep = sel.value || cur
        sel.innerHTML = ''
        state.voiceList.forEach(function (v) {
          var opt = document.createElement('option')
          opt.value = v.id
          opt.textContent = v.nombre || v.id
          sel.appendChild(opt)
        })
        if (keep) {
          try { sel.value = keep } catch (eK) {}
        }
      }
      if (cur && sel.value !== cur) {
        try { sel.value = cur } catch (e) {}
      }
    })
    var lab = document.querySelector('[data-apli-voice-label]')
    if (lab) lab.textContent = getSelectedVoiceName()
  }

  function fillVoiceSelect(sel) {
    if (!sel) return
    sel.innerHTML = ''
    var list = state.voiceList || []
    if (!list.length) {
      var ph = document.createElement('option')
      ph.value = ''
      ph.textContent = 'Cargando voces…'
      sel.appendChild(ph)
      loadEvvaVoices().then(function () { fillVoiceSelect(sel) })
      return
    }
    list.forEach(function (v) {
      var opt = document.createElement('option')
      opt.value = v.id
      opt.textContent = v.nombre || v.id
      sel.appendChild(opt)
    })
    var cur = getSelectedVoice()
    if (cur) {
      try { sel.value = cur } catch (e) {}
    }
  }

  function matchVoiceByUtterance(said) {
    var t = String(said || '').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    var list = state.voiceList || []
    for (var i = 0; i < list.length; i++) {
      var v = list[i]
      var nom = String(v.nombre || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      var id = String(v.id || '').toLowerCase()
      var short = nom.split('(')[0].trim()
      if (short && t.indexOf(short) >= 0) return v
      if (id && t.indexOf(id.toLowerCase()) >= 0) return v
      var token = short.split(/\s+/)[0]
      if (token && token.length > 3 && t.indexOf(token) >= 0) return v
    }
    return null
  }

  function cycleNextVoice() {
    var list = state.voiceList || []
    if (!list.length) return null
    var cur = getSelectedVoice()
    var idx = 0
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === cur) {
        idx = (i + 1) % list.length
        break
      }
    }
    return list[idx]
  }

  function handleVoiceChangeCommand(said) {
    var t = String(said || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    if (!/(cambia|cambiar|cambiá|pon|elige|quiero).{0,24}(voz|voice)/i.test(t) &&
        !/otra voz|nueva voz|diferente voz/.test(t)) {
      return false
    }
    var picked = matchVoiceByUtterance(said) || cycleNextVoice()
    if (!picked) {
      loadEvvaVoices().then(function () {
        var p2 = matchVoiceByUtterance(said) || cycleNextVoice()
        if (p2) confirmVoiceChange(p2)
      })
      return true
    }
    confirmVoiceChange(picked)
    return true
  }

  function confirmVoiceChange(picked) {
    if (!picked || !picked.id) return
    applyEvvaVoice(picked.id, picked.nombre).then(function () {
      var name = picked.nombre || picked.id
      var msg = 'Listo. Ahora hablo con la voz de ' + String(name).split('(')[0].trim() + '.'
      if (state.voiceOn) {
        invalidateGeneration('voice-change')
        state.lastSpokenFull = ''
        state._speakingNow = ''
        speakLive(msg, { force: true })
      }
      setListenStatus(state.panel, 'Voz: ' + name)
    })
  }

  var state = {
    voiceOn: false,
    panel: null,
    muted: false,
    rec: null,
    audio: null,
    audioUrl: null,
    lastSpokenFull: '',
    watchIv: null,
    listenTimer: null,
    keepIv: null,
    speaking: false,
    holdListen: false,
    chunkQ: [],
    prefetch: {},
    streamId: 0,
    hot: false,
    utterBuf: '',
    utterTimer: null,
    _ctx: null,
    mediaStream: null,
    mediaRec: null,
    mediaChunks: [],
    vadIv: null,
    vadSpeaking: false,
    vadSilenceMs: 0,
    vadSpeechMs: 0,
    sttBusy: false,
    listenGen: 0,
    analyser: null,
    _srcNode: null,
    startedAt: 0,
    toggleLock: false,
    chunkTimer: null,
    statusInput: null,
    chunkPeak: 0,
    chunkHadVoice: false,
    callLog: [],
    callPhase: 'idle',
    bargeIv: null,
    bargeMs: 0,
    ttsStartedAt: 0,
    _bargeLock: false,
    voiceList: []
  }

  function haltPlaybackOnly() {
    try {
      if (state._ttsSrc) {
        try { state._ttsSrc.stop() } catch (eS) {}
        state._ttsSrc = null
      }
      if (state.audio) {
        try {
          // Disparar fin del Promise de playUrl antes de anular handlers
          if (typeof state.audio.onended === 'function') state.audio.onended()
        } catch (eE) {}
        state.audio.onended = null
        state.audio.onerror = null
        state.audio.onplaying = null
        state.audio.oncanplay = null
        try { state.audio.pause() } catch (eP) {}
        try { state.audio.removeAttribute('src') } catch (eR) {}
        state.audio = null
      }
      if (state.audioUrl) {
        try { URL.revokeObjectURL(state.audioUrl) } catch (eU) {}
        state.audioUrl = null
      }
      if (window.speechSynthesis) window.speechSynthesis.cancel()
    } catch (e2) {}
    state.speaking = false
  }

  function invalidateGeneration(why) {
    // Un solo bump de streamId: invalida TTS en vuelo y fragmentos viejos
    state.streamId++
    state.chunkQ = []
    state.prefetch = {}
    state._pendingSpeak = ''
    state._speakingNow = ''
    state.expectReply = false
    state.speaking = false
    state.holdListen = false
    state._drainLock = false
    haltPlaybackOnly()
    console.log('[PIX voz] invalidar generación:', why || '', 'stream=', state.streamId)
  }

  function stopBargeMonitor() {
    if (state.bargeIv) {
      clearInterval(state.bargeIv)
      state.bargeIv = null
    }
    state.bargeMs = 0
  }

  function ensureMicAnalyser(stream) {
    var ctx = ensureAudioCtx()
    if (!ctx || !stream) return
    try {
      if (ctx.state === 'suspended') ctx.resume()
    } catch (e0) {}
    try {
      if (!state.analyser || !state._srcNode) {
        if (state._srcNode) {
          try { state._srcNode.disconnect() } catch (e1) {}
        }
        var analyser = ctx.createAnalyser()
        analyser.fftSize = 2048
        var src = ctx.createMediaStreamSource(stream)
        src.connect(analyser)
        state._srcNode = src
        state.analyser = analyser
      }
    } catch (e2) {
      console.warn('[PIX voz] analyser barge fail', e2)
    }
  }

  function onBargeIn() {
    if (!state.voiceOn || state._bargeLock) return
    if (!state.speaking && !state.chunkQ.length && !state._drainLock) return
    state._bargeLock = true
    console.log('[PIX voz] BARGE-IN — cedo la palabra')
    invalidateGeneration('barge-in')
    stopBargeMonitor()
    setCallPhase('listening', 'Te escucho…')
    setListenStatus(state.panel, 'Te escucho…')
    setTimeout(function () { state._bargeLock = false }, 380)
    // Nueva captura limpia de lo que el usuario está diciendo
    scheduleListen(LISTEN_GAP_MS)
  }

  function startBargeMonitor() {
    if (!state.voiceOn) return
    ensureMicStream()
      .then(function (stream) {
        if (!state.voiceOn) return
        ensureMicAnalyser(stream)
        if (state.bargeIv) return
        state.bargeIv = setInterval(function () {
          if (!state.voiceOn) {
            stopBargeMonitor()
            return
          }
          if (!state.speaking && !state._drainLock && !state.chunkQ.length) {
            state.bargeMs = 0
            return
          }
          if (Date.now() - (state.ttsStartedAt || 0) < BARGE_GRACE_MS) {
            state.bargeMs = 0
            return
          }
          var level = rmsOf(state.analyser)
          if (level >= BARGE_RMS) {
            state.bargeMs += 100
            if (state.bargeMs >= BARGE_HOLD_MS) {
              state.bargeMs = 0
              onBargeIn()
            }
          } else {
            state.bargeMs = Math.max(0, state.bargeMs - 60)
          }
        }, 100)
      })
      .catch(function () {})
  }

  function killFullscreenOverlay() {
    // Compat: limpia overlays viejos rotos, no la UI nueva de llamada activa
    var old = document.getElementById('apli-pix-live')
    if (old && !old.getAttribute('data-apli-voice-ui')) {
      try { old.remove() } catch (e) { old.hidden = true }
    }
  }

  function pushCallLog(role, text) {
    var t = cleanChunk(text)
    if (!t || t.length < 2) return
    var last = state.callLog[state.callLog.length - 1]
    if (last && last.role === role && last.text === t) return
    state.callLog.push({ role: role, text: t, at: Date.now() })
  }

  function formatCallTranscript() {
    if (!state.callLog.length) {
      return '📞 Llamada con Apli Assistent finalizada.\nNo se registró diálogo en esta sesión.'
    }
    var mins = Math.max(1, Math.round((Date.now() - (state.startedAt || Date.now())) / 60000))
    var lines = ['📞 Llamada con Apli Assistent · ' + mins + ' min', '']
    state.callLog.forEach(function (row) {
      var who = row.role === 'user' ? 'Tú' : 'Apli Assistent'
      lines.push(who + ': ' + row.text)
    })
    return lines.join('\n')
  }

  function injectTranscriptToChat(panel) {
    var summary = formatCallTranscript()
    // Insertar como mensaje visible en el hilo (sin reenviar al ERP)
    try {
      var area = (panel && (panel.querySelector('.overflow-y-auto') || panel)) ||
        document.querySelector('.apli-pix-pro .overflow-y-auto') ||
        document.querySelector('.overflow-y-auto')
      if (!area) return
      var box = area.querySelector(':scope > .space-y-5, :scope > .space-y-6, :scope > .space-y-4') || area
      var row = document.createElement('div')
      row.className = 'flex gap-3 justify-start apli-pix-call-transcript'
      row.innerHTML =
        '<div class="w-8 h-8 rounded-full overflow-hidden border border-slate-200 bg-white flex-shrink-0 mt-0.5 flex items-center justify-center text-lg">📞</div>' +
        '<div class="max-w-[min(100%,34rem)] px-4 py-3 text-[15px] leading-[1.65] bg-slate-50 text-slate-800 border border-slate-200 rounded-2xl rounded-bl-md shadow-sm">' +
        '<div class="text-xs font-semibold text-slate-500 mb-1.5">Transcripción de la llamada</div>' +
        '<p class="whitespace-pre-line">' + summary.replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</p>' +
        '</div>'
      box.appendChild(row)
      try { area.scrollTop = area.scrollHeight } catch (eS) {}
    } catch (e) {
      console.warn('[PIX voz] no pude insertar transcripción', e)
    }
  }

  function ensureCallOverlayCss() {
    if (document.getElementById('apli-pix-voice-ui-css')) return
    var s = document.createElement('style')
    s.id = 'apli-pix-voice-ui-css'
    s.textContent = [
      '#apli-pix-live[data-apli-voice-ui="1"]{position:fixed;inset:0;z-index:10050;display:flex;flex-direction:column;',
      'align-items:center;justify-content:center;background:radial-gradient(1200px 700px at 50% 20%,#eef6ff 0%,#f7f8fa 45%,#ffffff 100%);',
      'font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0f172a;}',
      '#apli-pix-live .apli-v-top{position:absolute;top:18px;left:20px;right:20px;display:flex;align-items:center;justify-content:space-between;}',
      '#apli-pix-live .apli-v-brand{font-weight:700;font-size:15px;letter-spacing:-0.02em;}',
      '#apli-pix-live .apli-v-hang{border:0;border-radius:999px;padding:10px 16px;background:#dc2626;color:#fff;font-weight:600;font-size:13px;',
      'display:inline-flex;align-items:center;gap:8px;cursor:pointer;box-shadow:0 8px 20px rgba(220,38,38,.25);}',
      '#apli-pix-live .apli-v-hang:hover{background:#b91c1c;}',
      '#apli-pix-live .apli-v-center{display:flex;flex-direction:column;align-items:center;text-align:center;gap:18px;padding:24px;max-width:520px;}',
      '#apli-pix-live .apli-v-title{font-size:clamp(28px,5vw,40px);font-weight:700;letter-spacing:-0.03em;margin:0;}',
      '#apli-pix-live .apli-v-sub{font-size:15px;color:#64748b;margin:0;line-height:1.45;max-width:28rem;}',
      '#apli-pix-live .apli-v-orb{width:min(280px,62vw);height:min(280px,62vw);border-radius:50%;position:relative;',
      'background:radial-gradient(circle at 35% 30%,#ffffff 0%,#93c5fd 28%,#38bdf8 55%,#6366f1 100%);',
      'box-shadow:0 30px 80px rgba(59,130,246,.28), inset 0 0 40px rgba(255,255,255,.35);',
      'animation:apliVoiceIdle 4.5s ease-in-out infinite;}',
      '#apli-pix-live[data-phase="listening"] .apli-v-orb{animation:apliVoiceListen 2.4s ease-in-out infinite;}',
      '#apli-pix-live[data-phase="thinking"] .apli-v-orb{animation:apliVoiceThink 1.1s ease-in-out infinite;filter:saturate(1.15);}',
      '#apli-pix-live[data-phase="speaking"] .apli-v-orb{animation:apliVoiceSpeak 1.6s ease-in-out infinite;',
      'background:radial-gradient(circle at 35% 30%,#fff 0%,#67e8f9 25%,#22d3ee 50%,#3b82f6 100%);}',
      '#apli-pix-live .apli-v-pill{margin-top:8px;border:1px solid #e2e8f0;background:#fff;border-radius:999px;padding:12px 18px;',
      'font-size:14px;font-weight:600;color:#0f172a;display:inline-flex;align-items:center;gap:8px;box-shadow:0 6px 18px rgba(15,23,42,.06);}',
      '#apli-pix-live .apli-v-voice{margin-top:14px;display:flex;flex-direction:column;align-items:center;gap:6px;width:min(320px,86vw);}',
      '#apli-pix-live .apli-v-voice label{font-size:12px;font-weight:600;color:#64748b;letter-spacing:.02em;}',
      '#apli-pix-live .apli-v-voice select{width:100%;border:1px solid #e2e8f0;background:#fff;border-radius:12px;padding:10px 12px;',
      'font-size:13px;font-weight:600;color:#0f172a;box-shadow:0 4px 14px rgba(15,23,42,.05);outline:none;cursor:pointer;}',
      '#apli-pix-live .apli-v-voice select:focus{border-color:#38bdf8;box-shadow:0 0 0 3px rgba(56,189,248,.2);}',
      '#apli-pix-live .apli-v-voice-hint{font-size:11px;color:#94a3b8;margin:0;}',
      '#apli-pix-live .apli-v-live{font-size:12px;color:#64748b;}',
      '#apli-pix-live .apli-v-live b{color:#16a34a;font-weight:700;}',
      '@keyframes apliVoiceIdle{0%,100%{transform:scale(1)}50%{transform:scale(1.03)}}',
      '@keyframes apliVoiceListen{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}',
      '@keyframes apliVoiceThink{0%,100%{transform:scale(.96);opacity:.9}50%{transform:scale(1.04);opacity:1}}',
      '@keyframes apliVoiceSpeak{0%,100%{transform:scale(1)}50%{transform:scale(1.09)}}',
      'html.apli-pix-on-call body{overflow:hidden!important;}'
    ].join('')
    document.head.appendChild(s)
  }

  function ensureCallOverlay() {
    ensureCallOverlayCss()
    var el = document.getElementById('apli-pix-live')
    if (el && el.getAttribute('data-apli-voice-ui') === '1') {
      fillVoiceSelect(el.querySelector('[data-apli-voice-select]'))
      return el
    }
    if (el) {
      try { el.remove() } catch (e0) {}
    }
    el = document.createElement('div')
    el.id = 'apli-pix-live'
    el.setAttribute('data-apli-voice-ui', '1')
    el.setAttribute('data-phase', 'listening')
    el.innerHTML =
      '<div class="apli-v-top">' +
        '<div class="apli-v-brand">Apli Assistent</div>' +
        '<button type="button" class="apli-v-hang" data-apli-voice-hang="1">' +
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45c.74.34 1.53.57 2.34.7a2 2 0 0 1 1.79 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.81.36 1.6.7 2.34a2 2 0 0 1-.45 2.11L8.09 9.91"/><line x1="23" y1="1" x2="1" y2="23"/></svg>' +
          'Colgar' +
        '</button>' +
      '</div>' +
      '<div class="apli-v-center">' +
        '<p class="apli-v-live"><b>●</b> En llamada</p>' +
        '<h2 class="apli-v-title">Habla con Apli</h2>' +
        '<p class="apli-v-sub" data-apli-voice-sub="1">Di lo que tienes en mente. Puedes interrumpir en cualquier momento.</p>' +
        '<div class="apli-v-orb" aria-hidden="true"></div>' +
        '<div class="apli-v-pill" data-apli-voice-pill="1">Escuchando…</div>' +
        '<div class="apli-v-voice">' +
          '<label for="apli-evva-voice-select">Voz de Evva</label>' +
          '<select id="apli-evva-voice-select" data-apli-voice-select="1" aria-label="Seleccionar voz"></select>' +
          '<p class="apli-v-voice-hint">O di «cambia de voz» / «cambia a Camila»</p>' +
        '</div>' +
      '</div>'
    el.querySelector('[data-apli-voice-hang]').addEventListener('click', function (e) {
      e.preventDefault()
      e.stopPropagation()
      stopVoice('user-hangup')
    })
    var sel = el.querySelector('[data-apli-voice-select]')
    fillVoiceSelect(sel)
    sel.addEventListener('change', function () {
      var id = sel.value
      var nombre = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].textContent : id
      applyEvvaVoice(id, nombre).then(function () {
        if (!state.voiceOn) return
        invalidateGeneration('voice-pick')
        state.lastSpokenFull = ''
        state._speakingNow = ''
        speakLive('Perfecto. Ahora uso la voz de ' + String(nombre).split('(')[0].trim() + '.', { force: true })
      })
    })
    document.body.appendChild(el)
    return el
  }

  function setCallPhase(phase, label) {
    state.callPhase = phase || 'listening'
    var el = document.getElementById('apli-pix-live')
    if (!el || el.getAttribute('data-apli-voice-ui') !== '1') return
    el.setAttribute('data-phase', state.callPhase)
    var pill = el.querySelector('[data-apli-voice-pill]')
    var sub = el.querySelector('[data-apli-voice-sub]')
    var map = {
      listening: ['Escuchando…', 'Di lo que tienes en mente. Puedes interrumpir cuando Apli hable.'],
      thinking: ['Entendiendo…', 'Un momento, estoy procesando lo que dijiste.'],
      speaking: ['Apli hablando… (puedes interrumpir)', 'Habla encima si quieres cortar: cedo la palabra al instante.'],
      sending: ['Enviando…', 'Mandando tu mensaje al cerebro de Apli.']
    }
    var pack = map[state.callPhase] || map.listening
    if (label) pack[0] = label
    if (pill) pill.textContent = pack[0]
    if (sub) sub.textContent = pack[1]
  }

  function showCallOverlay() {
    var el = ensureCallOverlay()
    el.style.display = 'flex'
    el.hidden = false
    try { document.documentElement.classList.add('apli-pix-on-call') } catch (e) {}
    setCallPhase('listening')
    loadEvvaVoices()
  }

  function hideCallOverlay() {
    var el = document.getElementById('apli-pix-live')
    if (el) {
      try { el.remove() } catch (e) { el.hidden = true; el.style.display = 'none' }
    }
    try { document.documentElement.classList.remove('apli-pix-on-call') } catch (e2) {}
  }

  function isAssistTitle(t) {
    return /PIX|Apli\s*Assistent|Assistent/i.test(String(t || ''))
  }

  function panelFloating() {
    var hs = document.querySelectorAll('h3')
    for (var i = 0; i < hs.length; i++) {
      var t = String(hs[i].textContent || '')
      if (!isAssistTitle(t)) continue
      var box = hs[i].closest('.fixed')
      if (!box) continue
      var st = window.getComputedStyle(box)
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) continue
      return box
    }
    var fx = document.querySelectorAll('div.fixed')
    for (var f = 0; f < fx.length; f++) {
      var el = fx[f]
      if (!el.querySelector('input[placeholder*="mensaje"], input[placeholder*="Escribe"]')) continue
      if (el.closest('.apli-pix-pro-root')) continue
      var cs = window.getComputedStyle(el)
      if (cs.display === 'none' || cs.visibility === 'hidden') continue
      return el
    }
    return null
  }

  function panelLarge() {
    if (!/\/reportes\/ia/i.test(location.pathname || '')) return null
    var root = document.querySelector('.apli-pix-pro-root')
    if (root) return root
    var input =
      document.querySelector('#apli-pix-rescue-composer input') ||
      document.querySelector('input[placeholder*="Pregunta"], textarea[placeholder*="Pregunta"]') ||
      document.querySelector('input[data-apli-ph-voice], input[data-apli-rescue-input]')
    if (!input) return null
    return input.closest('[class*="max-w-5xl"]') || input.closest('div.flex.flex-col') || input.closest('.apli-pix-pro-root') || null
  }

  function activePanel() {
    return panelFloating() || panelLarge()
  }

  function findInput(panel) {
    if (!panel) return null
    // Preferir rescue visible
    var rescue = panel.querySelector('#apli-pix-rescue-composer input[data-apli-rescue-input]') ||
      document.querySelector('#apli-pix-rescue-composer input[data-apli-rescue-input]')
    if (rescue) {
      var rr = rescue.getBoundingClientRect()
      if (rr.height > 8 && rr.width > 40) return rescue
    }
    // data-apli-ph-voice: el placeholder cambia a "Escuchando…" durante la llamada
    var marked = panel.querySelector('input[data-apli-ph-voice], input[data-apli-rescue-input], input[data-apli-ph]')
    if (marked) return marked
    var nodes = panel.querySelectorAll('input[type="text"], textarea')
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i]
      if (el.closest('#apli-pix-rescue-composer') && rescue) return rescue
      var ph = String(el.getAttribute('placeholder') || '')
      if (/Pregunta|Escribe|mensaje|Escuchando|te escucho|entendiendo/i.test(ph)) return el
      if (el.getAttribute('data-apli-ph-voice')) return el
    }
    return panel.querySelector(
      'input[placeholder*="mensaje"], input[placeholder*="Escribe"], input[placeholder*="Pregunta"], textarea[placeholder*="Pregunta"], textarea[placeholder*="mensaje"]'
    )
  }

  function findSend(input) {
    if (!input || !input.parentElement) return null
    // Rescue: botón enviar dedicado
    var rescueSend = document.querySelector('#apli-pix-rescue-composer .apli-rescue-send')
    if (rescueSend && input.closest('#apli-pix-rescue-composer')) {
      rescueSend.classList.add('is-on')
      var tools = document.querySelector('#apli-pix-rescue-composer .apli-rescue-tools')
      if (tools) tools.classList.add('is-off')
      return rescueSend
    }
    var wrap = input.parentElement
    var btns = wrap.querySelectorAll('button:not([data-apli-pix-call-large]):not([data-apli-voice-orb]):not([data-apli-pix-mic]):not([data-apli-pix-audio-mic])')
    for (var i = btns.length - 1; i >= 0; i--) {
      var title = String(btns[i].getAttribute('title') || '')
      if (/Voz|Hablar|image|imagen|adjunt|mic|Dictar|Detener|Grabar|Llamar|Colgar|Adjuntar/i.test(title)) continue
      return btns[i]
    }
    return btns.length ? btns[btns.length - 1] : null
  }

  function setReactValue(input, value) {
    // Input controlado (value={l}): sin resetear _valueTracker React ignora el cambio
    // y g() hace if(!l.trim()) return → parece sordo aunque el DOM muestre texto.
    var proto = input.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    var desc = Object.getOwnPropertyDescriptor(proto, 'value')
    var prev = input.value
    if (desc && desc.set) desc.set.call(input, value)
    else input.value = value
    try {
      var tracker = input._valueTracker
      if (tracker) tracker.setValue(prev)
    } catch (e0) {}
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }

  function fillLiveInput(panel, text) {
    var input = findInput(panel)
    if (!input) return
    setReactValue(input, text)
  }

  function stripMsgClock(txt) {
    return String(txt || '')
      .replace(/\s*\d{1,2}:\d{2}(\s*[ap]\.?\s*m\.?)?\s*$/i, '')
      .trim()
  }

  function cleanChunk(text) {
    return stripMsgClock(
      String(text || '')
        .replace(/\*\*/g, '')
        .replace(/[_#`>]/g, '')
        .replace(/https?:\/\/\S+/g, '')
        .replace(/\s+/g, ' ')
        .trim()
    )
  }

  function firstBreath(text) {
    var t = cleanChunk(text)
    if (!t) return ''
    // Primer aliento corto → Evva responde más rápido (TTFT)
    if (t.length <= 90) return t
    var m = t.match(/^.{10,95}?[.!?…](?=\s|$)/)
    if (m) return m[0]
    var cut = t.slice(0, 85)
    var sp = cut.lastIndexOf(' ')
    return sp > 35 ? cut.slice(0, sp) : cut
  }

  function chunkify(text) {
    var raw = cleanChunk(text)
    if (!raw) return []
    // Primer trozo corto (habla YA) + resto en ~140 chars (prefetch en paralelo)
    var FIRST = 95
    var MAX = 140
    if (raw.length <= FIRST) return [raw]
    var first = firstBreath(raw)
    if (!first || first.length < 12) {
      var cut0 = raw.slice(0, FIRST)
      var sp0 = cut0.lastIndexOf(' ')
      first = sp0 > 35 ? cut0.slice(0, sp0) : cut0
    }
    if (first.length > FIRST + 20) first = first.slice(0, FIRST)
    var rest = raw.slice(first.length).trim()
    var out = [first]
    if (!rest) return out
    var lines = rest
      .split(/\n+/)
      .map(function (l) { return l.replace(/^[-•*]\s*/, '').trim() })
      .filter(Boolean)
    var parts = []
    ;(lines.length ? lines : [rest]).forEach(function (line) {
      var segs = line.split(/(?<=[.!?:;])\s+/)
      segs.forEach(function (p) {
        p = cleanChunk(p)
        if (p) parts.push(p)
      })
    })
    if (!parts.length) parts = [rest]
    var buf = ''
    parts.forEach(function (p) {
      if (!buf) {
        if (p.length <= MAX) {
          buf = p
          return
        }
        var r = p
        while (r.length > MAX) {
          var cut = r.slice(0, MAX)
          var sp = cut.lastIndexOf(' ')
          if (sp < 50) sp = MAX
          out.push(r.slice(0, sp).trim())
          r = r.slice(sp).trim()
        }
        buf = r
        return
      }
      if ((buf + ' ' + p).length <= MAX) {
        buf += ' ' + p
        return
      }
      out.push(buf)
      if (p.length <= MAX) {
        buf = p
        return
      }
      buf = ''
      var r2 = p
      while (r2.length > MAX) {
        var cut2 = r2.slice(0, MAX)
        var sp2 = cut2.lastIndexOf(' ')
        if (sp2 < 50) sp2 = MAX
        out.push(r2.slice(0, sp2).trim())
        r2 = r2.slice(sp2).trim()
      }
      buf = r2
    })
    if (buf) out.push(buf)
    return out.length ? out : [raw]
  }

  function countAssistantBubbles(panel) {
    if (!panel) return 0
    var area = panel.querySelector('.overflow-y-auto') || panel
    var n = 0
    var rows = area.querySelectorAll('.justify-start')
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i]
      if (row.querySelector && row.querySelector('.animate-bounce')) continue
      var txt = (row.innerText || '').replace(/\d{1,2}:\d{2}.*/g, '').trim()
      if (txt.length > 1) n++
    }
    return n
  }

  function lastAssistantOnly(panel) {
    // DOM primero. __apliPixLastAssistant viejo bloqueaba ver respuestas nuevas → silencio.
    if (panel) {
      var area = panel.querySelector('.overflow-y-auto') || panel
    var box = area.querySelector(':scope > .space-y-6, :scope > .space-y-4') || area
    var kids = box.children
    for (var j = kids.length - 1; j >= 0; j--) {
      var row = kids[j]
      var cls = String(row.className || '')
      if (cls.indexOf('justify-end') !== -1) continue
      if (row.querySelector && row.querySelector('.animate-bounce')) continue
      if (cls.indexOf('justify-start') === -1 && !row.querySelector('.justify-start')) continue
      var target = cls.indexOf('justify-start') !== -1 ? row : row.querySelector('.justify-start')
      if (!target) continue
      var textNode =
        target.querySelector('.whitespace-pre-line') ||
        target.querySelector('.leading-relaxed') ||
          target.querySelector('p') ||
          target
        var txt = textNode ? (textNode.innerText || textNode.textContent || '') : ''
        txt = stripMsgClock(txt).replace(/^VOZ EN VIVO\s*/i, '').replace(/^MANTÉN EL CÍRCULO\s*/i, '').trim()
        if (txt.length > 1 && txt.length < 4000) return txt
      }
    }
    try {
      if (typeof window.__apliPixLastAssistant === 'string' && window.__apliPixLastAssistant.trim()) {
        return window.__apliPixLastAssistant.trim()
      }
    } catch (e) {}
    return ''
  }

  function pingEvva() {
    try { fetch(EVVA_URL + '/ping', { method: 'GET', mode: 'cors', cache: 'no-store' }).catch(function () {}) } catch (e) {}
  }

  function ensureAudioCtx() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext
      if (!Ctx) return null
      if (!state._ctx) state._ctx = new Ctx()
      if (state._ctx.state === 'suspended') state._ctx.resume()
      return state._ctx
    } catch (e) {
      return null
    }
  }

  function unlockAudio() {
    ensureAudioCtx()
    try {
      var a = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=')
      a.volume = 0.01
      var p = a.play()
      if (p && p.then) p.then(function () { try { a.pause() } catch (e2) {} }).catch(function () {})
    } catch (e3) {}
  }

  function warmPipeline() {
    unlockAudio()
    pingEvva()
    if (state.keepIv) clearInterval(state.keepIv)
    state.keepIv = setInterval(function () {
      if (!state.voiceOn) return
      pingEvva()
    }, 15000)
  }

  function b64ToBytes(b64) {
    var raw = String(b64 || '').replace(/\s+/g, '')
    var m = raw.match(/^data:([^;]+);base64,(.+)$/i)
    if (m) raw = m[2]
    var bin = atob(raw)
    var bytes = new Uint8Array(bin.length)
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    var mime = (m && m[1]) || 'audio/mpeg'
    if (!m && bytes.length >= 4) {
      if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) mime = 'audio/wav'
      else if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) mime = 'audio/ogg'
      else if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) mime = 'audio/mpeg'
      else if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) mime = 'audio/mpeg'
    }
    return { bytes: bytes, mime: mime }
  }

  function b64ToBlobUrl(b64) {
    var pack = b64ToBytes(b64)
    console.log('[PIX voz] blob', pack.mime, pack.bytes.length, 'bytes')
    return URL.createObjectURL(new Blob([pack.bytes], { type: pack.mime }))
  }

  /** Durante TTS: pausa la grabación, pero MANTIENE el stream del mic (barge-in / full-duplex). */
  function releaseMicForPlayback() {
    try {
      stopMediaListen(false)
    } catch (e) {}
    // No desconectar analyser ni matar tracks: hacen falta para detectar interrupción
  }

  function playBeep() {
    return new Promise(function (resolve) {
      try {
        var ctx = ensureAudioCtx()
        if (!ctx) return resolve(false)
        if (ctx.state === 'suspended') {
          ctx.resume().then(function () { doBeep(ctx, resolve) }).catch(function () { resolve(false) })
          return
        }
        doBeep(ctx, resolve)
      } catch (e) {
        resolve(false)
      }
    })
  }

  function doBeep(ctx, resolve) {
    try {
      var o = ctx.createOscillator()
      var g = ctx.createGain()
      o.type = 'sine'
      o.frequency.value = 880
      g.gain.value = 0.08
      o.connect(g)
      g.connect(ctx.destination)
      o.start()
      setTimeout(function () {
        try { o.stop() } catch (e) {}
        resolve(true)
      }, 55)
    } catch (e2) {
      resolve(false)
    }
  }

  function playBytesViaCtx(bytes) {
    return new Promise(function (resolve) {
      var ctx = ensureAudioCtx()
      if (!ctx || !bytes || !bytes.length) return resolve(false)
      var copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
      function go() {
        ctx.decodeAudioData(copy.slice(0), function (decoded) {
          try {
            var src = ctx.createBufferSource()
            var gain = ctx.createGain()
            gain.gain.value = 1.0
            src.buffer = decoded
            try { src.playbackRate.value = PLAYBACK_RATE } catch (ePR) {}
            src.connect(gain)
            gain.connect(ctx.destination)
            src.onended = function () {
              console.log('[PIX voz] ♪ AudioContext ended', decoded.duration.toFixed(2), 's')
              resolve(true)
            }
            src.start(0)
            state._ttsSrc = src
            console.log('[PIX voz] ▶ AudioContext', decoded.duration.toFixed(2), 's', 'rate=', PLAYBACK_RATE)
          } catch (e) {
            console.warn('[PIX voz] ctx start fail', e)
            resolve(false)
          }
        }, function (err) {
          console.warn('[PIX voz] decodeAudioData fail', err)
          resolve(false)
        })
      }
      if (ctx.state === 'suspended') {
        ctx.resume().then(go).catch(function () { resolve(false) })
      } else {
        go()
      }
    })
  }

  function playViaAudioContext(url) {
    return new Promise(function (resolve) {
      var ctx = ensureAudioCtx()
      if (!ctx) return resolve(false)
      fetch(url)
        .then(function (r) { return r.arrayBuffer() })
        .then(function (buf) {
          return playBytesViaCtx(new Uint8Array(buf))
        })
        .then(resolve)
        .catch(function (err) {
          console.warn('[PIX voz] AudioContext play fail', err)
          resolve(false)
        })
    })
  }

  function playUrl(url, expectMs) {
    return new Promise(function (resolve) {
      if (!url) return resolve(false)
      unlockAudio()
      var ctx = ensureAudioCtx()
      try {
        if (ctx && ctx.state === 'suspended') ctx.resume()
      } catch (eR) {}
      try {
        if (state.audioUrl && state.audioUrl !== url) {
          try { URL.revokeObjectURL(state.audioUrl) } catch (e) {}
        }
        state.audioUrl = url
        var audio = document.getElementById('apli-evva-audio')
        if (!audio) {
          audio = document.createElement('audio')
          audio.id = 'apli-evva-audio'
          audio.setAttribute('playsinline', 'true')
          audio.setAttribute('controls', 'true')
          audio.setAttribute('preload', 'auto')
          audio.style.cssText = 'position:fixed;left:12px;bottom:12px;width:220px;height:36px;z-index:2147483646;opacity:0.85;'
          document.body.appendChild(audio)
        }
        try {
          audio.pause()
          audio.removeAttribute('src')
        } catch (e0) {}
        audio.muted = false
        audio.defaultMuted = false
        audio.volume = 1
        try { audio.playbackRate = PLAYBACK_RATE } catch (ePR) {}
        var done = false
        function fin(ok) {
          if (done) return
          done = true
          resolve(!!ok)
        }
        audio.onended = function () {
          console.log('[PIX voz] ♪ HTMLAudio ended')
          fin(true)
        }
        audio.onerror = function () {
          console.warn('[PIX voz] HTMLAudio error', audio.error && audio.error.code)
          fin(false)
        }
        audio.onplaying = function () {
          console.log('[PIX voz] ♪ EVVA sounding (HTMLAudio) t=', (audio.duration || 0).toFixed(1), 's')
        }
        audio.src = url
        state.audio = audio

        function tryPlay() {
          var p = audio.play()
          if (p && p.then) {
            p.then(function () {
              console.log('[PIX voz] ▶ EVVA HTMLAudio play OK')
            }).catch(function (err) {
              console.warn('[PIX voz] play blocked', err && err.name, err && err.message)
              fin(false)
            })
          }
        }
        audio.oncanplaythrough = function () {
          audio.oncanplaythrough = null
          tryPlay()
        }
        try { audio.load() } catch (eL) {}
        setTimeout(function () { if (!done && audio.paused) tryPlay() }, 60)
        setTimeout(function () { if (!done && audio.paused) tryPlay() }, 300)

        var limit = Math.max(30000, expectMs || 0)
        setTimeout(function () {
          if (done) return
          try {
            if (audio && !audio.paused && !audio.ended && audio.currentTime > 0.05) {
              setTimeout(function () {
                if (!done) {
                  try { audio.pause() } catch (eP) {}
                  fin(true)
                }
              }, 25000)
              return
            }
          } catch (eT) {}
          console.warn('[PIX voz] play timeout')
          fin(false)
        }, limit)
      } catch (e2) {
        console.warn('[PIX voz] playUrl exception', e2)
        resolve(false)
      }
    })
  }

  /** Reproduce clip EVVA con mic vivo (barge-in). */
  async function playEvvaPack(pack, fallbackText, opts) {
    opts = opts || {}
    releaseMicForPlayback()
    startBargeMonitor()
    state.ttsStartedAt = Date.now()
    unlockAudio()
    try {
      var ctx = ensureAudioCtx()
      if (ctx && ctx.state === 'suspended') await ctx.resume()
    } catch (e0) {}

    // Beep solo al conectar la llamada — nunca entre frases (resta ~120ms)
    if (!opts.skipBeep && opts.forceBeep) await playBeep()

    var ok = false
    if (pack && pack.bytes && pack.bytes.length) {
      ok = await playBytesViaCtx(pack.bytes)
    }
    if (!ok && pack && pack.url) {
      ok = await playUrl(pack.url, Math.max(15000, String(fallbackText || '').length * 90))
    }
    if (!ok && pack && pack.url) {
      ok = await playViaAudioContext(pack.url)
    }
    if (!ok) {
      console.warn('[PIX voz] fallback speechSynthesis')
      ok = await playFallback(fallbackText || (pack && pack.text) || '')
    }
    console.log('[PIX voz] playEvvaPack result=', ok)
    return ok
  }

  function playFallback(text) {
    return new Promise(function (resolve) {
      var synth = window.speechSynthesis
      if (!synth || typeof window.SpeechSynthesisUtterance !== 'function') return resolve(false)
      try { synth.cancel() } catch (e) {}
      var u = new SpeechSynthesisUtterance(String(text || ''))
      u.lang = 'es-PE'
      u.rate = 1.0
      u.volume = 1
      u.pitch = 1
      try {
        var voices = synth.getVoices() || []
        var es = voices.find(function (v) { return /^es/i.test(v.lang) })
        if (es) u.voice = es
      } catch (eV) {}
      var done = false
      function fin(ok) {
        if (done) return
        done = true
        resolve(!!ok)
      }
      u.onend = function () { fin(true) }
      u.onerror = function () { fin(false) }
      console.log('[PIX voz] fallback speechSynthesis')
      synth.speak(u)
      // Algunos Chrome no disparan onend
      setTimeout(function () { fin(true) }, Math.max(4000, String(text || '').length * 80))
    })
  }

  function stopStream() {
    state.chunkQ = []
    state.prefetch = {}
    state.streamId++
  }

  function stopAudio() {
    stopStream()
    haltPlaybackOnly()
  }

  function fetchTts(text, streamId) {
    var clean = cleanChunk(text)
    if (!clean) return Promise.resolve(null)
    if (state.prefetch[clean]) return state.prefetch[clean]
    var voice = getSelectedVoice()
    console.log('[PIX voz] ▶ EVVA /tts:', clean.slice(0, 60), voice ? ('voz=' + voice) : '')
    var payload = {
      text: clean,
      emotion: 'neutral',
      speed: TTS_SPEED,
      velocidad: TTS_SPEED,
      fast: true
    }
    if (voice) {
      payload.voice = voice
      payload.voz = voice
      payload.voice_id = voice
    }
    var p = fetch(EVVA_URL + '/tts', {
      method: 'POST',
      mode: 'cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function (res) {
        if (!res.ok) throw new Error('tts ' + res.status)
        return res.json()
      })
      .then(function (data) {
        if (streamId !== state.streamId) {
          console.warn('[PIX voz] TTS descartado (stream viejo)')
          return null
        }
        if (!data || !data.audio_base64) throw new Error('sin audio')
        var decoded = b64ToBytes(data.audio_base64)
        console.log('[PIX voz] TTS ok', decoded.bytes.length, 'bytes', decoded.mime)
        return {
          text: clean,
          url: URL.createObjectURL(new Blob([decoded.bytes], { type: decoded.mime })),
          bytes: decoded.bytes,
          mime: decoded.mime
        }
      })
      .catch(function (err) {
        console.warn('[PIX voz] TTS fail', err)
        delete state.prefetch[clean]
        return { text: clean, url: null, bytes: null }
      })
    state.prefetch[clean] = p
    return p
  }

  async function drainChunkQueue(streamId) {
    if (state._drainLock) return
    state._drainLock = true
    state.speaking = true
    state.holdListen = true
    // No matar el mic: full-duplex + barge-in
    stopRec()
    releaseMicForPlayback()
    startBargeMonitor()
    state.ttsStartedAt = Date.now()
    setOrbPhase('speaking')
    setListenStatus(state.panel, 'Apli hablando… (puedes interrumpir)')
    console.log('[PIX voz] drain start stream', streamId, 'q=', state.chunkQ.length)
    var clipN = 0
    try {
    while (state.voiceOn && !state.muted && streamId === state.streamId) {
      var item = state.chunkQ.shift()
      if (!item) break
      var clean = cleanChunk(item.text)
      if (!clean) continue
        if (state.chunkQ[0]) fetchTts(state.chunkQ[0].text, streamId)
        var pack = await Promise.race([
          item.promise || fetchTts(clean, streamId),
          new Promise(function (resolve) {
            setTimeout(function () { resolve({ text: clean, url: null, bytes: null }) }, EVVA_WAIT_MS)
          })
        ])
        if (streamId !== state.streamId) break
        console.log('[PIX voz] ▶ play clip', clean.slice(0, 60))
        clipN++
        // Prefetch 2 siguientes mientras suena el actual
        if (state.chunkQ[0]) fetchTts(state.chunkQ[0].text, streamId)
        if (state.chunkQ[1]) fetchTts(state.chunkQ[1].text, streamId)
        state.ttsStartedAt = Date.now()
        await playEvvaPack(pack, clean, { skipBeep: true })
        if (streamId !== state.streamId) break
      }
    } finally {
      state._drainLock = false
    }
    if (streamId === state.streamId) {
    state.speaking = false
      state.holdListen = false
      state._speakingNow = ''
      stopBargeMonitor()
      // Solo pending si es TEXTO NUEVO (no el mismo que acabamos de decir)
      var pend = state._pendingSpeak
      state._pendingSpeak = ''
      if (pend && cleanChunk(pend) !== state.lastSpokenFull) {
        setTimeout(function () {
          if (state.voiceOn && !state.muted) speakLive(pend)
        }, 60)
        return
      }
      if (state.voiceOn && !state.muted) {
      setOrbPhase('listening')
        setListenStatus(state.panel, 'Escuchando… habla ahora')
        scheduleListen(LISTEN_GAP_MS)
    }
    } else {
      state.speaking = false
    }
    console.log('[PIX voz] drain end stream', streamId)
  }

  function enqueueChunk(text, streamId) {
    var clean = cleanChunk(text)
    if (!clean) return
    var last = state.chunkQ[state.chunkQ.length - 1]
    if (last && last.text === clean) return
    state.chunkQ.push({ text: clean, promise: fetchTts(clean, streamId) })
    drainChunkQueue(streamId)
  }

  function speakLive(fullText, opts) {
    if (!state.voiceOn || state.muted) return
    var full = String(fullText || '').trim()
    if (!full) return
    var cleaned = cleanChunk(full)
    if (!cleaned) return
    opts = opts || {}

    // ANTI-LOOP: el mismo texto NUNCA se reinicia (ni con force)
    if (cleaned === state.lastSpokenFull || cleaned === state._speakingNow) {
      console.log('[PIX voz] skip repeat:', cleaned.slice(0, 50))
      return
    }
    // Si ya habla otro texto y llega el mismo pending, ignorar
    if ((state.speaking || state.chunkQ.length) && !opts.force) {
      if (cleaned.indexOf(state.lastSpokenFull) === 0 || state.lastSpokenFull.indexOf(cleaned) === 0) {
        state._pendingSpeak = full
        return
      }
      state._pendingSpeak = full
      return
    }
    // force solo si el texto es DISTINTO (corta el audio actual)
    if ((state.speaking || state.chunkQ.length) && opts.force) {
      console.log('[PIX voz] force switch a texto nuevo')
    }

    state.lastSpokenFull = cleaned
    state._speakingNow = cleaned
    window.__apliPixLastAssistant = full
    state._pendingSpeak = ''
    state.expectReply = false
    pushCallLog('assistant', cleaned)
    setCallPhase('speaking')

    state.holdListen = true
    state._holdSince = Date.now()
    stopRec()
    stopMediaListen(false)

    try {
      if (state.audio) {
        state.audio.onended = null
        state.audio.onerror = null
        state.audio.pause()
      }
    } catch (eA) {}
    if (state.audioUrl) {
      try { URL.revokeObjectURL(state.audioUrl) } catch (eU) {}
      state.audioUrl = null
    }
    try { if (window.speechSynthesis) window.speechSynthesis.cancel() } catch (eS) {}
    try { if (state._ttsSrc) state._ttsSrc.stop() } catch (eT) {}
    state.chunkQ = []
    state.prefetch = {}
    state.streamId++
    state._drainLock = false
    state.speaking = false

    var streamId = state.streamId
    var chunks = chunkify(full)
    if (!chunks.length) {
      state.holdListen = false
      state._speakingNow = ''
      return
    }
    console.log('[PIX voz] speakLive', chunks.length, 'trozos:', cleaned.slice(0, 100))
    unlockAudio()
    // Disparar TODOS los TTS en paralelo; drain reproduce en orden
    chunks.forEach(function (c) {
      var clean = cleanChunk(c)
      if (!clean) return
      var last = state.chunkQ[state.chunkQ.length - 1]
      if (last && last.text === clean) return
      state.chunkQ.push({ text: clean, promise: fetchTts(clean, streamId) })
    })
    drainChunkQueue(streamId)
  }

  window.__apliPixOnAssistantReply = function (text) {
    try { window.__apliPixLastAssistant = String(text || '') } catch (e) {}
    if (!state.voiceOn || state.muted) {
      console.log('[PIX voz] callback IA ignorado (llamada off)')
      return
    }
    var t = String(text || '').trim()
    if (!t || t.length < 2) return
    var cleaned = cleanChunk(t)
    // Ya lo dijimos / lo estamos diciendo → no reiniciar
    if (cleaned === state.lastSpokenFull || cleaned === state._speakingNow) {
      console.log('[PIX voz] callback duplicado ignorado')
      state.expectReply = false
      return
    }
    console.log('[PIX voz] callback IA → hablo:', t.slice(0, 80))
    state.expectReply = false
    state._pendingSpeak = t
    if (state._speakDebounce) clearTimeout(state._speakDebounce)
    state._speakDebounce = setTimeout(function () {
      state._speakDebounce = null
      if (!state.voiceOn || state.muted) return
      var again = cleanChunk(state._pendingSpeak || t)
      if (again === state.lastSpokenFull || again === state._speakingNow) return
      speakLive(t, { force: false })
    }, 80)
  }

  function isStatusPhrase(text) {
    return /^(escuchando|te escucho|entendiendo|…|\.\.\.)\.?$/i.test(String(text || '').trim())
  }

  /** Whisper inventa "Gracias." / "Thank you" / "Subtitles" en silencio → bucle infinito */
  function isWhisperHallucination(text) {
    var t = String(text || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (!t) return true
    if (t.length <= 1) return true
    // frases típicas de alucinación
    if (/^(gracias|thank you|thanks|thanks for watching|thank you for watching|bye|adios|hello|hola|ok|okay|yes|no|si|uhm|um|ah|oh|mm|mhm|you|the|a|i|subtitles|subtitle|subscribe|peace|am|hmm+)$/i.test(t)) return true
    if (/^(gracias|thanks|thank you)( (por|for) (ver|watching|ver el video))?$/i.test(t)) return true
    // solo 1-2 palabras muy genéricas
    if (/^(gracias|thanks|thank you|hola|hello|ok|bye)[\s.!?]*$/i.test(String(text || '').trim())) return true
    return false
  }

  function setListenStatus(panel, msg) {
    // NUNCA escribir status en value= (se enviaba "Escuchando…" al chat)
    var input = findInput(panel)
    if (input) {
      state.statusInput = input
      if (!input.getAttribute('data-apli-ph-voice')) {
        input.setAttribute('data-apli-ph-voice', input.getAttribute('placeholder') || 'Pregunta lo que quieras...')
      }
      input.placeholder = msg || input.getAttribute('data-apli-ph-voice') || 'Pregunta lo que quieras...'
    }
    if (!state.voiceOn) return
    var m = String(msg || '')
    if (/hablando/i.test(m)) setCallPhase('speaking', m)
    else if (/entend/i.test(m) || /pensando/i.test(m)) setCallPhase('thinking', m)
    else if (/enviando/i.test(m)) setCallPhase('sending', m)
    else setCallPhase('listening', m || 'Escuchando…')
  }

  function clearListenStatus(panel) {
    var input = findInput(panel) || state.statusInput
    if (!input) return
    var ph = input.getAttribute('data-apli-ph-voice')
    if (ph) input.placeholder = ph
    // Limpiar si el value quedó con status por versiones viejas
    if (isStatusPhrase(input.value)) setReactValue(input, '')
  }

  function sendToChat(panel, text) {
    var clean = String(text || '').replace(/\s+/g, ' ').trim()
    if (!clean || isStatusPhrase(clean)) {
      console.warn('[PIX voz] bloqueado envío status:', text)
      return false
    }
    if (state.voiceOn) pushCallLog('user', clean)
    // Restaurar placeholder ANTES de buscar input (si dice "Escuchando…" el selector viejo fallaba)
    clearListenStatus(panel)

    // Camino preferido: composer-fix escribe en el input React nativo
    if (typeof window.__apliPixSendNative === 'function') {
      try {
        if (window.__apliPixSendNative(clean)) {
          console.log('[PIX voz] enviado via __apliPixSendNative:', clean)
          return true
        }
      } catch (eN) {
        console.warn('[PIX voz] SendNative fail', eN)
      }
    }

    var input = findInput(panel)
    if (!input) {
      input = document.querySelector('#apli-pix-rescue-composer input[data-apli-rescue-input]') ||
        document.querySelector('.apli-pix-pro-root input[type="text"], .apli-pix-pro-root textarea') ||
        document.querySelector('input[data-apli-ph-voice], input[data-apli-ph]')
    }
    if (!input) {
      console.warn('[PIX voz] sin input para enviar')
      return false
    }
    setReactValue(input, clean)
    var tries = 0
    function attempt() {
      tries++
      setReactValue(input, clean)
      var send = findSend(input)
      if (send && !send.disabled) {
        try { send.click() } catch (eC) {}
        console.log('[PIX voz] enviado OK:', clean)
        return
      }
      if (tries < 12) {
        setTimeout(attempt, 35)
        return
      }
      try {
        input.focus()
        var init = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }
        input.dispatchEvent(new KeyboardEvent('keydown', init))
        input.dispatchEvent(new KeyboardEvent('keypress', init))
        input.dispatchEvent(new KeyboardEvent('keyup', init))
      } catch (eE) {}
      console.warn('[PIX voz] send retry agotado, Enter:', clean)
      setTimeout(function () {
        if (state.holdListen && !state.speaking) {
          state.holdListen = false
          scheduleListen(LISTEN_GAP_MS)
        }
      }, 500)
    }
    setTimeout(attempt, 20)
    return true
  }

  function clearUtterTimer() {
    if (state.utterTimer) {
      clearTimeout(state.utterTimer)
      state.utterTimer = null
    }
  }

  function flushUtterance() {
    clearUtterTimer()
    var said = String(state.utterBuf || '').replace(/\s+/g, ' ').trim()
    state.utterBuf = ''
    state.hot = false
    if (!said || said.length < UTTER_MIN_CHARS) {
      if (state.voiceOn && !state.muted && !state.speaking) scheduleListen(LISTEN_GAP_MS)
      return
    }
    console.log('[PIX voz] envío:', said)
    state.holdListen = true
    stopRec()
    setOrbPhase('thinking')
    sendToChat(state.panel, said)
    // Si no llega respuesta por voz, liberar mic a los 12s
    setTimeout(function () {
      if (state.voiceOn && !state.speaking && state.holdListen) {
        state.holdListen = false
        scheduleListen(LISTEN_GAP_MS)
      }
    }, 12000)
  }

  function armUtterFlush() {
    clearUtterTimer()
    state.utterTimer = setTimeout(function () {
      state.utterTimer = null
      flushUtterance()
    }, UTTER_SILENCE_MS)
  }

  function stopMediaListen(full) {
    if (state.vadIv) {
      clearInterval(state.vadIv)
      state.vadIv = null
    }
    if (state.chunkTimer) {
      clearTimeout(state.chunkTimer)
      state.chunkTimer = null
    }
    try {
      if (state.mediaRec && state.mediaRec.state !== 'inactive') {
        state.mediaRec.ondataavailable = null
        state.mediaRec.onstop = null
        try { state.mediaRec.stop() } catch (e1) {}
      }
    } catch (e2) {}
    state.mediaRec = null
    state.mediaChunks = []
    state.vadSpeaking = false
    state.vadSilenceMs = 0
    state.vadSpeechMs = 0
    if (full) {
      try {
        if (state._srcNode) state._srcNode.disconnect()
      } catch (e3) {}
      state._srcNode = null
      state.analyser = null
      if (state.mediaStream) {
        try {
          state.mediaStream.getTracks().forEach(function (t) { t.stop() })
        } catch (e4) {}
        state.mediaStream = null
      }
    }
  }

  function stopRec() {
    stopMediaListen(false)
    try {
      if (state.rec) {
        state.rec.onresult = null
        state.rec.onerror = null
        state.rec.onend = null
        try { state.rec.abort() } catch (e1) {
          try { state.rec.stop() } catch (e2) {}
        }
      }
    } catch (e) {}
    state.rec = null
  }

  function scheduleListen(ms) {
    if (state.listenTimer) clearTimeout(state.listenTimer)
    state.listenTimer = setTimeout(function () {
      state.listenTimer = null
      resumeListen()
    }, ms == null ? 200 : ms)
  }

  function pickMime() {
    var types = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/mp4'
    ]
    for (var i = 0; i < types.length; i++) {
      try {
        if (window.MediaRecorder && MediaRecorder.isTypeSupported(types[i])) return types[i]
      } catch (e) {}
    }
    return ''
  }

  function ensureMicStream() {
    if (state.mediaStream && state.mediaStream.getTracks().some(function (t) { return t.readyState === 'live' })) {
      return Promise.resolve(state.mediaStream)
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return Promise.reject(new Error('no-media'))
    }
    return navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    }).then(function (stream) {
      state.mediaStream = stream
      console.log('[PIX voz] mic stream OK')
      return stream
    })
  }

  function rmsOf(analyser) {
    if (!analyser) return 0
    var buf = new Uint8Array(analyser.fftSize)
    analyser.getByteTimeDomainData(buf)
    var sum = 0
    for (var i = 0; i < buf.length; i++) {
      var v = (buf[i] - 128) / 128
      sum += v * v
    }
    return Math.sqrt(sum / buf.length)
  }

  window.__apliPixTranscribeBlob = groqTranscribe
  window.__apliPixEvvaUrl = EVVA_URL
  window.__apliPixEvvaSpeed = TTS_SPEED
  function groqTranscribe(blob) {
    var keys = GROQ_STT.slice()
    function tryKey(i) {
      if (i >= keys.length) return Promise.reject(new Error('stt-fail'))
      var fd = new FormData()
      var ext = (blob.type || '').indexOf('mp4') >= 0 ? 'mp4' : 'webm'
      fd.append('file', blob, 'pix.' + ext)
      fd.append('model', 'whisper-large-v3-turbo')
      fd.append('language', 'es')
      fd.append('response_format', 'json')
      fd.append('temperature', '0')
      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
      var to = setTimeout(function () {
        try { if (ctrl) ctrl.abort() } catch (eA) {}
      }, 7000)
      return fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + keys[i] },
        body: fd,
        signal: ctrl ? ctrl.signal : undefined
      }).then(function (res) {
        clearTimeout(to)
        if (!res.ok) {
          return res.text().then(function (t) {
            console.warn('[PIX voz] STT HTTP', res.status, String(t || '').slice(0, 120))
            return tryKey(i + 1)
          })
        }
        return res.json()
      }).then(function (data) {
        clearTimeout(to)
        if (data && typeof data.text === 'string') return data.text.trim()
        if (typeof data === 'string') return data.trim()
        return ''
      }).catch(function (err) {
        clearTimeout(to)
        console.warn('[PIX voz] STT key fail', i, err && err.message)
        return tryKey(i + 1)
      })
    }
    return tryKey(0)
  }

  function finishUtteranceFromBlob(blob, gen) {
    var hadVoice = !!state.chunkHadVoice
    var peak = state.chunkPeak || 0
    var noAnalyser = !state.analyser
    state.chunkHadVoice = false
    state.chunkPeak = 0

    // Sin analizador (AudioContext falló): confiar en tamaño del blob
    if (noAnalyser && blob && blob.size >= 2500) {
      hadVoice = true
      if (peak < CHUNK_PEAK_MIN) peak = CHUNK_PEAK_MIN
      console.log('[PIX voz] sin analyser — STT por tamaño blob', blob.size)
    }

    // Si el VAD marcó voz, SIEMPRE STT (antes peak 0.006 < 0.008 descartaba voz real)
    if (hadVoice && peak < CHUNK_PEAK_MIN) {
      peak = CHUNK_PEAK_MIN
    }

    // Sin voz real: NO Whisper (evita "Gracias." fantasma en silencio)
    if (!hadVoice) {
      console.log('[PIX voz] silencio — no STT (peak=', peak.toFixed(4), ')')
      state.holdListen = false
      state.sttBusy = false
      if (state.voiceOn && !state.muted && !state.speaking && gen === state.listenGen) {
        setListenStatus(state.panel, 'Escuchando… habla ahora')
        scheduleListen(LISTEN_GAP_MS)
      } else {
        clearListenStatus(state.panel)
      }
      return
    }

    if (!blob || blob.size < 600) {
      console.log('[PIX voz] blob muy chico', blob && blob.size)
      if (state.voiceOn && !state.muted && gen === state.listenGen) {
        setListenStatus(state.panel, 'Escuchando… habla ahora')
        scheduleListen(LISTEN_GAP_MS)
      } else {
        clearListenStatus(state.panel)
      }
      return
    }
    state.sttBusy = true
    state.holdListen = true
    state._holdSince = Date.now()
    setOrbPhase('thinking')
    setListenStatus(state.panel, 'Entendiendo…')
    console.log('[PIX voz] transcribiendo', blob.size, 'bytes peak=', peak.toFixed(4))
    var sttWatch = setTimeout(function () {
      if (!state.sttBusy) return
      console.warn('[PIX voz] STT timeout — reabro mic')
      state.sttBusy = false
      state.holdListen = false
      if (state.voiceOn && !state.muted) {
        setListenStatus(state.panel, 'Escuchando… habla ahora')
        scheduleListen(LISTEN_GAP_MS)
      }
    }, 9000)
    groqTranscribe(blob)
      .then(function (text) {
        clearTimeout(sttWatch)
        state.sttBusy = false
        var said = String(text || '').replace(/\s+/g, ' ').trim()
        if (isStatusPhrase(said) || isWhisperHallucination(said)) {
          console.log('[PIX voz] descartado (alucinación/silencio):', said)
          said = ''
        }
    if (!said || said.length < UTTER_MIN_CHARS) {
          console.log('[PIX voz] vacío tras STT — habla más fuerte')
          state.holdListen = false
          if (state.voiceOn && !state.muted && !state.speaking && gen === state.listenGen) {
            setListenStatus(state.panel, 'Escuchando… habla ahora')
            scheduleListen(LISTEN_GAP_MS)
          } else {
            clearListenStatus(state.panel)
          }
      return
    }
        console.log('[PIX voz] oí:', said)
        if (handleVoiceChangeCommand(said)) {
          state.holdListen = false
          setListenStatus(state.panel, 'Cambiando voz…')
          return
        }
        setListenStatus(state.panel, 'Enviando…')
        // Esperar burbuja NUEVA de PIX (aunque el texto sea idéntico al anterior)
        state.expectReply = true
        state.replyBaseline = cleanChunk(lastAssistantOnly(state.panel) || '')
        state.replyCountBefore = countAssistantBubbles(state.panel)
        state.lastSpokenFull = '__waiting_reply__'
        state._holdSince = Date.now()
        try { window.__apliPixLastAssistant = '' } catch (eClr) {}
        console.log('[PIX voz] esperando respuesta PIX… bubbles=', state.replyCountBefore, 'baseline=', (state.replyBaseline || '').slice(0, 40))
        var ok = sendToChat(state.panel, said)
        if (!ok) {
          state.holdListen = false
          state.expectReply = false
          setListenStatus(state.panel, 'Escuchando… habla ahora')
          if (state.voiceOn && !state.muted && gen === state.listenGen) scheduleListen(LISTEN_GAP_MS)
      return
    }
        setListenStatus(state.panel, 'PIX pensando…')
        // NO reabrir mic mientras esperamos voz de PIX (antes el watchdog a 5s mataba esto)
        setTimeout(function () {
          if (state.voiceOn && state.expectReply && !state.speaking) {
            console.warn('[PIX voz] timeout esperando respuesta — reabro mic')
            state.expectReply = false
            state.holdListen = false
            setListenStatus(state.panel, 'Escuchando… habla ahora')
            scheduleListen(LISTEN_GAP_MS)
          }
        }, 45000)
      })
      .catch(function (err) {
        clearTimeout(sttWatch)
        console.warn('[PIX voz] STT error', err)
        state.sttBusy = false
        state.holdListen = false
        if (state.voiceOn && !state.muted && gen === state.listenGen) {
          setListenStatus(state.panel, 'Escuchando… habla ahora')
          scheduleListen(LISTEN_GAP_MS)
        } else {
          clearListenStatus(state.panel)
        }
      })
  }

  function stopRecorderAndTranscribe(gen) {
    if (state.sttBusy) return
    if (state.chunkTimer) {
      clearTimeout(state.chunkTimer)
      state.chunkTimer = null
    }
    if (state.vadIv) {
      clearInterval(state.vadIv)
      state.vadIv = null
    }
    var rec = state.mediaRec
    if (!rec) {
      clearListenStatus(state.panel)
      if (state.voiceOn && !state.muted && gen === state.listenGen) scheduleListen(LISTEN_GAP_MS)
      return
    }
    state.mediaRec = null
    var chunks = state.mediaChunks.slice()
    state.mediaChunks = []
    state.vadSpeaking = false
    state.vadSilenceMs = 0
    state.vadSpeechMs = 0

    var done = false
    function seal() {
      if (done) return
      done = true
      var mime = rec.mimeType || pickMime() || 'audio/webm'
      var blob = new Blob(chunks, { type: mime })
      finishUtteranceFromBlob(blob, gen)
    }

    rec.ondataavailable = function (ev) {
      if (ev.data && ev.data.size) chunks.push(ev.data)
    }
    rec.onstop = function () { seal() }
    try {
      if (rec.state === 'recording') {
        try { rec.requestData() } catch (eR) {}
        rec.stop()
      } else {
        seal()
      }
    } catch (e) {
      seal()
    }
  }

  function beginMediaRec(stream) {
    var mime = pickMime()
    var rec
    try {
      rec = mime ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 96000 }) : new MediaRecorder(stream)
    } catch (e2) {
      try { rec = new MediaRecorder(stream) } catch (e3) { return null }
    }
    state.mediaChunks = []
    state.mediaRec = rec
    rec.ondataavailable = function (ev) {
      if (ev.data && ev.data.size) state.mediaChunks.push(ev.data)
    }
    try {
      rec.start(100)
      return rec
    } catch (e4) {
      state.mediaRec = null
      return null
    }
  }

  function startVadOnStream(stream, gen) {
    if (!state.voiceOn || state.muted || gen !== state.listenGen) return
    if (state.sttBusy) return
    // NO abortar por speaking/holdListen aquí: si PIX habla, igual cerramos el trozo con el timer

    var ctx = ensureAudioCtx()
    try {
      if (ctx && ctx.state === 'suspended') ctx.resume()
    } catch (eR) {}
    try {
      if (state._srcNode) state._srcNode.disconnect()
    } catch (e0) {}
    try {
      if (ctx) {
        var analyser = ctx.createAnalyser()
        analyser.fftSize = 2048
        var src = ctx.createMediaStreamSource(stream)
        src.connect(analyser)
        state._srcNode = src
        state.analyser = analyser
      }
    } catch (e1) {
      state.analyser = null
    }

    if (!beginMediaRec(stream)) {
      console.warn('[PIX voz] MediaRecorder no disponible')
      alert('Tu Chrome no puede grabar el mic. Actualiza Chrome y reintenta.')
      return
    }

    state.vadSpeaking = false
    state.vadSilenceMs = 0
    state.vadSpeechMs = 0
    state.chunkPeak = 0
    state.chunkHadVoice = false
        setOrbPhase('listening')
    setListenStatus(state.panel, 'Escuchando… habla ahora')
    console.log('[PIX voz] mic ON — grabando', CHUNK_MS, 'ms')

    // Corte DURO por timer
    if (state.chunkTimer) clearTimeout(state.chunkTimer)
    state.chunkTimer = setTimeout(function () {
      state.chunkTimer = null
      if (gen !== state.listenGen || !state.voiceOn) return
      console.log('[PIX voz] corte timer peak=', state.chunkPeak.toFixed(4), 'voice=', state.chunkHadVoice)
      stopRecorderAndTranscribe(gen)
    }, CHUNK_MS)

    var tickMs = 100
    state.vadIv = setInterval(function () {
      if (gen !== state.listenGen || !state.voiceOn || state.muted) return
      if (state.sttBusy) return
      // Mientras PIX/EVVA habla, no cuentes ese audio como tu voz
      if (state.speaking) return
      var level = rmsOf(state.analyser)
      if (level > state.chunkPeak) state.chunkPeak = level
      if (level >= VAD_RMS) {
        if (!state.vadSpeaking) console.log('[PIX voz] voz', level.toFixed(4))
        state.vadSpeaking = true
        state.chunkHadVoice = true
        state.vadSpeechMs += tickMs
        state.vadSilenceMs = 0
        setListenStatus(state.panel, 'Te escucho…')
      } else if (state.vadSpeaking) {
        state.vadSilenceMs += tickMs
        if (state.vadSpeechMs >= VAD_MIN_SPEECH_MS && state.vadSilenceMs >= VAD_SILENCE_MS) {
          console.log('[PIX voz] corte silencio peak=', state.chunkPeak.toFixed(4))
          stopRecorderAndTranscribe(gen)
        }
      }
    }, tickMs)
  }

  function resumeListen() {
    if (!state.voiceOn || state.muted || !state.panel) return
    // Mientras esperamos que PIX conteste, NO reabrir mic
    if (state.expectReply) return
    if (state.holdListen && !state.speaking && !state.sttBusy) {
      var held = Date.now() - (state._holdSince || 0)
      if (!state._holdSince) state._holdSince = Date.now()
      else if (held > 20000) {
        console.warn('[PIX voz] holdListen watchdog — reabro mic')
        state.holdListen = false
        state._holdSince = 0
      }
    } else if (!state.holdListen) {
      state._holdSince = 0
    }
    if (state.speaking || state.holdListen || state.chunkQ.length || state.sttBusy) return
    if (state.mediaRec && state.mediaRec.state === 'recording') return
    if (state.vadIv) return

    state.listenGen++
    var gen = state.listenGen
    stopMediaListen(false)
    setListenStatus(state.panel, 'Escuchando… habla ahora')

    ensureMicStream()
      .then(function (stream) {
        if (gen !== state.listenGen || !state.voiceOn || state.muted) return
        startVadOnStream(stream, gen)
      })
      .catch(function (err) {
        console.warn('[PIX voz] permiso mic', err)
        setListenStatus(state.panel, 'Mic denegado — permite el micrófono')
        alert('Activa el micrófono en el candado de apli-app.com (debe decir Permitir) y vuelve a tocar el teléfono de PIX.')
      })
  }

  function startReplyWatcher(panel) {
    if (state.watchIv) clearInterval(state.watchIv)
    var cur = lastAssistantOnly(panel)
    var seen = cur ? cleanChunk(cur) : ''
    if (!state.expectReply) state.lastSpokenFull = seen
    var stableTimer = null
    var pending = ''
    state.watchIv = setInterval(function () {
      if (!state.voiceOn || !state.panel || state.muted) return
      var now = lastAssistantOnly(state.panel)
      if (!now) return
      var c = cleanChunk(now)
      if (!c) return
      var count = countAssistantBubbles(state.panel)

      // Tras pregunta por voz: burbuja nueva O texto distinto → HABLAR una sola vez
      if (state.expectReply) {
        var newBubble = count > (state.replyCountBefore || 0)
        var newText = c !== (state.replyBaseline || '')
        if (!newBubble && !newText) return
        if (c === state.lastSpokenFull || c === state._speakingNow) {
          state.expectReply = false
          return
        }
        if (state.speaking || state.chunkQ.length) {
          state._pendingSpeak = now
          return
        }
        pending = now
        if (stableTimer) clearTimeout(stableTimer)
        stableTimer = setTimeout(function () {
          stableTimer = null
          if (!state.voiceOn || state.muted || !state.expectReply) return
          var finalTxt = pending
          if (!finalTxt) return
          var fc = cleanChunk(finalTxt)
          if (fc === state.lastSpokenFull || fc === state._speakingNow) {
            state.expectReply = false
            return
          }
          if (state.speaking || state.chunkQ.length) {
            state._pendingSpeak = finalTxt
          return
        }
          state.expectReply = false
          state.holdListen = true
          seen = fc
          console.log('[PIX voz] respuesta nueva → hablo (bubbles)', count, 'len=', finalTxt.length)
          setListenStatus(state.panel, 'PIX hablando…')
          speakLive(finalTxt, { force: false })
        }, REPLY_STABLE_MS)
        return
      }

      // Sin expectReply: NO volver a leer en voz alta mensajes viejos del DOM
      if (c === seen || c === state.lastSpokenFull || c === state._speakingNow) {
        return
      }
      // Solo hablar cambios de DOM si estamos esperando (ya manejado arriba)
      seen = c
      return
    }, 120)
  }

  function ensureCss() {
    var old = document.getElementById('apli-pix-inchat-voice-css')
    if (old) {
      try { old.remove() } catch (e) {}
    }
    var s = document.createElement('style')
    s.id = 'apli-pix-inchat-voice-css'
    s.textContent = [
      '[data-apli-pix-call][data-active="1"],[data-apli-pix-call-large][data-active="1"]{',
      'background:#dc2626!important;color:#fff!important;',
      'box-shadow:0 0 0 2px rgba(220,38,38,.35);}',
      '[data-apli-pix-call][data-active="1"]{border-radius:10px;}',
      '[data-apli-pix-call][data-active="1"]:hover,[data-apli-pix-call-large][data-active="1"]:hover{background:#b91c1c!important;}',
      '[data-apli-pix-call-large]{width:40px;height:40px;border-radius:12px;border:0;',
      'background:#0f172a;color:#fff;display:inline-flex;align-items:center;justify-content:center;',
      'cursor:pointer;flex-shrink:0;transition:background .15s ease;}',
      '[data-apli-pix-call-large][data-active="0"]:hover{background:#1e293b;}',
      /* Chat grande /reportes/ia — look profesional */
      'html.apli-pix-pro .max-w-5xl.mx-auto{max-width:48rem!important;}',
      'html.apli-pix-pro .max-w-4xl.mx-auto{max-width:40rem!important;}',
      'html.apli-pix-pro .max-w-3xl.mx-auto{max-width:40rem!important;}',
      'html.apli-pix-pro h1.text-2xl{font-size:1.125rem!important;font-weight:600!important;letter-spacing:-0.02em;}',
      'html.apli-pix-pro h2.text-4xl{font-size:1.5rem!important;font-weight:600!important;letter-spacing:-0.02em;}',
      'html.apli-pix-pro .shadow-2xl{box-shadow:0 1px 2px rgba(15,23,42,.06),0 8px 24px rgba(15,23,42,.06)!important;}',
      'html.apli-pix-pro .rounded-\\[28px\\],html.apli-pix-pro [class*="rounded-[28px]"]{border-radius:1rem!important;border-width:1px!important;}',
      'html.apli-pix-pro .border-2.border-primary-100{border-color:#e2e8f0!important;}',
      'html.apli-pix-pro .bg-primary-600.text-white.rounded-2xl,',
      'html.apli-pix-pro .bg-primary-600.text-white.rounded-tr-none,',
      'html.apli-pix-pro .justify-end .bg-primary-600,',
      'html.apli-pix-pro .flex-row-reverse > .bg-primary-600,',
      'html.apli-pix-pro .apli-pix-user-bubble,',
      'html.apli-pix-pro .bg-slate-900\\/55,',
      'html.apli-pix-pro .bg-slate-900.text-white{',
      'background:rgba(56,189,248,.40)!important;',
      'backdrop-filter:blur(12px)!important;-webkit-backdrop-filter:blur(12px)!important;',
      'border:1px solid rgba(125,211,252,.55)!important;box-shadow:none!important;color:#0c4a6e!important;}',
      'html.apli-pix-pro .apli-pix-user-bubble .opacity-50{color:rgba(12,74,110,.55)!important;opacity:1!important;}',
      'html.apli-pix-pro .shadow-lg.shadow-primary-500\\/10{box-shadow:none!important;}',
      'html.apli-pix-pro .justify-end .bg-primary-600 + div,',
      'html.apli-pix-pro .flex-row-reverse .bg-primary-600 ~ .w-9,',
      'html.apli-pix-pro .flex-row-reverse .w-9.bg-primary-600{background:rgba(56,189,248,.75)!important;border-color:rgba(125,211,252,.6)!important;}',
      'html.apli-pix-pro .space-y-6{row-gap:1.25rem!important;}',
      'html.apli-pix-pro .p-4.rounded-2xl{padding:0.85rem 1rem!important;}',
      'html.apli-pix-pro .grid.md\\:grid-cols-3 button{border-radius:0.75rem!important;border-color:#e2e8f0!important;}',
      'html.apli-pix-pro .w-24.h-24{width:5rem!important;height:5rem!important;}','html.apli-pix-pro-root .grid.md\\:grid-cols-3,html.apli-pix-pro .grid.md\\:grid-cols-3{display:none!important;}'
    ].join('')
    document.head.appendChild(s)
  }

  function syncProChatClass() {
    try {
      if (/\/reportes\/ia/i.test(location.pathname || '')) {
        document.documentElement.classList.add('apli-pix-pro')
      } else {
        document.documentElement.classList.remove('apli-pix-pro')
      }
    } catch (e) {}
  }

  function setOrbPhase(phase) {
    if (state.voiceOn) {
      syncPhoneIcon(true)
      setCallPhase(phase || 'listening')
      return
    }
    var b = state.panel && state.panel.querySelector('[data-apli-pix-call]')
    if (!b) return
    b.style.color = ''
    b.setAttribute('data-active', '0')
  }

  function injectOrb(panel) {
    removeOrb(panel)
  }

  function removeOrb(panel) {
    if (!panel) return
    panel.querySelectorAll('[data-apli-voice-orb],[data-apli-voice-badge]').forEach(function (el) {
      try { el.remove() } catch (e) {}
    })
  }

  function startVoice(panel) {
    if (!panel) panel = activePanel()
    if (!panel) {
      alert('Abre el chat de Apli Assistent para usar la voz.')
      return
    }
    if (state.voiceOn && state.panel === panel) {
      console.log('[PIX voz] ya activa — sigue hablando')
      if (!state.speaking && !state.holdListen && !state.sttBusy) scheduleListen(LISTEN_GAP_MS)
      syncPhoneIcon(true)
      showCallOverlay()
      return
    }
    state.voiceOn = true
    state.startedAt = Date.now()
    state.callLog = []
    window.__apliPixLiveCallActive = true
    try {
      if (typeof window.__apliPixVoiceForceStop === 'function') window.__apliPixVoiceForceStop()
    } catch (eStop) {}
    state.muted = false
    state.panel = panel
    state.hot = false
    state.utterBuf = ''
    state.holdListen = false
    state.speaking = false
    state.sttBusy = false
    clearUtterTimer()
    ensureCss()
    injectOrb(panel)
    showCallOverlay()
    warmPipeline()
    syncPhoneIcon(true)
    setOrbPhase('listening')
    startReplyWatcher(panel)
    unlockAudio()
    syncPhoneIcon(true)
    setListenStatus(panel, 'Escuchando… habla ahora')
    // Beep al conectar: confirma que el altavoz funciona
    playBeep().then(function (ok) {
      console.log('[PIX voz] beep inicio=', ok)
    })
    scheduleListen(LISTEN_GAP_MS)
    console.log('[APLI] Voz v50: interacción rápida (VAD corto + TTFT + rate 1.22).')
  }

  function stopVoice(reason) {
    // Evita el bug: un segundo toggle/click inmediato apagaba el mic al milisegundo
    var age = Date.now() - (state.startedAt || 0)
    if (state.voiceOn && age < 2500 && reason !== 'user-hangup' && reason !== 'force') {
      console.warn('[PIX voz] ignore stop temprano:', reason || '?', 't=' + age)
      return
    }
    var wasOn = !!state.voiceOn
    var panel = state.panel
    var shouldTranscript = wasOn && (reason === 'user-hangup' || reason === 'force' || reason === 'switch-panel')
    state.voiceOn = false
    window.__apliPixLiveCallActive = false
    state.holdListen = false
    state.expectReply = false
    state.hot = false
    state.utterBuf = ''
    state.sttBusy = false
    clearUtterTimer()
    if (state._speakDebounce) {
      clearTimeout(state._speakDebounce)
      state._speakDebounce = null
    }
    if (state.listenTimer) clearTimeout(state.listenTimer)
    state.listenTimer = null
    if (state.watchIv) clearInterval(state.watchIv)
    state.watchIv = null
    if (state.keepIv) {
      clearInterval(state.keepIv)
      state.keepIv = null
    }
    state.listenGen++
    stopBargeMonitor()
    stopRec()
    stopMediaListen(true)
    stopAudio()
    clearListenStatus(panel)
    removeOrb(panel)
    hideCallOverlay()
    syncPhoneIcon(false)
    if (shouldTranscript) {
      try { injectTranscriptToChat(panel) } catch (eT) {}
    }
    state.panel = null
    state.callPhase = 'idle'
    console.log('[PIX voz] detenida', reason || '')
  }

  function syncPhoneIcon(on) {
    try {
      var active = !!on
      document.querySelectorAll('[data-apli-pix-call]').forEach(function (b) {
        b.innerHTML = phoneSvg(active, 18)
        b.setAttribute('data-active', active ? '1' : '0')
        b.title = active ? 'Colgar llamada de voz' : 'Voz en vivo (en este chat)'
        b.setAttribute('aria-label', active ? 'Colgar' : 'Llamar a PIX')
        if (active) {
          b.style.color = '#fff'
          b.style.background = '#dc2626'
        } else {
          b.style.color = ''
          b.style.background = ''
        }
      })
      document.querySelectorAll('[data-apli-pix-call-large]').forEach(function (b) {
        b.innerHTML = phoneSvg(active, 20)
        b.setAttribute('data-active', active ? '1' : '0')
        b.title = active ? 'Colgar — terminar llamada' : 'Llamar a PIX'
        b.setAttribute('aria-label', active ? 'Colgar' : 'Llamar')
        b.style.background = active ? '#dc2626' : '#0f172a'
        b.style.color = '#fff'
      })
    } catch (e) {}
  }

  function toggleVoice(panel) {
    if (state.toggleLock) {
      console.warn('[PIX voz] toggle bloqueado (anti doble-clic)')
      return
    }
    state.toggleLock = true
    setTimeout(function () { state.toggleLock = false }, 500)

    var target = panel || activePanel()
    if (state.voiceOn) {
      if (!target) {
        console.warn('[PIX voz] toggle sin panel — mantengo escucha')
      return
    }
      // Colgar: botón rojo = colgar (anti doble-clic de 0.8s al activar)
      var age = Date.now() - (state.startedAt || 0)
      if (state.panel === target || !state.panel) {
        if (age < 800) {
          console.log('[PIX voz] sigue activa — habla (para colgar toca el botón rojo)')
          scheduleListen(LISTEN_GAP_MS)
          syncPhoneIcon(true)
          return
        }
        stopVoice('user-hangup')
        return
      }
      stopVoice('switch-panel')
      startVoice(target)
      return
    }
    if (!target) {
      alert('Abre el chat de PIX para usar la voz.')
      return
    }
    startVoice(target)
  }

  function phoneSvg(on, size) {
    var s = size || 18
    if (on) {
      // En llamada: teléfono tachado (colgar)
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45c.74.34 1.53.57 2.34.7a2 2 0 0 1 1.79 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.81.36 1.6.7 2.34a2 2 0 0 1-.45 2.11L8.09 9.91"/><line x1="23" y1="1" x2="1" y2="23"/></svg>'
    }
    // Libre: teléfono para llamar
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.81.36 1.6.7 2.34a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.74.34 1.53.57 2.34.7A2 2 0 0 1 22 16.92z"/></svg>'
  }

  function hasPhoneAlready(panel) {
    if (!panel) return false
    if (panel.querySelector('[data-apli-pix-call]')) return true
    var btns = panel.querySelectorAll('button[title]')
    for (var i = 0; i < btns.length; i++) {
      if (/Voz en vivo/i.test(String(btns[i].getAttribute('title') || ''))) return true
    }
    // No usar lucide-phone genérico: el classic puede tener otros Phone icons
    return false
  }

  function injectPhone(panel) {
    if (!panel) return
    // Evitar botones duplicados apilados (doble toggle = enciende y apaga)
    panel.querySelectorAll('[data-apli-pix-call]').forEach(function (el, idx) {
      if (idx > 0) {
        try { el.remove() } catch (e) {}
      }
    })
    if (hasPhoneAlready(panel) && panel.querySelector('[data-apli-pix-call]')) {
      syncPhoneIcon(!!state.voiceOn)
      return
    }
    if (hasPhoneAlready(panel) && !panel.querySelector('[data-apli-pix-call]')) {
      // Botón React nativo con title — no inyectar otro encima
      return
    }
    var header = panel.querySelector('.flex.items-center.justify-between') || panel.querySelector('[class*="border-b"]')
    var right = header && (header.querySelector('.flex.items-center.gap-2') || header.lastElementChild)
    if (!right) return
    var b = document.createElement('button')
    b.type = 'button'
    b.setAttribute('data-apli-pix-call', '1')
    b.className = 'p-1.5 hover:bg-white/10 rounded-lg transition-colors text-white/80 hover:text-white'
    b.title = 'Voz en vivo (en este chat)'
    b.innerHTML = phoneSvg(!!state.voiceOn)
    b.addEventListener('click', function (e) {
      e.preventDefault()
      e.stopPropagation()
      e.stopImmediatePropagation()
      unlockAudio()
      toggleVoice(activePanel() || panel)
      syncPhoneIcon(!!state.voiceOn)
    })
    if (right.firstChild) right.insertBefore(b, right.firstChild)
    else right.appendChild(b)
  }

  function injectChatVoiceSelect(row) {
    if (!row || row.querySelector('[data-apli-chat-voice-select]')) {
      syncVoiceSelectUi()
      return
    }
    var wrap = document.createElement('div')
    wrap.setAttribute('data-apli-chat-voice-wrap', '1')
    wrap.style.cssText = 'display:flex;align-items:center;gap:6px;flex-shrink:0;'
    var sel = document.createElement('select')
    sel.setAttribute('data-apli-voice-select', '1')
    sel.setAttribute('data-apli-chat-voice-select', '1')
    sel.title = 'Voz Evva'
    sel.setAttribute('aria-label', 'Seleccionar voz Evva')
    sel.style.cssText =
      'max-width:160px;height:40px;border-radius:12px;border:1px solid #e2e8f0;background:#fff;' +
      'padding:0 8px;font-size:12px;font-weight:600;color:#0f172a;cursor:pointer;'
    fillVoiceSelect(sel)
    sel.addEventListener('change', function () {
      var id = sel.value
      var nombre = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].textContent : id
      applyEvvaVoice(id, nombre)
    })
    wrap.appendChild(sel)
    row.appendChild(wrap)
  }

  function injectLargeVoiceBtn() {
    if (!/\/reportes\/ia/i.test(location.pathname || '')) return
    ensureCss()
    var input =
      document.querySelector('input[placeholder*="Pregunta"]') ||
      document.querySelector('#apli-pix-rescue-composer input') ||
      document.querySelector('input[data-apli-rescue-input]')
    if (!input || !input.parentElement) return
    var row = input.parentElement
    var existing = document.querySelector('[data-apli-pix-call-large]')
    if (existing) {
      syncPhoneIcon(!!state.voiceOn)
      injectChatVoiceSelect(row)
      return
    }
    var b = document.createElement('button')
    b.type = 'button'
    b.setAttribute('data-apli-pix-call-large', '1')
    b.setAttribute('data-active', state.voiceOn ? '1' : '0')
    b.title = state.voiceOn ? 'Colgar — terminar llamada' : 'Llamar a PIX'
    b.innerHTML = phoneSvg(!!state.voiceOn, 20)
    b.style.background = state.voiceOn ? '#dc2626' : '#0f172a'
    b.style.color = '#fff'
    b.addEventListener('click', function (e) {
      e.preventDefault()
      e.stopPropagation()
      e.stopImmediatePropagation()
      unlockAudio()
      toggleVoice(panelLarge() || activePanel())
      syncPhoneIcon(!!state.voiceOn)
    })
    row.appendChild(b)
    injectChatVoiceSelect(row)
    syncPhoneIcon(!!state.voiceOn)
  }

  window.__apliPixOpenLiveCall = function () {
    var p = activePanel()
    if (state.voiceOn && state.panel === p) return
    startVoice(p)
  }
  window.__apliPixCloseLiveCall = function () { stopVoice('force') }
  window.__apliPixToggleVoice = toggleVoice

  window.addEventListener('apli-pix-live-call', function () { toggleVoice(activePanel()) })

  ensureCss()
  function softBoot() {
    // No destruir la UI de llamada activa
    if (!state.voiceOn) killFullscreenOverlay()
    syncProChatClass()
    ensureCss()
    var f = panelFloating()
    if (f) injectPhone(f)
    injectLargeVoiceBtn()
    if (state.voiceOn) {
      showCallOverlay()
      setCallPhase(state.callPhase || (state.speaking ? 'speaking' : 'listening'))
    }
    if (state.voiceOn && state.panel && !state.speaking && !state.holdListen && !state.sttBusy &&
        !state.rec && !state.vadIv && !(state.mediaRec && state.mediaRec.state === 'recording')) {
      scheduleListen(LISTEN_GAP_MS)
    }
    syncPhoneIcon(!!state.voiceOn)
  }
  softBoot()
  loadEvvaVoices()
  setInterval(function () { if (!document.hidden) softBoot() }, 3000)

  console.log('[APLI] Voz v50: interacción rápida (VAD corto + TTFT + rate 1.22).')
})()
