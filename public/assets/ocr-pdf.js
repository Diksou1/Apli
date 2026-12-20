(function () {
  var converting = false

  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib)
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script')
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'
      s.onload = function () {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
        resolve(window.pdfjsLib)
      }
      s.onerror = function () { reject(new Error('No se pudo cargar el lector de PDF')) }
      document.head.appendChild(s)
    })
  }

  function pdfToJpeg(file) {
    return loadPdfJs().then(function (pdfjsLib) {
      return file.arrayBuffer().then(function (buf) {
        return pdfjsLib.getDocument({ data: buf }).promise
      }).then(function (pdf) {
        var pages = Math.min(pdf.numPages || 1, 2)
        var canvases = []
        var i = 1
        function next() {
          if (i > pages) return Promise.resolve(canvases)
          return pdf.getPage(i).then(function (page) {
            var viewport = page.getViewport({ scale: 2 })
            var canvas = document.createElement('canvas')
            canvas.width = viewport.width
            canvas.height = viewport.height
            i += 1
            return page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise.then(function () {
              canvases.push(canvas)
              return next()
            })
          })
        }
        return next()
      }).then(function (canvases) {
        if (canvases.length === 1) return canvases[0].toDataURL('image/jpeg', 0.92)
        var w = 0
        var h = 0
        canvases.forEach(function (c) {
          if (c.width > w) w = c.width
          h += c.height
        })
        var out = document.createElement('canvas')
        out.width = w
        out.height = h
        var ctx = out.getContext('2d')
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, w, h)
        var y = 0
        canvases.forEach(function (c) {
          ctx.drawImage(c, 0, y)
          y += c.height
        })
        return out.toDataURL('image/jpeg', 0.9)
      })
    })
  }

  function dataUrlToFile(dataUrl, name) {
    var raw = String(dataUrl).split(',')[1] || ''
    var bin = atob(raw)
    var bytes = new Uint8Array(bin.length)
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    return new File([bytes], name, { type: 'image/jpeg' })
  }

  function widenAccept() {
    document.querySelectorAll('input[type="file"]').forEach(function (inp) {
      var a = String(inp.getAttribute('accept') || '')
      if (a === 'image/*' || (a.indexOf('image/') !== -1 && a.indexOf('pdf') === -1)) {
        inp.setAttribute('accept', 'image/*,.pdf,application/pdf')
      }
    })
    document.querySelectorAll('p').forEach(function (p) {
      if (String(p.textContent || '').trim() === 'Sube una imagen para comenzar') {
        p.textContent = 'Sube una imagen o un PDF para comenzar'
      }
    })
  }

  document.addEventListener('change', function (e) {
    var input = e.target
    if (!input || input.tagName !== 'INPUT' || input.type !== 'file') return
    if (converting) return
    var file = input.files && input.files[0]
    if (!file) return
    var isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '')
    if (!isPdf) return
    var accept = String(input.getAttribute('accept') || '')
    if (accept.indexOf('image') === -1 && accept.indexOf('pdf') === -1) return
    e.stopImmediatePropagation()
    e.preventDefault()
    converting = true
    pdfToJpeg(file).then(function (dataUrl) {
      var jpeg = dataUrlToFile(dataUrl, String(file.name || 'documento').replace(/\.pdf$/i, '') + '.jpg')
      var dt = new DataTransfer()
      dt.items.add(jpeg)
      input.files = dt.files
      converting = false
      input.dispatchEvent(new Event('change', { bubbles: true }))
    }).catch(function (err) {
      converting = false
      alert((err && err.message) || 'No se pudo leer el PDF')
    })
  }, true)

  if (window.__apliOnDom) window.__apliOnDom(widenAccept)
  else {
    var mo = new MutationObserver(function () { widenAccept() })
    mo.observe(document.documentElement, { childList: true, subtree: true })
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', widenAccept)
  else widenAccept()
})()
