const fs = require('fs')
const path = 'C:/Users/Marihuana/Downloads/Apli/public/assets/pix-live-call.js'
let src = fs.readFileSync(path, 'utf8')

const start = src.indexOf('  function stopRec() {')
const end = src.indexOf('  function ensureCss() {')
if (start < 0 || end < 0) {
  console.error('anchors not found', start, end)
  process.exit(1)
}

const insertRaw = `  function stopMediaListen(full) {
    if (state.vadIv) {
      clearInterval(state.vadIv)
      state.vadIv = null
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
    if (full && state.mediaStream) {
      try {
        state.mediaStream.getTracks().forEach(function (t) { t.stop() })
      } catch (e3) {}
      state.mediaStream = null
    }
  }

  function stopRec() {
    stopMediaListen(false)
    try {
      if (state.rec) {
        state.rec.onend = null
        state.rec.onerror = null
        state.rec.onresult = null
        try { state.rec.abort() } catch (eA) {
          try { state.rec.stop() } catch (eS) {}
        }
      }
    } catch (e) {}
    state.rec = null
    state.restarting = false
  }

  function scheduleListen(ms) {
    if (state.listenTimer) clearTimeout(state.listenTimer)
    state.listenTimer = setTimeout(function () {
      state.listenTimer = null
      resumeListen()
    }, ms == null ? 80 : ms)
  }

  function clearUtterTimer() {
    if (state.utterTimer) {
      clearTimeout(state.utterTimer)
      state.utterTimer = null
    }
  }

  function groqTranscribe(blob) {
    var keys = GROQ_STT_KEYS.slice()
    function tryNext() {
      if (!keys.length) return Promise.resolve(null)
      var key = keys.shift()
      var fd = new FormData()
      var ext = (blob.type || '').indexOf('mp4') >= 0 ? 'mp4' : 'webm'
      fd.append('file', blob, 'pix-voice.' + ext)
      fd.append('model', 'whisper-large-v3')
      fd.append('language', 'es')
      fd.append('response_format', 'json')
      fd.append('temperature', '0')
      return fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key },
        body: fd
      }).then(function (res) {
        if (!res.ok) {
          console.warn('[PIX voz] Whisper', res.status)
          return tryNext()
        }
        return res.json().then(function (j) {
          return String((j && j.text) || '').trim()
        })
      }).catch(function (err) {
        console.warn('[PIX voz] Whisper fail', err)
        return tryNext()
      })
    }
    return tryNext()
  }

  function ensureMicStream() {
    if (state.mediaStream && state.mediaStream.active) {
      return Promise.resolve(state.mediaStream)
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return Promise.reject(new Error('getUserMedia no disponible'))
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

  function pickRecorderMime() {
    var types = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus'
    ]
    for (var i = 0; i < types.length; i++) {
      try {
        if (window.MediaRecorder && MediaRecorder.isTypeSupported(types[i])) return types[i]
      } catch (e) {}
    }
    return ''
  }

  function finishUtteranceAndStt() {
    if (state.sttBusy || !state.voiceOn || state.muted || state.speaking) return
    var mr = state.mediaRec
    if (!mr || mr.state === 'inactive') {
      scheduleListen(200)
      return
    }
    state.sttBusy = true
    setOrbPhase('thinking')
    fillLiveInput(state.panel, 'Entendiendo…')
    var chunks = state.mediaChunks.slice()
    state.mediaChunks = []
    var mime = mr.mimeType || 'audio/webm'
    try {
      mr.ondataavailable = null
      mr.onstop = function () {
        state.mediaRec = null
        if (state.vadIv) {
          clearInterval(state.vadIv)
          state.vadIv = null
        }
        var blob = new Blob(chunks, { type: mime })
        console.log('[PIX voz] audio captura', blob.size, 'bytes')
        if (blob.size < 1200) {
          console.warn('[PIX voz] audio muy corto — reescucho')
          state.sttBusy = false
          fillLiveInput(state.panel, '')
          scheduleListen(200)
          return
        }
        groqTranscribe(blob).then(function (text) {
          state.sttBusy = false
          if (!state.voiceOn || state.muted) return
          var said = String(text || '').replace(/\\s+/g, ' ').trim()
          console.log('[PIX voz] Whisper:', said || '(vacío)')
          if (said && said.length >= UTTER_MIN_CHARS) {
            fillLiveInput(state.panel, said)
            sendToChat(state.panel, said)
          } else {
            fillLiveInput(state.panel, '')
            setOrbPhase('listening')
            scheduleListen(250)
          }
        }).catch(function () {
          state.sttBusy = false
          fillLiveInput(state.panel, '')
          scheduleListen(300)
        })
      }
      mr.stop()
    } catch (e) {
      state.sttBusy = false
      scheduleListen(300)
    }
  }

  /** Escucha real: MediaRecorder + VAD + Whisper (no depende de Web Speech). */
  function resumeListen() {
    if (!state.voiceOn || state.muted || !state.panel || state.speaking || state.chunkQ.length) return
    if (state.greeting || state.sttBusy) return
    if (state.mediaRec && state.mediaRec.state === 'recording') return

    ensureMicStream().then(function (stream) {
      if (!state.voiceOn || state.muted || state.speaking) return
      var mime = pickRecorderMime()
      var mr
      try {
        mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream)
      } catch (e) {
        console.warn('[PIX voz] MediaRecorder fail → WebSpeech', e)
        return resumeListenWebSpeech()
      }
      state.mediaRec = mr
      state.mediaChunks = []
      state.vadSpeaking = false
      state.vadSilenceMs = 0
      state.listenMode = 'whisper'

      mr.ondataavailable = function (ev) {
        if (ev.data && ev.data.size > 0) state.mediaChunks.push(ev.data)
      }
      mr.onerror = function (ev) {
        console.warn('[PIX voz] MediaRecorder error', ev)
        scheduleListen(400)
      }

      var ctx = ensureAudioCtx()
      var analyser = null
      try {
        if (ctx) {
          var srcNode = ctx.createMediaStreamSource(stream)
          analyser = ctx.createAnalyser()
          analyser.fftSize = 2048
          srcNode.connect(analyser)
          state._vadSrc = srcNode
          state._vadAnalyser = analyser
        }
      } catch (eA) {
        analyser = null
      }

      mr.start(200)
      setOrbPhase('listening')
      fillLiveInput(state.panel, '')
      console.log('[PIX voz] mic ON whisper (habla ahora)')

      if (state.vadIv) clearInterval(state.vadIv)
      var startedAt = Date.now()
      state.vadIv = setInterval(function () {
        if (!state.voiceOn || state.muted || state.speaking || state.sttBusy) return
        if (!state.mediaRec || state.mediaRec.state !== 'recording') return

        var loud = false
        if (analyser) {
          var data = new Uint8Array(analyser.fftSize)
          analyser.getByteTimeDomainData(data)
          var sum = 0
          for (var i = 0; i < data.length; i++) {
            var v = (data[i] - 128) / 128
            sum += v * v
          }
          var rms = Math.sqrt(sum / data.length)
          loud = rms > VAD_RMS
        } else if (Date.now() - startedAt > 3500 && state.mediaChunks.length) {
          finishUtteranceAndStt()
          return
        }

        if (loud) {
          if (!state.vadSpeaking) {
            state.vadSpeaking = true
            console.log('[PIX voz] voz detectada')
            fillLiveInput(state.panel, 'Escuchando…')
          }
          state.vadSilenceMs = 0
          setOrbPhase('listening')
        } else if (state.vadSpeaking) {
          state.vadSilenceMs += 100
          if (state.vadSilenceMs >= UTTER_SILENCE_MS) {
            console.log('[PIX voz] silencio → Whisper')
            finishUtteranceAndStt()
          }
        } else if (Date.now() - startedAt > 45000) {
          try { mr.stop() } catch (eR) {}
          state.mediaRec = null
          scheduleListen(100)
        }
      }, 100)
    }).catch(function (err) {
      console.warn('[PIX voz] permiso mic falló → WebSpeech', err)
      resumeListenWebSpeech()
    })
  }

  function flushUtterance() {
    clearUtterTimer()
    var said = String(state.utterBuf || '').replace(/\\s+/g, ' ').trim()
    state.utterBuf = ''
    state.interim = ''
    state.hot = false
    if (!said || said.length < UTTER_MIN_CHARS) {
      if (state.voiceOn && !state.muted && !state.speaking) scheduleListen(120)
      return
    }
    if (IS_MOBILE && said.length < 6 && !/\\s/.test(said) && !/[áéíóúñ¿?¡!]/i.test(said)) {
      if (state.voiceOn && !state.muted && !state.speaking) scheduleListen(120)
      return
    }
    try {
      if (state.rec) {
        state.rec.onresult = null
        state.rec.onend = null
        state.rec.stop()
      }
    } catch (e) {}
    state.rec = null
    setOrbPhase('thinking')
    console.log('[PIX voz] envío frase completa:', said)
    sendToChat(state.panel, said)
  }

  function armUtterFlush() {
    clearUtterTimer()
    state.utterTimer = setTimeout(function () {
      state.utterTimer = null
      flushUtterance()
    }, UTTER_SILENCE_MS)
  }

  function resumeListenWebSpeech() {
    if (!state.voiceOn || state.muted || !state.panel || state.speaking || state.chunkQ.length) return
    if (state.greeting) return
    if (!Rec) {
      alert('Permite el micrófono en el candado del navegador y vuelve a activar VOZ EN VIVO.')
      return
    }
    state.restarting = false
    state.listenMode = 'webspeech'
    try {
      var rec = new Rec()
      rec.lang = 'es-PE'
      rec.interimResults = true
      rec.continuous = true
      rec.maxAlternatives = 1
      state.utterBuf = ''
      rec.onstart = function () {
        setOrbPhase('listening')
        console.log('[PIX voz] mic ON webspeech')
      }
      rec.onresult = function (ev) {
        var interim = ''
        var newFinals = ''
        for (var i = ev.resultIndex; i < ev.results.length; i++) {
          var piece = String(ev.results[i][0].transcript || '')
          if (ev.results[i].isFinal) newFinals += piece
          else interim += piece
        }
        if (newFinals) {
          state.utterBuf = String(state.utterBuf || '')
          if (state.utterBuf && !/\\s$/.test(state.utterBuf) && !/^\\s/.test(newFinals)) state.utterBuf += ' '
          state.utterBuf += newFinals
          state.utterBuf = state.utterBuf.replace(/\\s+/g, ' ').trim()
        }
        var live = String((state.utterBuf || '') + (interim ? (' ' + interim) : '')).replace(/\\s+/g, ' ').trim()
        if (!live) return
        fillLiveInput(state.panel, live)
        if (state.utterBuf && String(state.utterBuf).trim().length >= UTTER_MIN_CHARS) armUtterFlush()
      }
      rec.onerror = function (ev) {
        console.warn('[PIX voz] webspeech error:', ev && ev.error)
        if (state.voiceOn && !state.muted && !state.speaking) scheduleListen(400)
      }
      rec.onend = function () {
        if (!state.voiceOn || state.muted || state.speaking) return
        if (state.utterBuf && String(state.utterBuf).trim()) {
          armUtterFlush()
          return
        }
        scheduleListen(200)
      }
      state.rec = rec
      rec.start()
    } catch (e) {
      console.warn('[PIX voz] webspeech start fail', e)
      scheduleListen(500)
    }
  }

`

const insert = insertRaw.replace(/\\\\s/g, '\\s')

src = src.slice(0, start) + insert + src.slice(end)
fs.writeFileSync(path, src)
console.log('patched listen block', insert.length, 'chars')
