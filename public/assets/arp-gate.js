(function () {
  var APK_URL = '/APLI.apk?v=1.5.1'
  var API = 'https://iconos-crm-backend-678007643078.southamerica-east1.run.app/api'
  var OUTBOX_KEY = 'apli_arp_outbox'

  function isNative() {
    try {
      var C = window.Capacitor
      if (!C) return false
      if (typeof C.isNativePlatform === 'function') return !!C.isNativePlatform()
      if (C.isNativePlatform === true) return true
      // bridge presente en WebView hibrido
      if (C.Plugins || C.getPlatform) return true
    } catch (e) {}
    return false
  }

  function isAndroidNative() {
    if (!isNative()) return false
    try {
      var C = window.Capacitor
      var p = (C.getPlatform && C.getPlatform()) || C.platform || ''
      if (String(p).toLowerCase() === 'android') return true
      // fallback: plugin ARP solo existe en Android nativo
      if (C.Plugins && C.Plugins.ArpNotifications) return true
    } catch (e) {}
    return false
  }

  function readUser() {
    var keys = ['user', 'apli_user', 'currentUser', 'authUser', 'apliAuth']
    for (var i = 0; i < keys.length; i++) {
      try {
        var raw = localStorage.getItem(keys[i])
        if (!raw) continue
        var u = JSON.parse(raw)
        if (u && typeof u === 'object') {
          if (u.user && typeof u.user === 'object') return u.user
          return u
        }
      } catch (e) {}
    }
    try {
      if (window.__APLI_USER && typeof window.__APLI_USER === 'object') return window.__APLI_USER
    } catch (e) {}
    return null
  }

  function isCompanyOwner() {
    try {
      if (typeof window.__apliPlatformOwner === 'function' && window.__apliPlatformOwner()) return true
      if (localStorage.getItem('apli_platform_owner') === '1') return true
    } catch (e) {}
    var u = readUser()
    if (!u) return false
    var role = String(u.roleId || u.role || u.rol || u.userRole || '').toLowerCase()
    if (role === 'owner' || role === 'superadmin' || role === 'super_admin' || role === 'dueño' || role === 'dueno') {
      return true
    }
    if (u.isOwner === true || u.is_owner === true || u.owner === true) return true
    if (u.isAdmin === true && (role === 'admin' || role === 'administrador')) return false
    var name = String(u.displayName || u.name || u.nombre || '').toUpperCase()
    if (/\bOWNER\b/.test(name)) return true
    return false
  }

  function isArpRoute() {
    return /\/crm\/arp\/?$/i.test(location.pathname || '')
  }

  function findArpRoot() {
    var h1 = Array.prototype.find.call(document.querySelectorAll('h1'), function (el) {
      return /Pago Notificaciones/i.test(el.textContent || '')
    })
    if (!h1) return null
    return h1.closest('.min-h-full') || h1.closest('div.max-w-4xl') || h1.parentElement
  }

  function hideArpMenuForNonOwner() {
    if (isCompanyOwner()) return
    document.querySelectorAll('a, button').forEach(function (el) {
      var t = String(el.textContent || '').trim()
      if (t !== 'ARP' && !/^ARP\b/.test(t)) return
      var row = el.closest('a, button, li, div')
      if (row) row.style.display = 'none'
    })
  }

  function buildOwnerDenied() {
    var wrap = document.createElement('div')
    wrap.id = 'apli-arp-owner-gate'
    wrap.className = 'rounded-2xl border shadow-sm p-8 bg-white border-amber-100 text-center space-y-3'
    wrap.innerHTML =
      '<h2 class="text-xl font-bold text-gray-900">ARP solo para el dueño</h2>' +
      '<p class="text-sm text-gray-600 max-w-md mx-auto">La función ARP (captura de pagos Yape) está reservada a la <strong>cuenta dueño / empresa</strong>. Otras cuentas no pueden activarla.</p>'
    return wrap
  }

  function buildDesktopInfo() {
    var wrap = document.createElement('div')
    wrap.id = 'apli-arp-gate'
    wrap.className = 'rounded-2xl border shadow-sm p-6 bg-white border-violet-100 space-y-3'
    wrap.innerHTML =
      '<div class="flex items-start gap-4">' +
      '<div class="w-12 h-12 shrink-0 rounded-2xl flex items-center justify-center text-white text-xl font-bold" style="background:linear-gradient(135deg,#7c3aed,#5b21b6)">Y</div>' +
      '<div class="flex-1 space-y-2">' +
      '<h2 class="text-lg font-bold text-gray-900">Captura solo en el celular</h2>' +
      '<p class="text-sm text-gray-600 leading-relaxed">' +
      'En la computadora solo puedes <strong>ver el historial</strong> de pagos. ' +
      'Leer notificaciones reales de Yape es <strong>solo en la app Android</strong> del dueño.' +
      '</p>' +
      '<a href="' +
      APK_URL +
      '" download="APLI.apk" class="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-green-600 hover:bg-green-700">' +
      'Descargar APLI (Android)' +
      '</a>' +
      '</div></div>'
    return wrap
  }

  function buildNativePanel(enabled, background) {
    var wrap = document.createElement('div')
    wrap.id = 'apli-arp-native-panel'
    wrap.className = 'rounded-2xl border shadow-sm p-6 bg-white border-violet-100 space-y-3'
    wrap.innerHTML =
      '<h2 class="text-lg font-semibold text-gray-900">Lectura automática (dueño · Android)</h2>' +
      '<p class="text-sm text-gray-600">' +
      'ARP captura notificaciones de Yape en este teléfono. ' +
      (enabled
        ? '<span class="text-green-600 font-medium">Acceso a notificaciones: activo.</span>'
        : '<span class="text-amber-700 font-medium">Falta activar el acceso a notificaciones.</span>') +
      '</p>' +
      '<button type="button" id="apli-arp-open-settings" class="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-violet-600 hover:bg-violet-700">' +
      (enabled ? 'Revisar permisos' : 'Activar acceso a notificaciones') +
      '</button>' +
      (background
        ? '<p class="text-xs text-gray-400">Funciona aunque cierres la app. No hace falta quedarte en esta pantalla.</p>'
        : '<p class="text-xs text-amber-700">Esta versión de la app solo registra pagos mientras está abierta. ' +
          '<a href="' + APK_URL + '" download="APLI.apk" class="underline font-semibold">Actualiza la app</a> para que funcione con la app cerrada.</p>')
    return wrap
  }

  function authToken() {
    try { return localStorage.getItem('token') || '' } catch (e) { return '' }
  }

  function readOutbox() {
    try { return JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]') || [] } catch (e) { return [] }
  }

  function writeOutbox(list) {
    try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(list.slice(-50))) } catch (e) {}
  }

  async function postNotification(item) {
    var token = authToken()
    if (!token) return false
    try {
      var r = await fetch(API + '/arp/notification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify(item)
      })
      return r.ok
    } catch (e) {
      return false
    }
  }

  var flushing = false
  async function flushOutbox() {
    if (flushing) return
    flushing = true
    try {
      var list = readOutbox()
      var left = []
      for (var i = 0; i < list.length; i++) {
        if (!(await postNotification(list[i]))) left.push(list[i])
      }
      writeOutbox(left.concat(readOutbox().slice(list.length)))
    } finally {
      flushing = false
    }
  }

  async function sendToRegistry(raw, packageName, postedAt) {
    var item = { raw: raw, packageName: packageName || '', postedAt: postedAt || Date.now() }
    if (await postNotification(item)) {
      console.log('[ARP] notificación registrada')
      return
    }
    var list = readOutbox()
    list.push(item)
    writeOutbox(list)
    console.warn('[ARP] sin conexión: notificación en cola')
  }

  var nativeConfigured = false
  var lastConfigureTry = 0
  async function configureNativeUpload(plug) {
    if (nativeConfigured || !plug || !plug.configure) return
    if (Date.now() - lastConfigureTry < 60000) return
    lastConfigureTry = Date.now()
    var token = authToken()
    if (!token) return
    try {
      var r = await fetch(API + '/arp/device-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: '{}'
      })
      if (!r.ok) return
      var data = await r.json()
      if (!data || !data.deviceKey) return
      await plug.configure({ apiBase: API, deviceKey: data.deviceKey })
      nativeConfigured = true
      console.log('[ARP] servicio nativo configurado (sube aunque la app esté cerrada)')
    } catch (e) {
      console.warn('[ARP] configure nativo', e)
    }
  }

  function hideManualPaste(root) {
    if (!root) return
    root.querySelectorAll('.rounded-2xl.border').forEach(function (card) {
      var t = card.textContent || ''
      if (/Registrar desde notificación|Pega el texto|Cargar ejemplo|Analizar/i.test(t)) {
        card.style.display = 'none'
      }
    })
  }

  function fixHistoryEmptyCopy(root) {
    if (!root) return
    root.querySelectorAll('p').forEach(function (p) {
      if (/Pega una notificación de Yape arriba/i.test(p.textContent || '')) {
        p.textContent = 'Cuando el dueño capture pagos Yape desde el celular, aparecerán aquí.'
      }
    })
  }

  function findHistoryCard(root) {
    var found = null
    root.querySelectorAll('.rounded-2xl.border').forEach(function (card) {
      var t = card.textContent || ''
      if (/Sin pagos registrados|pagos en la tabla|Eliminar|Monto|Pagador|paymentAt|Código/i.test(t)) {
        if (!/Registrar desde notificación|Cargar ejemplo/i.test(t)) found = card
      }
    })
    return found
  }

  function applyNonOwner(root) {
    hideManualPaste(root)
    root.querySelectorAll('.rounded-2xl.border').forEach(function (card) {
      card.style.display = 'none'
    })
    if (!document.getElementById('apli-arp-owner-gate')) {
      root.appendChild(buildOwnerDenied())
    }
    var g = document.getElementById('apli-arp-gate')
    if (g) g.remove()
    var n = document.getElementById('apli-arp-native-panel')
    if (n) n.remove()
  }

  function applyDesktopOwner(root) {
    hideManualPaste(root)
    fixHistoryEmptyCopy(root)
    var denied = document.getElementById('apli-arp-owner-gate')
    if (denied) denied.remove()
    var native = document.getElementById('apli-arp-native-panel')
    if (native) native.remove()
    if (document.getElementById('apli-arp-gate')) return
    var history = findHistoryCard(root)
    var info = buildDesktopInfo()
    if (history && history.parentNode) history.parentNode.insertBefore(info, history)
    else root.appendChild(info)
  }

  function handleYapeFromNative(ev) {
    if (!isCompanyOwner()) return
    if (!isAndroidNative()) return
    var raw = (ev && (ev.raw || ev.text || ev.message)) || ''
    if (!raw) return
    console.log('[ARP] yapeNotification', String(raw).slice(0, 80))
    sendToRegistry(String(raw), ev.packageName, Number(ev.postedAt || ev.ts || 0) || Date.now())
  }

  async function bindNativeListenerGlobal() {
    if (!isAndroidNative() || !isCompanyOwner()) return
    try {
      var plug = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ArpNotifications
      if (!plug) {
        console.warn('[ARP] plugin ArpNotifications no disponible')
        return
      }
      if (!window.__apliArpListenerBound && plug.addListener) {
        window.__apliArpListenerBound = true
        plug.addListener('yapeNotification', handleYapeFromNative)
        console.log('[ARP] listener global activo')
      }
      await configureNativeUpload(plug)
      flushOutbox()
      if (plug.drainPending) {
        try {
          var r = await plug.drainPending()
          if (r && r.flushed) console.log('[ARP] drained', r.flushed)
        } catch (e2) {}
      }
    } catch (e) {
      console.warn('[ARP] bind global', e)
    }
  }

  async function applyNativeOwner(root) {
    hideManualPaste(root)
    fixHistoryEmptyCopy(root)
    var denied = document.getElementById('apli-arp-owner-gate')
    if (denied) denied.remove()
    var web = document.getElementById('apli-arp-gate')
    if (web) web.remove()

    var enabled = false
    try {
      var plug = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ArpNotifications
      if (plug && plug.isNotificationAccessEnabled) {
        var res = await plug.isNotificationAccessEnabled()
        enabled = !!(res && (res.enabled === true || res.value === true))
      }
    } catch (e) {}

    if (!document.getElementById('apli-arp-native-panel')) {
      var nativePlug = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ArpNotifications
      var panel = buildNativePanel(enabled, !!(nativePlug && nativePlug.configure))
      var history = findHistoryCard(root)
      if (history && history.parentNode) history.parentNode.insertBefore(panel, history)
      else root.insertBefore(panel, root.firstChild)

      var btn = document.getElementById('apli-arp-open-settings')
      if (btn) {
        btn.addEventListener('click', async function () {
          try {
            var plug = window.Capacitor.Plugins.ArpNotifications
            if (plug && plug.openNotificationAccessSettings) await plug.openNotificationAccessSettings()
            else alert('Abre Ajustes → Acceso a notificaciones → APLI')
          } catch (e) {
            alert('Abre Ajustes → Acceso a notificaciones → APLI')
          }
        })
      }
    }

    await bindNativeListenerGlobal()
  }

  function tick() {
    hideArpMenuForNonOwner()
    // Siempre intentar bind global en Android dueño (cualquier ruta)
    if (isAndroidNative() && isCompanyOwner()) {
      bindNativeListenerGlobal()
    }

    if (!isArpRoute()) {
      ;['apli-arp-gate', 'apli-arp-native-panel', 'apli-arp-owner-gate'].forEach(function (id) {
        var el = document.getElementById(id)
        if (el) el.remove()
      })
      return
    }

    var root = findArpRoot()
    if (!root) return

    if (!isCompanyOwner()) {
      applyNonOwner(root)
      return
    }

    if (isAndroidNative()) applyNativeOwner(root)
    else applyDesktopOwner(root)
  }

  // El registro lo hace el backend; la pantalla ARP ya no guarda por su cuenta (evita duplicados).
  window.addEventListener(
    'apli-arp-yape',
    function (ev) {
      ev.stopImmediatePropagation()
    },
    true
  )

  tick()
  setInterval(tick, 1200)
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') bindNativeListenerGlobal()
  })
  window.addEventListener('popstate', function () {
    setTimeout(tick, 200)
  })
  var _push = history.pushState
  history.pushState = function () {
    var r = _push.apply(this, arguments)
    setTimeout(tick, 200)
    return r
  }
  var _replace = history.replaceState
  history.replaceState = function () {
    var r = _replace.apply(this, arguments)
    setTimeout(tick, 200)
    return r
  }
})()