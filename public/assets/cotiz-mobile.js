(function () {
  function apply() {
    if (String(location.pathname || '').indexOf('cotiz') === -1) return
    var titles = document.querySelectorAll('h2')
    for (var i = 0; i < titles.length; i++) {
      if (String(titles[i].textContent || '').indexOf('COTIZACIÓN - NOTA DE VENTA') === -1) continue
      var sheet = titles[i].closest('.rounded-lg, .shadow-xl')
      var overlay = sheet && sheet.parentElement
      if (sheet) sheet.classList.add('apli-cotiz-sheet')
      if (overlay) overlay.classList.add('apli-cotiz-overlay')
    }
  }
  if (window.__apliOnDom) window.__apliOnDom(apply)
  if (window.__apliOnRoute) window.__apliOnRoute(apply)
  else {
    var timer = null
    function schedule() {
      if (timer) return
      timer = setTimeout(function () { timer = null; apply() }, 400)
    }
    var mo = new MutationObserver(schedule)
    mo.observe(document.documentElement, { childList: true, subtree: true })
  }
})()
