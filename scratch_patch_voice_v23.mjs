import fs from 'fs'

const path = 'public/assets/pix-live-call.js'
let s = fs.readFileSync(path, 'utf8')

s = s.replaceAll('__apliPixLiveCallV22', '__apliPixLiveCallV23')
s = s.replaceAll('Voz v22', 'Voz v23')

s = s.replace(
  ` * Hablar → SpeechRecognition → PIX → EVVA /tts (HTMLAudio) → volver a escuchar.
 * Sin Whisper / PTT / VAD.`,
  ` * Hablar → mic real (MediaRecorder + Whisper) → PIX → EVVA → volver a escuchar.
 * Sin círculo / PTT. Web Speech solo como respaldo visual.`
)

s = s.replace(
  `var Rec = window.SpeechRecognition || window.webkitSpeechRecognition

  var state = {`,
  `var Rec = window.SpeechRecognition || window.webkitSpeechRecognition
  var GROQ_STT = [
    '',
    '',
    ''
  ]
  var VAD_RMS = 0.02
  var VAD_SILENCE_MS = IS_MOBILE ? 1100 : 850
  var VAD_MIN_SPEECH_MS = 250

  var state = {`
)

s = s.replace(
  `    utterTimer: null,
    _ctx: null
  }`,
  `    utterTimer: null,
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
    _srcNode: null
  }`
)

const startMarker = '  function stopRec() {'
const endMarker = '  function startReplyWatcher(panel) {'
const start = s.indexOf(startMarker)
const end = s.indexOf(endMarker)
if (start < 0 || end < 0) {
  console.error('markers not found', start, end)
  process.exit(1)
}

const insert = `  function stopMediaListen(full) {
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
      return fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + keys[i] },
        body: fd
      }).then(function (res) {
        if (!res.ok) {
          return res.text().then(function () { return tryKey(i + 1) })
        }
        return res.json()
      }).then(function (data) {
        if (data && typeof data.text === 'string') return data.text.trim()
        if (typeof data === 'string') return data.trim()
        return ''
      }).catch(function () {
        return tryKey(i + 1)
      })
    }
    return tryKey(0)
  }

  function finishUtteranceFromBlob(blob, gen) {
    if (!blob || blob.size < 1200) {
      if (state.voiceOn && !state.muted && gen === state.listenGen) scheduleListen(200)
      return
    }
    state.sttBusy = true
    state.holdListen = true
    setOrbPhase('thinking')
    fillLiveInput(state.panel, '…')
    console.log('[PIX voz] transcribiendo', blob.size, 'bytes')
    groqTranscribe(blob)
      .then(function (text) {
        state.sttBusy = false
        var said = String(text || '').replace(/\\s+/g, ' ').trim()
        // filtrar basura típica de Whisper en silencio
        if (/^(gracias|thank you|thanks|you|subtitles?|subscribe|\\.|\\.\\.\\.)+$/i.test(said)) said = ''
        if (!said || said.length < UTTER_MIN_CHARS) {
          console.log('[PIX voz] vacío tras STT')
          state.holdListen = false
          if (state.voiceOn && !state.muted && gen === state.listenGen) scheduleListen(250)
          return
        }
        console.log('[PIX voz] oí:', said)
        fillLiveInput(state.panel, said)
        sendToChat(state.panel, said)
        setTimeout(function () {
          if (state.voiceOn && !state.speaking && state.holdListen) {
            state.holdListen = false
            scheduleListen(200)
          }
        }, 14000)
      })
      .catch(function (err) {
        console.warn('[PIX voz] STT error', err)
        state.sttBusy = false
        state.holdListen = false
        if (state.voiceOn && !state.muted && gen === state.listenGen) scheduleListen(400)
      })
  }

  function stopRecorderAndTranscribe(gen) {
    var rec = state.mediaRec
    if (!rec) {
      if (state.voiceOn && !state.muted && gen === state.listenGen) scheduleListen(200)
      return
    }
    state.mediaRec = null
    if (state.vadIv) {
      clearInterval(state.vadIv)
      state.vadIv = null
    }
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
      if (rec.state !== 'inactive') rec.stop()
      else seal()
    } catch (e) {
      seal()
    }
  }

  function startVadOnStream(stream, gen) {
    if (!state.voiceOn || state.muted || gen !== state.listenGen) return
    if (state.speaking || state.holdListen || state.sttBusy) return

    var ctx = ensureAudioCtx()
    try {
      if (state._srcNode) state._srcNode.disconnect()
    } catch (e0) {}
    var analyser = null
    try {
      if (ctx) {
        analyser = ctx.createAnalyser()
        analyser.fftSize = 2048
        var src = ctx.createMediaStreamSource(stream)
        src.connect(analyser)
        state._srcNode = src
        state.analyser = analyser
      }
    } catch (e1) {
      console.warn('[PIX voz] analyser fail', e1)
    }

    var mime = pickMime()
    var rec
    try {
      rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream)
    } catch (e2) {
      console.warn('[PIX voz] MediaRecorder fail', e2)
      scheduleListen(800)
      return
    }

    state.mediaChunks = []
    state.mediaRec = rec
    state.vadSpeaking = false
    state.vadSilenceMs = 0
    state.vadSpeechMs = 0
    rec.ondataavailable = function (ev) {
      if (ev.data && ev.data.size) state.mediaChunks.push(ev.data)
    }
    try {
      rec.start(250)
    } catch (e3) {
      console.warn('[PIX voz] rec.start fail', e3)
      scheduleListen(600)
      return
    }

    setOrbPhase('listening')
    console.log('[PIX voz] mic ON — habla ahora')

    var tickMs = 100
    state.vadIv = setInterval(function () {
      if (gen !== state.listenGen || !state.voiceOn || state.muted || state.speaking || state.holdListen) {
        stopMediaListen(false)
        return
      }
      var level = rmsOf(state.analyser)
      if (level >= VAD_RMS) {
        if (!state.vadSpeaking) {
          state.vadSpeaking = true
          console.log('[PIX voz] voz detectada', level.toFixed(3))
        }
        state.vadSpeechMs += tickMs
        state.vadSilenceMs = 0
        if (state.panel) {
          var dots = state.vadSpeechMs > 900 ? 'Te escucho…' : '…'
          fillLiveInput(state.panel, dots)
        }
      } else if (state.vadSpeaking) {
        state.vadSilenceMs += tickMs
        if (state.vadSpeechMs >= VAD_MIN_SPEECH_MS && state.vadSilenceMs >= VAD_SILENCE_MS) {
          console.log('[PIX voz] fin de frase')
          stopRecorderAndTranscribe(gen)
        }
      }
    }, tickMs)
  }

  function resumeListen() {
    if (!state.voiceOn || state.muted || !state.panel) return
    if (state.speaking || state.holdListen || state.chunkQ.length || state.sttBusy) return
    if (state.mediaRec && state.mediaRec.state === 'recording') return
    if (state.vadIv) return

    state.listenGen++
    var gen = state.listenGen
    stopMediaListen(false)

    ensureMicStream()
      .then(function (stream) {
        if (gen !== state.listenGen || !state.voiceOn || state.muted) return
        startVadOnStream(stream, gen)
      })
      .catch(function (err) {
        console.warn('[PIX voz] permiso mic', err)
        alert('Activa el micrófono en el candado de apli-app.com (debe decir Permitir) y vuelve a tocar el teléfono de PIX.')
      })
  }

`
s = s.slice(0, start) + insert + s.slice(end)

