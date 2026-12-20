import fs from 'fs'

const p = 'C:/Users/Marihuana/Downloads/Apli/public/assets/pix-live-call.js'
let s = fs.readFileSync(p, 'utf8')

// --- Velocidad máxima cliente ---
s = s.replace(
  /var PLAYBACK_RATE = [0-9.]+/,
  'var PLAYBACK_RATE = 1.85'
)

if (!s.includes('SYNTH_RATE')) {
  s = s.replace(
    'var PLAYBACK_RATE = 1.85',
    `var PLAYBACK_RATE = 1.85
  // Tiempo real: hablar YA con el navegador (0 ms de red). EVVA solo respaldo.
  var SYNTH_RATE = 1.95
  var INSTANT_TTS = true`
  )
}

// playFallback → rate alto + voz es
s = s.replace(
  /function playFallback\(text\) \{[\s\S]*?^\s{2}\}/m,
  `function playFallback(text) {
    return new Promise(function (resolve) {
      if (!window.speechSynthesis) return resolve(false)
      try { speechSynthesis.cancel() } catch (e) {}
      var u = new SpeechSynthesisUtterance(String(text || ''))
      u.lang = 'es-PE'
      u.rate = Math.min(2, SYNTH_RATE || 1.95)
      u.pitch = 1.08
      try {
        var voices = speechSynthesis.getVoices() || []
        u.voice =
          voices.find(function (v) { return /^es-PE/i.test(v.lang) }) ||
          voices.find(function (v) { return /^es-MX/i.test(v.lang) }) ||
          voices.find(function (v) { return /^es/i.test(v.lang) }) ||
          null
      } catch (e2) {}
      u.onend = function () { resolve(true) }
      u.onerror = function () { resolve(false) }
      speechSynthesis.speak(u)
    })
  }`
)

// drainChunkQueue: INSTANT first — no esperar red
s = s.replace(
  /async function drainChunkQueue\(streamId\) \{[\s\S]*?^\s{2}\}/m,
  `async function drainChunkQueue(streamId) {
    if (state.speaking) return
    state.speaking = true
    setOrbPhase('speaking')
    stopRec()
    while (state.voiceOn && !state.muted && streamId === state.streamId) {
      var item = state.chunkQ.shift()
      if (!item) break
      var clean = cleanChunk(item.text)
      if (!clean) continue
      console.log('[PIX voz] ▶ INSTANT:', clean.slice(0, 100))

      if (INSTANT_TTS) {
        // Tiempo real: habla YA (navegador). EVVA en paralelo no bloquea.
        fetchTts(clean, streamId) // calienta Render, no esperamos
        await playFallback(clean)
      } else {
        var pack = await (item.promise || fetchTts(item.text, streamId))
        if (streamId !== state.streamId) break
        if (!pack) continue
        var ok = false
        if (pack.url) ok = await playUrl(pack.url)
        if (!ok) await playFallback(pack.text)
      }
      if (state.chunkQ[0] && !INSTANT_TTS) fetchTts(state.chunkQ[0].text, streamId)
    }
    state.speaking = false
    if (state.voiceOn && !state.muted && streamId === state.streamId) {
      setOrbPhase('listening')
      scheduleListen(200)
    }
  }`
)

// Trozos aún más cortos = primera sílaba más pronto
s = s.replace(/length <= 70/g, 'length <= 48')

// speakLive: un solo bloque corto primero si el texto es largo
if (!s.includes('function firstBreath')) {
  s = s.replace(
    'function chunkify(text) {',
    `function firstBreath(text) {
    var t = cleanChunk(text)
    if (!t) return ''
    // Primera frase / hasta 90 chars → voz inmediata
    var m = t.match(/^.{8,90}?[.!?…](?=\\s|$)/)
    if (m) return m[0]
    if (t.length <= 90) return t
    var cut = t.slice(0, 90)
    var sp = cut.lastIndexOf(' ')
    return sp > 40 ? cut.slice(0, sp) : cut
  }

  function chunkify(text) {`
  )
}

// Al inicio de speakLive, soltar firstBreath YA
if (!s.includes('firstBreath(full)')) {
  s = s.replace(
    'console.log(\'[PIX voz] stream en vivo:\', chunks.length, \'trozos\')',
    `// Arranque inmediato: primera frase YA (antes del resto)
    var breath = firstBreath(full)
    if (breath) {
      console.log('[PIX voz] breath INSTANT:', breath.slice(0, 80))
      enqueueChunk(breath, streamId)
    }
    console.log('[PIX voz] stream en vivo:', chunks.length, 'trozos')`
  )
  // Evitar duplicar el breath en chunks[0]
  s = s.replace(
    'chunks.forEach(function (c) { fetchTts(c, streamId) })\n    releaseUpTo(chunks.length)',
    `chunks.forEach(function (c) {
      if (breath && cleanChunk(c) === cleanChunk(breath)) return
      if (INSTANT_TTS) enqueueChunk(c, streamId)
      else fetchTts(c, streamId)
    })
    if (!INSTANT_TTS) releaseUpTo(chunks.length)
    else {
      // ya encolados arriba
    }`
  )
}

s = s.replace(/Voz v12/g, 'Voz v13')
s = s.replace(/__apliPixLiveCallV12/g, '__apliPixLiveCallV13')

fs.writeFileSync(p, s)

// EVVA: subir rate de muy_rapida
const evva = 'C:/Users/Marihuana/Downloads/EVVA/interfaces/tts_premium.py'
let e = fs.readFileSync(evva, 'utf8')
e = e.replace(
  '"muy_rapida": {"pitch": 8, "rate": 20, "vol": 3}',
  '"muy_rapida": {"pitch": 6, "rate": 38, "vol": 3}'
)
fs.writeFileSync(evva, e)

console.log({
  INSTANT: s.includes('INSTANT_TTS = true'),
  SYNTH: s.includes('SYNTH_RATE'),
  breath: s.includes('firstBreath'),
  drainInstant: s.includes('▶ INSTANT'),
  v13: s.includes('Voz v13'),
  evvaRate: e.includes('"rate": 38'),
})
