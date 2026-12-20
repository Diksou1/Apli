(function () {
  function isNative() {
    try {
      var C = window.Capacitor
      if (C && typeof C.isNativePlatform === 'function') return C.isNativePlatform()
      if (C && C.isNativePlatform === true) return true
    } catch (e) {}
    return false
  }

  function hidePrompt() {
    if (!isNative()) return
    var lock = document.getElementById('apli-mobile-apk-lock')
    if (lock && lock.parentNode) lock.parentNode.removeChild(lock)
    var buttons = document.querySelectorAll('a, button')
    for (var i = 0; i < buttons.length; i++) {
      var t = String(buttons[i].textContent || '')
      if (t.indexOf('Descargar APK') === -1 && t.indexOf('Descargar APLI') === -1) continue
      var overlay = buttons[i].closest('.fixed') || buttons[i].closest('[data-apli-apk-lock]')
      if (overlay) overlay.remove()
    }
  }

  hidePrompt()
  if (!isNative()) return
  if (window.__apliOnDom) window.__apliOnDom(hidePrompt)
  else {
    var mo = new MutationObserver(hidePrompt)
    mo.observe(document.documentElement, { childList: true, subtree: true })
  }
})()