// startVoice: use scheduleListen directly, no askMicPermission that kills stream
s = s.replace(
  `    unlockAudio()
    askMicPermission()
      .then(function () { scheduleListen(350) })
      .catch(function () {
        scheduleListen(450)
      })
    console.log('[APLI] Voz v23: habla → React state → PIX → EVVA.')`,
  `    unlockAudio()
    scheduleListen(200)
    console.log('[APLI] Voz v23: mic real → Whisper → PIX → EVVA.')`
)

// stopVoice: full media cleanup
s = s.replace(
  `    stopRec()
    stopAudio()
    removeOrb(state.panel)`,
  `    state.listenGen++
    stopRec()
    stopMediaListen(true)
    stopAudio()
    removeOrb(state.panel)`
)

// softBoot: also check mediaRec/vad
s = s.replace(
  `    if (state.voiceOn && state.panel && !state.speaking && !state.holdListen && !state.rec) {
      scheduleListen(150)
    }`,
  `    if (state.voiceOn && state.panel && !state.speaking && !state.holdListen && !state.sttBusy &&
        !state.rec && !state.vadIv && !(state.mediaRec && state.mediaRec.state === 'recording')) {
      scheduleListen(150)
    }`
)

// drainChunkQueue already calls scheduleListen after speak — good
// also stop media when speaking starts — drainChunkQueue calls stopRec which now stops media

fs.writeFileSync(path, s)
try {
  new Function(s)
  console.log('SYNTAX_OK')
} catch (e) {
  console.error('SYNTAX_ERR', e.message)
  process.exit(1)
}
console.log('has groq', s.includes('GROQ_STT'))
console.log('has vad', s.includes('startVadOnStream'))
console.log('no askMic', !s.includes('function askMicPermission'))
console.log('v23', s.includes('__apliPixLiveCallV23'))
