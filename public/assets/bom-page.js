(function () {
  var PROJECT = 'cubic-9dfb1'
  var API_KEY = 'AIzaSyAlQCzvqYRwaRcuJu1LelE2fAfak6dNjDA'
  var UNIDADES = ['Unidad', 'Par', 'Metro', 'Gramo', 'Mililitro', 'Kilogramo', 'Docena']
  var CATEGORIAS = ['Suela', 'Textil', 'Herraje', 'Químico', 'Empaque', 'Otro']
  var CAT_CODE = { Suela: 'SUE', Textil: 'TEX', Herraje: 'HER', Químico: 'QUI', Empaque: 'EMP', Otro: 'OTR' }

  var booting = false
  var bootGen = 0
  var state = {
    loading: true,
    error: '',
    boms: [],
    productos: [],
    materias: [],
    q: '',
    modal: false,
    modo: 'crear',
    editId: '',
    form: emptyForm(),
    nombreManual: false,
    prodQuery: '',
    prodOpen: false,
    matQuery: '',
    matOpen: false,
    matSel: null,
    cantidad: '',
    showNuevaMp: false,
    nuevaMp: { nombre: '', unidad: 'Unidad', categoria: 'Otro' },
    saving: false,
    creandoMp: false
  }

  function emptyForm() {
    return { nombre: '', productoId: '', producto: '', descripcion: '', materiales: [] }
  }

  function onPage() {
    return /\/produccion\/bom/i.test(location.pathname || '')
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
      else if (v.timestampValue) out[k] = v.timestampValue
      else if (v.nullValue !== undefined) out[k] = null
      else if (v.mapValue && v.mapValue.fields) out[k] = unwrap(v.mapValue.fields)
      else if (v.arrayValue && v.arrayValue.values) {
        out[k] = v.arrayValue.values.map(function (item) {
          if (!item) return null
          if (item.mapValue) return unwrap(item.mapValue.fields)
          if (item.stringValue != null) return item.stringValue
          if (item.doubleValue != null) return item.doubleValue
          if (item.integerValue != null) return Number(item.integerValue)
          if (item.booleanValue != null) return item.booleanValue
          return null
        })
      }
    })
    return out
  }

  function toFs(v) {
    if (v == null) return { nullValue: null }
    if (typeof v === 'string') return { stringValue: v }
    if (typeof v === 'boolean') return { booleanValue: v }
    if (typeof v === 'number') {
      if (Number.isInteger(v)) return { integerValue: String(v) }
      return { doubleValue: v }
    }
    if (Array.isArray(v)) return { arrayValue: { values: v.map(toFs) } }
    if (typeof v === 'object') {
      var fields = {}
      Object.keys(v).forEach(function (k) { fields[k] = toFs(v[k]) })
      return { mapValue: { fields: fields } }
    }
    return { stringValue: String(v) }
  }

  function docsUrl(path) {
    return 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/' + path + '?pageSize=300&key=' + API_KEY
  }

  async function listDocs(path) {
    var out = []
    var token = ''
    for (var page = 0; page < 8; page++) {
      var url = docsUrl(path) + (token ? '&pageToken=' + encodeURIComponent(token) : '')
      var res = await fetch(url)
      if (!res.ok) throw new Error('No se pudieron cargar los datos')
      var data = await res.json()
      ;(data.documents || []).forEach(function (doc) {
        var id = String(doc.name || '').split('/').pop()
        var row = unwrap(doc.fields)
        row.id = id
        out.push(row)
      })
      token = data.nextPageToken || ''
      if (!token) break
    }
    return out
  }

  async function queryBoms(cid) {
    var url = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents:runQuery?key=' + API_KEY
    var res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'boms' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'companyId' },
              op: 'EQUAL',
              value: { stringValue: cid }
            }
          }
        }
      })
    })
    if (!res.ok) {
      var all = await listDocs('boms')
      return all.filter(function (b) { return String(b.companyId || '') === String(cid) })
    }
    var rows = await res.json()
    return (rows || []).map(function (item) {
      if (!item.document) return null
      var id = String(item.document.name || '').split('/').pop()
      var row = unwrap(item.document.fields)
      row.id = id
      return row
    }).filter(Boolean)
  }

  async function createDoc(path, payload) {
    var fields = {}
    Object.keys(payload).forEach(function (k) { fields[k] = toFs(payload[k]) })
    var url = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/' + path + '?key=' + API_KEY
    var res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: fields })
    })
    if (!res.ok) throw new Error('No se pudo guardar')
    var data = await res.json()
    return String(data.name || '').split('/').pop()
  }

  async function patchDoc(path, payload) {
    var fields = {}
    var mask = Object.keys(payload)
    mask.forEach(function (k) { fields[k] = toFs(payload[k]) })
    var url = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/' + path +
      '?updateMask.fieldPaths=' + mask.map(encodeURIComponent).join('&updateMask.fieldPaths=') + '&key=' + API_KEY
    var res = await fetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: fields })
    })
    if (!res.ok) throw new Error('No se pudo actualizar')
  }

  async function deleteDoc(path) {
    var url = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/' + path + '?key=' + API_KEY
    var res = await fetch(url, { method: 'DELETE' })
    if (!res.ok) throw new Error('No se pudo eliminar')
  }

  function coincide(texto, query) {
    var q = String(query || '').toLowerCase().trim().split(/\s+/).filter(Boolean)
    if (!q.length) return true
    var hay = String(texto || '').toLowerCase()
    return q.every(function (p) { return hay.indexOf(p) !== -1 })
  }

  function materiasActivas() {
    return (state.materias || []).filter(function (m) { return m.activa !== false })
  }

  function nombreProducto(id) {
    var p = (state.productos || []).filter(function (x) { return x.id === id })[0]
    return p ? p.nombre : id
  }

  function generarCodigo(nombre, categoria) {
    var cat = CAT_CODE[categoria] || 'OTR'
    var partes = String(nombre || '').trim().toUpperCase().split(/\s+/).filter(Boolean)
    var base = 'MP-' + cat + '-' + (partes.length ? partes.map(function (p) { return p.substring(0, 3) }).join('-') : 'ITEM')
    var usados = {}
    ;(state.materias || []).forEach(function (m) {
      if (m.codigo) usados[String(m.codigo).toUpperCase()] = true
    })
    if (!usados[base]) return base
    var n = 2
    while (usados[base + '-' + String(n).padStart(2, '0')]) n += 1
    return base + '-' + String(n).padStart(2, '0')
  }

  function hideReact() {
    var main = document.querySelector('main')
    if (!main) return
    for (var i = 0; i < main.children.length; i++) {
      var ch = main.children[i]
      if (ch.id === 'apli-bom-root') continue
      if (ch.getAttribute('data-apli-hidden-for-bom') === '1') continue
      ch.setAttribute('data-apli-hidden-for-bom', '1')
      ch.style.display = 'none'
    }
  }

  function showReact() {
    document.querySelectorAll('[data-apli-hidden-for-bom]').forEach(function (el) {
      el.style.display = ''
      el.removeAttribute('data-apli-hidden-for-bom')
    })
  }

  function ensureRoot() {
    var main = document.querySelector('main')
    if (!main) return null
    var wrap = document.getElementById('apli-bom-root')
    if (!wrap) {
      wrap = document.createElement('div')
      wrap.id = 'apli-bom-root'
      main.insertBefore(wrap, main.firstChild)
    } else if (wrap.parentElement !== main) {
      main.insertBefore(wrap, main.firstChild)
    }
    hideReact()
    return wrap
  }

  function closeBom() {
    booting = false
    var old = document.getElementById('apli-bom-root')
    if (old) old.remove()
    showReact()
  }

  function restoreFocus(id, start) {
    if (!id) return
    var el = document.getElementById(id)
    if (!el) return
    el.focus()
    try {
      if (typeof start === 'number' && el.setSelectionRange) el.setSelectionRange(start, start)
    } catch (e) {}
  }

  function render() {
    var wrap = ensureRoot()
    if (!wrap) return
    var active = document.activeElement
    var focusId = active && wrap.contains(active) ? active.id : ''
    var caret = active && typeof active.selectionStart === 'number' ? active.selectionStart : null

    if (state.loading) {
      wrap.innerHTML = '<div class="p-8 text-sm" style="color:var(--color-text-secondary)">Cargando BOMs...</div>'
      return
    }
    if (state.error) {
      wrap.innerHTML = '<div class="p-8 text-sm text-red-600">' + esc(state.error) +
        ' <button id="apli-bom-retry" class="underline">Reintentar</button></div>'
      var retry = document.getElementById('apli-bom-retry')
      if (retry) retry.onclick = function () { boot(false) }
      return
    }

    var list = (state.boms || []).filter(function (bom) {
      return coincide((bom.nombre || '') + ' ' + (nombreProducto(bom.productoId) || bom.producto || ''), state.q)
    })
    var rows = list.map(function (bom) {
      var n = (bom.materiales || []).length
      return '<tr class="border-t" style="border-color:var(--color-border)">' +
        '<td class="px-4 py-3"><p class="font-semibold" style="color:var(--color-text)">' + esc(bom.nombre || ('BOM-' + String(bom.id).substring(0, 8))) + '</p></td>' +
        '<td class="px-4 py-3" style="color:var(--color-text)">' + esc(nombreProducto(bom.productoId) || bom.producto || '') + '</td>' +
        '<td class="px-4 py-3" style="color:var(--color-text)">' + n + ' materia' + (n === 1 ? '' : 's') + ' prima' + (n === 1 ? '' : 's') + '</td>' +
        '<td class="px-4 py-3"><div style="display:flex;gap:8px">' +
        '<button data-edit="' + esc(bom.id) + '" class="p-1 hover:bg-gray-100 rounded" title="Editar">Editar</button>' +
        '<button data-del="' + esc(bom.id) + '" class="p-1 hover:bg-gray-100 rounded text-red-600" title="Eliminar">Eliminar</button>' +
        '</div></td></tr>'
    }).join('')
    if (!rows) {
      rows = '<tr><td colspan="4" class="px-4 py-12 text-center" style="color:var(--color-text-secondary)">' +
        '<p class="text-lg font-medium mb-2">Todavía no hay BOMs</p>' +
        '<p class="text-sm mb-4">Elige un producto final y arma su receta con materias primas.</p>' +
        '<button id="apli-bom-first" class="px-4 py-2 bg-green-600 text-white rounded-lg">Crear el primer BOM</button>' +
        '</td></tr>'
    }

    wrap.innerHTML =
      '<div class="p-6">' +
      '<div class="mb-6"><h1 class="text-3xl font-bold" style="color:var(--color-text)">Listas de Materiales (BOM)</h1>' +
      '<p class="mt-2" style="color:var(--color-text-secondary)">Cada BOM es la receta de 1 producto: qué fabricas y qué materias primas consume.</p></div>' +
      '<div class="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">' +
      '<div class="rounded-xl border p-4" style="border-color:var(--color-border);background:var(--color-surface)">' +
      '<p class="text-xs font-semibold uppercase tracking-wide mb-1" style="color:var(--color-text-secondary)">Producto final</p>' +
      '<p class="font-semibold" style="color:var(--color-text)">Lo que fabricas</p>' +
      '<p class="text-sm mt-1" style="color:var(--color-text-secondary)">Ejemplo: zapatilla, polo, kit. Sale del catálogo de productos.</p></div>' +
      '<div class="rounded-xl border p-4" style="border-color:var(--color-border);background:var(--color-surface)">' +
      '<p class="text-xs font-semibold uppercase tracking-wide mb-1" style="color:var(--color-text-secondary)">Materias primas</p>' +
      '<p class="font-semibold" style="color:var(--color-text)">Lo que se consume</p>' +
      '<p class="text-sm mt-1" style="color:var(--color-text-secondary)">Solo insumos de <a href="/inventarios/materias-primas" class="underline font-medium">Materias Primas</a>: suela, tela, cordones, pegamento. Nunca productos terminados.</p></div>' +
      '</div>' +
      '<div class="mb-6 flex flex-col md:flex-row gap-4 justify-between">' +
      '<input id="apli-bom-q" value="' + esc(state.q) + '" class="flex-1 px-3 py-2 border rounded-lg" placeholder="Buscar por BOM o producto..." style="border-color:var(--color-border);background:var(--color-surface);color:var(--color-text)">' +
      '<button id="apli-bom-new" class="px-4 py-2 bg-green-600 text-white rounded-lg">+ Nuevo BOM</button></div>' +
      '<div class="border rounded-lg overflow-hidden" style="border-color:var(--color-border);background:var(--color-surface)">' +
      '<table class="w-full"><thead style="background:var(--color-surface-secondary)"><tr>' +
      '<th class="px-4 py-3 text-left text-sm font-semibold" style="color:var(--color-text)">BOM</th>' +
      '<th class="px-4 py-3 text-left text-sm font-semibold" style="color:var(--color-text)">Producto final</th>' +
      '<th class="px-4 py-3 text-left text-sm font-semibold" style="color:var(--color-text)">Receta</th>' +
      '<th class="px-4 py-3 text-left text-sm font-semibold" style="color:var(--color-text)">Acciones</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div></div>' +
      modalHtml()

    bind()
    restoreFocus(focusId, caret)
  }

  function modalHtml() {
    if (!state.modal) return ''
    var f = state.form
    var prod = (state.productos || []).filter(function (p) { return p.id === f.productoId })[0]
    var prodBox = ''
    if (f.productoId) {
      prodBox = '<div class="flex items-center gap-2 p-3 border rounded-lg" style="background:#f0fdf4;border-color:#bbf7d0">' +
        '<div class="flex-1 min-w-0"><p class="font-medium" style="color:#14532d">' + esc(f.producto || nombreProducto(f.productoId)) + '</p>' +
        (prod && prod.codigoInterno ? '<p class="text-xs" style="color:#15803d">SKU: ' + esc(prod.codigoInterno) + '</p>' : '') +
        '</div><button type="button" id="apli-bom-prod-clear" class="px-2 py-1 text-sm">Cambiar</button></div>'
    } else {
      var hits = (state.productos || []).filter(function (p) {
        return coincide((p.nombre || '') + ' ' + (p.codigoInterno || '') + ' ' + (p.codigoBarra || ''), state.prodQuery)
      }).slice(0, 12)
      var drop = ''
      if (state.prodOpen) {
        drop = '<div class="absolute z-50 w-full mt-1 border rounded-lg shadow-lg max-h-60 overflow-y-auto" style="background:var(--color-surface);border-color:var(--color-border)">'
        if (!hits.length) {
          drop += '<p class="p-4 text-sm text-center" style="color:var(--color-text-secondary)">' +
            (state.prodQuery.trim() ? 'No se encontraron productos para "' + esc(state.prodQuery) + '"' : 'No hay productos terminados. Créalos en Productos.') +
            '</p>'
        } else {
          drop += hits.map(function (p) {
            return '<button type="button" data-prod="' + esc(p.id) + '" class="w-full text-left px-4 py-3 border-b" style="border-color:var(--color-border)">' +
              '<p class="font-medium" style="color:var(--color-text)">' + esc(p.nombre) + '</p>' +
              (p.codigoInterno ? '<p class="text-xs mt-1" style="color:var(--color-text-secondary)">SKU: ' + esc(p.codigoInterno) + '</p>' : '') +
              '</button>'
          }).join('')
        }
        drop += '</div>'
      }
      prodBox = '<div class="relative"><input id="apli-bom-prod-q" value="' + esc(state.prodQuery) + '" class="w-full px-3 py-2 border rounded-lg" placeholder="Buscar producto terminado por nombre o SKU..." style="border-color:var(--color-border);background:var(--color-surface);color:var(--color-text)">' + drop + '</div>'
    }

    var mpActivas = materiasActivas()
    var usados = {}
    ;(f.materiales || []).forEach(function (m) { usados[m.materiaPrimaId || m.productoId] = true })
    var mpHits = mpActivas.filter(function (m) { return !usados[m.id] }).filter(function (m) {
      return coincide((m.nombre || '') + ' ' + (m.codigo || '') + ' ' + (m.categoria || ''), state.matQuery)
    }).slice(0, 12)

    var alta = ''
    if (state.showNuevaMp) {
      alta = '<div class="mb-3 p-3 rounded-lg border" style="background:#eff6ff;border-color:#bfdbfe">' +
        '<p class="text-xs mb-2" style="color:#1e3a8a">Alta rápida. Queda guardada en Materias Primas y se puede usar en este BOM.</p>' +
        '<div class="grid grid-cols-1 sm:grid-cols-3 gap-2">' +
        '<input id="apli-bom-mp-nombre" value="' + esc(state.nuevaMp.nombre) + '" class="px-3 py-2 border rounded-lg" placeholder="Ej: Suela TPU" style="border-color:var(--color-border);background:var(--color-surface);color:var(--color-text)">' +
        '<select id="apli-bom-mp-cat" class="px-3 py-2 border rounded-lg" style="border-color:var(--color-border);background:var(--color-surface);color:var(--color-text)">' +
        CATEGORIAS.map(function (c) { return '<option' + (state.nuevaMp.categoria === c ? ' selected' : '') + '>' + c + '</option>' }).join('') +
        '</select>' +
        '<select id="apli-bom-mp-uni" class="px-3 py-2 border rounded-lg" style="border-color:var(--color-border);background:var(--color-surface);color:var(--color-text)">' +
        UNIDADES.map(function (u) { return '<option' + (state.nuevaMp.unidad === u ? ' selected' : '') + '>' + u + '</option>' }).join('') +
        '</select></div>' +
        '<button type="button" id="apli-bom-mp-save" class="mt-2 px-3 py-2 bg-blue-600 text-white rounded-lg text-sm">' + (state.creandoMp ? 'Guardando...' : 'Guardar en Materias Primas') + '</button></div>'
    }

    var picker = ''
    if (!mpActivas.length && !state.showNuevaMp) {
      picker = '<div class="rounded-lg border p-3 text-sm" style="background:#fffbeb;border-color:#fde68a;color:#92400e">' +
        'Aún no hay materias primas. Registra suela, tela, cordones o pegamento para armar la receta.' +
        '<div class="mt-2 flex flex-wrap gap-2">' +
        '<button type="button" id="apli-bom-mp-open" class="px-3 py-1.5 text-white rounded-lg text-sm" style="background:#b45309">Registrar aquí</button>' +
        '<a href="/inventarios/materias-primas" class="px-3 py-1.5 border rounded-lg text-sm">Ir a Materias Primas</a></div></div>'
    } else {
      var matBox = ''
      if (state.matSel) {
        matBox = '<div class="flex items-center gap-2 p-2 border rounded-lg" style="background:#eff6ff;border-color:#bfdbfe">' +
          '<span class="flex-1 text-sm font-medium" style="color:#1e3a8a">' + esc(state.matSel.nombre) + '</span>' +
          '<button type="button" id="apli-bom-mat-clear" class="text-sm">Quitar</button></div>'
      } else {
        var mdrop = ''
        if (state.matOpen) {
          mdrop = '<div class="absolute z-50 w-full mt-1 border rounded-lg shadow-lg max-h-48 overflow-y-auto" style="background:var(--color-surface);border-color:var(--color-border)">'
          if (!mpHits.length) {
            mdrop += '<p class="p-3 text-xs text-center" style="color:var(--color-text-secondary)">' +
              (state.matQuery.trim() ? 'No se encontró "' + esc(state.matQuery) + '"' : 'No quedan materias primas por agregar') + '</p>'
          } else {
            mdrop += mpHits.map(function (m) {
              return '<button type="button" data-mat="' + esc(m.id) + '" class="w-full text-left px-3 py-2 border-b text-sm" style="border-color:var(--color-border)">' +
                '<span class="font-medium" style="color:var(--color-text)">' + esc(m.nombre) + '</span>' +
                '<span class="text-xs ml-2" style="color:var(--color-text-secondary)">' + esc([m.codigo, m.categoria, m.unidad].filter(Boolean).join(' · ')) + '</span></button>'
            }).join('')
          }
          mdrop += '</div>'
        }
        matBox = '<div class="relative"><input id="apli-bom-mat-q" value="' + esc(state.matQuery) + '" class="w-full px-3 py-2 border rounded-lg" placeholder="Buscar suela, tela, cordones..." style="border-color:var(--color-border);background:var(--color-surface);color:var(--color-text)">' + mdrop + '</div>'
      }
      picker = '<div class="grid grid-cols-1 sm:grid-cols-12 gap-2 mb-3">' +
        '<div class="sm:col-span-7">' + matBox + '</div>' +
        '<div class="sm:col-span-3"><input id="apli-bom-qty" type="number" step="0.01" min="0" value="' + esc(state.cantidad) + '" class="w-full px-3 py-2 border rounded-lg" placeholder="' + (state.matSel ? 'Cant. (' + esc(state.matSel.unidad || 'Unidad') + ')' : 'Cantidad') + '" style="border-color:var(--color-border);background:var(--color-surface);color:var(--color-text)"></div>' +
        '<div class="sm:col-span-2"><button type="button" id="apli-bom-add" class="w-full px-3 py-2 bg-blue-600 text-white rounded-lg text-sm">Agregar</button></div></div>'
    }

    var receta = ''
    if (!(f.materiales || []).length) {
      receta = '<p class="text-sm" style="color:var(--color-text-secondary)">La receta está vacía. Agrega las materias primas de 1 unidad.</p>'
    } else {
      receta = '<div class="border rounded-lg overflow-hidden" style="border-color:var(--color-border)"><table class="w-full text-sm"><thead style="background:var(--color-surface-secondary)"><tr>' +
        '<th class="px-3 py-2 text-left">Materia prima</th><th class="px-3 py-2 text-right">Cantidad</th><th class="px-3 py-2 text-left">Unidad</th><th></th></tr></thead><tbody>' +
        f.materiales.map(function (m, i) {
          var bad = !m.materiaPrimaId
          return '<tr class="border-t" style="border-color:var(--color-border)' + (bad ? ';background:#fef2f2' : '') + '">' +
            '<td class="px-3 py-2"><p class="font-medium">' + esc(m.producto) + '</p>' +
            (bad ? '<p class="text-xs text-red-600">Producto terminado. Quítalo y usa Materias Primas.</p>' : '') +
            '</td><td class="px-3 py-2 text-right">' + esc(m.cantidad) + '</td><td class="px-3 py-2">' + esc(m.unidad || '') + '</td>' +
            '<td class="px-3 py-2 text-right"><button type="button" data-rm="' + i + '" class="text-red-600 text-sm">Quitar</button></td></tr>'
        }).join('') + '</tbody></table></div>'
    }

    return '<div id="apli-bom-modal" style="position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:1000;display:flex;align-items:center;justify-content:center;padding:16px">' +
      '<div style="background:var(--color-surface);width:100%;max-width:48rem;max-height:92vh;display:flex;flex-direction:column;border-radius:12px">' +
      '<div class="px-6 py-4 border-b flex justify-between items-start gap-4" style="border-color:var(--color-border)">' +
      '<div><h2 class="text-2xl font-bold" style="color:var(--color-text)">' + (state.modo === 'crear' ? 'Nuevo BOM' : 'Editar BOM') + '</h2>' +
      '<p class="text-sm mt-1" style="color:var(--color-text-secondary)">Dos pasos: elige el producto final y arma la receta con materias primas.</p></div>' +
      '<button type="button" id="apli-bom-x" class="text-2xl leading-none" style="color:#9ca3af">×</button></div>' +
      '<div class="p-6 space-y-4 overflow-y-auto">' +
      '<section class="rounded-xl border p-4" style="border-color:var(--color-border)">' +
      '<div class="flex items-center gap-2 mb-3"><span class="w-6 h-6 rounded-full bg-green-600 text-white text-xs font-bold flex items-center justify-center">1</span>' +
      '<div><h3 class="font-semibold" style="color:var(--color-text)">Producto final</h3>' +
      '<p class="text-xs" style="color:var(--color-text-secondary)">Lo que fabricas. Ejemplo: zapatilla.</p></div></div>' + prodBox + '</section>' +
      '<section class="rounded-xl border p-4" style="border-color:var(--color-border)">' +
      '<div class="flex items-center justify-between gap-3 mb-3"><div class="flex items-center gap-2">' +
      '<span class="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center">2</span>' +
      '<div><h3 class="font-semibold" style="color:var(--color-text)">Materias primas</h3>' +
      '<p class="text-xs" style="color:var(--color-text-secondary)">Receta por 1 unidad. Solo insumos de Materias Primas, nunca productos terminados.</p></div></div>' +
      '<button type="button" id="apli-bom-mp-toggle" class="text-sm font-medium" style="color:#1d4ed8">' + (state.showNuevaMp ? 'Cerrar alta' : 'Registrar materia prima') + '</button></div>' +
      alta + picker + receta + '</section>' +
      '<div><label class="block text-sm font-medium mb-1" style="color:var(--color-text)">Nombre del BOM</label>' +
      '<input id="apli-bom-nombre" value="' + esc(f.nombre) + '" class="w-full px-3 py-2 border rounded-lg" placeholder="Se completa solo con el producto" style="border-color:var(--color-border);background:var(--color-surface);color:var(--color-text)"></div>' +
      '</div>' +
      '<div class="px-6 py-4 border-t flex justify-end gap-3" style="border-color:var(--color-border)">' +
      '<button type="button" id="apli-bom-cancel" class="px-4 py-2 border rounded-lg" style="border-color:var(--color-border);color:var(--color-text)">Cancelar</button>' +
      '<button type="button" id="apli-bom-save" class="px-4 py-2 bg-green-600 text-white rounded-lg">' + (state.saving ? 'Guardando...' : (state.modo === 'crear' ? 'Guardar BOM' : 'Guardar cambios')) + '</button>' +
      '</div></div></div>'
  }

  function openCreate() {
    state.modal = true
    state.modo = 'crear'
    state.editId = ''
    state.form = emptyForm()
    state.nombreManual = false
    state.prodQuery = ''
    state.prodOpen = false
    state.matQuery = ''
    state.matOpen = false
    state.matSel = null
    state.cantidad = ''
    state.showNuevaMp = false
    state.nuevaMp = { nombre: '', unidad: 'Unidad', categoria: 'Otro' }
    render()
  }

  function openEdit(bom) {
    state.modal = true
    state.modo = 'editar'
    state.editId = bom.id
    state.form = {
      nombre: bom.nombre || '',
      productoId: bom.productoId || '',
      producto: bom.producto || '',
      descripcion: bom.descripcion || '',
      materiales: (bom.materiales || []).filter(function (m) { return m.productoId !== bom.productoId || m.materiaPrimaId })
    }
    state.nombreManual = true
    state.prodQuery = ''
    state.prodOpen = false
    state.matQuery = ''
    state.matOpen = false
    state.matSel = null
    state.cantidad = ''
    state.showNuevaMp = false
    render()
  }

  function elegirProducto(prod) {
    var ya = (state.boms || []).filter(function (b) {
      return b.productoId === prod.id && b.id !== state.editId
    })[0]
    if (ya && state.modo === 'crear') {
      if (window.confirm('"' + (prod.nombre || '') + '" ya tiene un BOM. ¿Abrirlo para editar?')) {
        openEdit(ya)
        return
      }
    }
    state.form.productoId = prod.id
    state.form.producto = prod.nombre || ''
    if (!state.nombreManual || !state.form.nombre) state.form.nombre = ('BOM ' + (prod.nombre || '')).trim()
    state.form.materiales = (state.form.materiales || []).filter(function (m) {
      return m.productoId !== prod.id || m.materiaPrimaId
    })
    state.prodQuery = ''
    state.prodOpen = false
    render()
  }

  function agregarMaterial() {
    if (!state.matSel) { alert('Elige una materia prima de la lista'); return }
    var n = parseFloat(state.cantidad)
    if (!isFinite(n) || n <= 0) { alert('La cantidad debe ser mayor a 0'); return }
    var id = state.matSel.id
    if ((state.form.materiales || []).some(function (m) { return (m.materiaPrimaId || m.productoId) === id })) {
      alert('Esta materia prima ya está en la receta')
      return
    }
    state.form.materiales = (state.form.materiales || []).concat([{
      materiaPrimaId: id,
      productoId: id,
      producto: state.matSel.nombre || '',
      cantidad: n,
      unidad: state.matSel.unidad || 'Unidad',
      categoria: state.matSel.categoria || ''
    }])
    state.matSel = null
    state.matQuery = ''
    state.cantidad = ''
    state.matOpen = false
    render()
  }

  async function registrarMateria() {
    var nombre = String(state.nuevaMp.nombre || '').trim()
    if (!nombre) { alert('Escribe el nombre de la materia prima'); return }
    var cid = companyId()
    if (!cid) { alert('No hay empresa en sesión'); return }
    state.creandoMp = true
    render()
    try {
      var payload = {
        nombre: nombre,
        codigo: generarCodigo(nombre, state.nuevaMp.categoria),
        categoria: state.nuevaMp.categoria || 'Otro',
        unidad: state.nuevaMp.unidad || 'Unidad',
        stock: 0,
        costoUnitario: 0,
        descripcion: '',
        activa: true,
        companyId: cid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
      var id = await createDoc('companies/' + encodeURIComponent(cid) + '/materiasPrimas', payload)
      payload.id = id
      state.materias = await listDocs('companies/' + encodeURIComponent(cid) + '/materiasPrimas')
      state.showNuevaMp = false
      state.nuevaMp = { nombre: '', unidad: 'Unidad', categoria: 'Otro' }
      state.matSel = payload
      state.matQuery = nombre
    } catch (e) {
      alert('No se pudo registrar la materia prima: ' + (e.message || e))
    } finally {
      state.creandoMp = false
      render()
    }
  }

  async function guardarBom() {
    if (!state.form.productoId) { alert('Elige el producto final que fabricas'); return }
    if (!(state.form.materiales || []).length) { alert('Agrega al menos una materia prima a la receta'); return }
    if ((state.form.materiales || []).some(function (m) { return !m.materiaPrimaId })) {
      alert('La receta solo admite materias primas. Quita los productos terminados.')
      return
    }
    var cid = companyId()
    if (!cid) { alert('No hay empresa en sesión'); return }
    var prod = (state.productos || []).filter(function (p) { return p.id === state.form.productoId })[0]
    var payload = {
      nombre: String(state.form.nombre || ('BOM ' + ((prod && prod.nombre) || state.form.producto || ''))).trim(),
      productoId: state.form.productoId,
      producto: (prod && prod.nombre) || state.form.producto || '',
      descripcion: state.form.descripcion || '',
      materiales: state.form.materiales,
      companyId: cid,
      updatedAt: new Date().toISOString()
    }
    state.saving = true
    render()
    try {
      if (state.modo === 'crear') {
        payload.createdAt = new Date().toISOString()
        await createDoc('boms', payload)
      } else {
        await patchDoc('boms/' + encodeURIComponent(state.editId), payload)
      }
      state.modal = false
      await boot(true)
    } catch (e) {
      alert('Error al guardar BOM: ' + (e.message || e))
      state.saving = false
      render()
    }
  }

  function bind() {
    var q = document.getElementById('apli-bom-q')
    if (q) q.oninput = function () { state.q = q.value; render() }
    var neu = document.getElementById('apli-bom-new')
    if (neu) neu.onclick = openCreate
    var first = document.getElementById('apli-bom-first')
    if (first) first.onclick = openCreate
    document.querySelectorAll('[data-edit]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-edit')
        var bom = (state.boms || []).filter(function (x) { return x.id === id })[0]
        if (bom) openEdit(bom)
      }
    })
    document.querySelectorAll('[data-del]').forEach(function (b) {
      b.onclick = async function () {
        var id = b.getAttribute('data-del')
        var bom = (state.boms || []).filter(function (x) { return x.id === id })[0]
        if (!bom) return
        if (!window.confirm('¿Eliminar el BOM ' + (bom.nombre || '') + '?')) return
        try {
          await deleteDoc('boms/' + encodeURIComponent(id))
          await boot(true)
        } catch (e) {
          alert('Error al eliminar BOM: ' + (e.message || e))
        }
      }
    })
    var close = function () { state.modal = false; render() }
    var x = document.getElementById('apli-bom-x')
    var c = document.getElementById('apli-bom-cancel')
    if (x) x.onclick = close
    if (c) c.onclick = close
    var prodQ = document.getElementById('apli-bom-prod-q')
    if (prodQ) {
      prodQ.onfocus = function () { state.prodOpen = true; render() }
      prodQ.oninput = function () { state.prodQuery = prodQ.value; state.prodOpen = true; render() }
    }
    var prodClear = document.getElementById('apli-bom-prod-clear')
    if (prodClear) prodClear.onclick = function () {
      state.form.productoId = ''
      state.form.producto = ''
      if (!state.nombreManual) state.form.nombre = ''
      render()
    }
    document.querySelectorAll('[data-prod]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-prod')
        var prod = (state.productos || []).filter(function (p) { return p.id === id })[0]
        if (prod) elegirProducto(prod)
      }
    })
    var toggle = document.getElementById('apli-bom-mp-toggle')
    if (toggle) toggle.onclick = function () { state.showNuevaMp = !state.showNuevaMp; render() }
    var openMp = document.getElementById('apli-bom-mp-open')
    if (openMp) openMp.onclick = function () { state.showNuevaMp = true; render() }
    var mpNom = document.getElementById('apli-bom-mp-nombre')
    if (mpNom) mpNom.oninput = function () { state.nuevaMp.nombre = mpNom.value }
    var mpCat = document.getElementById('apli-bom-mp-cat')
    if (mpCat) mpCat.onchange = function () { state.nuevaMp.categoria = mpCat.value }
    var mpUni = document.getElementById('apli-bom-mp-uni')
    if (mpUni) mpUni.onchange = function () { state.nuevaMp.unidad = mpUni.value }
    var mpSave = document.getElementById('apli-bom-mp-save')
    if (mpSave) mpSave.onclick = registrarMateria
    var matQ = document.getElementById('apli-bom-mat-q')
    if (matQ) {
      matQ.onfocus = function () { state.matOpen = true; render() }
      matQ.oninput = function () { state.matQuery = matQ.value; state.matOpen = true; render() }
    }
    var matClear = document.getElementById('apli-bom-mat-clear')
    if (matClear) matClear.onclick = function () { state.matSel = null; state.matQuery = ''; render() }
    document.querySelectorAll('[data-mat]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-mat')
        var m = (state.materias || []).filter(function (x) { return x.id === id })[0]
        if (!m) return
        state.matSel = m
        state.matQuery = m.nombre || ''
        state.matOpen = false
        render()
      }
    })
    var qty = document.getElementById('apli-bom-qty')
    if (qty) {
      qty.oninput = function () { state.cantidad = qty.value }
      qty.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); agregarMaterial() } }
    }
    var add = document.getElementById('apli-bom-add')
    if (add) add.onclick = agregarMaterial
    document.querySelectorAll('[data-rm]').forEach(function (b) {
      b.onclick = function () {
        var i = Number(b.getAttribute('data-rm'))
        state.form.materiales = (state.form.materiales || []).filter(function (_, idx) { return idx !== i })
        render()
      }
    })
    var nom = document.getElementById('apli-bom-nombre')
    if (nom) nom.oninput = function () { state.nombreManual = true; state.form.nombre = nom.value }
    var save = document.getElementById('apli-bom-save')
    if (save) save.onclick = guardarBom
  }

  async function boot(keep) {
    if (!onPage()) { closeBom(); return }
    if (booting && !keep) return
    var wrap = ensureRoot()
    if (!wrap) return
    booting = true
    var gen = ++bootGen
    if (!keep) {
      state.loading = true
      state.error = ''
      render()
    }
    try {
      var cid = companyId()
      if (!cid) throw new Error('No hay empresa en sesión')
      var results = await Promise.all([
        queryBoms(cid),
        listDocs('companies/' + encodeURIComponent(cid) + '/products'),
        listDocs('companies/' + encodeURIComponent(cid) + '/materiasPrimas')
      ])
      if (gen !== bootGen || !onPage()) return
      state.boms = results[0] || []
      state.productos = results[1] || []
      state.materias = results[2] || []
      state.loading = false
      state.error = ''
      state.saving = false
      render()
    } catch (e) {
      if (gen !== bootGen) return
      state.loading = false
      state.error = e.message || 'Error al cargar'
      render()
    } finally {
      if (gen === bootGen) booting = false
    }
  }

  function syncRoute() {
    if (!onPage()) { closeBom(); return }
    var wrap = ensureRoot()
    if (!wrap) return
    if (!wrap.querySelector('table') && !booting) boot(false)
    else hideReact()
  }

  function keepAlive() {
    if (!onPage()) return
    if (!document.querySelector('main')) return
    if (!document.getElementById('apli-bom-root')) {
      booting = false
      boot(false)
      return
    }
    ensureRoot()
  }

  document.addEventListener('click', function (e) {
    if (!document.getElementById('apli-bom-root')) return
    var a = e.target && e.target.closest && e.target.closest('a[href]')
    if (!a) return
    var href = a.getAttribute('href') || ''
    if (!href || href.charAt(0) === '#' || href.indexOf('javascript:') === 0) return
    if (/\/produccion\/bom/i.test(href)) return
    closeBom()
  }, true)

  document.addEventListener('mousedown', function (e) {
    if (!state.modal) return
    var prod = document.getElementById('apli-bom-prod-q')
    var mat = document.getElementById('apli-bom-mat-q')
    if (state.prodOpen && prod && !prod.parentElement.contains(e.target)) {
      state.prodOpen = false
      render()
    }
    if (state.matOpen && mat && mat.parentElement && !mat.parentElement.contains(e.target)) {
      state.matOpen = false
      render()
    }
  })

  if (window.__apliOnRoute) window.__apliOnRoute(syncRoute)
  else window.addEventListener('popstate', syncRoute)
  if (window.__apliOnDom) window.__apliOnDom(keepAlive)

  ;[0, 200, 600, 1200, 2500].forEach(function (ms) {
    setTimeout(function () { if (onPage()) syncRoute() }, ms)
  })
})()
