(function () {
  function onPage() {
    return /transferencias/i.test(location.pathname || '')
  }

  function text(el) {
    return String((el && el.textContent) || '').replace(/\s+/g, ' ').trim()
  }

  function isModalTitle(t) {
    return /^(nueva transferencia|enviar transferencia)$/i.test(t)
  }

  function bottomNavHeight() {
    var nodes = document.querySelectorAll('nav, div')
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i]
      if (el.classList.contains('apli-xfer-modal-overlay') || el.classList.contains('apli-xfer-modal')) continue
      var t = text(el)
      if (t.length > 80) continue
      if (!/ventas/i.test(t) || !/productos/i.test(t) || !/facturaci/i.test(t)) continue
      var r = el.getBoundingClientRect()
      if (r.height >= 48 && r.height <= 120 && r.bottom >= window.innerHeight - 6) return r.height
    }
    return 76
  }

  function isMobile() {
    return window.innerWidth < 640
  }

  function clearInline(el) {
    if (!el || !el.style) return
    el.style.removeProperty('display')
    el.style.removeProperty('flex-direction')
    el.style.removeProperty('justify-content')
    el.style.removeProperty('align-items')
    el.style.removeProperty('padding')
    el.style.removeProperty('padding-left')
    el.style.removeProperty('padding-right')
    el.style.removeProperty('padding-top')
    el.style.removeProperty('padding-bottom')
    el.style.removeProperty('left')
    el.style.removeProperty('right')
    el.style.removeProperty('z-index')
    el.style.removeProperty('width')
    el.style.removeProperty('max-width')
    el.style.removeProperty('margin')
    el.style.removeProperty('border-radius')
    el.style.removeProperty('max-height')
    el.style.removeProperty('align-self')
    el.style.removeProperty('position')
    el.style.removeProperty('bottom')
    el.style.removeProperty('min-height')
  }

  function markModal(overlay, card) {
    if (!overlay || !card) return
    if (!isMobile()) {
      overlay.classList.remove('apli-xfer-modal-overlay')
      card.classList.remove('apli-xfer-modal')
      clearInline(overlay)
      clearInline(card)
      var extras = card.querySelectorAll('button, .apli-xfer-modal-footer')
      for (var e = 0; e < extras.length; e++) {
        clearInline(extras[e])
        extras[e].classList.remove('apli-xfer-modal-footer')
      }
      return
    }
    var lift = Math.round(bottomNavHeight() + 10)
    overlay.classList.add('apli-xfer-modal-overlay')
    overlay.style.setProperty('display', 'flex', 'important')
    overlay.style.setProperty('flex-direction', 'column', 'important')
    overlay.style.setProperty('justify-content', 'flex-end', 'important')
    overlay.style.setProperty('align-items', 'stretch', 'important')
    overlay.style.setProperty('padding-left', '0px', 'important')
    overlay.style.setProperty('padding-right', '0px', 'important')
    overlay.style.setProperty('padding-top', '0px', 'important')
    overlay.style.setProperty('padding-bottom', lift + 'px', 'important')
    overlay.style.setProperty('left', '0', 'important')
    overlay.style.setProperty('right', '0', 'important')
    overlay.style.setProperty('z-index', '80', 'important')

    card.classList.add('apli-xfer-modal')
    card.style.setProperty('width', '100%', 'important')
    card.style.setProperty('max-width', '100%', 'important')
    card.style.setProperty('margin', '0', 'important')
    card.style.setProperty('border-radius', '16px 16px 0 0', 'important')
    card.style.setProperty('max-height', 'calc(100dvh - ' + lift + 'px)', 'important')
    card.style.setProperty('align-self', 'stretch', 'important')

    var btns = card.querySelectorAll('button')
    for (var b = 0; b < btns.length; b++) {
      if (!/enviar a recepci/i.test(text(btns[b]))) continue
      var bar = btns[b].parentElement
      if (bar && bar !== card) {
        bar.classList.add('apli-xfer-modal-footer')
        bar.style.setProperty('position', 'sticky', 'important')
        bar.style.setProperty('bottom', '0px', 'important')
        bar.style.setProperty('z-index', '6', 'important')
        bar.style.setProperty('padding-bottom', '12px', 'important')
      }
      btns[b].style.setProperty('width', '100%', 'important')
      btns[b].style.setProperty('min-height', '46px', 'important')
    }
  }

  function findAndMarkModal() {
    var candidates = document.querySelectorAll('h1, h2, h3, span, p, div, button')
    var i
    for (i = 0; i < candidates.length; i++) {
      var el = candidates[i]
      var t = text(el)
      var hitTitle = isModalTitle(t) && t.length < 40 && !el.closest('button')
      var hitSend = /^enviar a recepci[oó]n$/i.test(t)
      if (!hitTitle && !hitSend) continue

      var node = el
      var overlay = null
      while (node && node !== document.body) {
        var cls = String(node.className || '')
        if (
          (node.classList && node.classList.contains('fixed') && cls.indexOf('inset-0') !== -1) ||
          (node.style && node.style.position === 'fixed')
        ) {
          overlay = node
          break
        }
        node = node.parentElement
      }
      if (!overlay) continue
      var card = overlay.querySelector('[class*="max-w"]') || overlay.firstElementChild
      if (card === overlay) card = overlay.firstElementChild
      markModal(overlay, card)
      return
    }
  }

  function apply() {
    if (!onPage()) {
      document.body.classList.remove('apli-xfer-page')
      return
    }
    document.body.classList.add('apli-xfer-page')

    findAndMarkModal()

    var nodes = document.querySelectorAll('div')
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i]
      if (el.children.length !== 4) continue
      var t0 = text(el.children[0])
      var t1 = text(el.children[1])
      if (/^producto$/i.test(t0) && /^c[oó]digo$/i.test(t1)) {
        el.classList.add('apli-xfer-results-head')
        continue
      }
      if (el.querySelector('button') && /transferir/i.test(text(el))) {
        el.classList.add('apli-xfer-row')
        if (!el.children[1].getAttribute('data-label')) {
          el.children[1].setAttribute('data-label', 'Código')
          el.children[2].setAttribute('data-label', 'Stock')
          el.children[3].setAttribute('data-label', 'Tiendas')
        }
      }
    }

    var spans = document.querySelectorAll('span')
    for (var s = 0; s < spans.length; s++) {
      if (!/^disponibilidad:/i.test(text(spans[s]))) continue
      var head = spans[s].closest('div')
      if (head) {
        head.classList.add('apli-xfer-avail-head')
        var wrap = head.parentElement
        if (wrap) {
          var tableWrap = wrap.querySelector('.overflow-x-auto')
          if (tableWrap) tableWrap.classList.add('apli-xfer-avail')
        }
      }
    }

    var titles = document.querySelectorAll('h1')
    for (var h = 0; h < titles.length; h++) {
      if (text(titles[h]) !== 'Transferencias') continue
      var page = titles[h].closest('.p-4, .p-6, .space-y-0') || titles[h].parentElement
      if (page) page.classList.add('apli-xfer-root')
      var head = titles[h].parentElement && titles[h].parentElement.parentElement
      if (head) head.classList.add('apli-xfer-head')
    }

    var grids = document.querySelectorAll('.grid.grid-cols-4')
    for (var g = 0; g < grids.length; g++) {
      var gt = text(grids[g])
      if (/pendientes/i.test(gt) && /tr[aá]nsito/i.test(gt) && /completadas/i.test(gt)) {
        grids[g].classList.add('apli-xfer-stats')
      }
    }

    var buttons = document.querySelectorAll('button')
    for (var b = 0; b < buttons.length; b++) {
      var bt = text(buttons[b])
      if (/^r[aá]pido$/i.test(bt) && buttons[b].parentElement) {
        buttons[b].parentElement.classList.add('apli-xfer-tabs')
        if (buttons[b].parentElement.parentElement) {
          buttons[b].parentElement.parentElement.classList.add('apli-xfer-finder')
        }
      }
      if (/nueva transferencia/i.test(bt)) {
        buttons[b].classList.add('apli-xfer-new-btn')
      }
    }
  }

  var timer = null
  function schedule() {
    if (timer) return
    timer = setTimeout(function () {
      timer = null
      apply()
    }, 250)
  }

  apply()
  if (window.__apliOnDom) window.__apliOnDom(function () { if (onPage()) apply() })
  else {
    var mo = new MutationObserver(schedule)
    mo.observe(document.documentElement, { childList: true, subtree: true })
  }
  if (window.__apliOnRoute) window.__apliOnRoute(function () { if (onPage()) apply() })
  window.addEventListener('popstate', apply)
  window.addEventListener('resize', schedule)
})()
