const fs = require('fs')
const path = 'C:/Users/Marihuana/Downloads/Apli/public/assets/pix-live-call.js'
let src = fs.readFileSync(path, 'utf8')

// Replace resumeListen (VAD auto) with PTT-ready ensureMic
const a = src.indexOf('  /** Escucha real: MediaRecorder + VAD + Whisper (no depende de Web Speech). */')
const b = src.indexOf('  function flushUtterance() {')
if (a < 0 || b < 0) {
  console.error('resumeListen anchors missing', a, b)
  process.exit(1)
}

const resumePtt = `  function setBadge(text) {
    var el = state.panel && state.panel.querySelector('[data-apli-voice-badge]')
    if (el) el.textContent = text || 'VOZ EN VIVO'
  }

  function startPttRecord() {
    if (!state.voiceOn || state.muted || state.speaking || state.sttBusy || state.playingOut) return
    if (state.pttRecording) return
    unlockAudio()
    ensureMicStream().then(function (stream) {
      if (!state.voiceOn || state.muted || state.speaking) return
      // Cortar grabación previa
      try {
        if (state.mediaRec && state.mediaRec.state !== 'inactive') {
          state.mediaRec.ondataavailable = null
          state.mediaRec.onstop = null
          state.mediaRec.stop()
        }
      } catch (e0) {}
      var mime = pickRecorderMime()
      var mr
      try {
        mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream)
      } catch (e) {
        console.warn('[PIX voz] MediaRecorder fail', e)
        alert('No se pudo grabar el micrófono. Prueba Chrome y permite el mic.')
        return
      }
      state.mediaRec = mr
      state.mediaChunks = []
      state.pttRecording = true
      state.pttStartedAt = Date.now()
      mr.ondataavailable = function (ev) {
        if (ev.data && ev.data.size > 0) state.mediaChunks.push(ev.data)
      }
      mr.start(100)
      setOrbPhase('listening')
      setBadge('GRABANDO… suelta')
      fillLiveInput(state.panel, 'Grabando… habla ahora')
      console.log('[PIX voz] PTT grabando')
    }).catch(function (err) {
      console.warn('[PIX voz] mic permiso', err)
      alert('Permite el micrófono (candado de apli-app.com → Micrófono → Permitir) y vuelve a intentarlo.')
    })
  }

  function stopPttRecord() {
    if (!state.pttRecording) return
    state.pttRecording = false
    var elapsed = Date.now() - (state.pttStartedAt || 0)
    console.log('[PIX voz] PTT suelto', elapsed + 'ms')
    if (elapsed < 350) {
      // click muy corto: cancelar
      try {
        if (state.mediaRec && state.mediaRec.state !== 'inactive') {
          state.mediaRec.ondataavailable = null
          state.mediaRec.onstop = function () {
            state.mediaRec = null
            state.mediaChunks = []
            setBadge('MANTÉN EL CÍRCULO')
            fillLiveInput(state.panel, '')
          }
          state.mediaRec.stop()
        }
      } catch (e) {}
      return
    }
    setBadge('ENTENDIENDO…')
    finishUtteranceAndStt()
  }

  /** Modo PTT: mic listo; graba solo al mantener el círculo / Space. */
  function resumeListen() {
    if (!state.voiceOn || state.muted || !state.panel || state.speaking || state.chunkQ.length) return
    if (state.greeting || state.sttBusy || state.pttRecording) return
    ensureMicStream().then(function () {
      if (!state.voiceOn) return
      setOrbPhase('listening')
      setBadge('MANTÉN EL CÍRCULO')
      fillLiveInput(state.panel, '')
      console.log('[PIX voz] listo PTT — mantén el círculo azul y habla, luego suelta')
    }).catch(function (err) {
      console.warn('[PIX voz] permiso mic falló → WebSpeech', err)
      resumeListenWebSpeech()
    })
  }

`

src = src.slice(0, a) + resumePtt + src.slice(b)

