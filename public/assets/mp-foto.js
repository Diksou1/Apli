(function () {
  var BUCKET = 'cubic-9dfb1.firebasestorage.app'
  var PROJECT = 'cubic-9dfb1'
  var API_KEY = 'AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA'
  var state = {
    file: null,
    preview: '',
    removed: false,
    existing: '',
    boundSku: '',
    catalog: [],
    loadedFor: ''
  }

  function onPage() {
    return /\/inventarios\/materias-primas/i.test(location.pathname || '')
  }

  function companyId() {
    try {
      var c = JSON.parse(localStorage.getItem('company') || 'null')
      if (!c) return ''
      return String(c.firestore_company_id || c.erp_company_id || c.iconos_company_id || c.id || c.companyId || '')
    } catch (e) { return '' }
  }

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  function unwrap(fields) {
    var out = {}
    if (!fields) return out
    Object.keys(fields).forEach(function (k) {
      var v = fields[k]
      if (!v) return
      if (v.stringValue != null) out[k] = v.stringValue
      else if (v.doubleValue != null) out[k] = v.doubleValue
      else if (v.integerValue != null) out[k] = Number(v.integerValue)
      else if (v.booleanValue != null) out[k] = v.booleanValue
      else if (v.mapValue && v.mapValue.fields) out[k] = unwrap(v.mapValue.fields)
    })
    return out
  }

  function modalRoot() {
    var heads = document.querySelectorAll('h2')
    for (var i = 0; i < heads.length; i++) {
      var t = String(heads[i].textContent || '').trim()
      if (t === 'Nueva materia prima' || t === 'Editar materia prima') {
        return heads[i].closest('form') ? heads[i].closest('form').parentElement : heads[i].parentElement && heads[i].parentElement.parentElement
      }
    }
    return null
  }

  function formOf(root) {
    return root ? root.querySelector('form') : null
  }

  function skuOf(form) {
    if (!form) return ''
    var inputs = form.querySelectorAll('input')
    for (var i = 0; i < inputs.length; i++) {
      if (inputs[i].readOnly || inputs[i].hasAttribute('readonly')) return String(inputs[i].value || '').trim()
    }
    return ''
  }

  function currentFoto() {
    if (state.removed) return ''
    if (state.preview) return state.preview
    return state.existing || ''
  }

  async function loadCatalog(force) {
    var cid = companyId()
    if (!cid) return
    if (!force && state.loadedFor === cid && state.catalog.length) return
    var url = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/companies/' + encodeURIComponent(cid) + '/materiasPrimas?pageSize=300&key=' + API_KEY
    var res = await fetch(url)
    if (!res.ok) return
    var data = await res.json()
    state.catalog = (data.documents || []).map(function (doc) {
      var row = unwrap(doc.fields)
      row.id = String(doc.name || '').split('/').pop()
      return row
    })
    state.loadedFor = cid
  }

  function matchExisting(sku, nombre) {
    var list = state.catalog || []
    var i
    if (sku) {
      for (i = 0; i < list.length; i++) {
        if (String(list[i].codigo || '').trim() === sku) return list[i].foto || ''
      }
    }
    if (nombre) {
      for (i = 0; i < list.length; i++) {
        if (String(list[i].nombre || '').trim() === nombre) return list[i].foto || ''
      }
    }
    return ''
  }

  function paintList() {
    if (!onPage()) return
    var byName = {}
    var byCode = {}
    ;(state.catalog || []).forEach(function (row) {
      if (!row.foto) return
      if (row.nombre) byName[String(row.nombre).trim()] = row.foto
      if (row.codigo) byCode[String(row.codigo).trim()] = row.foto
    })
    document.querySelectorAll('table tbody tr').forEach(function (tr) {
      var nameEl = tr.querySelector('td p.font-medium')
      if (!nameEl) return
      var name = String(nameEl.textContent || '').trim()
      var codeEl = nameEl.parentElement && nameEl.parentElement.querySelector('p.text-xs')
      var code = codeEl ? String(codeEl.textContent || '').trim() : ''
      var foto = byCode[code] || byName[name] || ''
      var holder = nameEl.parentElement
      if (!holder) return
      var img = holder.querySelector('img.apli-mp-foto')
      if (!foto) {
        if (img) img.remove()
        return
      }
      if (!img) {
        img = document.createElement('img')
        img.className = 'apli-mp-foto'
        img.alt = ''
        img.style.cssText = 'width:40px;height:40px;object-fit:cover;border-radius:8px;margin-right:10px;flex:0 0 auto;background:#f3f4f6'
        holder.style.display = 'flex'
        holder.style.alignItems = 'center'
        holder.insertBefore(img, holder.firstChild)
      }
      if (img.getAttribute('src') !== foto) img.src = foto
    })
  }

  function renderSlot(form) {
    var slot = form.querySelector('#apli-mp-foto-slot')
    if (!slot) {
      slot = document.createElement('div')
      slot.id = 'apli-mp-foto-slot'
      slot.style.cssText = 'display:flex;align-items:center;gap:12px;margin-bottom:4px'
      form.insertBefore(slot, form.firstChild)
    }
    var foto = currentFoto()
    slot.innerHTML =
      '<button type="button" id="apli-mp-foto-pick" style="width:84px;height:84px;border-radius:12px;border:1px dashed #cbd5e1;background:#f8fafc;overflow:hidden;display:flex;align-items:center;justify-content:center;flex:0 0 auto;padding:0">' +
      (foto
        ? '<img src="' + esc(foto) + '" alt="Foto de la materia prima" style="width:100%;height:100%;object-fit:cover">'
        : '<span style="font-size:12px;color:#64748b;text-align:center;line-height:1.2;padding:6px">Agregar<br>foto</span>') +
      '</button>' +
      '<div style="min-width:0">' +
      '<p style="margin:0;font-size:14px;font-weight:600">Foto</p>' +
      '<p style="margin:2px 0 0;font-size:12px;color:#64748b">JPG o PNG. Se muestra en la lista de materias primas.</p>' +
      '<div style="display:flex;gap:8px;margin-top:6px">' +
      '<button type="button" id="apli-mp-foto-change" style="font-size:12px;color:#1d4ed8;background:none;border:0;padding:0;cursor:pointer">' + (foto ? 'Cambiar' : 'Elegir imagen') + '</button>' +
      (foto ? '<button type="button" id="apli-mp-foto-clear" style="font-size:12px;color:#b91c1c;background:none;border:0;padding:0;cursor:pointer">Quitar</button>' : '') +
      '</div></div>' +
      '<input id="apli-mp-foto-file" type="file" accept="image/jpeg,image/png,image/webp,image/gif" style="display:none">'
    var file = slot.querySelector('#apli-mp-foto-file')
    var open = function () { if (file) file.click() }
    var pick = slot.querySelector('#apli-mp-foto-pick')
    var change = slot.querySelector('#apli-mp-foto-change')
    if (pick) pick.onclick = open
    if (change) change.onclick = open
    var clear = slot.querySelector('#apli-mp-foto-clear')
    if (clear) clear.onclick = function () {
      if (state.preview) URL.revokeObjectURL(state.preview)
      state.file = null
      state.preview = ''
      state.removed = true
      renderSlot(form)
    }
    if (file) file.onchange = function () {
      var f = file.files && file.files[0]
      if (!f) return
      if (!/^image\//.test(f.type)) { alert('Elige una imagen JPG o PNG'); return }
      if (f.size > 8 * 1024 * 1024) { alert('La foto supera 8 MB'); return }
      if (state.preview) URL.revokeObjectURL(state.preview)
      state.file = f
      state.preview = URL.createObjectURL(f)
      state.removed = false
      renderSlot(form)
    }
  }

  function modalKey(root, sku) {
    var title = root && root.querySelector('h2') ? String(root.querySelector('h2').textContent || '').trim() : ''
    if (title.indexOf('Editar') === 0) return 'edit|' + sku
    return 'new'
  }

  function resetFor(key) {
    if (state.boundSku === key) return
    if (state.preview) URL.revokeObjectURL(state.preview)
    state.file = null
    state.preview = ''
    state.removed = false
    state.boundSku = key
    state.existing = ''
    state.shown = ''
    window.__apliMpFoto = undefined
  }

  async function syncModal() {
    if (!onPage()) return
    var root = modalRoot()
    var form = formOf(root)
    if (!form) {
      if (state.boundSku) {
        resetFor('')
        state.loadedFor = ''
        loadCatalog(true).then(paintList).catch(function () {})
      }
      return
    }
    var sku = skuOf(form)
    var key = modalKey(root, sku)
    var nombreInput = form.querySelector('input:not([readonly])')
    var nombre = nombreInput ? String(nombreInput.value || '').trim() : ''
    if (state.boundSku !== key) resetFor(key)
    try { await loadCatalog(false) } catch (e) {}
    if (!state.file && !state.removed) state.existing = matchExisting(sku, nombre)
    var foto = currentFoto()
    if (!form.querySelector('#apli-mp-foto-slot') || state.shown !== foto) {
      renderSlot(form)
      state.shown = foto
    }
    paintList()
  }

  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image()
      var url = URL.createObjectURL(file)
      img.onload = function () {
        var max = 1280
        var scale = Math.min(1, max / Math.max(img.width, img.height))
        var canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(img.width * scale))
        canvas.height = Math.max(1, Math.round(img.height * scale))
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
        canvas.toBlob(function (blob) {
          URL.revokeObjectURL(url)
          if (!blob) reject(new Error('No se pudo preparar la foto'))
          else resolve(blob)
        }, 'image/jpeg', 0.85)
      }
      img.onerror = function () {
        URL.revokeObjectURL(url)
        reject(new Error('La imagen no se pudo leer'))
      }
      img.src = url
    })
  }

  async function upload(file) {
    var cid = companyId() || 'empresa'
    var blob = await shrink(file)
    var token = typeof window.__apliFbIdToken === 'function' ? await window.__apliFbIdToken() : null
    var path = 'materias_primas/' + cid + '/' + Date.now() + '.jpg'
    var url = 'https://firebasestorage.googleapis.com/v0/b/' + BUCKET + '/o?uploadType=media&name=' + encodeURIComponent(path)
    var headers = { 'Content-Type': 'image/jpeg' }
    if (token) headers.Authorization = 'Bearer ' + token
    var res = await fetch(url, { method: 'POST', headers: headers, body: blob })
    if (!res.ok) throw new Error('No se pudo subir la foto')
    var data = await res.json()
    var dl = data.downloadTokens || ''
    if (!dl) throw new Error('La foto se subió sin enlace de descarga')
    return 'https://firebasestorage.googleapis.com/v0/b/' + BUCKET + '/o/' + encodeURIComponent(path) + '?alt=media&token=' + encodeURIComponent(dl)
  }

  document.addEventListener('submit', function (e) {
    var form = e.target
    if (!form || !form.querySelector || !form.querySelector('#apli-mp-foto-slot')) return
    if (form.dataset.mpFotoGo === '1') {
      delete form.dataset.mpFotoGo
      return
    }
    var mustUpload = !!state.file
    var mustClear = state.removed && !state.file
    if (!mustUpload && !mustClear) {
      window.__apliMpFoto = undefined
      return
    }
    e.preventDefault()
    e.stopPropagation()
    var btn = form.querySelector('button[type="submit"]')
    if (btn) btn.disabled = true
    var done = function (url) {
      window.__apliMpFoto = url
      form.dataset.mpFotoGo = '1'
      if (btn) btn.disabled = false
      if (typeof form.requestSubmit === 'function') form.requestSubmit()
      else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    }
    if (mustClear) {
      done('')
      return
    }
    upload(state.file).then(function (url) {
      state.existing = url
      state.removed = false
      done(url)
    }).catch(function (err) {
      if (btn) btn.disabled = false
      alert(err && err.message ? err.message : 'No se pudo subir la foto')
    })
  }, true)

  var timer = null
  function schedule() {
    if (timer) return
    timer = setTimeout(function () {
      timer = null
      syncModal().catch(function () {})
    }, 200)
  }

  if (window.__apliOnDom) window.__apliOnDom(schedule)
  if (window.__apliOnRoute) window.__apliOnRoute(function () {
    state.loadedFor = ''
    schedule()
  })
  ;[0, 400, 1200].forEach(function (ms) { setTimeout(schedule, ms) })
})()
