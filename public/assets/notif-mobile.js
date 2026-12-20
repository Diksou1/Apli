(function () {
  var applying = false

  function isMobile() {
    return window.innerWidth < 640
  }

  function findPanel() {
    var titles = document.querySelectorAll('h3')
    for (var i = 0; i < titles.length; i++) {
      if (String(titles[i].textContent || '').trim() !== 'Notificaciones') continue
      var node = titles[i]
      for (var j = 0; j < 6 && node; j++) {
        if (node.classList && (node.classList.contains('absolute') || node.classList.contains('fixed') || /shadow-xl/.test(node.className || ''))) {
          return node
        }
        node = node.parentElement
      }
    }
    return null
  }

  function tidyEmpty(panel) {
    var ps = panel.querySelectorAll('p')
    for (var i = 0; i < ps.length; i++) {
      if (String(ps[i].textContent || '').trim() !== 'No hay notificaciones') continue
      ps[i].textContent = 'Estás al día'
      ps[i].classList.add('apli-notif-empty-title')
      if (ps[i].parentNode && !ps[i].parentNode.querySelector('.apli-notif-empty-sub')) {
        var sub = document.createElement('p')
        sub.className = 'apli-notif-empty-sub'
        sub.textContent = 'Te avisaremos aquí cuando haya algo nuevo'
        ps[i].after(sub)
      }
      var box = ps[i].parentElement
      if (box) box.classList.add('apli-notif-empty')
    }
  }

  function apply() {
    if (applying) return
    applying = true
    try {
      var panel = findPanel()
      var old = document.getElementById('apli-notif-backdrop')
      if (old) old.remove()
      document.body.classList.remove('apli-notif-lock')
      if (!panel || !isMobile()) {
        if (panel) panel.classList.remove('apli-notif-mobile')
        return
      }
      panel.classList.add('apli-notif-mobile')
      tidyEmpty(panel)
    } finally {
      applying = false
    }
  }

  if (window.__apliOnDom) window.__apliOnDom(apply)
  else {
    var timer = null
    function schedule() {
      if (timer) return
      timer = setTimeout(function () { timer = null; apply() }, 400)
    }
    var mo = new MutationObserver(schedule)
    mo.observe(document.documentElement, { childList: true, subtree: true })
  }
  window.addEventListener('resize', apply)
  document.addEventListener('DOMContentLoaded', apply)
})()
