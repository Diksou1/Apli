(function () {
  /* Un solo watcher compartido: evita 10 MutationObservers peleando con React. */
  if (window.__apliWatchReady) return
  window.__apliWatchReady = true

  var routeCbs = []
  var domCbs = []
  var routeTimer = null
  var domTimer = null
  var lastPath = String(location.pathname || '')
  var quietUntil = 0

  function now() { return Date.now() }

  function fireRoute() {
    routeTimer = null
    var p = String(location.pathname || '')
    lastPath = p
    for (var i = 0; i < routeCbs.length; i++) {
      try { routeCbs[i](p) } catch (e) {}
    }
  }

  function fireDom() {
    domTimer = null
    if (now() < quietUntil) return
    var p = String(location.pathname || '')
    for (var i = 0; i < domCbs.length; i++) {
      try { domCbs[i](p) } catch (e) {}
    }
  }

  function scheduleRoute() {
    if (routeTimer) return
    routeTimer = setTimeout(fireRoute, 40)
  }

  function scheduleDom() {
    if (domTimer) return
    domTimer = setTimeout(fireDom, 700)
  }

  window.__apliOnRoute = function (cb) {
    if (typeof cb === 'function') routeCbs.push(cb)
  }
  window.__apliOnDom = function (cb) {
    if (typeof cb === 'function') domCbs.push(cb)
  }
  window.__apliQuiet = function (ms) {
    quietUntil = now() + (ms || 800)
  }

  window.addEventListener('popstate', scheduleRoute)
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]')
    if (!a) return
    setTimeout(scheduleRoute, 0)
    setTimeout(scheduleRoute, 200)
  }, true)

  if (!history.__apliWatchHooked) {
    history.__apliWatchHooked = true
    var wrap = function (orig) {
      return function () {
        var r = orig.apply(this, arguments)
        scheduleRoute()
        return r
      }
    }
    history.pushState = wrap(history.pushState.bind(history))
    history.replaceState = wrap(history.replaceState.bind(history))
  }

  setInterval(function () {
    var p = String(location.pathname || '')
    if (p !== lastPath) scheduleRoute()
  }, 1000)

  var root = document.getElementById('root') || document.documentElement
  var mo = new MutationObserver(scheduleDom)
  mo.observe(root, { childList: true, subtree: true })

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      scheduleRoute()
      scheduleDom()
    })
  } else {
    scheduleRoute()
    scheduleDom()
  }
})()
