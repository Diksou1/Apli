(function () {
  var TOKEN = 'Bearer e0003ee21ae096ae2ba0a34b2226fd7eb7d0a3bc89b868b3ab53e16e12be9ba9'
  var lastKey = ''
  var busy = false

  function isLocal() {
    return location.hostname === 'localhost' || location.hostname === '127.0.0.1'
  }

  function setInputValue(input, value) {
    if (!input) return
    var proto = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')
    proto.set.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    var key = Object.keys(input).find(function (k) {
      return k.indexOf('__reactProps$') === 0 || k.indexOf('__reactEventHandlers$') === 0
    })
    if (key && input[key] && typeof input[key].onChange === 'function') {
      input[key].onChange({ target: { value: value }, currentTarget: input })
    }
  }

  function findInputByPlaceholder(root, parts) {
    var inputs = root.querySelectorAll('input')
    for (var i = 0; i < inputs.length; i++) {
      var ph = String(inputs[i].placeholder || '').toLowerCase()
      for (var j = 0; j < parts.length; j++) {
        if (ph.indexOf(parts[j]) !== -1) return inputs[i]
      }
    }
    return null
  }

  function modalNuevoCliente() {
    var titles = document.querySelectorAll('h2')
    for (var i = 0; i < titles.length; i++) {
      if (String(titles[i].textContent || '').trim() === 'Nuevo Cliente') {
        return titles[i].closest('.fixed') || titles[i].parentElement.parentElement.parentElement
      }
    }
    return null
  }

  async function consultar(endpoint, digits) {
    var urls = isLocal()
      ? ['/apiperu/' + endpoint, 'https://apiperu.dev/api/' + endpoint]
      : ['https://apiperu.dev/api/' + endpoint, '/apiperu/' + endpoint]
    var lastErr = null
    for (var i = 0; i < urls.length; i++) {
      try {
        var res = await fetch(urls[i], {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            Authorization: TOKEN
          },
          body: JSON.stringify({ [endpoint]: digits })
        })
        var data = await res.json()
        if (data && data.success && data.data) return data.data
        lastErr = (data && (data.message || data.error)) || 'sin datos'
      } catch (e) {
        lastErr = e
      }
    }
    throw lastErr || new Error('No se encontraron datos')
  }

  function fill(modal, endpoint, d) {
    if (endpoint === 'dni') {
      var nombres = d.nombres || ''
      var apellidos = ((d.apellido_paterno || d.apellidoPaterno || '') + ' ' + (d.apellido_materno || d.apellidoMaterno || '')).trim()
      setInputValue(findInputByPlaceholder(modal, ['nombres']), nombres)
      setInputValue(findInputByPlaceholder(modal, ['apellidos']), apellidos)
      setInputValue(findInputByPlaceholder(modal, ['dirección', 'direccion']), d.direccion_completa || d.direccion || d.domicilio_fiscal || '')
      setInputValue(findInputByPlaceholder(modal, ['ubigeo']), d.ubigeo_sunat || d.ubigeo_reniec || (Array.isArray(d.ubigeo) ? d.ubigeo[d.ubigeo.length - 1] : d.ubigeo) || '')
    } else {
      setInputValue(findInputByPlaceholder(modal, ['razón', 'razon']), d.nombre_o_razon_social || d.razon_social || '')
      setInputValue(findInputByPlaceholder(modal, ['dirección', 'direccion']), d.direccion_completa || d.direccion || d.domicilio_fiscal || '')
      setInputValue(findInputByPlaceholder(modal, ['ubigeo']), d.ubigeo_sunat || (Array.isArray(d.ubigeo) ? d.ubigeo[d.ubigeo.length - 1] : d.ubigeo) || '')
    }
  }

  function tipoDesdeModal(modal) {
    var sel = modal.querySelector('select')
    var v = sel ? String(sel.value || '').toUpperCase() : 'DNI'
    return v
  }

  async function maybeConsult(modal, input) {
    var digits = String(input.value || '').replace(/\D/g, '')
    var tipo = tipoDesdeModal(modal)
    var endpoint = null
    if ((tipo === 'DNI' || tipo === 'CE') && digits.length === 8) endpoint = 'dni'
    else if (tipo === 'RUC' && digits.length === 11) endpoint = 'ruc'
    else if (tipo !== 'RUC' && digits.length === 8) endpoint = 'dni'
    else if (digits.length === 11) endpoint = 'ruc'
    if (!endpoint) return
    var key = endpoint + ':' + digits
    if (lastKey === key || busy) return
    lastKey = key
    busy = true
    input.style.opacity = '0.7'
    try {
      var data = await consultar(endpoint, digits)
      fill(modal, endpoint, data)
    } catch (e) {
      console.warn('API Peru:', e)
    } finally {
      busy = false
      input.style.opacity = ''
    }
  }

  function wire() {
    var modal = modalNuevoCliente()
    if (!modal) return
    var input = findInputByPlaceholder(modal, ['documento'])
    if (!input || input.dataset.apiperu === '1') return
    input.dataset.apiperu = '1'
    input.setAttribute('maxlength', '11')
    input.addEventListener('input', function () {
      var clean = String(input.value || '').replace(/\D/g, '')
      if (clean !== input.value) setInputValue(input, clean)
      maybeConsult(modal, input)
    })
    input.addEventListener('blur', function () {
      maybeConsult(modal, input)
    })
    if (!input.parentElement.querySelector('[data-apiperu-btn]')) {
      var btn = document.createElement('button')
      btn.type = 'button'
      btn.setAttribute('data-apiperu-btn', '1')
      btn.title = 'Buscar en API Peru'
      btn.style.cssText = 'margin-left:8px;padding:8px 12px;background:#4f46e5;color:#fff;border-radius:8px;font-size:13px;white-space:nowrap'
      btn.textContent = 'Buscar'
      btn.addEventListener('click', function (e) {
        e.preventDefault()
        lastKey = ''
        maybeConsult(modal, input)
      })
      input.parentElement.style.display = 'flex'
      input.parentElement.appendChild(btn)
    }
    maybeConsult(modal, input)
  }

  if (window.__apliOnDom) window.__apliOnDom(wire)
  else {
    var mo = new MutationObserver(function () { wire() })
    mo.observe(document.documentElement, { childList: true, subtree: true })
  }
})()
