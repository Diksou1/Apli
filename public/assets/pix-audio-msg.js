/**
 * PIX audio <-> audio (chat) v16 — WhatsApp-style grabacion
 * Grabar -> STT -> PIX -> EVVA MP3 en burbuja + Transcripción
 * v15: persiste MP3 en IndexedDB y los restaura al recargar
 * v16: match estricto
 * v17: PIX siempre pega EVVA
 * v18: normaliza markdown ** y re-engancha tras remount React
 */
(function () {
  if (window.__apliPixAudioMsgV57) return
  window.__apliPixAudioMsgV57 = true
  for (var _av = 1; _av <= 56; _av++) window['__apliPixAudioMsgV' + _av] = true

  // Voz del navegador bloqueada en el chat: PIX solo habla con su MP3 (EVVA).
  // Permitida solo en llamada en vivo o al pulsar el botón de respaldo.
  try {
    if (window.speechSynthesis && !window.speechSynthesis.__apliGuarded) {
      var _ss = window.speechSynthesis
      var _speak = _ss.speak.bind(_ss)
      _ss.speak = function (u) {
        if (window.__apliPixLiveCallActive || window.__apliPixAllowSynth) return _speak(u)
      }
      _ss.__apliGuarded = true
    }
  } catch (eGuard) {}

  var state = {
    mode: 'idle', // idle | recording | preview | busy
    busy: false,
    recording: false,
    stream: null,
    rec: null,
    chunks: [],
    mime: '',
    lastToggleAt: 0,
    previewBlob: null,
    previewUrl: null,
    previewAudio: null,
    startedAt: 0,
    timerIv: null,
    levels: [],
    analyser: null,
    audioCtx: null,
    raf: 0,
    bar: null,
    // Audio↔audio chat bubbles
    outbound: [], // { text, audioDataUrl, at }
    replyAudio: {}, // textKey -> mp3 dataUrl
    replyPending: {}, // textKey -> true while TTS runs
    lastReplyKey: '',
    // Tras enviar audio: la SIGUIENTE respuesta de PIX debe ser MP3
    awaitingBotAudio: false,
    awaitGen: 0,
    pendingBotMp3: null, // dataUrl listo para pegar (sin depender del key exacto)
    pendingBotText: '',
    stableBot: { text: '', since: 0, gen: 0 },
    storeReady: false,
    storeCache: [], // [{id, role, text, key, audioDataUrl, at}]
    // Motor simple audio→audio
    simpleAwait: false,
    simpleSince: 0,
    simpleBusy: false,
    simpleDoneKey: '',
    lockedBotMp3: null,
    lockedBotText: '',
    seenAudioTicks: 0
  }

  var IDB_NAME = 'apli-pix-audio-v1'
  var IDB_STORE = 'clips'
  var IDB_MAX = 80
  var FS_AUDIO_MAX = 12

  var _fsMods = null
  var _fsDb = null
  var _fsReady = null

  function firebaseCfg() {
    return {
      apiKey: 'AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA',
      authDomain: 'cubic-9dfb1.firebaseapp.com',
      projectId: 'cubic-9dfb1',
      storageBucket: 'cubic-9dfb1.firebasestorage.app',
      appId: '1:678007643078:web:3b4d11c097f35d7356f0c7'
    }
  }

  function ensureFirestore() {
    if (_fsReady) return _fsReady
    _fsReady = Promise.all([
      import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js')
    ]).then(function (mods) {
      _fsMods = { app: mods[0], auth: mods[1], fs: mods[2] }
      var app = mods[0].getApps().length ? mods[0].getApps()[0] : mods[0].initializeApp(firebaseCfg())
      _fsDb = mods[2].getFirestore(app)
      return { app: app, auth: mods[1].getAuth(app), db: _fsDb, fs: mods[2], authMod: mods[1] }
    })
    return _fsReady
  }

  function waitAuthUser(authPack) {
    return new Promise(function (resolve) {
      if (authPack.auth.currentUser) {
        resolve(authPack.auth.currentUser)
        return
      }
      var unsub = authPack.authMod.onAuthStateChanged(authPack.auth, function (u) {
        try { unsub() } catch (e) {}
        resolve(u || authPack.auth.currentUser || null)
      })
      setTimeout(function () {
        try { unsub() } catch (e2) {}
        resolve(authPack.auth.currentUser || null)
      }, 2500)
    })
  }

  function clipDocId(role, key) {
    var raw = String(role || 'x') + '_' + String(key || 'k').slice(0, 80)
    return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120)
  }

  function persistClipToFirestore(rec) {
    if (!rec || !rec.audioDataUrl || !rec.key) return Promise.resolve(false)
    // Evitar docs gigantes (>700KB approx)
    if (String(rec.audioDataUrl).length > 700000) {
      console.warn('[PIX audio] clip demasiado grande para Firestore, solo IDB')
      return Promise.resolve(false)
    }
    return ensureFirestore().then(function (pack) {
      return waitAuthUser(pack).then(function (user) {
        var ids = resolveCompanyUserIds()
        var uid = (user && user.uid) || ids.uid
        var cid = ids.cid
        if (!uid || !cid) return false
        var id = clipDocId(rec.role, rec.key)
        var ref = pack.fs.doc(pack.db, 'companies', cid, 'ai_audio', uid, 'clips', id)
        return pack.fs.setDoc(ref, {
          role: rec.role,
          text: String(rec.text || '').slice(0, 2000),
          key: rec.key,
          audioDataUrl: rec.audioDataUrl,
          at: rec.at || Date.now(),
          format: 'audio'
        }, { merge: true }).then(function () {
          console.log('[PIX audio] Firestore OK', rec.role, rec.key.slice(0, 40))
          // NO reescribir ai_chats (eso remountaba React y colapsaba el chat)
          return true
        })
      })
    }).catch(function (err) {
      console.warn('[PIX audio] Firestore persist fail', err && err.message ? err.message : err)
      return false
    })
  }

  /** Marca el mensaje en ai_chats para que quede como audio aunque falle el match de texto */
  function tagChatMessageAsAudio(pack, cid, uid, rec) {
    try {
      var ref = pack.fs.doc(pack.db, 'companies', cid, 'ai_chats', uid)
      return pack.fs.getDoc(ref).then(function (snap) {
        if (!snap.exists()) return false
        var data = snap.data() || {}
        var msgs = Array.isArray(data.messages) ? data.messages.slice() : []
        var want = textKey(rec.text || '')
        var changed = false
        for (var i = msgs.length - 1; i >= 0; i--) {
          var m = msgs[i]
          if (!m) continue
          var role = m.role === 'user' || m.role === 'assistant' ? m.role : ''
          if (role && role !== rec.role) continue
          var content = String(m.content || m.text || '')
          if (!keysMatch(content, rec.text) && textKey(content) !== want) continue
          msgs[i] = Object.assign({}, m, {
            format: 'audio',
            isAudio: true,
            audioKey: rec.key,
            mediaType: 'audio'
          })
          changed = true
          break
        }
        if (!changed) return false
        return pack.fs.setDoc(ref, { messages: msgs }, { merge: true }).then(function () { return true })
      })
    } catch (e) {
      return Promise.resolve(false)
    }
  }

  function loadClipsFromFirestore() {
    return ensureFirestore().then(function (pack) {
      return waitAuthUser(pack).then(function (user) {
        var ids = resolveCompanyUserIds()
        var uid = (user && user.uid) || ids.uid
        var cid = ids.cid
        if (!uid || !cid) return []
        var col = pack.fs.collection(pack.db, 'companies', cid, 'ai_audio', uid, 'clips')
        return pack.fs.getDocs(col).then(function (snap) {
          var rows = []
          snap.forEach(function (doc) {
            var d = doc.data() || {}
            if (!d.audioDataUrl || !d.key) return
            rows.push({
              id: scopeId() + '|' + d.role + '|' + d.key,
              scope: scopeId(),
              role: d.role,
              text: d.text || '',
              key: d.key,
              audioDataUrl: d.audioDataUrl,
              at: d.at || 0
            })
          })
          rows.sort(function (a, b) { return (a.at || 0) - (b.at || 0) })
          if (rows.length > FS_AUDIO_MAX) rows = rows.slice(-FS_AUDIO_MAX)
          console.log('[PIX audio] Firestore cargó', rows.length, 'clips')
          return rows
        })
      })
    }).catch(function (err) {
      console.warn('[PIX audio] Firestore load fail', err && err.message ? err.message : err)
      return []
    })
  }

  function clearFirestoreAudioClips() {
    return ensureFirestore().then(function (pack) {
      return waitAuthUser(pack).then(function (user) {
        var ids = resolveCompanyUserIds()
        var uid = (user && user.uid) || ids.uid
        var cid = ids.cid
        if (!uid || !cid) return
        var col = pack.fs.collection(pack.db, 'companies', cid, 'ai_audio', uid, 'clips')
        return pack.fs.getDocs(col).then(function (snap) {
          var ops = []
          snap.forEach(function (doc) {
            ops.push(pack.fs.deleteDoc(doc.ref))
          })
          return Promise.all(ops)
        })
      })
    }).catch(function () {})
  }

  function scopeId() {
    var ids = resolveCompanyUserIds()
    return String(ids.uid || 'anon') + '::' + String(ids.cid || 'co')
  }

  function scopeCandidates() {
    var list = [scopeId()]
    try {
      var u = JSON.parse(localStorage.getItem('user') || 'null')
      var co = JSON.parse(localStorage.getItem('company') || 'null')
      var uid = (u && (u.id || u.uid || u._id)) || 'anon'
      var legacy = String(uid) + '::' + String((co && (co.id || co._id)) || 'co')
      if (list.indexOf(legacy) < 0) list.push(legacy)
    } catch (e) {}
    return list
  }

  function openAudioDb() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) {
        reject(new Error('no-idb'))
        return
      }
      var req = indexedDB.open(IDB_NAME, 1)
      req.onupgradeneeded = function () {
        var db = req.result
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          var st = db.createObjectStore(IDB_STORE, { keyPath: 'id' })
          st.createIndex('scope', 'scope', { unique: false })
          st.createIndex('at', 'at', { unique: false })
        }
      }
      req.onsuccess = function () { resolve(req.result) }
      req.onerror = function () { reject(req.error || new Error('idb-open')) }
    })
  }

  function idbPut(rec) {
    return openAudioDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IDB_STORE, 'readwrite')
        tx.objectStore(IDB_STORE).put(rec)
        tx.oncomplete = function () { resolve(true) }
        tx.onerror = function () { reject(tx.error) }
      })
    })
  }

  function idbGetAllScoped() {
    var scopes = scopeCandidates()
    return openAudioDb().then(function (db) {
      return Promise.all(scopes.map(function (sc) {
        return new Promise(function (resolve) {
          try {
            var tx = db.transaction(IDB_STORE, 'readonly')
            var idx = tx.objectStore(IDB_STORE).index('scope')
            var req = idx.getAll(sc)
            req.onsuccess = function () { resolve(req.result || []) }
            req.onerror = function () { resolve([]) }
          } catch (e) { resolve([]) }
        })
      })).then(function (groups) {
        var out = []
        var seen = {}
        groups.forEach(function (rows) {
          ;(rows || []).forEach(function (r) {
            if (!r || seen[r.id]) return
            seen[r.id] = true
            out.push(r)
          })
        })
        return out
      })
    }).catch(function () { return [] })
  }

  function idbPrune() {
    return idbGetAllScoped().then(function (rows) {
      if (!rows || rows.length <= IDB_MAX) return
      rows.sort(function (a, b) { return (a.at || 0) - (b.at || 0) })
      var drop = rows.slice(0, rows.length - IDB_MAX)
      return openAudioDb().then(function (db) {
        return new Promise(function (resolve) {
          var tx = db.transaction(IDB_STORE, 'readwrite')
          var st = tx.objectStore(IDB_STORE)
          drop.forEach(function (r) { try { st.delete(r.id) } catch (e) {} })
          tx.oncomplete = function () { resolve() }
          tx.onerror = function () { resolve() }
        })
      })
    }).catch(function () {})
  }

  function persistClip(role, text, audioDataUrl) {
    if (!audioDataUrl || !text) return
    var key = textKey(text)
    var sc = scopeId()
    var rec = {
      id: sc + '|' + role + '|' + key,
      scope: sc,
      role: role,
      text: String(text).slice(0, 2000),
      key: key,
      audioDataUrl: audioDataUrl,
      at: Date.now()
    }
    var found = false
    for (var i = 0; i < state.storeCache.length; i++) {
      if (state.storeCache[i].id === rec.id) {
        state.storeCache[i] = rec
        found = true
        break
      }
    }
    if (!found) state.storeCache.push(rec)
    if (role === 'assistant') state.replyAudio[key] = audioDataUrl
    if (role === 'user') {
      var hasOut = false
      for (var o = 0; o < state.outbound.length; o++) {
        if (keysMatch(state.outbound[o].text, text)) {
          state.outbound[o].audioDataUrl = audioDataUrl
          hasOut = true
          break
        }
      }
      if (!hasOut) state.outbound.push({ text: text, audioDataUrl: audioDataUrl, at: rec.at })
      if (state.outbound.length > 24) state.outbound = state.outbound.slice(-24)
    }
    idbPut(rec).then(function () { return idbPrune() }).catch(function (err) {
      console.warn('[PIX audio-msg] persist IDB fail', err)
      try {
        if (audioDataUrl.length < 400000) {
          localStorage.setItem(
            'apli_pix_aud_' + role + '_' + key.slice(0, 80),
            JSON.stringify({ text: text, audioDataUrl: audioDataUrl, at: rec.at })
          )
        }
      } catch (eLs) {}
    })
    // Persistencia durable en Firestore (sobrevive recargas / otros dispositivos mismo user)
    persistClipToFirestore(rec)
  }

  function mergeClipRows(rows) {
    if (!rows || !rows.length) return
    rows.forEach(function (rec) {
      if (!rec || !rec.audioDataUrl || !rec.key) return
      var found = false
      for (var i = 0; i < state.storeCache.length; i++) {
        if (state.storeCache[i].id === rec.id || (state.storeCache[i].key === rec.key && state.storeCache[i].role === rec.role)) {
          state.storeCache[i] = rec
          found = true
          break
        }
      }
      if (!found) state.storeCache.push(rec)
      if (rec.role === 'user') {
        var has = false
        for (var o = 0; o < state.outbound.length; o++) {
          if (keysMatch(state.outbound[o].text, rec.text) || textKey(state.outbound[o].text) === rec.key) {
            state.outbound[o].audioDataUrl = rec.audioDataUrl
            has = true
            break
          }
        }
        if (!has) state.outbound.push({ text: rec.text, audioDataUrl: rec.audioDataUrl, at: rec.at || 0 })
      } else {
        state.replyAudio[rec.key] = rec.audioDataUrl
      }
      // espejo a IDB
      idbPut(rec).catch(function () {})
    })
    if (state.outbound.length > 24) state.outbound = state.outbound.slice(-24)
  }

  function loadPersistedClips() {
    // Ya no borrar caché al iniciar (antes v16 la vaciaba y se perdía el audio al recargar)
    return idbGetAllScoped().then(function (rows) {
      state.storeCache = rows || []
      mergeClipRows(state.storeCache.slice())
      state.storeReady = true
      console.log('[PIX audio-msg] IDB restaurados', state.storeCache.length)
      restoreAllAudioNow()
      // Firestore (fuente de verdad entre recargas)
      return loadClipsFromFirestore().then(function (fsRows) {
        if (fsRows && fsRows.length) {
          mergeClipRows(fsRows)
          console.log('[PIX audio-msg] total clips', state.storeCache.length)
          restoreAllAudioNow()
        }
      })
    }).catch(function () {
      state.storeReady = true
      return loadClipsFromFirestore().then(function (fsRows) {
        mergeClipRows(fsRows || [])
        restoreAllAudioNow()
      })
    })
  }

  /** Restaura players — suave, sin bombardear el DOM */
  var _restoreBusy = false
  function restoreAllAudioNow() {
    if (_restoreBusy) return
    if (!inPixAudioContext()) return
    _restoreBusy = true
    try {
      allRoots().forEach(function (root) {
        var rows = messageRows(root)
        if (rows.length) restoreAudioOnRows(rows)
      })
    } catch (eR) {
      console.warn('[PIX audio] restore', eR)
    } finally {
      setTimeout(function () { _restoreBusy = false }, 400)
    }
  }

  function looseKey(t) {
    var k = textKey(t).toLowerCase()
    try { k = k.normalize('NFD').replace(/[\u0300-\u036f]/g, '') } catch (eN) {}
    return k.replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim()
  }

  function keysMatch(a, b) {
    var ka = textKey(a)
    var kb = textKey(b)
    if (!ka || !kb) return false
    if (ka === kb) return true
    var la = looseKey(a)
    var lb = looseKey(b)
    if (la && la === lb) return true
    if (la && lb) {
      var ls = la.length < lb.length ? la : lb
      var ll = la.length < lb.length ? lb : la
      if (ls.length > 3 && ll.indexOf(ls) === 0 && ll.length - ls.length <= 12) return true
    }
    // Solo tolerar typewriter incompleto (mismo inicio, casi misma longitud)
    var shorter = ka.length < kb.length ? ka : kb
    var longer = ka.length < kb.length ? kb : ka
    if (longer.indexOf(shorter) === 0 && longer.length - shorter.length <= 12) return true
    return false
  }

  function lookupClipExact(role, text) {
    var key = textKey(text)
    if (!key) return null
    for (var i = state.storeCache.length - 1; i >= 0; i--) {
      var rec = state.storeCache[i]
      if (!rec || rec.role !== role || !rec.audioDataUrl) continue
      if (rec.key === key || textKey(rec.text) === key) return rec
    }
    if (role === 'user') {
      for (var o = state.outbound.length - 1; o >= 0; o--) {
        var item = state.outbound[o]
        if (!item || !item.fromMic || !item.audioDataUrl) continue
        if (textKey(item.text) === key) {
          return { audioDataUrl: item.audioDataUrl, text: item.text, key: key }
        }
      }
    }
    return null
  }

  function lookupClip(role, text) {
    var exact = lookupClipExact(role, text)
    if (exact) return exact
    if (role !== 'assistant') return null
    var key = textKey(text)
    if (key && state.replyAudio[key]) {
      return { audioDataUrl: state.replyAudio[key], text: text, key: key }
    }
    return null
  }

  function rowHasAudio(row, role) {
    if (!row) return false
    if (row.querySelector('[data-apli-audio-bubble][data-apli-audio-role="' + role + '"]')) return true
    var n = row.nextElementSibling
    if (n && n.getAttribute) {
      var w = String(n.getAttribute('data-apli-audio-wrap') || '')
      if (w.indexOf(role + ':') === 0) return true
    }
    // Tras remount React el wrap puede quedar lejos: buscar por key
    var key = row.getAttribute('data-apli-audio-bound') || textKey(row.getAttribute('data-apli-audio-transcript') || getRowText(row) || '')
    if (key && key.length > 2) {
      var byId = document.getElementById(wrapIdFor(role, key, row))
      if (byId) return true
    }
    return false
  }

  /** Repega wraps desalineados al lado de su fila (React los deja huérfanos) */
  function rehomeAudioWraps(rows) {
    if (!rows || !rows.length) return
    var wraps = []
    try { wraps = document.querySelectorAll('.apli-pix-audio-wrap') } catch (eQ) { wraps = [] }
    for (var w = 0; w < wraps.length; w++) {
      var wrap = wraps[w]
      var role = wrap.getAttribute('data-apli-audio-role') || ''
      if (role !== 'user' && role !== 'assistant') continue
      var p = wrap.querySelector('.apli-pix-audio-tr p')
      var tr = p ? String(p.textContent || '') : ''
      var key = wrap.getAttribute('data-apli-audio-key') || textKey(tr)
      var row = null
      for (var i = rows.length - 1; i >= 0; i--) {
        var candidate = rows[i]
        var rowRole = isUserRow(candidate) ? 'user' : 'assistant'
        if (rowRole !== role) continue
        var bound = candidate.getAttribute('data-apli-audio-bound') || ''
        var rt = textKey(rowVoiceText(candidate))
        if ((key && bound === key) || (key && rt === key)) {
          row = candidate
          break
        }
      }
      if (!row || !row.parentNode) continue
      try {
        if (key) row.setAttribute('data-apli-audio-bound', key)
        if (tr) row.setAttribute('data-apli-audio-transcript', tr.slice(0, 2000))
      } catch (eA) {}
      if (row.nextElementSibling === wrap) continue
      try {
        if (row.nextSibling) row.parentNode.insertBefore(wrap, row.nextSibling)
        else row.parentNode.appendChild(wrap)
      } catch (eM) {}
    }
  }

  function mirrorClip(row, role, text) {
    try {
      var myScroller = row.closest('.overflow-y-auto')
      var wraps = document.querySelectorAll('[data-apli-audio-wrap^="' + role + ':"]')
      for (var i = wraps.length - 1; i >= 0; i--) {
        var w = wraps[i]
        if (w.closest('.overflow-y-auto') === myScroller) continue
        var au = w.querySelector('audio')
        var src = au && (au.getAttribute('src') || au.src)
        if (!src) continue
        var prev = w.previousElementSibling
        var tr = (prev && prev.getAttribute && prev.getAttribute('data-apli-audio-transcript')) || ''
        if (!tr) {
          var p = w.querySelector('.apli-pix-audio-tr p')
          tr = p ? String(p.textContent || '') : ''
        }
        if (!tr || !keysMatch(tr, text)) continue
        if (/^(data:|https?:)/i.test(src)) persistClip(role, tr, src)
        return { audioDataUrl: src, text: tr, key: w.getAttribute('data-apli-audio-key') || textKey(tr) }
      }
    } catch (eM) {}
    return null
  }

  function restoreAudioOnRows(rows) {
    if (!rows || !rows.length) return
    var usedIds = {}
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i]
      var isUser = isUserRow(row)
      var role = isUser ? 'user' : 'assistant'
      if (rowHasAudio(row, role)) {
        var existing = row.nextElementSibling || row.querySelector('[data-apli-audio-bubble]')
        var ek = (existing && existing.getAttribute && (existing.getAttribute('data-apli-audio-key') || '')) || ''
        if (ek) usedIds[ek + '|' + role] = true
        continue
      }
      var body = findBubbleTextNode(row)
      var raw = stripClock((body || row).innerText || '')
      if (raw.length < 2) continue
      var clip = lookupClipExact(role, raw)
      if (!clip || !clip.audioDataUrl) continue
      if (role === 'assistant') {
        var voiceBefore = false
        for (var u = i - 1; u >= 0; u--) {
          if (!isUserRow(rows[u])) continue
          voiceBefore = !!lookupClipExact('user', rowVoiceText(rows[u]))
          break
        }
        if (!voiceBefore) continue
      }
      var clipKey = clip.key || textKey(clip.text || raw)
      var uid = clipKey + '|' + role
      if (usedIds[uid]) continue
      if (attachAudioToRow(row, clip.audioDataUrl, clip.text || raw, isUser, clipKey)) {
        usedIds[uid] = true
        row.setAttribute(isUser ? 'data-apli-audio-user-done' : 'data-apli-audio-bot-done', clipKey)
      }
    }
  }

  function onReportesIa() {
    try {
      return /\/reportes\/ia\/?$/i.test(location.pathname || '')
    } catch (e) {
      return false
    }
  }

  function isAssistTitle(t) {
    return /PIX|Apli\s*Assistent|Assistent|Cerebro/i.test(String(t || ''))
  }

  function floatingPanel() {
    var hs = document.querySelectorAll('h3')
    for (var i = 0; i < hs.length; i++) {
      var t = String(hs[i].textContent || '')
      if (!isAssistTitle(t)) continue
      var box = hs[i].closest('.fixed') || hs[i].closest('[class*="rounded"]')
      if (!box) continue
      var st = window.getComputedStyle(box)
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) continue
      if (String(box.className || '').indexOf('fixed') === -1 && !box.classList.contains('fixed')) continue
      return box
    }
    var fx = document.querySelectorAll('div.fixed')
    for (var f = 0; f < fx.length; f++) {
      var el = fx[f]
      if (!el.querySelector('.overflow-y-auto')) continue
      var txt = String(el.textContent || '')
      if (!isAssistTitle(txt) && txt.indexOf('Escribe un mensaje') === -1) continue
      if (el.closest('.apli-pix-pro-root')) continue
      var cs = window.getComputedStyle(el)
      if (cs.display === 'none' || cs.visibility === 'hidden') continue
      return el
    }
    return null
  }

  function inPixAudioContext() {
    if (onReportesIa()) return true
    return !!floatingPanel()
  }

  function wrapIdFor(role, key, row) {
    var scope = row && row.closest && row.closest('.fixed') ? 'f' : 'p'
    return 'apli-aud-wrap-' + scope + '-' + role + '-' + String(key || '').slice(0, 24)
  }

  /** Todos los chats PIX visibles: pantalla completa y flotante pueden coexistir */
  function allRoots() {
    var roots = []
    if (onReportesIa()) {
      var pro = document.querySelector('.apli-pix-pro-root')
      if (pro) roots.push(pro)
    }
    var fp = floatingPanel()
    if (fp && roots.indexOf(fp) < 0) roots.push(fp)
    return roots
  }

  function activeRoot() {
    if (onReportesIa()) {
      return document.querySelector('.apli-pix-pro-root') || document.body
    }
    return floatingPanel() || document.body
  }

  function evvaUrl() {
    try {
      return window.__apliPixEvvaUrl || localStorage.getItem('apli_evva_url') || 'https://evva-server.onrender.com'
    } catch (e) {
      return 'https://evva-server.onrender.com'
    }
  }

  function evvaSpeed() {
    try {
      return window.__apliPixEvvaSpeed || localStorage.getItem('apli_evva_speed') || 'muy_rapida'
    } catch (e) {
      return 'muy_rapida'
    }
  }

  function evvaVoice() {
    try {
      return window.__apliPixEvvaVoice || localStorage.getItem('apli_evva_voice') || ''
    } catch (e) {
      return ''
    }
  }

  function pickMime() {
    var types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
    for (var i = 0; i < types.length; i++) {
      try {
        if (window.MediaRecorder && MediaRecorder.isTypeSupported(types[i])) return types[i]
      } catch (e) {}
    }
    return ''
  }

  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader()
      fr.onload = function () { resolve(String(fr.result || '')) }
      fr.onerror = function () { reject(fr.error || new Error('read-fail')) }
      fr.readAsDataURL(blob)
    })
  }

  function transcribe(blob) {
    if (typeof window.__apliPixTranscribeBlob === 'function') {
      return window.__apliPixTranscribeBlob(blob)
    }
    return Promise.reject(new Error('stt-unavailable'))
  }

  function cleanTtsText(text) {
    return String(text || '')
      .replace(/\*\*/g, '')
      .replace(/[_#`>]/g, '')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/\n+/g, '. ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1200)
  }

  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0))
    var m = Math.floor(sec / 60)
    var s = sec % 60
    return m + ':' + (s < 10 ? '0' : '') + s
  }

  window.__apliPixMakeReplyAudio = function (text) {
    var clean = cleanTtsText(text)
    if (!clean) return Promise.resolve(null)
    console.log('[PIX A2A] llamando EVVA…', clean.slice(0, 80))
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    var timer = ctrl ? setTimeout(function () { try { ctrl.abort() } catch (eA) {} }, 8000) : null
    var doFetch = window.__apliOrigFetch || fetch
    var ttsBody = {
      text: clean,
      emotion: 'neutral',
      speed: evvaSpeed(),
      velocidad: evvaSpeed(),
      fast: true
    }
    var voice = evvaVoice()
    if (voice) {
      ttsBody.voice = voice
      ttsBody.voz = voice
      ttsBody.voice_id = voice
    }
    var req = doFetch(evvaUrl() + '/tts', {
      method: 'POST',
      mode: 'cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ttsBody),
      signal: ctrl ? ctrl.signal : undefined
    })
      .then(function (res) {
        if (!res.ok) throw new Error('tts ' + res.status)
        return res.json()
      })
      .then(function (data) {
        if (!data || !data.audio_base64) throw new Error('sin audio')
        console.log('[PIX A2A] EVVA OK bytes~', String(data.audio_base64).length)
        return 'data:audio/mpeg;base64,' + data.audio_base64
      })
      .catch(function (err) {
        console.warn('[PIX A2A] EVVA FAIL', err && err.message ? err.message : err)
        return null
      })
    return new Promise(function (resolve) {
      var done = false
      var hard = setTimeout(function () {
        if (done) return
        done = true
        if (timer) clearTimeout(timer)
        try { if (ctrl) ctrl.abort() } catch (eH) {}
        console.warn('[PIX A2A] EVVA timeout')
        resolve(null)
      }, 40000)
      req.then(function (url) {
        if (done) return
        if (url) {
          done = true
          clearTimeout(hard)
          if (timer) clearTimeout(timer)
          resolve(url)
          return
        }
        var alt = (typeof window.__apliGeminiSpeak === 'function')
          ? window.__apliGeminiSpeak(clean)
          : Promise.resolve(null)
        Promise.resolve(alt).then(function (url2) {
          if (done) return
          done = true
          clearTimeout(hard)
          if (timer) clearTimeout(timer)
          resolve(url2 || null)
        })
      })
    })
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

  function findComposerRow() {
    var input = findChatInput()
    if (!input) return null
    // /reportes/ia: host = rescue composer (NUNCA el root de página)
    var rescueHost = input.closest('#apli-pix-rescue-composer')
    if (rescueHost) return rescueHost
    // Footer con border-t (chat flotante / layouts viejos)
    var foot = input.closest('.border-t') || input.closest('[class*="border-t"]')
    if (foot) {
      // No confundir un border-t del layout de página
      if (onReportesIa() && foot.classList && foot.classList.contains('apli-pix-pro-root')) return null
      if (onReportesIa() && foot.querySelector && foot.querySelector('.apli-pix-pro-root')) return null
      return foot
    }
    // ReporteIA: outer = px-5 wrapper; inner = fila input+botones.
    // NUNCA usar .max-w-3xl (es toda la página) — eso escondía el input
    // abajo y dejaba la barra WA arriba / invisible.
    var row = input.parentElement
    if (row && row.parentElement) {
      var outer = row.parentElement
      var cls = String(outer.className || '')
      if (!/overflow-y-auto|space-y-|flex-1/.test(cls)) return outer
    }
    return row || null
  }

  function findChatInput() {
    var root = activeRoot()
    var scope = root && root.querySelectorAll ? root : document
    // Preferir barra rescue visible (tras colapso del nativo)
    var rescue = document.querySelector('#apli-pix-rescue-composer input[data-apli-rescue-input]')
    if (rescue) {
      var rr = rescue.getBoundingClientRect()
      if (rr.height > 8 && rr.width > 40) return rescue
    }
    var nodes = scope.querySelectorAll(
      'input[placeholder*="Pregunta"], input[placeholder*="Escribe"], input[data-apli-ph], input[type="text"]'
    )
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i]
      if (el.closest('#apli-pix-rescue-composer')) continue
      var r = el.getBoundingClientRect()
      var cs = window.getComputedStyle(el)
      if (cs.display === 'none' || cs.visibility === 'hidden') continue
      if (r.height < 8 || r.width < 40) continue
      return el
    }
    return document.querySelector(
      '#apli-pix-rescue-composer input, ' +
      '.apli-pix-pro-root input[placeholder*="Pregunta"], ' +
      'input[placeholder*="Pregunta lo que quieras"]'
    )
  }

  function findNativePixInput() {
    var nodes = document.querySelectorAll('input[placeholder*="Escribe"], textarea[placeholder*="Escribe"], input[placeholder*="Pregunta"]')
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i]
      if (el.closest('#apli-pix-rescue-composer')) continue
      if (el.getAttribute('data-apli-rescue-input')) continue
      var r = el.getBoundingClientRect()
      var cs = window.getComputedStyle(el)
      if (cs.display === 'none' || cs.visibility === 'hidden') continue
      if (r.height < 8 || r.width < 40) continue
      return el
    }
    return null
  }

  function findArrowSend(input) {
    if (!input || !input.parentElement) return null
    var row = input.parentElement
    var btns = row.querySelectorAll('button')
    var fallback = null
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i]
      if (b.getAttribute('data-apli-pix-audio-mic')) continue
      if (b.title && /Colgar|Llamar|Imagen|Adjuntar|Grabar/i.test(b.title)) continue
      if (b.querySelector('svg.lucide-mic, svg.lucide-phone')) continue
      if (b.querySelector('svg.lucide-arrow-up, svg.lucide-send')) return b
      fallback = b
    }
    return fallback
  }

  /** El audio entra por el mismo envío de React que guarda el chat en Firestore. */
  window.__apliPixSendNative = function (text) {
    var t = String(text || '').trim()
    if (!t) return false
    var input = findNativePixInput()
    if (!input) return false
    setReactValue(input, t)
    clickSendWhenReady(input, 0)
    return true
  }

  function findMicButtons() {
    var list = []
    var root = activeRoot()
    var scope = root && root.querySelectorAll ? root : document
    scope.querySelectorAll('button').forEach(function (b) {
      if (b.getAttribute('data-apli-pix-audio-mic')) {
        list.push(b)
        return
      }
      if (!b.querySelector('svg.lucide-mic')) return
      if (b.title && /Colgar|Llamar/i.test(b.title)) return
      list.push(b)
    })
    // tambien mics inyectados por pix-voice
    document.querySelectorAll('[data-apli-pix-mic]').forEach(function (b) {
      if (list.indexOf(b) < 0) list.push(b)
    })
    return list
  }

  function paintMics() {
    findMicButtons().forEach(function (b) {
      b.setAttribute('data-apli-pix-audio-mic', '1')
      b.setAttribute('type', 'button')
      if (state.mode === 'idle' && !state.busy) {
        b.title = 'Grabar audio'
        b.style.background = ''
        b.style.color = ''
        b.style.opacity = '1'
        b.style.display = ''
      } else {
        // Ocultar mic nativo mientras hay barra WA
        b.style.display = 'none'
      }
    })
  }

  function stopTracks() {
    try {
      if (state.stream) {
        state.stream.getTracks().forEach(function (t) {
          try { t.stop() } catch (e) {}
        })
      }
    } catch (e2) {}
    state.stream = null
    try {
      if (state.audioCtx) state.audioCtx.close()
    } catch (e3) {}
    state.audioCtx = null
    state.analyser = null
    if (state.raf) {
      try { cancelAnimationFrame(state.raf) } catch (e4) {}
      state.raf = 0
    }
  }

  function clearTimer() {
    if (state.timerIv) {
      clearInterval(state.timerIv)
      state.timerIv = null
    }
  }

  function revokePreview() {
    try {
      if (state.previewAudio) {
        state.previewAudio.pause()
        state.previewAudio.src = ''
      }
    } catch (e) {}
    state.previewAudio = null
    if (state.previewUrl) {
      try { URL.revokeObjectURL(state.previewUrl) } catch (e2) {}
    }
    state.previewUrl = null
    state.previewBlob = null
  }

  function restoreCollapsedEl(el) {
    if (!el) return
    try {
      el.removeAttribute('data-apli-wa-hide')
      el.style.opacity = ''
      el.style.pointerEvents = ''
      el.style.height = ''
      el.style.minHeight = ''
      el.style.maxHeight = ''
      el.style.overflow = ''
      el.style.padding = ''
      el.style.margin = ''
      el.style.border = ''
      el.style.display = ''
      el.style.visibility = ''
    } catch (e) {}
  }

  function isChatContainer(el) {
    if (!el || !el.classList) return false
    if (el.classList.contains('apli-pix-pro-root')) return true
    if (el.querySelector && el.querySelector('.apli-pix-pro-root')) return true
    if (el.classList.contains('fixed')) return true
    return false
  }

  function forceShowComposer() {
    // Con pix-composer-fix activo, no tocar estilos del pie (causa parpadeo)
    if (document.documentElement.classList.contains('apli-pix-pro-fix')) {
      return findChatInput()
    }
    document.querySelectorAll('[data-apli-wa-hide]').forEach(restoreCollapsedEl)
    var input = findChatInput()
    if (!input) return null
    var row = input.parentElement
    var host = findComposerRow()
    ;[row, host, host && host.parentElement].forEach(function (el) {
      if (!el) return
      if (isChatContainer(el)) return
      restoreCollapsedEl(el)
      try {
        var cs = window.getComputedStyle(el)
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0 || el.offsetHeight < 4) {
          el.style.setProperty('display', '', 'important')
          el.style.setProperty('opacity', '1', 'important')
          el.style.setProperty('visibility', 'visible', 'important')
          /* skip float panel height */
          if (!(el.classList && el.classList.contains('fixed') && /\bbottom-/.test(String(el.className||'')))) {
            el.style.setProperty('height', 'auto', 'important')
            el.style.setProperty('min-height', '48px', 'important')
          }
          el.style.setProperty('overflow', 'visible', 'important')
          el.style.setProperty('pointer-events', 'auto', 'important')
        }
      } catch (e2) {}
    })
    if (host) {
      try {
        host.classList.add('apli-pix-composer-host')
        var foot = host.classList.contains('mt-auto') ? host : host.parentElement
        if (foot && /\bmt-auto\b/.test(String(foot.className || ''))) {
          foot.classList.add('apli-pix-composer-foot')
        }
      } catch (e3) {}
    }
    return input
  }

  function hideComposerNative(hide) {
    // NUNCA colapsar el input nativo: eso dejaba la barra en blanco cuando
    // React remountaba y perdíamos la barra WA. La barra WA va ENCIMA.
    if (hide) return
    forceShowComposer()
  }

  function ensureBar() {
    if (state.bar && document.body.contains(state.bar)) return state.bar
    var host = findComposerRow()
    if (!host) return null
    var bar = document.createElement('div')
    bar.id = 'apli-pix-wa-rec'
    bar.className = 'apli-pix-wa-rec'
    host.insertBefore(bar, host.firstChild)
    state.bar = bar
    return bar
  }

  function renderBar() {
    var bar = ensureBar()
    if (!bar) return
    hideComposerNative(state.mode !== 'idle')
    paintMics()

    if (state.mode === 'idle') {
      bar.style.display = 'none'
      bar.innerHTML = ''
      return
    }

    bar.style.display = 'flex'
    var elapsed = state.mode === 'recording'
      ? Math.floor((Date.now() - state.startedAt) / 1000)
      : (state.previewBlob ? Math.round((state.previewDuration || 0)) : 0)

    if (state.mode === 'recording') {
      bar.innerHTML =
        '<div class="apli-pix-wa-pill">' +
          '<button type="button" class="apli-pix-wa-trash" title="Eliminar" aria-label="Eliminar">' +
            '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>' +
          '</button>' +
          '<span class="apli-pix-wa-dot"></span>' +
          '<span class="apli-pix-wa-timer" data-wa-timer="1">' + fmtTime(elapsed) + '</span>' +
          '<div class="apli-pix-wa-wave" data-wa-wave="1"></div>' +
          '<button type="button" class="apli-pix-wa-pause" title="Pausar / revisar" aria-label="Pausar">' +
            '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>' +
          '</button>' +
        '</div>' +
        '<button type="button" class="apli-pix-wa-send" title="Enviar" aria-label="Enviar">' +
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M22 2L11 13"/><path d="M22 2L15 22l-4-9-9-4 20-7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>' +
        '</button>'

      bar.querySelector('.apli-pix-wa-trash').onclick = function (e) {
        e.preventDefault(); discardAll()
      }
      bar.querySelector('.apli-pix-wa-pause').onclick = function (e) {
        e.preventDefault(); pauseToPreview()
      }
      bar.querySelector('.apli-pix-wa-send').onclick = function (e) {
        e.preventDefault(); pauseToPreview().then(function () { confirmSend() })
      }
      paintWave()
    } else if (state.mode === 'preview' || state.mode === 'busy') {
      var dur = state.previewDuration || 0
      var playing = state.previewAudio && !state.previewAudio.paused
      bar.innerHTML =
        '<div class="apli-pix-wa-pill">' +
          '<button type="button" class="apli-pix-wa-trash" title="Eliminar" aria-label="Eliminar" ' + (state.mode === 'busy' ? 'disabled' : '') + '>' +
            '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>' +
          '</button>' +
          '<button type="button" class="apli-pix-wa-play" title="Escuchar" aria-label="Play" ' + (state.mode === 'busy' ? 'disabled' : '') + '>' +
            (playing
              ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
              : '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>') +
          '</button>' +
          '<div class="apli-pix-wa-seekwrap"><input type="range" class="apli-pix-wa-seek" min="0" max="' + (dur || 0) + '" step="0.01" value="' + ((state.previewAudio && state.previewAudio.currentTime) || 0) + '" ' + (state.mode === 'busy' ? 'disabled' : '') + '/></div>' +
          '<span class="apli-pix-wa-timer" data-wa-ptime="1">' + fmtTime(playing ? (state.previewAudio.currentTime || 0) : dur) + '</span>' +
        '</div>' +
        '<button type="button" class="apli-pix-wa-send" title="' + (state.mode === 'busy' ? 'Enviando...' : 'Enviar') + '" aria-label="Enviar" ' + (state.mode === 'busy' ? 'disabled' : '') + '>' +
          (state.mode === 'busy'
            ? '<span class="apli-pix-wa-spin"></span>'
            : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M22 2L11 13"/><path d="M22 2L15 22l-4-9-9-4 20-7z"/></svg>') +
        '</button>'

      var trash = bar.querySelector('.apli-pix-wa-trash')
      var playBtn = bar.querySelector('.apli-pix-wa-play')
      var seek = bar.querySelector('.apli-pix-wa-seek')
      var sendBtn = bar.querySelector('.apli-pix-wa-send')
      if (trash) trash.onclick = function (e) { e.preventDefault(); if (state.mode !== 'busy') discardAll() }
      if (playBtn) playBtn.onclick = function (e) { e.preventDefault(); if (state.mode !== 'busy') togglePreviewPlay() }
      if (seek) {
        seek.oninput = function () {
          if (!state.previewAudio) return
          try { state.previewAudio.currentTime = Number(seek.value) || 0 } catch (eS) {}
          var tEl = bar.querySelector('[data-wa-ptime]')
          if (tEl) tEl.textContent = fmtTime(state.previewAudio.paused ? dur : state.previewAudio.currentTime)
        }
      }
      if (sendBtn) sendBtn.onclick = function (e) { e.preventDefault(); if (state.mode !== 'busy') confirmSend() }
    }
  }

  function paintWave() {
    var wave = state.bar && state.bar.querySelector('[data-wa-wave]')
    if (!wave) return
    var n = 28
    var html = ''
    for (var i = 0; i < n; i++) {
      var lv = state.levels[i] != null ? state.levels[i] : 0.15
      var h = Math.max(3, Math.round(lv * 18))
      html += '<i style="height:' + h + 'px"></i>'
    }
    wave.innerHTML = html
  }

  function tickLevels() {
    if (state.mode !== 'recording' || !state.analyser) return
    var buf = new Uint8Array(state.analyser.fftSize)
    state.analyser.getByteTimeDomainData(buf)
    var sum = 0
    for (var i = 0; i < buf.length; i++) {
      var v = (buf[i] - 128) / 128
      sum += v * v
    }
    var rms = Math.sqrt(sum / buf.length)
    var lv = Math.min(1, rms * 8)
    state.levels.push(Math.max(0.12, lv))
    if (state.levels.length > 28) state.levels.shift()
    paintWave()
    var tEl = state.bar && state.bar.querySelector('[data-wa-timer]')
    if (tEl) tEl.textContent = fmtTime(Math.floor((Date.now() - state.startedAt) / 1000))
    state.raf = requestAnimationFrame(tickLevels)
  }

  function discardAll() {
    clearTimer()
    try {
      if (state.rec && state.rec.state !== 'inactive') state.rec.stop()
    } catch (e) {}
    state.rec = null
    state.chunks = []
    state.recording = false
    state.busy = false
    state.mode = 'idle'
    stopTracks()
    revokePreview()
    document.querySelectorAll('[data-apli-wa-hide]').forEach(restoreCollapsedEl)
    hideComposerNative(false)
    renderBar()
    paintMics()
  }

  function stopRecorderToBlob() {
    return new Promise(function (resolve) {
      var rec = state.rec
      state.rec = null
      state.recording = false
      clearTimer()
      if (state.raf) {
        try { cancelAnimationFrame(state.raf) } catch (e) {}
        state.raf = 0
      }
      if (!rec || rec.state === 'inactive') {
        var blob0 = new Blob(state.chunks.slice(), { type: state.mime || 'audio/webm' })
        state.chunks = []
        stopTracks()
        resolve(blob0)
        return
      }
      var done = false
      var finish = function () {
        if (done) return
        done = true
        setTimeout(function () {
          var blob = new Blob(state.chunks.slice(), { type: state.mime || (state.chunks[0] && state.chunks[0].type) || 'audio/webm' })
          state.chunks = []
          stopTracks()
          resolve(blob)
        }, 80)
      }
      rec.addEventListener('stop', finish, { once: true })
      try { if (typeof rec.requestData === 'function') rec.requestData() } catch (eR) {}
      try { rec.stop() } catch (eS) { finish() }
      setTimeout(finish, 2000)
    })
  }

  async function pauseToPreview() {
    if (state.mode === 'preview') return
    if (state.mode !== 'recording') return
    var blob = await stopRecorderToBlob()
    if (!blob || blob.size < 400) {
      discardAll()
      return
    }
    revokePreview()
    state.previewBlob = blob
    state.previewUrl = URL.createObjectURL(blob)
    state.previewAudio = new Audio(state.previewUrl)
    state.previewDuration = 0
    state.previewAudio.addEventListener('loadedmetadata', function () {
      state.previewDuration = state.previewAudio.duration || 0
      renderBar()
    })
    state.previewAudio.addEventListener('timeupdate', function () {
      if (state.mode !== 'preview') return
      var seek = state.bar && state.bar.querySelector('.apli-pix-wa-seek')
      var tEl = state.bar && state.bar.querySelector('[data-wa-ptime]')
      if (seek && !seek.matches(':active')) seek.value = String(state.previewAudio.currentTime || 0)
      if (tEl && !state.previewAudio.paused) tEl.textContent = fmtTime(state.previewAudio.currentTime || 0)
    })
    state.previewAudio.addEventListener('ended', function () {
      renderBar()
    })
    state.previewAudio.addEventListener('play', function () { renderBar() })
    state.previewAudio.addEventListener('pause', function () { renderBar() })
    state.mode = 'preview'
    renderBar()
  }

  function togglePreviewPlay() {
    if (!state.previewAudio) return
    if (state.previewAudio.paused) {
      var p = state.previewAudio.play()
      if (p && p.catch) p.catch(function () {})
    } else {
      state.previewAudio.pause()
    }
    renderBar()
  }

  function clickSendWhenReady(input, tries) {
    tries = tries || 0
    var send = findArrowSend(input)
    if (send && !send.disabled) {
      send.click()
      return
    }
    if (tries < 25) {
      setTimeout(function () { clickSendWhenReady(input, tries + 1) }, 80)
      return
    }
    try {
      input.focus()
      var evInit = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }
      input.dispatchEvent(new KeyboardEvent('keydown', evInit))
      input.dispatchEvent(new KeyboardEvent('keypress', evInit))
    } catch (e) {}
  }

  function markAwaitingBotAudio() {
    state.awaitGen += 1
    state.awaitingBotAudio = true
    state.pendingBotMp3 = null
    state.pendingBotText = ''
    state.stableBot = { text: '', since: 0, gen: state.awaitGen }
    state.simpleAwait = true
    state.simpleSince = Date.now()
    state.simpleBusy = false
    state.simpleDoneKey = ''
    state.lockedBotMp3 = null
    state.lockedBotText = ''
    state.seenAudioTicks = 0
    state.evvaGaveUp = false
    state.evvaFails = 0
    window.__apliPixExpectAudioReply = true
    try { document.documentElement.classList.add('apli-a2a-mode') } catch (eA) {}
    console.log('[PIX A2A] modo AUDIO→AUDIO ON (gen ' + state.awaitGen + ')')
  }

  function clearAwaitingBotAudio(reason) {
    state.awaitingBotAudio = false
    state.simpleAwait = false
    window.__apliPixExpectAudioReply = false
    try { document.documentElement.classList.remove('apli-a2a-mode') } catch (eB) {}
    removeGeneratingHint()
    if (reason) console.log('[PIX A2A] fin:', reason)
  }

  /** Envía audio→PIX sin pintar texto en la barra (usa send nativo oculto) */
  function sendTranscript(text, audioDataUrl) {
    var t = String(text || '').trim()
    if (!t) return
    state.outbound.push({ text: t, audioDataUrl: audioDataUrl || null, at: Date.now(), fromMic: !!audioDataUrl })
    if (state.outbound.length > 12) state.outbound.shift()
    window.__apliPixAudioOutbound = { audioDataUrl: audioDataUrl || null, text: t }
    if (audioDataUrl) persistClip('user', t, audioDataUrl)
    markAwaitingBotAudio()
    hideComposerNative(false)
    state.mode = 'idle'
    renderBar()
    paintMics()

    // NUNCA escribir en el input visible (rescue) — eso causaba lag y "nada"
    var sent = false
    try {
      if (typeof window.__apliPixSendNative === 'function') {
        sent = !!window.__apliPixSendNative(t)
      }
    } catch (eSn) {
      console.warn('[PIX A2A] sendNative fail', eSn)
    }

    if (!sent) {
      // Fallback: input React oculto (no rescue)
      var root = document.querySelector('.apli-pix-pro-root')
      var input = null
      if (root) {
        var nodes = root.querySelectorAll('input[type="text"], textarea')
        for (var i = 0; i < nodes.length; i++) {
          if (nodes[i].closest('#apli-pix-rescue-composer')) continue
          if (nodes[i].getAttribute('data-apli-rescue-input')) continue
          input = nodes[i]
          break
        }
      }
      if (input) {
        setReactValue(input, t)
        setTimeout(function () { clickSendWhenReady(input, 0) }, 80)
        sent = true
      }
    }

    if (!sent) {
      console.warn('[PIX A2A] no pude enviar el audio')
      var bar = state.bar || document.getElementById('apli-pix-rescue-composer')
      if (bar) {
        var tip = document.createElement('div')
        tip.className = 'apli-pix-wa-err'
        tip.textContent = 'No pude enviar el audio. Intenta otra vez.'
        bar.appendChild(tip)
        setTimeout(function () { try { tip.remove() } catch (e2) {} }, 2800)
      }
      clearAwaitingBotAudio('send-fail')
      return
    }

    console.log('[PIX A2A] audio enviado a PIX:', t.slice(0, 60))
    setTimeout(syncAudioBubbles, 300)
    setTimeout(syncAudioBubbles, 900)
    setTimeout(a2aTick, 400)
    setTimeout(a2aTick, 1200)
    setTimeout(a2aTick, 2500)
  }

  async function confirmSend() {
    if (state.mode === 'recording') {
      await pauseToPreview()
    }
    if (!state.previewBlob) return
    if (state.busy) return
    try {
      if (state.previewAudio) state.previewAudio.pause()
    } catch (e) {}
    state.busy = true
    state.mode = 'busy'
    renderBar()

    var blob = state.previewBlob
    try {
      var dataUrl = await blobToDataUrl(blob)
      var text = String((await transcribe(blob)) || '').trim()
      if (!text || /^(gracias\.?|thank you\.?|thanks\.?|subtitulos|subtitles)$/i.test(text)) {
        throw new Error('No se entendio el audio')
      }
      revokePreview()
      state.busy = false
      sendTranscript(text, dataUrl)
      paintMics()
    } catch (err) {
      console.warn('[PIX audio-msg] send', err)
      state.busy = false
      state.mode = 'preview'
      renderBar()
      window.__apliPixAudioOutbound = null
      window.__apliPixExpectAudioReply = false
      state.simpleAwait = false
      state.awaitingBotAudio = false
      try { document.documentElement.classList.remove('apli-a2a-mode') } catch (eX) {}
      var bar = state.bar
      if (bar) {
        var tip = document.createElement('div')
        tip.className = 'apli-pix-wa-err'
        tip.textContent = 'No pude procesar el audio. Intenta otra vez.'
        bar.appendChild(tip)
        setTimeout(function () { try { tip.remove() } catch (e2) {} }, 2800)
      }
    }
  }

  async function startRecording() {
    if (window.__apliPixLiveCallActive) return
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return
    if (state.mode !== 'idle') return
    try {
      var stream
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        })
      } catch (eStrict) {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      }
      if (state.mode !== 'idle') {
        stream.getTracks().forEach(function (t) { try { t.stop() } catch (e) {} })
        return
      }
      state.stream = stream
      state.mime = pickMime()
      state.chunks = []
      state.levels = []
      try {
        state.audioCtx = new (window.AudioContext || window.webkitAudioContext)()
        var src = state.audioCtx.createMediaStreamSource(stream)
        state.analyser = state.audioCtx.createAnalyser()
        state.analyser.fftSize = 256
        src.connect(state.analyser)
      } catch (eA) {}

      var rec
      try {
        rec = state.mime
          ? new MediaRecorder(stream, { mimeType: state.mime, audioBitsPerSecond: 96000 })
          : new MediaRecorder(stream)
      } catch (eM) {
        rec = new MediaRecorder(stream)
        state.mime = rec.mimeType || ''
      }
      state.rec = rec
      rec.ondataavailable = function (ev) {
        if (ev.data && ev.data.size) state.chunks.push(ev.data)
      }
      rec.onerror = function () { discardAll() }
      try { rec.start(200) } catch (eS) { rec.start() }

      state.startedAt = Date.now()
      state.recording = true
      state.mode = 'recording'
      renderBar()
      tickLevels()
    } catch (err) {
      console.warn('[PIX audio-msg] mic', err)
      discardAll()
      var denied = err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError' || err.name === 'SecurityError')
      window.alert(denied
        ? 'APLI no tiene permiso de micrófono. Acepta el permiso cuando Android lo pida, o actívalo en Ajustes → Aplicaciones → APLI → Permisos.'
        : 'No pude abrir el micrófono. Revisa que el emulador tenga micrófono y vuelve a intentar.')
    }
  }

  // Mic ahora solo INICIA; pausa/enviar van en la barra WA
  window.__apliPixToggleAudioMsg = function (ev) {
    if (ev && typeof ev.stopImmediatePropagation === 'function') {
      try { ev.preventDefault(); ev.stopImmediatePropagation(); ev.stopPropagation() } catch (e) {}
    }
    if (!inPixAudioContext()) return
    var now = Date.now()
    if (now - state.lastToggleAt < 400) return
    state.lastToggleAt = now
    if (state.busy || state.mode === 'busy') return
    if (state.mode === 'idle') startRecording()
    else if (state.mode === 'recording') pauseToPreview()
    else if (state.mode === 'preview') togglePreviewPlay()
  }

  function wireMic(btn) {
    if (!btn || btn.__apliPixAudioWiredV5) return
    btn.__apliPixAudioWiredV5 = true
    btn.setAttribute('data-apli-pix-audio-mic', '1')
    btn.setAttribute('type', 'button')
    btn.title = 'Grabar audio'
    btn.addEventListener('click', function (e) {
      window.__apliPixToggleAudioMsg(e)
    }, true)
  }

  function scan() {
    if (!inPixAudioContext()) {
      if (state.mode !== 'idle' || document.querySelector('[data-apli-wa-hide]')) {
        try { discardAll() } catch (e) {}
      }
      return
    }
    findMicButtons().forEach(wireMic)
    paintMics()

    // En idle: NO tocar estilos del composer (evita parpadeo con React remount)
    if (state.mode === 'idle') {
      if (state.bar && document.body.contains(state.bar)) {
        try {
          state.bar.style.display = 'none'
          state.bar.innerHTML = ''
        } catch (e4) {}
      }
      return
    }

    var bar = ensureBar()
    if (!bar || !document.body.contains(bar)) {
      try { discardAll() } catch (e2) {}
      return
    }
    renderBar()
  }

  window.__apliPixForceShowComposer = forceShowComposer
  window.__apliPixAudioState = state

  function escHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  function textKey(t) {
    return String(t || '')
      .replace(/\*\*/g, '')
      .replace(/__+/g, '')
      .replace(/[*_#`>]+/g, '')
      .replace(/\s*·\s*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 400)
  }

  function stripClock(t) {
    return String(t || '')
      .replace(/\s*\d{1,2}:\d{2}(\s*[ap]\.?\s*m\.?)?\s*$/i, '')
      .replace(/\s+/g, ' ')
      .trim()
  }

  function findBubbleTextNode(row) {
    if (!row) return null
    return (
      row.querySelector('.whitespace-pre-line') ||
      row.querySelector('.leading-relaxed') ||
      row.querySelector('p') ||
      null
    )
  }

  function findMessageBubbleHost(row) {
    if (!row) return null
    // Burbuja real del mensaje (compacta), NUNCA el flex justify-end/start exterior
    var candidates = row.querySelectorAll('.rounded-2xl, .rounded-tr-none, .rounded-tl-none, [class*="rounded-2xl"]')
    for (var i = 0; i < candidates.length; i++) {
      var c = candidates[i]
      var cls = String(c.className || '')
      // avatar circles are also rounded — skip tiny ones
      var r = c.getBoundingClientRect()
      if (r.width > 0 && r.width < 48 && r.height < 48) continue
      if (/w-9|w-8|h-9|h-8|rounded-full/.test(cls) && !/p-4|leading|max-w/.test(cls)) continue
      if (c.querySelector && c.querySelector('img.object-cover') && r.width < 56) continue
      return c
    }
    var textNode = findBubbleTextNode(row)
    if (textNode && textNode.parentElement) return textNode.parentElement
    return null
  }

  function createAudioBubble(audioSrc, transcript, isUser, audioKey) {
    var box = document.createElement('div')
    box.className = 'apli-pix-audio-bubble' + (isUser ? ' apli-pix-user-bubble' : ' apli-pix-bot-audio')
    box.setAttribute('data-apli-audio-bubble', '1')
    if (audioKey) box.setAttribute('data-apli-audio-key', audioKey)
    box.setAttribute('data-apli-audio-role', isUser ? 'user' : 'assistant')
    var audio = document.createElement('audio')
    audio.className = 'apli-pix-aud-el'
    audio.setAttribute('preload', 'metadata')
    audio.setAttribute('playsinline', '')
    audio.src = audioSrc
    if (audioKey) audio.setAttribute('data-apli-audio-key', audioKey)
    var details = document.createElement('details')
    details.className = 'apli-pix-audio-tr'
    details.innerHTML =
      '<summary>Transcripción</summary>' +
      '<p>' + escHtml(transcript) + '</p>'
    box.appendChild(audio)
    box.appendChild(details)
    return box
  }

  /** Limpia basura sin borrar players válidos */
  function healCollapsedChat() {
    try {
      document.querySelectorAll('.justify-end.apli-pix-user-bubble, .justify-start.apli-pix-bot-audio').forEach(function (el) {
        el.classList.remove('apli-pix-user-bubble')
        el.classList.remove('apli-pix-bot-audio')
      })
      // Players metidos DENTRO de burbujas React → fuera
      document.querySelectorAll('.rounded-2xl > [data-apli-audio-bubble], .rounded-2xl [data-apli-a2a-wait]').forEach(function (n) {
        try { n.remove() } catch (eR) {}
      })
      // Quitar marcas A2A huérfanas (ocultaban texto sin player → avatar vacío)
      document.querySelectorAll('[data-apli-a2a-msg], [data-apli-audio-bound]').forEach(function (row) {
        var role = isUserRow(row) ? 'user' : 'assistant'
        if (!rowHasAudio(row, role)) {
          try {
            row.removeAttribute('data-apli-a2a-msg')
            row.removeAttribute('data-apli-audio-bound')
          } catch (eU) {}
        }
      })
      // Tip solo si estamos esperando Y aún no hay player de bot
      if (!(state.awaitingBotAudio || state.simpleAwait || window.__apliPixExpectAudioReply) ||
          document.querySelector('.apli-pix-audio-wrap.is-bot audio, [data-apli-audio-role="assistant"] audio')) {
        removeGeneratingHint()
      }
    } catch (eH) {}
  }

  /** Guarda transcript; NO oculta texto (la ocultación es CSS :has(+ wrap)) */
  function markA2ARow(row, key, transcript) {
    if (!row) return
    try {
      if (key) row.setAttribute('data-apli-audio-bound', key)
      if (transcript) row.setAttribute('data-apli-audio-transcript', String(transcript).slice(0, 2000))
      row.classList.remove('apli-pix-user-bubble')
      row.classList.remove('apli-pix-bot-audio')
      // Solo marcar hide si YA hay wrap hermano
      var role = isUserRow(row) ? 'user' : 'assistant'
      if (rowHasAudio(row, role)) row.setAttribute('data-apli-a2a-msg', '1')
      else row.removeAttribute('data-apli-a2a-msg')
    } catch (eM) {}
  }

  /**
   * Audio como HERMANO de la fila React.
   * El texto React se oculta SOLO con CSS :has(+ .apli-pix-audio-wrap) — si no hay wrap, el texto vuelve.
   */
  function attachAudioToRow(row, audioSrc, transcript, isUser, audioKey) {
    if (!row || !audioSrc || !row.parentNode) return false
    var key = audioKey || textKey(transcript || '')
    var wantRole = isUser ? 'user' : 'assistant'

    if (transcript) {
      try { row.setAttribute('data-apli-audio-transcript', String(transcript).slice(0, 2000)) } catch (eT) {}
    }

    var wrapId = wrapIdFor(wantRole, key, row)
    var existing = document.getElementById(wrapId)
    if (existing && existing.closest('.overflow-y-auto') !== row.closest('.overflow-y-auto')) existing = null
    if (!existing && row.nextElementSibling && row.nextElementSibling.getAttribute('data-apli-audio-wrap') === wantRole + ':' + key) {
      existing = row.nextElementSibling
    }
    // Repegar wrap si quedó lejos tras remount React
    if (existing && existing.previousElementSibling !== row) {
      try {
        if (row.nextSibling) row.parentNode.insertBefore(existing, row.nextSibling)
        else row.parentNode.appendChild(existing)
      } catch (eMv) {}
    }
    if (existing) {
      var a0 = existing.querySelector('audio')
      if (a0 && audioSrc && a0.getAttribute('src') !== audioSrc) a0.src = audioSrc
      markA2ARow(row, key, transcript)
      return true
    }

    var wrap = document.createElement('div')
    wrap.id = wrapId
    wrap.setAttribute('data-apli-audio-wrap', wantRole + ':' + key)
    wrap.setAttribute('data-apli-audio-bubble', '1')
    wrap.setAttribute('data-apli-audio-role', wantRole)
    wrap.setAttribute('data-apli-audio-key', key)
    wrap.className = 'apli-pix-audio-wrap ' + (isUser ? 'is-user' : 'is-bot')

    var bubble = createAudioBubble(audioSrc, transcript, isUser, key)
    wrap.appendChild(bubble)

    try {
      if (row.nextSibling) row.parentNode.insertBefore(wrap, row.nextSibling)
      else row.parentNode.appendChild(wrap)
    } catch (eIns) {
      return false
    }

    markA2ARow(row, key, transcript)
    enhanceAudios()
    return true
  }

  function messageRows(root) {
    var area = (root && root.querySelector('.overflow-y-auto')) || root || document
    var rows = []
    // Solo filas exteriores (NO flex-row-reverse internos → cruzaba índices/audios)
    var nodes = area.querySelectorAll('.justify-end, .justify-start')
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i]
      var nested = false
      var p = n.parentElement
      while (p && p !== area && p !== document.body) {
        var pc = String(p.className || '')
        if (pc.indexOf('justify-end') !== -1 || pc.indexOf('justify-start') !== -1) {
          nested = true
          break
        }
        p = p.parentElement
      }
      if (nested) continue
      var hasBubble = rowHasAudio(n, isUserRow(n) ? 'user' : 'assistant') ||
        !!(n.getAttribute && n.getAttribute('data-apli-a2a-msg'))
      var marked = (n.getAttribute && n.getAttribute('data-apli-audio-transcript')) || ''
      var txt = marked.length > 1 ? marked : stripClock((findBubbleTextNode(n) || n).innerText || '')
      if (txt.length < 2 && !hasBubble) continue
      rows.push(n)
    }
    return rows
  }

  function isUserRow(row) {
    var cls = String(row.className || '')
    return cls.indexOf('justify-end') !== -1
  }

  function getRowText(row) {
    if (!row) return ''
    var marked = row.getAttribute('data-apli-audio-transcript')
    if (marked && marked.length > 1) return stripClock(marked)
    var det = row.querySelector('.apli-pix-audio-tr p')
    if (det && String(det.textContent || '').trim().length > 1) {
      return stripClock(det.textContent || '')
    }
    var body = findBubbleTextNode(row)
    if (body) {
      var t = String(body.textContent || body.innerText || '').trim()
      if (t.length > 1) return stripClock(t)
    }
    var cloneTxt = ''
    try {
      var clone = row.cloneNode(true)
      clone.querySelectorAll('[data-apli-a2a-wait], [data-apli-audio-bubble], .apli-pix-aud').forEach(function (n) {
        try { n.remove() } catch (e0) {}
      })
      cloneTxt = String(clone.textContent || '')
    } catch (e1) {
      cloneTxt = String(row.textContent || '')
    }
    return stripClock(
      cloneTxt
        .replace(/Transcripción/gi, ' ')
        .replace(/Generando audio…?/gi, ' ')
        .replace(/\b\d:\d{2}\b/g, ' ')
    )
  }

  function findOutboundUserIndex(rows) {
    // 1) Por atributo data (más fiable: el texto puede estar oculto)
    for (var o = state.outbound.length - 1; o >= 0; o--) {
      var item = state.outbound[o]
      if (!item || !item.fromMic || !item.audioDataUrl || !item.text) continue
      var want = textKey(item.text)
      for (var r = 0; r < rows.length; r++) {
        var row = rows[r]
        if (!isUserRow(row)) continue
        if (row.getAttribute('data-apli-audio-user-done') === want || textKey(rowVoiceText(row)) === want) {
          return { index: r, item: item, row: row }
        }
      }
    }
    // 2) Última burbuja de usuario con audio (esta sesión)
    for (var r2 = rows.length - 1; r2 >= 0; r2--) {
      if (!isUserRow(rows[r2])) continue
      if (rows[r2].querySelector('[data-apli-audio-bubble][data-apli-audio-role="user"]')) {
        return { index: r2, item: state.outbound[state.outbound.length - 1] || null, row: rows[r2] }
      }
    }
    return null
  }

  function findBotAfterUser(rows, userIndex) {
    var found = null
    for (var j = userIndex + 1; j < rows.length; j++) {
      var arow = rows[j]
      if (isUserRow(arow)) continue
      if (arow.querySelector && arow.querySelector('.animate-bounce')) continue
      found = arow
    }
    return found
  }

  function botTextStable(atxt) {
    var now = Date.now()
    if (atxt === state.stableBot.text && state.stableBot.gen === state.awaitGen) {
      return now - state.stableBot.since >= 250
    }
    state.stableBot = { text: atxt, since: now, gen: state.awaitGen }
    return false
  }

  function requestBotMp3(atxt, gen) {
    if (state.evvaGaveUp) return
    if (!lastUserMessageIsMic(messageRows(activeRoot()))) return
    var key = textKey(atxt)
    if (!key || key.length < 2) return
    if (state.replyPending[key]) return
    // No bloquear todo el gen: permitir TTS del texto DOM si difiere del notify
    var retries = state.replyPending['__retries_' + gen] || 0
    if (retries >= 8) {
      console.warn('[PIX audio-msg] EVVA falló muchas veces — sigo reintentando en tick')
      state.replyPending['__retries_' + gen] = 0
      return
    }
    state.replyPending[key] = true
    state.lastReplyKey = key
    state.pendingBotText = atxt
    console.log('[PIX audio-msg] EVVA TTS gen' + gen + '…', key.slice(0, 80))
    window.__apliPixMakeReplyAudio(atxt).then(function (url) {
      state.replyPending[key] = false
      if (gen !== state.awaitGen) return
      if (!url) {
        console.warn('[PIX audio-msg] EVVA sin MP3')
        giveUpVoiceReply()
        return
      }
      state.replyAudio[key] = url
      state.pendingBotMp3 = url
      state.pendingBotText = atxt
      persistClip('assistant', atxt, url)
      console.log('[PIX audio-msg] EVVA OK, pegando…')
      syncAudioBubbles()
    })
  }

  function syncAudioBubbles() {
    if (!inPixAudioContext()) return
    allRoots().forEach(function (r0) {
      if (r0 !== activeRoot()) restoreAudioOnRows(messageRows(r0))
    })
    var root = activeRoot()
    if (!root) return
    var rows = messageRows(root)

    restoreAudioOnRows(rows)

    // 1) Usuario
    for (var o = state.outbound.length - 1; o >= 0; o--) {
      var item = state.outbound[o]
      if (!item || !item.audioDataUrl || !item.text) continue
      var want = textKey(item.text)
      for (var r = rows.length - 1; r >= 0; r--) {
        var row = rows[r]
        if (!isUserRow(row)) continue
        if (row.getAttribute('data-apli-audio-user-done') === want) {
          if (!rowHasAudio(row, 'user')) {
            attachAudioToRow(row, item.audioDataUrl, item.text, true, want)
          }
          break
        }
        if (item.fromMic && textKey(getRowText(row)) === want) {
          if (attachAudioToRow(row, item.audioDataUrl, item.text, true, want)) {
            row.setAttribute('data-apli-audio-user-done', want)
            row.setAttribute('data-apli-audio-transcript', item.text)
            persistClip('user', item.text, item.audioDataUrl)
          }
          break
        }
      }
    }

    // 2) PIX responde en audio solo si el último mensaje del usuario fue una grabación
    if (!lastUserMessageIsMic(rows)) {
      enhanceAudios()
      return
    }
    if (!state.awaitingBotAudio && !window.__apliPixExpectAudioReply && !state.pendingBotMp3) {
      enhanceAudios()
      return
    }

    var hit = findOutboundUserIndex(rows)
    var arow = hit ? findBotAfterUser(rows, hit.index) : null

    // Fallback: última respuesta bot sin nuestro player (mientras esperamos)
    if (!arow && (state.awaitingBotAudio || window.__apliPixExpectAudioReply || state.pendingBotMp3)) {
      for (var j = rows.length - 1; j >= 0; j--) {
        if (isUserRow(rows[j])) continue
        if (rows[j].querySelector && rows[j].querySelector('.animate-bounce')) continue
        var hasOk = rowHasAudio(rows[j], 'assistant')
        if (!hasOk) {
          arow = rows[j]
          break
        }
      }
    }

    if (!arow) {
      enhanceAudios()
      return
    }

    var atxt = getRowText(arow)
    if (atxt.length < 2) {
      enhanceAudios()
      return
    }
    var key = textKey(atxt)

    // Ya tiene player de asistente de ESTA generación → listo
    var existingBot = rowHasAudio(arow, 'assistant')
      ? (arow.nextElementSibling && arow.nextElementSibling.querySelector
          ? arow.nextElementSibling.querySelector('[data-apli-audio-role="assistant"]')
          : arow.querySelector('[data-apli-audio-bubble][data-apli-audio-role="assistant"]'))
      : null
    if (existingBot && arow.getAttribute('data-apli-await-gen') === String(state.awaitGen)) {
      clearAwaitingBotAudio('ya tenía player')
      enhanceAudios()
      return
    }
    // Player viejo de otro turno → quitar wrap hermano (no tocar React)
    if (existingBot && arow.getAttribute('data-apli-await-gen') !== String(state.awaitGen)) {
      try {
        var wrapOld = existingBot.closest ? existingBot.closest('[data-apli-audio-wrap]') : existingBot
        if (wrapOld && wrapOld.getAttribute && wrapOld.getAttribute('data-apli-audio-wrap')) wrapOld.remove()
        else existingBot.remove()
      } catch (eOld) {}
    }

    // MP3 pendiente: pegar SIEMPRE en la respuesta después del audio del user
    var mp3 = state.pendingBotMp3 || state.replyAudio[key] || null
    if (!mp3 && state.pendingBotText) {
      mp3 = state.replyAudio[textKey(state.pendingBotText)] || null
    }

    if (mp3) {
      var transcript = state.pendingBotText || atxt
      if (attachAudioToRow(arow, mp3, transcript, false, textKey(transcript))) {
        arow.setAttribute('data-apli-audio-bot-done', textKey(transcript))
        arow.setAttribute('data-apli-audio-transcript', transcript)
        arow.setAttribute('data-apli-await-gen', String(state.awaitGen))
        state.replyAudio[key] = mp3
        state.replyAudio[textKey(transcript)] = mp3
        persistClip('assistant', transcript, mp3)
        state.pendingBotMp3 = null
        clearAwaitingBotAudio('pegado')
        console.log('[PIX audio-msg] MP3 de PIX pegado')
      }
      enhanceAudios()
      return
    }

    if (!botTextStable(atxt)) {
      enhanceAudios()
      return
    }

    if (state.awaitingBotAudio || window.__apliPixExpectAudioReply) {
      requestBotMp3(atxt, state.awaitGen)
    }
    enhanceAudios()
  }

  // Re-envolver callback IA (por si live-call lo pisa)
  function installAssistantWrap() {
    var cur = window.__apliPixOnAssistantReply
    if (cur && cur.__apliAudioMsgWrapped) return
    var prev = cur
    var wrapped = function (text) {
      if (state.awaitingBotAudio || window.__apliPixExpectAudioReply) {
        var t = String(text || '').trim()
        if (t) {
          var gen = state.awaitGen
          state.pendingBotText = t
          console.log('[PIX audio-msg] callback IA → EVVA gen' + gen, t.slice(0, 70))
          requestBotMp3(t, gen)
          setTimeout(syncAudioBubbles, 300)
          setTimeout(syncAudioBubbles, 1000)
          setTimeout(syncAudioBubbles, 2500)
        }
        return
      }
      if (typeof prev === 'function' && !prev.__apliAudioMsgWrapped) prev(text)
    }
    wrapped.__apliAudioMsgWrapped = true
    window.__apliPixOnAssistantReply = wrapped
  }
  installAssistantWrap()
  setInterval(installAssistantWrap, 2000)

  // Observar nuevas burbujas de PIX mientras esperamos audio (sin mutar texto React)
  try {
    var moTimer = 0
    var mo = new MutationObserver(function () {
      if (!state.awaitingBotAudio && !state.pendingBotMp3 && !window.__apliPixExpectAudioReply) return
      if (moTimer) return
      moTimer = setTimeout(function () {
        moTimer = 0
        a2aTick()
      }, 350)
    })
    mo.observe(document.body, { childList: true, subtree: true })
  } catch (eMo) {}

  /* ===== custom players in bubbles (single time) ===== */
  function buildPlayer(audio) {
    if (!audio || audio.__apliPixAudUi) return
    if (audio.previousElementSibling && audio.previousElementSibling.getAttribute('data-apli-pix-aud')) {
      audio.__apliPixAudUi = true
      return
    }
    audio.__apliPixAudUi = true
    audio.controls = false
    audio.removeAttribute('controls')
    audio.classList.add('apli-pix-aud-el')
    audio.style.display = 'none'

    var wrap = document.createElement('div')
    wrap.className = 'apli-pix-aud'
    wrap.setAttribute('data-apli-pix-aud', '1')

    var btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'apli-pix-aud-btn'
    btn.setAttribute('aria-label', 'Play')
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>'

    var seek = document.createElement('input')
    seek.type = 'range'
    seek.min = '0'
    seek.max = '0'
    seek.value = '0'
    seek.step = '0.01'
    seek.className = 'apli-pix-aud-seek'

    var time = document.createElement('span')
    time.className = 'apli-pix-aud-time'
    time.textContent = '0:00'

    wrap.appendChild(btn)
    wrap.appendChild(seek)
    wrap.appendChild(time)
    if (audio.parentNode) audio.parentNode.insertBefore(wrap, audio)

    var seeking = false
    function showDuration() {
      var d = audio.duration
      if (isFinite(d) && d > 0) time.textContent = fmtTime(d)
      else if (!audio.paused) showCurrent()
      else time.textContent = '0:00'
    }
    function showCurrent() { time.textContent = fmtTime(audio.currentTime || 0) }
    function setPlayingUi(on) {
      if (on) {
        btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>'
        wrap.classList.add('is-playing')
      } else {
        btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>'
        wrap.classList.remove('is-playing')
        showDuration()
      }
    }
    function syncSeekMax() {
      if (isFinite(audio.duration) && audio.duration > 0) {
        seek.max = String(audio.duration)
        if (!wrap.classList.contains('is-playing') && !seeking) showDuration()
      }
    }
    btn.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation()
      if (audio.paused) {
        // Pausar SOLO otros players; este audio es el de ESTA burbuja
        document.querySelectorAll('audio.apli-pix-aud-el').forEach(function (a) {
          if (a !== audio) try { a.pause() } catch (e2) {}
        })
        var p = audio.play()
        if (p && p.catch) p.catch(function () {})
      } else audio.pause()
    })
    seek.addEventListener('pointerdown', function () { seeking = true })
    seek.addEventListener('pointerup', function () { seeking = false })
    seek.addEventListener('input', function () {
      try { audio.currentTime = Number(seek.value) || 0 } catch (e3) {}
      if (audio.paused) showDuration(); else showCurrent()
    })
    audio.addEventListener('loadedmetadata', syncSeekMax)
    audio.addEventListener('durationchange', syncSeekMax)
    audio.addEventListener('play', function () { setPlayingUi(true); showCurrent() })
    audio.addEventListener('pause', function () { setPlayingUi(false) })
    audio.addEventListener('ended', function () {
      setPlayingUi(false); seek.value = '0'
      try { audio.currentTime = 0 } catch (e4) {}
      showDuration()
    })
    audio.addEventListener('timeupdate', function () {
      if (!seeking) seek.value = String(audio.currentTime || 0)
      if (!audio.paused) showCurrent()
    })
    syncSeekMax()
    setPlayingUi(!audio.paused)
  }

  function enhanceAudios() {
    if (!inPixAudioContext()) return
    document.querySelectorAll('.apli-pix-audio-bubble audio, audio.apli-pix-aud-el').forEach(buildPlayer)
  }

  try {
    var old = document.getElementById('apli-pix-audio-msg-css')
    if (old) old.remove()
    var st = document.createElement('style')
    st.id = 'apli-pix-audio-msg-css'
    st.textContent = [
      /* Player compacto — NUNCA estirar el chat */
      '.apli-pix-audio-bubble{display:block;width:auto;max-width:17.5rem;min-width:12rem;box-sizing:border-box;}',
      '.apli-pix-audio-bubble.apli-pix-user-bubble{',
      'background:rgba(56,189,248,.40);border:1px solid rgba(125,211,252,.55);border-radius:1rem;',
      'padding:0.55rem 0.75rem;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);}',
      '.apli-pix-audio-bubble.apli-pix-bot-audio{',
      'background:#fff;border:1px solid #e2e8f0;border-radius:1rem;padding:0.55rem 0.75rem;',
      'box-shadow:0 1px 2px rgba(15,23,42,.06);}',
      '.apli-pix-aud-el{display:none!important;}',
      '.apli-pix-aud{display:flex;align-items:center;gap:8px;width:100%;max-width:16.5rem;box-sizing:border-box;padding:0;}',
      '.apli-pix-aud-btn{flex:0 0 auto;width:32px;height:32px;border-radius:999px;border:none;cursor:pointer;',
      'display:inline-flex;align-items:center;justify-content:center;background:#0f172a;color:#fff;padding:0;}',
      '.apli-pix-user-bubble .apli-pix-aud-btn{background:rgba(12,74,110,.92);}',
      '.apli-pix-aud-seek{flex:1 1 auto;min-width:0;width:100%;accent-color:#0f172a;cursor:pointer;}',
      '.apli-pix-user-bubble .apli-pix-aud-seek{accent-color:#0369a1;}',
      '.apli-pix-aud-time{flex:0 0 auto;min-width:2.4rem;text-align:right;font-size:12px;',
      'font-variant-numeric:tabular-nums;font-weight:600;opacity:.9;}',
      '.apli-pix-audio-tr{margin-top:2px;}',
      '.apli-pix-audio-tr summary{list-style:none;cursor:pointer;user-select:none;display:inline-flex;',
      'align-items:center;gap:6px;font-size:12px;font-weight:600;opacity:.9;padding:2px 0;}',
      '.apli-pix-audio-tr summary::-webkit-details-marker{display:none;}',
      '.apli-pix-audio-tr summary::before{content:"\\25B8";font-size:11px;opacity:.7;}',
      '.apli-pix-audio-tr[open] summary::before{content:"\\25BE";}',
      '.apli-pix-audio-tr p{margin:6px 0 0;font-size:13px;line-height:1.55;opacity:.92;}',
      /* Wrap hermano alineado al chat */
      '.apli-pix-audio-wrap{display:flex;width:100%;box-sizing:border-box;padding:4px 12px 10px;margin-top:0;}',
      '.apli-pix-audio-wrap.is-user{justify-content:flex-end;}',
      '.apli-pix-audio-wrap.is-bot{justify-content:flex-start;padding-left:52px;}',
      /* Ocultar texto React solo si hay wrap hermano (+); si no hay wrap, el texto vuelve */
      '.justify-end:has(+ .apli-pix-audio-wrap.is-user) .rounded-2xl:not(.apli-pix-audio-bubble),',
      '.justify-start:has(+ .apli-pix-audio-wrap.is-bot) .rounded-2xl:not(.apli-pix-audio-bubble),',
      '.justify-start[data-apli-await-audio="1"] .rounded-2xl:not(.apli-pix-audio-bubble){',
      'position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:0!important;',
      'overflow:hidden!important;clip:rect(0,0,0,0)!important;border:0!important;opacity:0!important;',
      'pointer-events:none!important;max-width:1px!important;max-height:1px!important;}',
      '.justify-end:has(+ .apli-pix-audio-wrap.is-user),',
      '.justify-start:has(+ .apli-pix-audio-wrap.is-bot),',
      '.justify-start[data-apli-await-audio="1"]{margin-bottom:0!important;min-height:0!important;height:0!important;overflow:hidden!important;padding:0!important;border:0!important;}',
      '.justify-end:has(+ .apli-pix-audio-wrap.is-user) .text-xs.opacity-40,',
      '.justify-start:has(+ .apli-pix-audio-wrap.is-bot) .text-xs.opacity-40,',
      '.justify-start[data-apli-await-audio="1"] .text-xs.opacity-40,',
      '.justify-end:has(+ .apli-pix-audio-wrap.is-user) time,',
      '.justify-start:has(+ .apli-pix-audio-wrap.is-bot) time,',
      '.justify-start[data-apli-await-audio="1"] time{display:none!important;}',
      /* Anular el bug: fila justify-end NO debe verse como burbuja azul gigante */
      'html.apli-pix-pro .justify-end.apli-pix-user-bubble,',
      'html.apli-pix-pro .justify-start.apli-pix-bot-audio,',
      '.apli-pix-pro-root .justify-end.apli-pix-user-bubble{',
      'background:transparent!important;border:none!important;box-shadow:none!important;',
      'backdrop-filter:none!important;-webkit-backdrop-filter:none!important;padding:0!important;}',
      '.apli-a2a-wait{font-size:13px;opacity:.7;font-weight:600;padding:4px 16px 10px 52px;}',
      /* WhatsApp-style recorder */
      '.apli-pix-wa-rec{display:none;align-items:center;gap:10px;width:100%;padding:4px 0 8px;box-sizing:border-box;}',
      /* Composer: no pelear con pix-composer-fix (evita sticky/fixed parpadeo) */
      '.apli-pix-wa-pill{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:10px;',
      'background:#fff;border:1px solid #e2e8f0;border-radius:999px;padding:8px 12px 8px 10px;',
      'box-shadow:0 1px 2px rgba(15,23,42,.04);}',
      '.apli-pix-wa-trash,.apli-pix-wa-pause,.apli-pix-wa-play{flex:0 0 auto;width:36px;height:36px;border:none;',
      'background:transparent;border-radius:999px;cursor:pointer;display:inline-flex;align-items:center;',
      'justify-content:center;color:#334155;}',
      '.apli-pix-wa-trash:hover{color:#dc2626;background:#fef2f2;}',
      '.apli-pix-wa-pause,.apli-pix-wa-play{color:#0f172a;}',
      '.apli-pix-wa-pause:hover,.apli-pix-wa-play:hover{background:#f1f5f9;}',
      '.apli-pix-wa-dot{width:8px;height:8px;border-radius:999px;background:#ef4444;flex:0 0 auto;',
      'animation:apli-wa-blink 1s ease-in-out infinite;}',
      '@keyframes apli-wa-blink{0%,100%{opacity:1}50%{opacity:.35}}',
      '.apli-pix-wa-timer{flex:0 0 auto;font-size:13px;font-weight:600;font-variant-numeric:tabular-nums;color:#0f172a;min-width:2.4rem;}',
      '.apli-pix-wa-wave{flex:1 1 auto;min-width:0;height:22px;display:flex;align-items:center;gap:2px;overflow:hidden;}',
      '.apli-pix-wa-wave i{display:block;width:3px;border-radius:2px;background:#94a3b8;flex:0 0 auto;}',
      '.apli-pix-wa-seekwrap{flex:1 1 auto;min-width:0;display:flex;align-items:center;}',
      '.apli-pix-wa-seek{width:100%;accent-color:#0f172a;cursor:pointer;}',
      '.apli-pix-wa-send{flex:0 0 auto;width:48px;height:48px;border:none;border-radius:999px;cursor:pointer;',
      'background:#0f172a;color:#fff;display:inline-flex;align-items:center;justify-content:center;',
      'box-shadow:0 2px 8px rgba(15,23,42,.18);}',
      '.apli-pix-wa-send:disabled{opacity:.7;cursor:wait;}',
      '.apli-pix-wa-send:hover:not(:disabled){background:#1e293b;}',
      '.apli-pix-wa-spin{width:18px;height:18px;border:2px solid rgba(255,255,255,.35);border-top-color:#fff;',
      'border-radius:999px;animation:apli-wa-spin .7s linear infinite;display:block;}',
      '@keyframes apli-wa-spin{to{transform:rotate(360deg)}}',
      '.apli-pix-wa-err{position:absolute;left:12px;right:12px;bottom:64px;background:#fef2f2;color:#991b1b;',
      'border:1px solid #fecaca;border-radius:10px;padding:8px 12px;font-size:12px;z-index:5;}',
      /* Solo chat FLOTANTE (nunca /reportes/ia) */
      '.apli-pix-float-panel{',
      'top:16px!important;bottom:16px!important;height:auto!important;max-height:none!important;',
      'display:flex!important;flex-direction:column!important;}',
      '@media (max-width:1023px){.apli-pix-float-panel{bottom:calc(5.25rem + 8px)!important;}}',
      '.apli-pix-float-panel > .overflow-y-auto,',
      '.apli-pix-float-panel > .flex-1{',
      'flex:1 1 0%!important;min-height:0!important;max-height:none!important;overflow-y:auto!important;}',
      '.apli-pix-float-panel > .border-t{',
      'margin-top:auto!important;flex:0 0 auto!important;padding-top:8px!important;padding-bottom:8px!important;}',
      /* /reportes/ia: composer siempre al fondo tras audio */
      'html.apli-pix-pro .apli-pix-pro-root{display:flex!important;flex-direction:column!important;min-height:0!important;}',
      'html.apli-pix-pro #apli-pix-rescue-composer{',
      'flex:0 0 auto!important;margin-top:auto!important;order:9999!important;position:relative!important;',
      'top:auto!important;bottom:auto!important;width:100%!important;}'
    ].join('')
    document.head.appendChild(st)
  } catch (eCss) {}


  function floatBottomPx() {
    var gap = 16
    if (window.innerWidth >= 1024) return gap
    var nav = document.querySelector('.mobile-bottom-nav-bar')
    if (!nav) return gap
    try {
      var cs = getComputedStyle(nav)
      if (cs.display === 'none' || cs.visibility === 'hidden') return gap
      var r = nav.getBoundingClientRect()
      var covered = window.innerHeight - r.top
      if (covered < 24) return gap
      return Math.ceil(covered) + 12
    } catch (e) {
      return gap
    }
  }

  function flushFloatingChatFooter() {
    try {
      if (onReportesIa()) {
        repairReportesIaLayout()
        return
      }
      var panel = floatingPanel()
      if (!panel) return
      panel.classList.add('apli-pix-float-panel')
      if (panel.scrollTop > 0) panel.scrollTop = 0
      panel.style.setProperty('top', '16px', 'important')
      panel.style.setProperty('bottom', floatBottomPx() + 'px', 'important')
      panel.style.setProperty('height', 'auto', 'important')
      panel.style.setProperty('max-height', 'none', 'important')
      panel.style.setProperty('min-height', '0', 'important')
      panel.style.setProperty('display', 'flex', 'important')
      panel.style.setProperty('flex-direction', 'column', 'important')
      var kids = panel.children
      for (var i = 0; i < kids.length; i++) {
        var el = kids[i]
        var cls = String(el.className || '')
        if (/\bborder-t\b/.test(cls)) {
          el.style.setProperty('margin-top', 'auto', 'important')
          el.style.setProperty('flex', '0 0 auto', 'important')
          el.style.setProperty('padding-top', '8px', 'important')
          el.style.setProperty('padding-bottom', '8px', 'important')
        } else if (/\boverflow-y-auto\b/.test(cls) || /\bflex-1\b/.test(cls)) {
          el.style.setProperty('flex', '1 1 0%', 'important')
          el.style.setProperty('min-height', '0', 'important')
          el.style.setProperty('max-height', 'none', 'important')
          el.style.setProperty('overflow-y', 'auto', 'important')
        }
      }
    } catch (eF) {}
  }

  function repairReportesIaLayout() {
    try {
      if (!onReportesIa()) return
      var root = document.querySelector('.apli-pix-pro-root')
      if (!root) return
      root.style.setProperty('display', 'flex', 'important')
      root.style.setProperty('flex-direction', 'column', 'important')
      root.style.setProperty('min-height', '0', 'important')
      // Rescue composer SIEMPRE al final del root (nunca dentro del scroll)
      var rescue = document.getElementById('apli-pix-rescue-composer')
      if (rescue) {
        if (rescue.parentElement !== root) root.appendChild(rescue)
        rescue.style.setProperty('display', 'block', 'important')
        rescue.style.setProperty('flex', '0 0 auto', 'important')
        rescue.style.setProperty('margin-top', 'auto', 'important')
        rescue.style.setProperty('order', '9999', 'important')
        rescue.style.setProperty('position', 'relative', 'important')
        rescue.style.setProperty('top', 'auto', 'important')
        rescue.style.setProperty('bottom', 'auto', 'important')
        rescue.style.setProperty('width', '100%', 'important')
      }
      // Mensajes: flex grow
      var kids = root.children
      for (var i = 0; i < kids.length; i++) {
        var el = kids[i]
        if (el.id === 'apli-pix-rescue-composer') continue
        var cls = String(el.className || '')
        if (/overflow-y-auto|flex-1/.test(cls) && !/mt-auto/.test(cls)) {
          el.style.setProperty('flex', '1 1 0%', 'important')
          el.style.setProperty('min-height', '0', 'important')
          el.style.setProperty('overflow-y', 'auto', 'important')
        }
        if (/apli-pix-composer-foot|mt-auto/.test(cls) && el.id !== 'apli-pix-rescue-composer') {
          // pie nativo oculto por composer-fix
          el.style.setProperty('flex', '0 0 0px', 'important')
          el.style.setProperty('max-height', '0', 'important')
          el.style.setProperty('overflow', 'hidden', 'important')
        }
      }
      // WA bar host must stay inside rescue, not page
      var bar = document.getElementById('apli-pix-wa-rec')
      if (bar && rescue && bar.parentElement !== rescue) {
        try { rescue.insertBefore(bar, rescue.firstChild) } catch (eM) {}
      }
    } catch (eR) {}
  }

  enhanceAudios()
  healCollapsedChat()
  a2aTick()
  flushFloatingChatFooter()

  function stripDisclaimers() {
    /* desactivado: escanear todo el DOM cada tick colapsaba layout */
  }

  /* NUNCA ocultar texto React — version vieja dejaba solo avatares */
  function muteMessageText() {
    /* no-op a propósito */
  }

  function ensureGeneratingHint(bot) {
    if (!bot || !bot.parentNode) return
    // Si ya hay player de PIX, NUNCA mostrar "Generando…"
    if (a2aHasPlayer(bot)) {
      removeGeneratingHint()
      return
    }
    if (document.querySelector('[data-apli-audio-wrap^="assistant:"], [data-apli-audio-role="assistant"] audio')) {
      // hay audio de bot en pantalla → no tip
      removeGeneratingHint()
      return
    }
    if (document.querySelector('[data-apli-a2a-wait]')) return
    var tip = document.createElement('div')
    tip.setAttribute('data-apli-a2a-wait', '1')
    tip.className = 'apli-a2a-wait'
    tip.textContent = 'Generando audio…'
    tip.style.cssText = 'padding:4px 16px 10px 52px;font-size:13px;opacity:.75;font-weight:600;'
    try {
      var anchor = bot
      // Insertar DESPUÉS del wrap de audio del user si existe
      if (bot.nextElementSibling && bot.nextElementSibling.getAttribute && bot.nextElementSibling.getAttribute('data-apli-audio-wrap')) {
        anchor = bot.nextElementSibling
      }
      if (anchor.nextSibling) anchor.parentNode.insertBefore(tip, anchor.nextSibling)
      else anchor.parentNode.appendChild(tip)
    } catch (eH) {}
  }

  /** Quita TODOS los "Generando audio…" (el viejo solo miraba el hermano y se quedaba pegado) */
  function removeGeneratingHint() {
    try {
      document.querySelectorAll('[data-apli-a2a-wait], .apli-a2a-wait').forEach(function (el) {
        try { el.remove() } catch (eR) {}
      })
    } catch (e2) {}
  }

  /* ========== AUDIO → AUDIO (simple y estricto) ==========
   * Usuario mandó audio ⇒ la ÚLTIMA respuesta de PIX DEBE ser audio.
   * ======================================================= */
  function a2aHasPlayer(bot) {
    if (!bot) return false
    if (bot.querySelector('[data-apli-audio-bubble][data-apli-audio-role="assistant"] audio')) return true
    var n = bot.nextElementSibling
    return !!(n && n.querySelector && n.querySelector('[data-apli-audio-role="assistant"] audio'))
  }

  function a2aAttach(bot, url, txt) {
    if (!bot || !url || !txt) return false
    var key = textKey(txt)
    removeGeneratingHint()
    var ok = attachAudioToRow(bot, url, txt, false, key)
    if (!ok) return false
    removeGeneratingHint()
    bot.setAttribute('data-apli-await-gen', String(state.awaitGen))
    bot.setAttribute('data-apli-audio-transcript', txt)
    persistClip('assistant', txt, url)
    state.replyAudio[key] = url
    state.lockedBotMp3 = url
    state.lockedBotText = txt
    state.pendingBotMp3 = url
    state.pendingBotText = txt
    state.simpleDoneKey = key
    enhanceAudios()
    clearAwaitingBotAudio('a2aAttach')
    playBotOnce(bot.nextElementSibling)
    return true
  }

  function playBotOnce(wrap) {
    if (!wrap || wrap.getAttribute('data-apli-audio-role') !== 'assistant') return
    if (wrap.getAttribute('data-apli-played') === '1') return
    var audio = wrap.querySelector('audio')
    if (!audio) return
    wrap.setAttribute('data-apli-played', '1')
    try {
      var p = audio.play()
      if (p && p.catch) p.catch(function () {})
    } catch (eP) {}
  }

  function lastAudioUserIndex(rows) {
    try {
      var wraps = document.querySelectorAll('[data-apli-audio-wrap^="user:"]')
      if (wraps.length) {
        var w = wraps[wraps.length - 1]
        var prev = w.previousElementSibling
        while (prev && !(prev.classList && prev.classList.contains('justify-end'))) {
          prev = prev.previousElementSibling
        }
        if (prev) {
          for (var i = 0; i < rows.length; i++) if (rows[i] === prev) return i
        }
        for (var j = rows.length - 1; j >= 0; j--) if (isUserRow(rows[j])) return j
      }
    } catch (eW) {}
    for (var k = rows.length - 1; k >= 0; k--) {
      if (!isUserRow(rows[k])) continue
      if (rowHasAudio(rows[k], 'user')) return k
      if (rows[k].getAttribute('data-apli-audio-user-done')) return k
      var lastOut = state.outbound.length ? state.outbound[state.outbound.length - 1] : null
      if (lastOut && lastOut.audioDataUrl && keysMatch(getRowText(rows[k]), lastOut.text)) return k
    }
    return -1
  }

  function lastBotAfter(rows, userIdx) {
    var bot = null
    for (var j = userIdx + 1; j < rows.length; j++) {
      if (isUserRow(rows[j])) continue
      if (rows[j].querySelector && rows[j].querySelector('.animate-bounce')) continue
      bot = rows[j]
    }
    return bot
  }

  function markBotAwaitingAudio(bot) {
    if (!bot) return
    try {
      bot.setAttribute('data-apli-await-audio', '1')
    } catch (e) {}
  }

  function clearBotAwaitingAudio(bot) {
    try {
      if (bot) bot.removeAttribute('data-apli-await-audio')
      document.querySelectorAll('[data-apli-await-audio]').forEach(function (el) {
        el.removeAttribute('data-apli-await-audio')
      })
    } catch (e2) {}
  }

  /** Fallback: burbuja de audio con voz del navegador si EVVA no responde */
  function attachSynthFallback(bot, txt) {
    if (!bot || !txt || !bot.parentNode) return false
    if (a2aHasPlayer(bot)) return true
    var key = textKey(txt)
    var wrapId = wrapIdFor('assistant', key, bot)
    if (document.getElementById(wrapId)) return true

    var wrap = document.createElement('div')
    wrap.id = wrapId
    wrap.className = 'apli-pix-audio-wrap is-bot'
    wrap.setAttribute('data-apli-audio-wrap', 'assistant:' + key)
    wrap.setAttribute('data-apli-audio-bubble', '1')
    wrap.setAttribute('data-apli-audio-role', 'assistant')
    wrap.setAttribute('data-apli-audio-key', key)
    wrap.setAttribute('data-apli-synth', '1')

    var box = document.createElement('div')
    box.className = 'apli-pix-audio-bubble apli-pix-bot-audio'
    box.setAttribute('data-apli-audio-bubble', '1')

    var btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'apli-pix-aud-btn'
    btn.style.cssText = 'width:32px;height:32px;border-radius:999px;border:none;background:#0f172a;color:#fff;cursor:pointer;'
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>'
    btn.title = 'Reproducir'

    var label = document.createElement('span')
    label.style.cssText = 'font-size:13px;font-weight:600;opacity:.9;margin-left:8px;'
    label.textContent = 'Audio PIX'

    var row = document.createElement('div')
    row.style.cssText = 'display:flex;align-items:center;gap:6px;padding:2px 0;'
    row.appendChild(btn)
    row.appendChild(label)

    var details = document.createElement('details')
    details.className = 'apli-pix-audio-tr'
    details.innerHTML = '<summary>Transcripción</summary><p></p>'
    details.querySelector('p').textContent = txt

    box.appendChild(row)
    box.appendChild(details)
    wrap.appendChild(box)

    function speak() {
      try {
        if (!window.speechSynthesis) return
        window.speechSynthesis.cancel()
        var u = new SpeechSynthesisUtterance(cleanTtsText(txt))
        u.lang = 'es-PE'
        u.rate = 1.05
        window.__apliPixAllowSynth = true
        try { window.speechSynthesis.speak(u) } finally { window.__apliPixAllowSynth = false }
      } catch (eS) {}
    }
    btn.addEventListener('click', function (e) {
      e.preventDefault()
      e.stopPropagation()
      speak()
    })

    try {
      if (bot.nextSibling) bot.parentNode.insertBefore(wrap, bot.nextSibling)
      else bot.parentNode.appendChild(wrap)
    } catch (eIns) {
      return false
    }

    bot.setAttribute('data-apli-audio-bound', key)
    bot.setAttribute('data-apli-audio-transcript', String(txt).slice(0, 2000))
    bot.setAttribute('data-apli-a2a-msg', '1')
    clearBotAwaitingAudio(bot)
    removeGeneratingHint()
    // NO auto-play: el user pulsa play
    clearAwaitingBotAudio('synth-fallback')
    console.log('[PIX A2A] fallback speechSynthesis (sin autoplay)')
    return true
  }

  function botReplyReady(bot, txt) {
    if (!txt || txt.length < 3) return false
    try {
      if (bot && bot.querySelector('.animate-pulse')) return false
    } catch (eC) {}
    return true
  }

  function giveUpVoiceReply() {
    state.evvaGaveUp = true
    state.simpleBusy = false
    clearAwaitingBotAudio('evva-caido')
    removeGeneratingHint()
    try {
      document.querySelectorAll('[data-apli-await-audio]').forEach(function (el) {
        el.removeAttribute('data-apli-await-audio')
      })
    } catch (eG) {}
  }

  function forceEvvaOnBot(bot, txt) {
    if (!bot || !txt || txt.length < 3) return
    if (state.evvaGaveUp) {
      removeGeneratingHint()
      return
    }
    ensureGeneratingHint(bot)

    if (a2aHasPlayer(bot)) {
      clearBotAwaitingAudio(bot)
      removeGeneratingHint()
      clearAwaitingBotAudio('ya-tiene')
      return
    }
    var key = textKey(txt)
    var cached = state.replyAudio[key] || null
    if (!cached && state.lockedBotMp3 && (!state.lockedBotText || keysMatch(state.lockedBotText, txt))) cached = state.lockedBotMp3
    if (!cached && state.pendingBotMp3 && (!state.pendingBotText || keysMatch(state.pendingBotText, txt) || textKey(state.pendingBotText) === key)) {
      cached = state.pendingBotMp3
    }
    if (!cached && state.pendingBotMp3 && (state.awaitingBotAudio || window.__apliPixExpectAudioReply)) {
      cached = state.pendingBotMp3
    }
    if (cached) {
      a2aAttach(bot, cached, state.pendingBotText || state.lockedBotText || txt)
      clearBotAwaitingAudio(bot)
      return
    }

    // El candado de apli-ai no trae reloj: si EVVA no vuelve, no bloquear para siempre
    if (state.simpleBusy) {
      if (!state.simpleBusySince) state.simpleBusySince = Date.now()
      if (Date.now() - state.simpleBusySince > 8000) {
        console.warn('[PIX A2A] simpleBusy timeout — reset')
        state.simpleBusy = false
      } else {
        return
      }
    }

    if (!botReplyReady(bot, txt)) return

    state.simpleBusy = true
    state.simpleBusySince = Date.now()
    state.pendingBotText = txt
    state.awaitingBotAudio = true
    window.__apliPixExpectAudioReply = true
    state.evvaFails = state.evvaFails || 0
    console.log('[PIX A2A] FORCE EVVA', txt.slice(0, 80))
    window.__apliPixMakeReplyAudio(txt).then(function (mp3) {
      state.simpleBusy = false
      if (!mp3) {
        state.evvaFails = (state.evvaFails || 0) + 1
        console.warn('[PIX A2A] EVVA falló #' + state.evvaFails)
        giveUpVoiceReply()
        return
      }
      state.evvaFails = 0
      state.lockedBotMp3 = mp3
      state.lockedBotText = txt
      state.pendingBotMp3 = mp3
      state.pendingBotText = txt
      state.replyAudio[key] = mp3
      var root = activeRoot()
      var rows = messageRows(root)
      rehomeAudioWraps(rows)
      var ui = lastAudioUserIndex(rows)
      var again = ui >= 0 ? lastBotAfter(rows, ui) : bot
      var target = again || bot
      var spoken = cleanTtsText(txt) || txt
      var ok = a2aAttach(target, mp3, spoken)
      if (!ok) {
        try {
          var area = (root && root.querySelector('.overflow-y-auto')) || target.parentNode
          var wrap = document.createElement('div')
          wrap.className = 'apli-pix-audio-wrap is-bot'
          wrap.id = wrapIdFor('assistant', key, target)
          wrap.setAttribute('data-apli-audio-wrap', 'assistant:' + key)
          wrap.setAttribute('data-apli-audio-bubble', '1')
          wrap.setAttribute('data-apli-audio-role', 'assistant')
          wrap.setAttribute('data-apli-audio-key', key)
          wrap.appendChild(createAudioBubble(mp3, spoken, false, key))
          if (target.nextSibling) target.parentNode.insertBefore(wrap, target.nextSibling)
          else area.appendChild(wrap)
          enhanceAudios()
          removeGeneratingHint()
          playBotOnce(wrap)
          clearAwaitingBotAudio('fallback-append')
        } catch (eF) {
          setTimeout(function () { a2aTick() }, 1500)
        }
      }
      clearBotAwaitingAudio(target)
    })
  }

  function rowVoiceText(row) {
    var body = findBubbleTextNode(row)
    if (body) {
      var t = stripClock(String(body.textContent || '').trim())
      if (t.length > 1) return t
    }
    return getRowText(row)
  }

  function lastUserMessageIsMic(rows) {
    if (!rows || !rows.length) return false
    for (var i = rows.length - 1; i >= 0; i--) {
      if (!isUserRow(rows[i])) continue
      return !!lookupClipExact('user', rowVoiceText(rows[i]))
    }
    return false
  }

  /**
   * Una sola pasada. Texto se queda texto. Audio se queda audio.
   * Cualquier reproductor que no sea el hermano inmediato de un audio real se borra.
   */
  function sweepChatKinds() {
    var root = activeRoot()
    if (!root) return
    var area = root.querySelector('.overflow-y-auto') || root
    var rows = messageRows(root)
    var kept = []

    for (var i = 0; i < rows.length; i++) {
      var row = rows[i]
      var isUser = isUserRow(row)
      var text = rowVoiceText(row)
      var prevVoice = false
      if (!isUser) {
        for (var u = i - 1; u >= 0; u--) {
          if (!isUserRow(rows[u])) continue
          prevVoice = !!lookupClipExact('user', rowVoiceText(rows[u]))
          break
        }
      }
      var clip = null
      if (isUser) clip = lookupClipExact('user', text)
      else if (prevVoice) clip = lookupClip('assistant', text)

      if (clip && clip.audioDataUrl) {
        var key = clip.key || textKey(clip.text || text)
        attachAudioToRow(row, clip.audioDataUrl, clip.text || text, isUser, key)
        var sib = row.nextElementSibling
        if (sib && sib.classList && sib.classList.contains('apli-pix-audio-wrap')) kept.push(sib)
        continue
      }

      if (!isUser && prevVoice && (state.awaitingBotAudio || window.__apliPixExpectAudioReply)) {
        try { row.setAttribute('data-apli-await-audio', '1') } catch (eW) {}
        continue
      }

      try {
        row.removeAttribute('data-apli-a2a-msg')
        row.removeAttribute('data-apli-audio-bound')
        row.removeAttribute('data-apli-await-audio')
        row.removeAttribute('data-apli-audio-transcript')
        row.removeAttribute(isUser ? 'data-apli-audio-user-done' : 'data-apli-audio-bot-done')
      } catch (eC) {}
    }

    var wraps = area.querySelectorAll('.apli-pix-audio-wrap')
    for (var w = 0; w < wraps.length; w++) {
      if (kept.indexOf(wraps[w]) < 0) {
        try { wraps[w].remove() } catch (eR) {}
      }
    }

    if (!lastUserMessageIsMic(rows)) {
      if (state.awaitingBotAudio || window.__apliPixExpectAudioReply || state.simpleAwait) {
        clearAwaitingBotAudio('texto')
      }
      state.pendingBotMp3 = null
      state.pendingBotText = ''
      removeGeneratingHint()
    }
  }

  function a2aTick() {
    if (!inPixAudioContext()) return

    try {
      document.querySelectorAll('[data-apli-a2a-msg]').forEach(function (row) {
        var role = isUserRow(row) ? 'user' : 'assistant'
        if (!rowHasAudio(row, role)) row.removeAttribute('data-apli-a2a-msg')
      })
    } catch (eH) {}

    var root = activeRoot()
    if (!root) return
    var rows = messageRows(root)
    if (!rows.length) return
    sweepChatKinds()
    if (!lastUserMessageIsMic(rows)) return
    rehomeAudioWraps(rows)

    for (var o = state.outbound.length - 1; o >= 0; o--) {
      var item = state.outbound[o]
      if (!item || !item.audioDataUrl || !item.text) continue
      var want = textKey(item.text)
      for (var r = rows.length - 1; r >= 0; r--) {
        if (!isUserRow(rows[r])) continue
        if (!item.fromMic) continue
        if (rows[r].getAttribute('data-apli-audio-user-done') === want || textKey(getRowText(rows[r])) === want) {
          attachAudioToRow(rows[r], item.audioDataUrl, item.text, true, want)
          rows[r].setAttribute('data-apli-audio-user-done', want)
          break
        }
      }
      break
    }

    var userIdx = lastAudioUserIndex(rows)
    var lastUserIdx = -1
    for (var lu = rows.length - 1; lu >= 0; lu--) {
      if (isUserRow(rows[lu])) { lastUserIdx = lu; break }
    }
    if (userIdx < 0) userIdx = lastUserIdx
    if (userIdx < 0) return

    var bot = lastBotAfter(rows, userIdx)
    if (!bot) return

    if (a2aHasPlayer(bot)) {
      clearBotAwaitingAudio(bot)
      removeGeneratingHint()
      if (state.awaitingBotAudio || window.__apliPixExpectAudioReply) clearAwaitingBotAudio('player-ok')
      return
    }

    var txt = getRowText(bot)
    // Si el texto está oculto / vacío, leer del DOM crudo
    if (!txt || txt.length < 3) {
      try {
        var raw = String((bot.querySelector('.whitespace-pre-line, .leading-relaxed, p') || bot).textContent || '').trim()
        txt = stripClock(raw.replace(/\*\*/g, ''))
      } catch (eT) {}
    }
    if (!txt || txt.length < 3) return
    if (state.evvaGaveUp) {
      removeGeneratingHint()
      return
    }

    state.awaitingBotAudio = true
    state.simpleAwait = true
    window.__apliPixExpectAudioReply = true
    forceEvvaOnBot(bot, txt)
  }

  window.__apliPixDeliverBotMp3 = function (url, text) {
    if (!url) return
    if (!lastUserMessageIsMic(messageRows(activeRoot()))) return
    state.pendingBotMp3 = url
    state.lockedBotMp3 = url
    if (text) {
      state.pendingBotText = text
      state.lockedBotText = text
      state.replyAudio[textKey(text)] = url
    }
    state.simpleBusy = false
    state.awaitingBotAudio = true
    window.__apliPixExpectAudioReply = true
    setTimeout(a2aTick, 0)
    setTimeout(a2aTick, 500)
    setTimeout(a2aTick, 1400)
  }

  setInterval(function () {
    scan()
    a2aTick()
    enhanceAudios()
    flushFloatingChatFooter()
    // restoreAllAudioNow NO va aquí — cada 500ms + Firestore remount colapsaba el chat
  }, 700)

  window.__apliPixAudioDiag = function () {
    var out = { v: 51, ctx: inPixAudioContext(), clips: state.storeCache.length, roots: [] }
    allRoots().forEach(function (root) {
      var info = { floating: !!root.closest('.fixed') || root.classList.contains('fixed'), rows: [] }
      messageRows(root).forEach(function (row) {
        var role = isUserRow(row) ? 'user' : 'assistant'
        var body = findBubbleTextNode(row)
        var t = stripClock((body || row).innerText || '')
        info.rows.push({
          role: role,
          text: t.slice(0, 60),
          audio: rowHasAudio(row, role),
          clip: !!lookupClip(role, t),
          mirror: !!mirrorClip(row, role, t)
        })
      })
      out.roots.push(info)
    })
    console.log(JSON.stringify(out, null, 1))
    return out
  }

  // Solo agrega players faltantes (no reescribe Firestore ni remonta React)
  setInterval(function () {
    restoreAllAudioNow()
  }, 1500)

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { scan(); a2aTick() })
  } else {
    scan()
    a2aTick()
  }

  /** Limpia chat PIX (Firestore + caché audio) */
  function pixWelcomeMsg() {
    try {
      if (typeof window.__apliPixBuildWelcome === 'function') {
        var w = window.__apliPixBuildWelcome()
        if (w) return String(w)
      }
    } catch (e0) {}
    return '¡Hola! Soy PIX. ¿En qué te ayudo?'
  }

  function clearLocalAudioCache() {
    state.outbound = []
    state.replyAudio = {}
    state.storeCache = []
    state.lockedBotMp3 = null
    state.lockedBotText = ''
    state.pendingBotMp3 = null
    state.pendingBotText = ''
    state.simpleAwait = false
    state.awaitingBotAudio = false
    window.__apliPixExpectAudioReply = false
    try {
      var keys = []
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i)
        if (k && (k.indexOf('apli_pix_aud_') === 0 || k === 'ai_chat_history')) keys.push(k)
      }
      keys.forEach(function (k) { localStorage.removeItem(k) })
    } catch (e1) {}
    return openAudioDb().then(function (db) {
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(IDB_STORE, 'readwrite')
          tx.objectStore(IDB_STORE).clear()
          tx.oncomplete = function () { resolve() }
          tx.onerror = function () { resolve() }
        } catch (e2) { resolve() }
      })
    }).catch(function () {})
  }

  function resolveCompanyUserIds() {
    var uid = ''
    var cid = ''
    try {
      var u = JSON.parse(localStorage.getItem('user') || 'null')
      if (u) uid = String(u.id || u.uid || u._id || '')
    } catch (e0) {}
    try {
      var co = JSON.parse(localStorage.getItem('company') || 'null')
      if (co) {
        cid = String(
          co.firestore_company_id || co.iconos_company_id || co.erp_company_id || co.id || co._id || ''
        )
      }
    } catch (e1) {}
    if (!cid) {
      try { cid = String(localStorage.getItem('companyId') || localStorage.getItem('company_id') || '') } catch (e2) {}
    }
    return { uid: uid, cid: cid }
  }

  window.__apliPixWipeChat = function () {
    console.log('[PIX] limpiando chat…')
    return clearLocalAudioCache()
      .then(function () { return clearFirestoreAudioClips() })
      .then(function () {
      return ensureFirestore().then(function (pack) {
        return waitAuthUser(pack).then(function (user) {
          var ids = resolveCompanyUserIds()
          var uid = (user && (user.uid || user.id)) || ids.uid
          var cid = ids.cid
          if (!uid || !cid) throw new Error('sin user/company')
          var welcome = {
            role: 'assistant',
            content: pixWelcomeMsg(),
            timestamp: new Date().toISOString()
          }
          var ref = pack.fs.doc(pack.db, 'companies', cid, 'ai_chats', uid)
          return pack.fs.setDoc(ref, { messages: [welcome] }, { merge: true }).then(function () {
            console.log('[PIX] chat limpio OK')
            return true
          })
        })
      })
    }).then(function () {
      try { sessionStorage.setItem('apli_pix_chat_wiped', String(Date.now())) } catch (eS) {}
      setTimeout(function () {
        try { location.reload() } catch (eR) {}
      }, 400)
      return true
    }).catch(function (err) {
      console.warn('[PIX] wipe falló', err)
      alert('No pude limpiar el chat automáticamente. Recarga e intenta de nuevo.')
      return false
    })
  }

  loadPersistedClips()
  // Restaurar audio UNA vez (no en bucle)
  setTimeout(restoreAllAudioNow, 1500)
  setTimeout(restoreAllAudioNow, 4000)
  console.log('[APLI] PIX audio-msg v35: sin remount storm')
})()
