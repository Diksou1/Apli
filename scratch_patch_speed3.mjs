import fs from 'fs'

const p = 'C:/Users/Marihuana/Downloads/Apli/public/assets/pix-live-call.js'
let s = fs.readFileSync(p, 'utf8')

if (!s.includes('TTS_SPEED')) {
  s = s.replace(
    'var Rec = window.SpeechRecognition || window.webkitSpeechRecognition',
    `var TTS_SPEED = (function () {
    try { return localStorage.getItem('apli_evva_speed') || 'muy_rapida' } catch (e) { return 'muy_rapida' }
  })()
  // Niveles EVVA: 1=normal, 2=rapida, 3=muy_rapida  → usamos 3
  var PLAYBACK_RATE = 1.28
  var Rec = window.SpeechRecognition || window.webkitSpeechRecognition`
  )
}

s = s.replace(
  "body: JSON.stringify({ text: 'Listo.', emotion: 'neutral', speed: 'normal', fast: true })",
  "body: JSON.stringify({ text: 'Listo.', emotion: 'neutral', speed: TTS_SPEED, velocidad: TTS_SPEED, fast: true })"
)
s = s.replace(
  "body: JSON.stringify({ text: clean, emotion: 'neutral', speed: 'normal', fast: true })",
  "body: JSON.stringify({ text: clean, emotion: 'neutral', speed: TTS_SPEED, velocidad: TTS_SPEED, fast: true })"
)

// playbackRate
if (!s.includes('playbackRate = PLAYBACK_RATE')) {
  s = s.replace(
    /var audio = new Audio\(url\)\r?\n(\s*)audio\.volume = 1/,
    "var audio = new Audio(url)\n$1audio.volume = 1\n$1try { audio.playbackRate = PLAYBACK_RATE } catch (ePR) {}"
  )
}

// Liberar todos los trozos al instante + prefetch paralelo (sin esperar typewriter)
const liveStart = s.indexOf('// Primer trozo al instante')
if (liveStart >= 0) {
  const liveIv = s.indexOf('state.liveIv = setInterval', liveStart)
  const liveEnd = s.indexOf('}, 90)', liveIv)
  if (liveIv > 0 && liveEnd > liveIv) {
    const end = liveEnd + '}, 90)'.length
    s =
      s.slice(0, liveStart) +
      `// Prefetch TODOS + liberar YA (velocidad 3, sin esperar typewriter)
    chunks.forEach(function (c) { fetchTts(c, streamId) })
    releaseUpTo(chunks.length)
    state.liveIv = null` +
      s.slice(end)
  }
}

s = s.replace(/Voz v11/g, 'Voz v12')
s = s.replace(/__apliPixLiveCallV11/g, '__apliPixLiveCallV12')
s = s.replace(/__apliPixLiveCallV12 = true\n  window.__apliPixLiveCallV12 = true/, '__apliPixLiveCallV12 = true')

// chunkify: trozos más cortos = primer audio más rápido
s = s.replace('if (line.length <= 110)', 'if (line.length <= 70)')
s = s.replace('(buf + \' \' + p).length <= 110', "(buf + ' ' + p).length <= 70")

fs.writeFileSync(p, s)
console.log({
  TTS_SPEED: s.includes('TTS_SPEED'),
  PLAYBACK_RATE: s.includes('PLAYBACK_RATE'),
  muy: s.includes("|| 'muy_rapida'"),
  prefetchAll: s.includes('Prefetch TODOS'),
  v12: s.includes('Voz v12'),
})
