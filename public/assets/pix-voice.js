(function () {
  if (window.__apliPixVoice) return
  window.__apliPixAudioMsgVoiceBridge = true
  window.__apliPixVoice = true

  var Rec = window.SpeechRecognition || window.webkitSpeechRecognition
  // Siempre suena tras dictado / respuesta; sin mute en el header
  var speakOn = true
  var pendingSpeak = false
  var listening = false
  var rec = null
  var lastSpoken = ''
  var lastSeen = ''

  function isAssistTitle(t) {
    return /PIX|Apli\s*Assistent|Assistent/i.test(String(t || ''))
  }

  function panelOf() {
    var hs = document.querySelectorAll('h3')
    for (var i = 0; i < hs.length; i++) {
      var t = String(hs[i].textContent || '')
      if (!isAssistTitle(t)) continue
      var box = hs[i].closest('.fixed') || hs[i].closest('[class*="rounded-2xl"]')
      if (!box) continue
      var st = window.getComputedStyle(box)
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) continue
      // Solo el chat flotante (evita inyectar mic/bocina en el sidebar u otras zonas)
      if (String(box.className || '').indexOf('fixed') === -1 && !box.classList.contains('fixed')) continue
      return box
    }
    // Fallback: panel fixed con input de mensaje (tras rename Apli Assistent)
    var fx = document.querySelectorAll('div.fixed')
    for (var f = 0; f < fx.length; f++) {
      var el = fx[f]
      if (!findInput(el)) continue
      if (el.closest('.apli-pix-pro-root')) continue
      var cs = window.getComputedStyle(el)
      if (cs.display === 'none' || cs.visibility === 'hidden') continue
      return el
    }
    return null
  }

  function findInput(panel) {
    return panel.querySelector('input[placeholder*="mensaje"], input[placeholder*="Escribe"], input[placeholder*="Pregunta"]')
  }

  function findSend(input) {
    if (!input || !input.parentElement) return null
    var btns = input.parentElement.querySelectorAll('button')
    return btns.length ? btns[btns.length - 1] : null
  }

  function setReactValue(input, value) {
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

  function speakable(text) {
    return String(text || '')
      .replace(/\*\*/g, '')
      .replace(/[_#`>]/g, '')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/\n+/g, '. ')
      .replace(/\s+/g, ' ')
      .trim()
  }

  function synth() {
    try { return window.speechSynthesis || null } catch (e) { return null }
  }

  function pickVoice() {
    var s = synth()
    if (!s || !s.getVoices) return null
    var voices = s.getVoices() || []
    return voices.filter(function (v) { return /^es-PE/i.test(v.lang) })[0]
      || voices.filter(function (v) { return /^es-MX/i.test(v.lang) })[0]
      || voices.filter(function (v) { return /^es/i.test(v.lang) })[0]
      || null
  }

  function speak(text) {
    var s = synth()
    if (!s || typeof window.SpeechSynthesisUtterance !== 'function') return
    var clean = speakable(text)
    if (!clean || clean === lastSpoken) return
    lastSpoken = clean
    try { s.cancel() } catch (e) {}
    var u = new SpeechSynthesisUtterance(clean)
    u.lang = 'es-PE'
    u.rate = 1.02
    u.pitch = 1
    var voice = pickVoice()
    if (voice) u.voice = voice
    s.speak(u)
  }

  var synth0 = synth()
  if (synth0) {
    synth0.onvoiceschanged = function () {}
    try { synth0.getVoices() } catch (e) {}
  }

  function lastAssistant(panel) {
    var area = panel.querySelector('.overflow-y-auto')
    if (!area) return ''
    var rows = area.children
    for (var i = rows.length - 1; i >= 0; i--) {
      var row = rows[i]
      var cls = String(row.className || '')
      if (cls.indexOf('justify-end') !== -1) continue
      var txt = String(row.innerText || '').replace(/\d{1,2}:\d{2}\s*$/, '').trim()
      if (txt && txt.length > 1 && txt.indexOf('•') === -1) return txt
    }
    return ''
  }

  function sendText(panel, text) {
    var input = findInput(panel)
    if (!input || !text) return
    setReactValue(input, text)
    pendingSpeak = true
    setTimeout(function () {
      var send = findSend(input)
      if (send && !send.disabled) send.click()
      else {
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }))
        input.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', bubbles: true }))
      }
    }, 40)
  }

  function stopRec() {
    listening = false
    try { if (rec) rec.stop() } catch (e) {}
    rec = null
    document.querySelectorAll('[data-apli-pix-mic]').forEach(function (b) {
      b.style.background = ''
      b.style.color = ''
      b.setAttribute('aria-pressed', 'false')
      b.title = 'Hablar'
    })
    var input = document.querySelector('[data-apli-pix-input]')
    if (input && input.getAttribute('data-apli-ph')) {
      input.placeholder = input.getAttribute('data-apli-ph')
    }
  }

  window.__apliPixVoiceForceStop = function () {
    try { stopRec() } catch (e) {}
  }

  function startRec(panel) {
    if (!Rec) {
      alert('El dictado de voz necesita Chrome o Edge.')
      return
    }
    if (listening) {
      stopRec()
      return
    }
    rec = new Rec()
    rec.lang = 'es-PE'
    rec.interimResults = true
    rec.continuous = false
    rec.onstart = function () {
      listening = true
      document.querySelectorAll('[data-apli-pix-mic]').forEach(function (b) {
        b.style.background = '#dc2626'
        b.style.color = '#fff'
        b.setAttribute('aria-pressed', 'true')
        b.title = 'Detener'
      })
      var input = findInput(panel)
      if (input) {
        input.setAttribute('data-apli-pix-input', '1')
        if (!input.getAttribute('data-apli-ph')) input.setAttribute('data-apli-ph', input.placeholder || 'Escribe un mensaje...')
        input.placeholder = 'Escuchando...'
      }
    }
    rec.onresult = function (ev) {
      var said = ''
      for (var i = ev.resultIndex; i < ev.results.length; i++) {
        said += ev.results[i][0].transcript
      }
      said = String(said || '').trim()
      var input = findInput(panel)
      if (input && said) setReactValue(input, said)
      if (ev.results[ev.results.length - 1].isFinal && said) {
        stopRec()
        sendText(panel, said)
      }
    }
    rec.onerror = function () { stopRec() }
    rec.onend = function () {
      if (listening) stopRec()
    }
    try { rec.start() } catch (e) { stopRec() }
  }

  function micSvg() {
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v1a7 7 0 0 1-14 0v-1"/><line x1="12" y1="19" x2="12" y2="22"/></svg>'
  }

  function speakerSvg(on) {
    if (on) return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>'
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>'
  }

  function styleBtn() {
    var b = document.createElement('button')
    b.type = 'button'
    b.className = 'p-2.5 rounded-xl transition-all shadow-sm border'
    b.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;color:#4b5563;background:#fff;border-color:#e5e7eb;'
    return b
  }

  function hasReactVoice(panel) {
    if (!panel) return false
    var btns = panel.querySelectorAll('button[title]')
    for (var i = 0; i < btns.length; i++) {
      var t = String(btns[i].getAttribute('title') || '')
      if (/Hablar|Detener|Dictar/i.test(t)) return true
    }
    if (panel.querySelector('svg.lucide-mic')) return true
    return false
  }

  function stripMuteSpeakers(panel) {
    if (!panel) return
    panel.querySelectorAll('[data-apli-pix-spk]').forEach(function (el) {
      try { el.remove() } catch (e) {}
    })
    panel.querySelectorAll('button[title]').forEach(function (b) {
      var t = String(b.getAttribute('title') || '')
      if (/PIX habla|Silenciar a PIX|Silenciar|mute/i.test(t)) {
        try { b.remove() } catch (e) {}
      }
    })
    panel.querySelectorAll('svg.lucide-volume-2, svg.lucide-volume-x').forEach(function (svg) {
      var btn = svg.closest('button')
      if (btn) try { btn.remove() } catch (e) {}
    })
  }

  function stripInjected(panel) {
    if (!panel) return
    panel.querySelectorAll('[data-apli-pix-mic],[data-apli-pix-spk]').forEach(function (el) {
      try { el.remove() } catch (e) {}
    })
  }

  function inject(panel) {
    if (!panel) return
    stripMuteSpeakers(panel)
    // React already owns mic — never duplicate
    if (hasReactVoice(panel)) {
      stripInjected(panel)
      stripMuteSpeakers(panel)
      return
    }
    if (panel.querySelector('[data-apli-pix-mic]')) return
    var input = findInput(panel)
    if (!input) return

    var mic = styleBtn()
    mic.setAttribute('data-apli-pix-mic', '1')
    mic.title = 'Hablar'
    mic.innerHTML = micSvg()
    mic.addEventListener('click', function (e) {
      e.preventDefault()
      e.stopPropagation()
      if (typeof window.__apliPixToggleAudioMsg === 'function') {
        window.__apliPixToggleAudioMsg(e)
        return
      }
      startRec(panel)
    })

    var send = findSend(input)
    if (send && send.parentElement) send.parentElement.insertBefore(mic, send)
    else input.parentElement.appendChild(mic)

    lastSeen = lastAssistant(panel)
  }

  function tick() {
    if (window.__apliPixLiveCallActive) {
      try { stopRec() } catch (e) {}
      return
    }
    var panel = panelOf()
    if (!panel) return
    stripMuteSpeakers(panel)
    if (hasReactVoice(panel)) {
      stripInjected(panel)
      stripMuteSpeakers(panel)
      // React panel already speaks replies — do not double-TTS
      return
    }
    inject(panel)
    if (!pendingSpeak && !speakOn) return
    var txt = lastAssistant(panel)
    if (!txt || txt === lastSeen) return
    lastSeen = txt
    pendingSpeak = false
    speak(txt)
  }

  setInterval(tick, 900)
})()