// Replace injectOrb for PTT bindings
const ia = src.indexOf('  function injectOrb(panel) {')
const ib = src.indexOf('  function removeOrb(panel) {')
if (ia < 0 || ib < 0) {
  console.error('orb anchors missing')
  process.exit(1)
}

const orbFn = `  function injectOrb(panel) {
    if (!panel) return
    ensureCss()
    var pos = window.getComputedStyle(panel).position
    if (pos !== 'fixed' && pos !== 'absolute' && pos !== 'sticky') panel.style.position = 'relative'
    if (!panel.querySelector('[data-apli-voice-badge]')) {
      var badge = document.createElement('div')
      badge.setAttribute('data-apli-voice-badge', '1')
      badge.textContent = 'MANTÉN EL CÍRCULO'
      panel.appendChild(badge)
    }
    var orb = panel.querySelector('[data-apli-voice-orb]')
    if (!orb) {
      orb = document.createElement('button')
      orb.type = 'button'
      orb.setAttribute('data-apli-voice-orb', '1')
      orb.setAttribute('data-phase', 'idle')
      orb.title = 'Mantén pulsado para hablar'
      panel.appendChild(orb)
    }
    if (orb.getAttribute('data-apli-ptt') === '1') return
    orb.setAttribute('data-apli-ptt', '1')
    function down(e) {
      e.preventDefault()
      e.stopPropagation()
      startPttRecord()
    }
    function up(e) {
      e.preventDefault()
      e.stopPropagation()
      stopPttRecord()
    }
    orb.addEventListener('pointerdown', down)
    orb.addEventListener('pointerup', up)
    orb.addEventListener('pointercancel', up)
    orb.addEventListener('lostpointercapture', up)
  }

  function bindPttKeys() {
    if (window.__apliPixPttKeys) return
    window.__apliPixPttKeys = true
    window.addEventListener('keydown', function (e) {
      if (!state.voiceOn || state.muted) return
      if (e.code !== 'Space' || e.repeat) return
      var tag = (e.target && e.target.tagName) || ''
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      e.preventDefault()
      startPttRecord()
    }, true)
    window.addEventListener('keyup', function (e) {
      if (e.code !== 'Space') return
      if (!state.voiceOn) return
      e.preventDefault()
      stopPttRecord()
    }, true)
  }

`

src = src.slice(0, ia) + orbFn + src.slice(ib)

// startVoice: call bindPttKeys, update log
src = src.replace(
  "console.log('[APLI] Voz v19: Whisper STT (habla y pausa).')",
  "bindPttKeys()\n    console.log('[APLI] Voz v20: mantén el círculo azul (o Space) para hablar.')"
)

// After whisper success, restore badge
src = src.replace(
  "console.log('[PIX voz] Whisper:', said || '(vacío)')\n          if (said && said.length >= UTTER_MIN_CHARS) {\n            fillLiveInput(state.panel, said)\n            sendToChat(state.panel, said)\n          } else {\n            fillLiveInput(state.panel, '')\n            setOrbPhase('listening')\n            scheduleListen(250)\n          }",
  "console.log('[PIX voz] Whisper:', said || '(vacío)')\n          if (said && said.length >= UTTER_MIN_CHARS) {\n            fillLiveInput(state.panel, said)\n            setBadge('VOZ EN VIVO')\n            sendToChat(state.panel, said)\n          } else {\n            fillLiveInput(state.panel, '')\n            setOrbPhase('listening')\n            setBadge('MANTÉN EL CÍRCULO')\n            scheduleListen(250)\n          }"
)

// version guard
src = src.replace('__apliPixLiveCallV19', '__apliPixLiveCallV20')
src = src.replace('__apliPixLiveCallV19', '__apliPixLiveCallV20')
src = src.replace(
  "[APLI] Voz v19: escucha con Whisper (habla y haz pausa).",
  "[APLI] Voz v20: mantén el círculo azul para hablar."
)

fs.writeFileSync(path, src)
try {
  new Function(src)
  console.log('SYNTAX_OK')
} catch (e) {
  console.log('SYNTAX_ERR', e.message)
}
console.log('ptt', src.includes('startPttRecord'), 'v20', src.includes('Voz v20'))
