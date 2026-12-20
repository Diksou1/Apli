/**
 * Bloqueo móvil (navegador): pide descargar APLI.
 * - X cierra solo esta visita (en recarga vuelve a aparecer).
 * - No se muestra dentro de Capacitor.
 */
(function () {
  if (window.__apliMobileApkLock) return
  window.__apliMobileApkLock = true

  var APK_URL = '/APLI.apk?v=1.4.5'
  var dismissedThisLoad = false

  function isNative() {
    try {
      var C = window.Capacitor
      if (C && typeof C.isNativePlatform === 'function') return !!C.isNativePlatform()
      if (C && C.isNativePlatform === true) return true
    } catch (e) {}
    return false
  }

  function isMobileWeb() {
    if (isNative()) return false
    try {
      return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '')
    } catch (e) {
      return false
    }
  }

  function removeLock() {
    var el = document.getElementById('apli-mobile-apk-lock')
    if (el && el.parentNode) el.parentNode.removeChild(el)
    try {
      document.documentElement.style.overflow = ''
      document.body.style.overflow = ''
    } catch (e) {}
  }

  function showLock() {
    if (document.getElementById('apli-mobile-apk-lock')) return
    try {
      document.documentElement.style.overflow = 'hidden'
      document.body.style.overflow = 'hidden'
    } catch (e) {}

    var wrap = document.createElement('div')
    wrap.id = 'apli-mobile-apk-lock'
    wrap.setAttribute('data-apli-apk-lock', '1')
    wrap.style.cssText =
      'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;' +
      'padding:20px;background:rgba(15,23,42,.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);'

    wrap.innerHTML =
      '<div style="position:relative;width:100%;max-width:22rem;background:#fff;border-radius:1.25rem;' +
      'box-shadow:0 25px 50px rgba(0,0,0,.25);padding:2rem 1.5rem 1.5rem;text-align:center;' +
      'font-family:system-ui,-apple-system,sans-serif;color:#0f172a">' +
      '<button type="button" id="apli-apk-close-btn" aria-label="Cerrar" style="position:absolute;top:10px;right:10px;' +
      'width:32px;height:32px;border:0;border-radius:999px;background:#e2e8f0;color:#475569;font-size:18px;' +
      'line-height:32px;cursor:pointer;padding:0">×</button>' +
      '<img src="/apli_logo.png" alt="APLI" style="width:72px;height:72px;object-fit:contain;margin:0 auto 1rem;display:block">' +
      '<h2 style="margin:0 0 .5rem;font-size:1.5rem;font-weight:800;letter-spacing:.02em">APLI</h2>' +
      '<p style="margin:0 0 1.25rem;font-size:.9rem;line-height:1.45;color:#64748b">' +
      'Para usar Apli en el celular descarga la <strong>app Android</strong>.' +
      '</p>' +
      '<a id="apli-apk-download-btn" href="' +
      APK_URL +
      '" download="APLI.apk" style="display:flex;align-items:center;justify-content:center;gap:8px;width:100%;' +
      'box-sizing:border-box;padding:14px 16px;border-radius:999px;background:#0284c7;color:#fff;font-weight:700;' +
      'font-size:.95rem;text-decoration:none">' +
      'Descargar APLI (APK)' +
      '</a>' +
      '</div>'

    document.body.appendChild(wrap)

    var closeBtn = document.getElementById('apli-apk-close-btn')
    if (closeBtn) {
      closeBtn.addEventListener('click', function () {
        dismissedThisLoad = true
        removeLock()
      })
    }
  }

  function tick() {
    if (isNative()) {
      removeLock()
      return
    }
    if (!isMobileWeb()) {
      removeLock()
      return
    }
    if (dismissedThisLoad) {
      removeLock()
      return
    }
    showLock()
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', tick)
  } else {
    tick()
  }
  setInterval(tick, 800)
  window.addEventListener('resize', tick)
})()
