import fs from 'fs'

const p = 'C:/Users/Marihuana/Downloads/Apli/public/assets/pix-live-call.js'
let s = fs.readFileSync(p, 'utf8')

// Fix silence constant name if missing
if (!s.includes('UTTER_SILENCE_MS')) {
  s = s.replace(
    'var UTTER_MIN_CHARS = IS_MOBILE ? 4 : 2',
    `var UTTER_SILENCE_MS = IS_MOBILE ? 1400 : 700
  var UTTER_MIN_CHARS = IS_MOBILE ? 4 : 2`
  )
}

// Add utterBuf / utterTimer to state
if (!s.includes('utterBuf:')) {
  s = s.replace(
    'interim: \'\',\n    pipelineReady: false',
    `interim: '',
    utterBuf: '',
    utterTimer: null,
    pipelineReady: false`
  )
}

const start = s.indexOf('  function scheduleListen(ms) {')
const end = s.indexOf('  function ensureCss() {')
if (start < 0 || end < 0) {
  console.error('markers not found', start, end)
  process.exit(1)
}

const next = `  function scheduleListen(ms) {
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
    // Evitar basura de 1 sílaba en móvil ("y", "eh")
    if (IS_MOBILE && said.length < 6 && !/\\s/.test(said) && !/[áéíóúñ¿?¡!]/i.test(said)) {
      console.log('[PIX voz] fragmento corto ignorado:', said)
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
    pingEvva()
    console.log('[PIX voz] envío frase completa' + (IS_MOBILE ? ' (móvil)' : '') + ':', said)
    sendToChat(state.panel, said)
  }

  function armUtterFlush() {
    clearUtterTimer()
    state.utterTimer = setTimeout(function () {
      state.utterTimer = null
      flushUtterance()
    }, UTTER_SILENCE_MS)
  }

  /**
   * Mic EN VIVO.
   * En móvil Chrome suelta finals por palabra ("cuánto","y"):
   * acumulamos y solo enviamos tras silencio (NO al primer final).
   */
  function resumeListen() {
    if (!state.voiceOn || state.muted || !state.panel || state.speaking || state.chunkQ.length) return
    if (!Rec || state.restarting) return
    state.restarting = true
    stopRec()
    try {
      var rec = new Rec()
      rec.lang = 'es-PE'
      rec.interimResults = true
      // continuous=true en móvil corta mal
      rec.continuous = !IS_MOBILE
      rec.maxAlternatives = 1
      state.interim = ''
      state.hot = false
      rec.onstart = function () {
        state.restarting = false
        setOrbPhase('listening')
        pingEvva()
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
          if (state.utterBuf && !/\\s$/.test(state.utterBuf) && !/^\\s/.test(newFinals)) {
            state.utterBuf += ' '
          }
          state.utterBuf += newFinals
          state.utterBuf = state.utterBuf.replace(/\\s+/g, ' ').trim()
        }
        var live = String((state.utterBuf || '') + (interim ? (' ' + interim) : '')).replace(/\\s+/g, ' ').trim()
        if (!live) return

        if (!state.hot) {
          state.hot = true
          pingEvva()
          unlockAudio()
          console.log('[PIX voz] 1a letra — pipeline trabajando' + (IS_MOBILE ? ' [móvil]' : ''))
        }
        state.interim = live
        fillLiveInput(state.panel, live)
        setOrbPhase('listening')

        // NO enviar al primer final: esperar silencio
        if (state.utterBuf && String(state.utterBuf).trim().length >= UTTER_MIN_CHARS) {
          armUtterFlush()
        }
      }
      rec.onerror = function (ev) {
        state.restarting = false
        var err = ev && ev.error
        if (err === 'no-speech' && state.utterBuf && String(state.utterBuf).trim().length >= UTTER_MIN_CHARS) {
          armUtterFlush()
          return
        }
        if (state.voiceOn && !state.muted && !state.speaking) {
          scheduleListen(err === 'no-speech' ? 150 : 300)
        }
      }
      rec.onend = function () {
        state.restarting = false
        if (!state.voiceOn || state.muted || state.speaking) return
        if (state.utterBuf && String(state.utterBuf).trim()) {
          armUtterFlush()
          scheduleListen(IS_MOBILE ? 220 : 80)
          return
        }
        if (!state.chunkQ.length) scheduleListen(IS_MOBILE ? 220 : 80)
      }
      state.rec = rec
      rec.start()
    } catch (e) {
      state.restarting = false
      scheduleListen(300)
    }
  }

`

s = s.slice(0, start) + next + s.slice(end)

// Clear utter buffer on start/stop voice
s = s.replace(
  'state.hot = false\n    state.interim = \'\'\n    injectOrb(panel)',
  `state.hot = false
    state.interim = ''
    state.utterBuf = ''
    clearUtterTimer()
    injectOrb(panel)`
)
s = s.replace(
  'state.hot = false\n    state.interim = \'\'\n    if (state.listenTimer)',
  `state.hot = false
    state.interim = ''
    state.utterBuf = ''
    clearUtterTimer()
    if (state.listenTimer)`
)

s = s.replace(/Voz v1[0-3]/g, 'Voz v14')
s = s.replace(/__apliPixLiveCallV1[0-3]/g, '__apliPixLiveCallV14')
s = s.replace(
  /console\.log\('\[APLI\] Voz v1[^\']*'\)/,
  "console.log('[APLI] Voz v14: móvil acumula frase completa (no corta por palabra).')"
)

fs.writeFileSync(p, s)
console.log({
  mobile: s.includes('IS_MOBILE'),
  silence: s.includes('UTTER_SILENCE_MS'),
  flush: s.includes('flushUtterance'),
  continuousOff: s.includes('rec.continuous = !IS_MOBILE'),
  utterBuf: s.includes('utterBuf:'),
  v14: s.includes('__apliPixLiveCallV14'),
})
