import fs from 'fs'

const p = 'C:/Users/Marihuana/Downloads/Apli/public/assets/pix-live-call.js'
let s = fs.readFileSync(p, 'utf8')

const resumeStart = s.indexOf('function resumeListen()')
const ensureStart = s.indexOf('function ensureCss()')
if (resumeStart < 0 || ensureStart < 0) {
  console.error('miss resume/ensure', resumeStart, ensureStart)
  process.exit(1)
}

const schedStart = s.lastIndexOf('function scheduleListen(', resumeStart)
const from = schedStart >= 0 ? schedStart : resumeStart

const newResume = `function scheduleListen(ms) {
    if (state.listenTimer) clearTimeout(state.listenTimer)
    state.listenTimer = setTimeout(function () {
      state.listenTimer = null
      resumeListen()
    }, ms == null ? 80 : ms)
  }

  function resumeListen() {
    if (!state.voiceOn || state.muted || !state.panel || state.speaking || state.chunkQ.length) return
    if (!Rec || state.restarting) return
    state.restarting = true
    stopRec()
    try {
      var rec = new Rec()
      rec.lang = 'es-PE'
      rec.interimResults = true
      rec.continuous = true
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
        var finalTxt = ''
        for (var i = 0; i < ev.results.length; i++) {
          var piece = ev.results[i][0].transcript || ''
          if (ev.results[i].isFinal) finalTxt += piece
          else interim += piece
        }
        var live = String(finalTxt || interim || '').trim()
        if (!live) return
        // DESDE LA PRIMERA LETRA: todo trabajando
        if (!state.hot) {
          state.hot = true
          pingEvva()
          unlockAudio()
          console.log('[PIX voz] 1a letra — pipeline trabajando')
        }
        state.interim = live
        fillLiveInput(state.panel, live)
        setOrbPhase('thinking')
        if (finalTxt && String(finalTxt).trim()) {
          var said = String(finalTxt).trim()
          state.interim = ''
          state.hot = false
          try { rec.onresult = null; rec.onend = null; rec.stop() } catch (e) {}
          state.rec = null
          setOrbPhase('thinking')
          pingEvva()
          sendToChat(state.panel, said)
        }
      }
      rec.onerror = function (ev) {
        state.restarting = false
        var err = ev && ev.error
        if (state.voiceOn && !state.muted && !state.speaking) scheduleListen(err === 'no-speech' ? 120 : 280)
      }
      rec.onend = function () {
        state.restarting = false
        if (state.voiceOn && !state.muted && !state.speaking && !state.chunkQ.length) scheduleListen(80)
      }
      state.rec = rec
      rec.start()
    } catch (e) {
      state.restarting = false
      scheduleListen(300)
    }
  }

  `

s = s.slice(0, from) + newResume + s.slice(ensureStart)

// startVoice: warmPipeline + listen inmediato
s = s.replace(
  `unlockAudio()
    state.voiceOn = true
    state.muted = false
    state.panel = panel
    injectOrb(panel)
    pingEvva()
    setOrbPhase('listening')
    startReplyWatcher(panel)
    scheduleListen(200)
    console.log('[APLI] Voz v10: TTS en tiempo real (trozos mientras PIX escribe)')`,
  `state.voiceOn = true
    state.muted = false
    state.panel = panel
    state.hot = false
    state.interim = ''
    injectOrb(panel)
    warmPipeline()
    setOrbPhase('listening')
    startReplyWatcher(panel)
    scheduleListen(0)
    console.log('[APLI] Voz v11: desde la 1a letra todo conectado')`
)

// stopVoice: clear keepIv
s = s.replace(
  `function stopVoice() {
    state.voiceOn = false
    state.restarting = false
    if (state.listenTimer) clearTimeout(state.listenTimer)
    state.listenTimer = null
    if (state.watchIv) clearInterval(state.watchIv)
    state.watchIv = null
    stopRec()
    stopAudio()
    removeOrb(state.panel)
    state.panel = null
  }`,
  `function stopVoice() {
    state.voiceOn = false
    state.restarting = false
    state.hot = false
    state.interim = ''
    if (state.listenTimer) clearTimeout(state.listenTimer)
    state.listenTimer = null
    if (state.watchIv) clearInterval(state.watchIv)
    state.watchIv = null
    if (state.keepIv) { clearInterval(state.keepIv); state.keepIv = null }
    stopRec()
    stopAudio()
    removeOrb(state.panel)
    state.panel = null
  }`
)

// keepalive more aggressive
s = s.replace(', 20000)', ', 12000)')

// rename fillLiveInput if only fillLiveInput exists as fillLiveInput
if (!s.includes('function fillLiveInput') && s.includes('function fillLiveInput')) {
  // noop
}
if (!s.includes('function fillLiveInput')) {
  // alias if older name
  if (s.includes('function fillLiveInput')) {
    s = s.replace('function fillLiveInput', 'function fillLiveInput')
  } else if (s.includes('function fillLiveInput')) {
    /* already */
  } else if (s.includes('fillLiveInput(') && !s.includes('function fillLiveInput')) {
    s = s.replace(
      'function unlockAudio()',
      `function fillLiveInput(panel, text) {
    var input = findInput(panel)
    if (!input) return
    setReactValue(input, text)
  }

  function unlockAudio()`
    )
  }
}

// Ensure fillLiveInput exists (file may call fillLiveInput)
if (s.includes('fillLiveInput(') && !s.includes('function fillLiveInput')) {
  s = s.replace(
    'function unlockAudio()',
    `function fillLiveInput(panel, text) {
    var input = findInput(panel)
    if (!input) return
    setReactValue(input, text)
  }

  function unlockAudio()`
  )
}

// Map fillLiveInput -> fillLiveInput if needed
if (s.includes('function fillLiveInput') && s.includes('fillLiveInput(')) {
  s = s.replace(/fillLiveInput\(/g, 'fillLiveInput(')
}

s = s.replace(/Voz v10/g, 'Voz v11')
s = s.replace(/__apliPixLiveCallV10/g, '__apliPixLiveCallV11')
s = s.replace(/__apliPixLiveCallV11 = true\n  window.__apliPixLiveCall = true/, '__apliPixLiveCallV11 = true\n  window.__apliPixLiveCall = true')

fs.writeFileSync(p, s)
console.log('OK patched live-from-first-letter')
console.log('has warmPipeline', s.includes('warmPipeline()'))
console.log('has interimResults true', s.includes('interimResults = true'))
console.log('has fillLiveInput fn', s.includes('function fillLiveInput'))
console.log('scheduleListen(0)', s.includes('scheduleListen(0)'))
