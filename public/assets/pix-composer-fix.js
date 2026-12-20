/**
 * PIX composer fix v20
 *
 * Por qué parpadeaba y desaparecía:
 *  1) El nativo se ve al cargar → hideRescue
 *  2) Luego React/overflow lo colapsa a altura 0
 *  3) El boot solo corría ~8 veces y se apagaba → barra desaparecida
 *  4) v16 buscaba el rescue como "nativo usable" y lo ocultaba solo
 *
 * Fix: en /reportes/ia la barra visible ES SIEMPRE el rescue.
 * El input React queda colapsado solo para estado/envío. Sin flip-flop.
 * v18: foto del usuario (sidebar) en burbujas del chat PIX.
 */
(function () {
  if (window.__apliPixComposerFixV24) return
  window.__apliPixComposerFixV24 = true
  for (var i = 1; i <= 23; i++) window['__apliPixComposerFixV' + i] = true

  var lastH = 0

  function onIa() {
    return /\/reportes\/ia/i.test(location.pathname || '')
  }

  function setReactValue(input, value) {
    var proto = input.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    var desc = Object.getOwnPropertyDescriptor(proto, 'value')
    var prev = input.value
    if (desc && desc.set) desc.set.call(input, value)
    else input.value = value
    try {
      if (input._valueTracker) input._valueTracker.setValue(prev)
    } catch (e0) {}
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }

  /** Solo input React — NUNCA el rescue */
  function findNativeInput(root) {
    var scope = root || document
    var nodes = scope.querySelectorAll('input[type="text"], textarea')
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i]
      if (el.getAttribute('data-apli-rescue-input')) continue
      if (el.closest('#apli-pix-rescue-composer')) continue
      var ph = String(el.getAttribute('placeholder') || '')
      var marked = el.getAttribute('data-apli-ph-voice') || el.getAttribute('data-apli-ph')
      if (marked || /Pregunta|Escribe|mensaje|Escuchando|Te escucho|Entendiendo/i.test(ph)) {
        return el
      }
    }
    return null
  }

  function findSend(input) {
    if (!input || !input.parentElement) return null
    var btns = input.parentElement.querySelectorAll('button')
    for (var i = btns.length - 1; i >= 0; i--) {
      var b = btns[i]
      if (b.getAttribute('data-apli-pix-call-large')) continue
      if (b.getAttribute('data-apli-pix-audio-mic')) continue
      var title = String(b.getAttribute('title') || '')
      if (/Voz|Colgar|Llamar|imagen|image|adjunt|mic/i.test(title)) continue
      return b
    }
    return null
  }

  function killGlobalJunk() {
    var el = document.getElementById('apli-pix-composer-fix')
    if (el) {
      try { el.remove() } catch (e) {}
    }
    document.documentElement.classList.remove('apli-pix-pro-fix')
    ;[5, 6, 7, 8, 9, 10, 11, 12].forEach(function (v) {
      var n = document.getElementById('apli-pix-composer-layout-v' + v)
      if (n) {
        try { n.remove() } catch (e2) {}
      }
    })
  }

  function ensureCss() {
    var st = document.getElementById('apli-pix-composer-layout-v17')
    if (!st) {
      st = document.createElement('style')
      st.id = 'apli-pix-composer-layout-v17'
      document.head.appendChild(st)
    }
    // Quitar CSS viejos que pelean
    ;[13, 14, 15, 16].forEach(function (v) {
      var old = document.getElementById('apli-pix-composer-layout-v' + v)
      if (old) {
        try { old.remove() } catch (e) {}
      }
    })
    st.textContent = [
      'html.apli-pix-pro .apli-pix-pro-root{',
      'display:flex!important;flex-direction:column!important;',
      'overflow:hidden!important;min-height:0!important;',
      'height:calc(100dvh - 4.5rem)!important;max-height:calc(100dvh - 4.5rem)!important;}',
      '@media (max-width:1023px){html.apli-pix-pro .apli-pix-pro-root{',
      'height:calc(100dvh - 4.5rem - 5.25rem)!important;',
      'max-height:calc(100dvh - 4.5rem - 5.25rem)!important;}}',
      'html.apli-pix-pro .apli-pix-pro-root > .overflow-y-auto,',
      'html.apli-pix-pro .apli-pix-pro-root > div.flex-1{',
      'flex:1 1 auto!important;min-height:120px!important;overflow-y:auto!important;}',
      /* Pie nativo oculto — el rescue es la UI */
      'html.apli-pix-pro .apli-pix-composer-foot,',
      'html.apli-pix-pro .apli-pix-pro-root > .mt-auto{',
      'height:0!important;min-height:0!important;max-height:0!important;',
      'overflow:hidden!important;opacity:0!important;padding:0!important;',
      'margin:0!important;pointer-events:none!important;border:0!important;}',
      '#apli-pix-rescue-composer{',
      'flex:0 0 auto!important;width:100%;box-sizing:border-box;padding:10px 12px 14px;',
      'background:transparent;z-index:5;position:relative;margin-top:auto!important;order:9999!important;}',
      '#apli-pix-rescue-composer .apli-rescue-inner{',
      'display:flex;align-items:center;gap:6px;padding:8px 10px 8px 8px;',
      'border:1px solid #e2e8f0;border-radius:1.25rem;background:#fff;',
      'box-shadow:0 1px 2px rgba(15,23,42,.04);}',
      '#apli-pix-rescue-composer input{',
      'flex:1 1 auto;min-width:0;border:0;outline:none;background:transparent;',
      'font-size:15px;line-height:1.4;color:#0f172a;padding:6px 4px;}',
      '#apli-pix-rescue-composer .apli-rescue-icon{',
      'flex:0 0 auto;width:40px;height:40px;border:0;border-radius:999px;',
      'background:transparent;color:#64748b;cursor:pointer;',
      'display:inline-flex;align-items:center;justify-content:center;padding:0;}',
      '#apli-pix-rescue-composer .apli-rescue-icon:hover{color:#4f46e5;background:#f3f4f6;}',
      '#apli-pix-rescue-composer .apli-rescue-send{',
      'flex:0 0 auto;width:40px;height:40px;border:0;border-radius:999px;',
      'background:#0f172a;color:#fff;cursor:pointer;',
      'display:none;align-items:center;justify-content:center;padding:0;}',
      '#apli-pix-rescue-composer .apli-rescue-send.is-on{display:inline-flex;}',
      '#apli-pix-rescue-composer .apli-rescue-tools.is-off{display:none;}',
      '#apli-pix-rescue-composer .apli-rescue-tools{',
      'display:flex;align-items:center;gap:2px;flex:0 0 auto;}',
      '#apli-pix-rescue-composer [data-apli-pix-call-large]{',
      'width:40px;height:40px;border-radius:12px;border:0;',
      'background:#0f172a;color:#fff;display:inline-flex;align-items:center;',
      'justify-content:center;cursor:pointer;flex-shrink:0;}',
      '#apli-pix-rescue-composer [data-apli-pix-call-large][data-active="1"]{background:#dc2626;}'
    ].join('')
  }

  function svgPlus() {
    return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>'
  }
  function svgMic() {
    return '<svg class="lucide lucide-mic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v1a7 7 0 0 1-14 0v-1"/><line x1="12" y1="19" x2="12" y2="22"/></svg>'
  }
  function svgImage() {
    return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>'
  }
  function svgPhone(on) {
    if (on) {
      return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45c.74.34 1.53.57 2.34.7a2 2 0 0 1 1.79 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.81.36 1.6.7 2.34a2 2 0 0 1-.45 2.11L8.09 9.91"/><line x1="23" y1="1" x2="1" y2="23"/></svg>'
    }
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.81.36 1.6.7 2.34a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.74.34 1.53.57 2.34.7A2 2 0 0 1 22 16.92z"/></svg>'
  }
  function svgSend() {
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 14-7-7 14-2-5-5-2z"/></svg>'
  }

  function unscrollAncestors(root) {
    var el = root.parentElement
    while (el && el !== document.documentElement) {
      if (el.scrollTop > 0) el.scrollTop = 0
      el = el.parentElement
    }
    if (window.scrollY > 0) window.scrollTo(0, 0)
  }

  /** Altura de la barra inferior (Ventas, Productos…) cuando está visible. */
  function bottomGap() {
    var gap = 8
    if (window.innerWidth >= 1024) return gap
    var nav = document.querySelector('.mobile-bottom-nav-bar')
    if (!nav) return gap
    try {
      var cs = getComputedStyle(nav)
      if (cs.display === 'none' || cs.visibility === 'hidden') return gap
      var r = nav.getBoundingClientRect()
      var covered = window.innerHeight - r.top
      if (covered < 24) return gap
      return Math.ceil(covered) + 10
    } catch (e) {
      return gap
    }
  }

  function fitRoot(root) {
    unscrollAncestors(root)
    var top = Math.max(0, root.getBoundingClientRect().top)
    var h = Math.floor(window.innerHeight - top - bottomGap())
    if (h < 220) h = 220
    if (Math.abs(h - lastH) < 2 && root.style.height === h + 'px' && root.style.maxHeight === h + 'px') return
    lastH = h
    root.style.setProperty('height', h + 'px', 'important')
    root.style.setProperty('max-height', h + 'px', 'important')
    root.style.setProperty('display', 'flex', 'important')
    root.style.setProperty('flex-direction', 'column', 'important')
  }

  function sendNative(text) {
    var root = document.querySelector('.apli-pix-pro-root')
    var input = findNativeInput(root) || findNativeInput(document)
    if (!input) {
      console.warn('[composer-fix] sendNative sin input')
      return false
    }
    var ph = input.getAttribute('data-apli-ph-voice')
    if (ph) input.placeholder = ph
    setReactValue(input, text)
    setTimeout(function () {
      var send = findSend(input)
      if (send && !send.disabled) {
        try { send.click() } catch (e) {}
        return
      }
      try {
        input.focus()
        var init = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }
        input.dispatchEvent(new KeyboardEvent('keydown', init))
        input.dispatchEvent(new KeyboardEvent('keypress', init))
        input.dispatchEvent(new KeyboardEvent('keyup', init))
      } catch (e2) {}
    }, 50)
    return true
  }

  window.__apliPixSendNative = sendNative

  function syncRescueTools(el) {
    var fi = el.querySelector('input[data-apli-rescue-input]')
    var send = el.querySelector('.apli-rescue-send')
    var tools = el.querySelector('.apli-rescue-tools')
    if (!fi || !send || !tools) return
    var has = String(fi.value || '').trim().length > 0
    if (has) {
      send.classList.add('is-on')
      tools.classList.add('is-off')
    } else {
      send.classList.remove('is-on')
      tools.classList.remove('is-off')
    }
  }

  function markNativeFoot(root) {
    if (!root) return
    var native = findNativeInput(root)
    if (!native) return
    var foot =
      native.closest('.apli-pix-composer-foot') ||
      native.closest('.mt-auto') ||
      native.closest('[class*="border-t"]')
    if (foot) {
      foot.classList.add('apli-pix-composer-foot')
    }
  }

  function mountRescue(root) {
    var el = document.getElementById('apli-pix-rescue-composer')
    // Remontar si falta mic/llamar, o si quedaron escondidos dentro de .apli-rescue-tools (layout viejo)
    var micEl = el && el.querySelector('[data-apli-pix-audio-mic]')
    var callEl = el && el.querySelector('[data-apli-pix-call-large]')
    var staleLayout = !!(micEl && micEl.closest('.apli-rescue-tools')) || !!(callEl && callEl.closest('.apli-rescue-tools'))
    if (el && (!micEl || !callEl || staleLayout || el.getAttribute('data-apli-rescue-v') !== '24')) {
      try { el.remove() } catch (e0) {}
      el = null
    }
    if (!el) {
      el = document.createElement('div')
      el.id = 'apli-pix-rescue-composer'
      el.setAttribute('data-apli-rescue-v', '24')
      el.innerHTML =
        '<div class="apli-rescue-inner">' +
          '<button type="button" class="apli-rescue-icon" title="Adjuntar" aria-label="Adjuntar">' + svgPlus() + '</button>' +
          '<input type="text" data-apli-rescue-input="1" data-apli-ph="1" placeholder="Pregunta lo que quieras..." autocomplete="off" />' +
          '<button type="button" class="apli-rescue-icon" data-apli-pix-audio-mic="1" title="Grabar audio" aria-label="Mic">' + svgMic() + '</button>' +
          '<button type="button" data-apli-pix-call-large="1" data-active="0" title="Llamar a Apli Assistent" aria-label="Llamar">' + svgPhone(false) + '</button>' +
          '<div class="apli-rescue-tools">' +
            '<button type="button" class="apli-rescue-icon" title="Imagen" aria-label="Imagen">' + svgImage() + '</button>' +
          '</div>' +
          '<button type="button" class="apli-rescue-send" title="Enviar" aria-label="Enviar">' + svgSend() + '</button>' +
        '</div>'
      var fi = el.querySelector('input')
      var sendBtn = el.querySelector('.apli-rescue-send')
      var micBtn = el.querySelector('[data-apli-pix-audio-mic]')
      var callBtn = el.querySelector('[data-apli-pix-call-large]')
      var imgBtn = el.querySelector('button[title="Imagen"]')
      var busy = false

      function go() {
        if (busy) return
        var t = String(fi.value || '').trim()
        if (!t) return
        busy = true
        sendBtn.disabled = true
        sendNative(t)
        fi.value = ''
        syncRescueTools(el)
        setTimeout(function () {
          busy = false
          sendBtn.disabled = false
          try { fi.focus() } catch (e) {}
        }, 400)
      }

      sendBtn.addEventListener('click', function (e) {
        e.preventDefault()
        e.stopPropagation()
        go()
      })
      fi.addEventListener('input', function () { syncRescueTools(el) })
      fi.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault()
          go()
        }
      })
      if (micBtn) {
        micBtn.addEventListener('click', function (e) {
          e.preventDefault()
          e.stopPropagation()
          if (typeof window.__apliPixToggleAudioMsg === 'function') {
            window.__apliPixToggleAudioMsg(e)
          }
        }, true)
      }
      if (callBtn) {
        callBtn.addEventListener('click', function (e) {
          e.preventDefault()
          e.stopPropagation()
          e.stopImmediatePropagation()
          var panel = document.querySelector('.apli-pix-pro-root')
          if (typeof window.__apliPixToggleVoice === 'function') {
            window.__apliPixToggleVoice(panel)
          } else if (typeof window.__apliPixOpenLiveCall === 'function') {
            window.__apliPixOpenLiveCall()
          } else {
            window.dispatchEvent(new CustomEvent('apli-pix-live-call'))
          }
        }, true)
      }
      if (imgBtn) {
        imgBtn.addEventListener('click', function (e) {
          e.preventDefault()
          var file = document.createElement('input')
          file.type = 'file'
          file.accept = 'image/*'
          file.style.display = 'none'
          document.body.appendChild(file)
          file.addEventListener('change', function () {
            try { file.remove() } catch (e2) {}
          })
          file.click()
        })
      }
      syncRescueTools(el)
    }
    if (el.parentElement !== root || root.lastElementChild !== el) root.appendChild(el) /* rescue-tail */
    el.style.display = 'block'
    try {
      var callBtn2 = el.querySelector('[data-apli-pix-call-large]')
      if (callBtn2 && window.__apliPixLiveCallActive) {
        callBtn2.setAttribute('data-active', '1')
        callBtn2.innerHTML = svgPhone(true)
        callBtn2.title = 'Colgar — terminar llamada'
      }
    } catch (e3) {}
    return el
  }

  function hideRescue() {
    var el = document.getElementById('apli-pix-rescue-composer')
    if (el) {
      try { el.remove() } catch (e) {}
    }
  }

  var cssReady = false
  var junkCleared = false
  var scheduled = 0

  function tick() {
    if (!junkCleared) {
      killGlobalJunk()
      junkCleared = true
    }
    if (!onIa()) {
      hideRescue()
      lastH = 0
      document.documentElement.classList.remove('apli-pix-pro')
      return
    }
    document.documentElement.classList.add('apli-pix-pro')
    if (!cssReady) {
      ensureCss()
      cssReady = true
    }

    var root = document.querySelector('.apli-pix-pro-root')
    if (!root) return
    fitRoot(root)
    markNativeFoot(root)
    // SIEMPRE rescue — sin hide/show que causa el parpadeo
    mountRescue(root)
  }

  function scheduleTick(ms) {
    if (scheduled) return
    scheduled = setTimeout(function () {
      scheduled = 0
      tick()
    }, ms || 200)
  }

  tick()
  window.addEventListener('resize', function () {
    lastH = 0
    scheduleTick(150)
  })
  window.addEventListener('popstate', function () {
    junkCleared = false
    cssReady = false
    scheduleTick(80)
  })
  ;['pushState', 'replaceState'].forEach(function (k) {
    var orig = history[k]
    if (typeof orig !== 'function') return
    history[k] = function () {
      var r = orig.apply(this, arguments)
      junkCleared = false
      cssReady = false
      scheduleTick(80)
      return r
    }
  })

  function resolveUserPhoto() {
    try {
      var u = null
      try { u = JSON.parse(localStorage.getItem('user') || 'null') } catch (e0) { u = null }
      return (
        (u && (u.photo_url || u.foto_url || u.foto || u.avatar)) ||
        localStorage.getItem('user_avatar') ||
        null
      )
    } catch (e1) {
      return null
    }
  }

  function syncChatUserAvatars() {
    if (!onIa()) return
    var photo = resolveUserPhoto()
    if (!photo) return
    var root = document.querySelector('.apli-pix-pro-root') || document.querySelector('.apli-pix-pro') || document
    var rows = root.querySelectorAll('.justify-end, .flex-row-reverse')
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i]
      var avatars = row.querySelectorAll('.rounded-full')
      for (var j = 0; j < avatars.length; j++) {
        var av = avatars[j]
        var r = av.getBoundingClientRect()
        if (r.width < 20 || r.width > 56 || r.height < 20 || r.height > 56) continue
        if (av.querySelector('img[data-apli-user-avatar]')) continue
        var img = av.querySelector('img')
        if (img && img.src && /PIX|iconos|wm|assets\/PIX/i.test(img.src + (img.alt || ''))) continue
        if (img && img.getAttribute('data-apli-user-avatar') === '1') {
          if (img.src !== photo) img.src = photo
          continue
        }
        // Silueta Lucide / vacío → foto del usuario
        var hasSvg = !!av.querySelector('svg')
        if (!hasSvg && img && img.src === photo) continue
        av.innerHTML = ''
        var ni = document.createElement('img')
        ni.src = photo
        ni.alt = 'Tú'
        ni.setAttribute('data-apli-user-avatar', '1')
        ni.className = 'w-full h-full object-cover'
        ni.style.width = '100%'
        ni.style.height = '100%'
        ni.style.objectFit = 'cover'
        av.appendChild(ni)
        try {
          av.style.overflow = 'hidden'
          av.style.padding = '0'
          av.style.background = 'transparent'
        } catch (e2) {}
      }
    }
  }

  // Keepalive liviano (sin MutationObserver): si React remonta el árbol, reponemos la barra
  setInterval(function () {
    if (!onIa()) return
    var root = document.querySelector('.apli-pix-pro-root')
    if (!root) return
    var el = document.getElementById('apli-pix-rescue-composer')
    if (!el || el.parentElement !== root || el.style.display === 'none') {
      tick()
    } else {
      fitRoot(root)
    }
    syncChatUserAvatars()
  }, 500)
  setTimeout(syncChatUserAvatars, 600)
  setTimeout(syncChatUserAvatars, 1800)
  console.log('[APLI] PIX composer-fix v23: barra sobre el menú móvil')
})()
