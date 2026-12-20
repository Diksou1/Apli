/**
 * PIX Actions — motor de variables WRITE/READ con wizard conversacional.
 * Obligatorios se preguntan; opcionales se omiten si el usuario dice omitir/saltar/no.
 * Ejecuta vía window.__apliErpApi (inyectado desde el ERP classic).
 */
(function () {
  if (window.__apliPixActionsV1) return
  window.__apliPixActionsV1 = true

  var OMIT_RE = /^(omite|omitir|omitalo|omítelo|salta|saltar|skip|no|ninguno|ninguna|nada|na|n\/a|pasar|dejalo|déjalo|sin eso|no hace falta|no necesario)$/i
  var CANCEL_RE = /^(cancelar|cancela|cancelalo|cancelá|olvidalo|olvídalo|para|detener|stop|abortar)$/i
  var YES_RE = /^(si|sí|ok|okay|dale|confirmo|confirmado|hazlo|adelante|procede|listo|crear|guardar|ejecutar|yes)$/i
  var NO_RE = /^(no|nop|nel|cancelar|cancela)$/i

  function fold(t) {
    return String(t || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[?!.,;:]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }

  function companyId(ctx) {
    if (ctx && ctx.companyId) return ctx.companyId
    try {
      var api = window.__apliErpApi
      if (api && api.companyId) return api.companyId
      var c = JSON.parse(localStorage.getItem('company') || 'null')
      return String((c && (c.firestore_company_id || c.erp_company_id || c.id || c.companyId)) || '')
    } catch (e) {
      return ''
    }
  }

  function api() {
    return window.__apliErpApi || {}
  }

  function pendKey() {
    return 'apli_pix_pending'
  }

  var PENDING_TTL_MS = 10 * 60 * 1000

  function getPending() {
    try {
      var raw = sessionStorage.getItem(pendKey())
      var p = raw ? JSON.parse(raw) : null
      if (p && p.at && Date.now() - p.at > PENDING_TTL_MS) {
        sessionStorage.removeItem(pendKey())
        return null
      }
      return p
    } catch (e) {
      return null
    }
  }

  function setPending(p) {
    try {
      if (!p) sessionStorage.removeItem(pendKey())
      else {
        p.at = Date.now()
        sessionStorage.setItem(pendKey(), JSON.stringify(p))
      }
    } catch (e) {}
  }

  function clearPending() {
    setPending(null)
  }

  function money(n) {
    var v = Number(n) || 0
    return 'S/ ' + v.toFixed(2)
  }

  function parseNumber(text) {
    var t = String(text || '')
      .replace(/s\/\s*/i, '')
      .replace(/,/g, '.')
      .replace(/[^\d.-]/g, ' ')
      .trim()
    var m = t.match(/-?\d+(?:\.\d+)?/)
    return m ? Number(m[0]) : NaN
  }

  function isOmit(text) {
    return OMIT_RE.test(fold(text))
  }

  function nextMissing(action, values) {
    var fields = action.fields || []
    for (var i = 0; i < fields.length; i++) {
      var f = fields[i]
      if (values[f.key] !== undefined && values[f.key] !== null && values[f.key] !== '') continue
      if (values['__skip_' + f.key]) continue
      if (f.required) return f
      // opcionales: solo preguntar si aún no se pidió en esta pasada
      if (!values['__asked_' + f.key]) return f
    }
    return null
  }

  function askField(action, field, values) {
    var hint = field.hint ? ' ' + field.hint : ''
    var soFar = Object.keys(values)
      .filter(function (k) { return k.indexOf('__') !== 0 && values[k] !== '' && values[k] != null })
      .map(function (k) {
        var meta = (action.fields || []).find(function (x) { return x.key === k })
        return '- ' + ((meta && meta.label) || k) + ': **' + values[k] + '**'
      })
    var head = field.required
      ? 'Para **' + action.title + '** necesito: **' + field.label + '**.' + hint
      : '¿Quieres agregar **' + field.label + '**?' + hint
    if (soFar.length) head += '\n\nYa tengo:\n' + soFar.join('\n')
    if (!field.required) head += '\n\nDime el valor, **omitir** para saltarlo o **listo** para terminar ya.'
    return head
  }

  function summarizeReady(action, values) {
    var lines = (action.fields || [])
      .map(function (f) {
        if (values['__skip_' + f.key]) return '- ' + f.label + ': _(omitido)_'
        if (values[f.key] === undefined || values[f.key] === '') return null
        return '- ' + f.label + ': **' + values[f.key] + '**'
      })
      .filter(Boolean)
    return (
      'Listo para **' + action.title + '** con:\n' +
      lines.join('\n') +
      '\n\n¿Confirmo? Responde **sí** para ejecutar o **no** para cancelar.'
    )
  }

  var FIELD_STOP = /\s+(?:a\s+(?:s\/\.?\s*)?\d|por\s+(?:s\/\.?\s*)?\d|en\s+s\/|precio|cuesta|vale|stock|categor[ií]a|marca|costo|unidad|descripci[oó]n|con\s+\d)/i

  function prefillFromText(action, text, values) {
    var t = String(text || '')
    var num = '(\\d+(?:[.,]\\d+)?)'
    var pm =
      t.match(new RegExp('precio(?:\\s+de\\s+venta)?\\s*(?:de|es|:|=)?\\s*(?:s\\/\\.?\\s*)?' + num, 'i')) ||
      t.match(new RegExp('(?:cuesta|vale)\\s*(?:s\\/\\.?\\s*)?' + num, 'i')) ||
      t.match(new RegExp('\\s(?:a|por)\\s+(?:s\\/\\.?\\s*)?' + num + '(?!\\s*(?:unidades?|und))', 'i')) ||
      t.match(new RegExp('s\\/\\.?\\s*' + num, 'i'))
    if (pm && values.precioVenta == null && hasField(action, 'precioVenta')) {
      values.precioVenta = Number(String(pm[1]).replace(',', '.'))
    }
    var cost = t.match(new RegExp('costo\\s*(?:de|es|:)?\\s*(?:s\\/\\.?\\s*)?' + num, 'i'))
    if (cost && values.precioCompra == null && hasField(action, 'precioCompra')) {
      values.precioCompra = Number(String(cost[1]).replace(',', '.'))
    }
    var sm = t.match(/stock\s*(?:de|inicial|es|:)?\s*(\d+)/i) || t.match(/(\d+)\s*(?:unidades?|und)\b/i)
    if (sm && values.stock == null && hasField(action, 'stock')) values.stock = Number(sm[1])
    if (sm && values.cantidad == null && hasField(action, 'cantidad')) values.cantidad = Number(sm[1])
    var cm = t.match(/categor[ií]a\s+([^\s,][^,]{0,40}?)(?=\s+(?:marca|precio|stock|a\s+\d)|,|$)/i)
    if (cm && values.categoria == null && hasField(action, 'categoria')) values.categoria = cm[1].trim()
    var mm = t.match(/marca\s+([^\s,][^,]{0,40}?)(?=\s+(?:categor|precio|stock|a\s+\d)|,|$)/i)
    if (mm && values.marca == null && hasField(action, 'marca')) values.marca = mm[1].trim()

    if (values.nombre == null && hasField(action, 'nombre')) {
      var name = extractName(action, t)
      if (name) values.nombre = name
    }
    return values
  }

  function hasField(action, key) {
    return (action.fields || []).some(function (f) { return f.key === key })
  }

  /** Nombre real (con mayúsculas) tras quitar verbo + objeto: «Crea un producto llamado Ceviche a 25» → «Ceviche» */
  function extractName(action, raw) {
    var t = String(raw || '').trim()
    var nouns = String(action.id || '').split(' ').slice(1).join(' ')
    if (!nouns) return ''
    var nounRe = nouns
      .split(' ')
      .map(function (w) { return w.replace(/[aeiou]/g, '[aeiouáéíóú]') })
      .join('\\s+')
    // El objeto debe aparecer en las primeras ~7 palabras (verbo + relleno)
    var lead = new RegExp(
      '^\\s*(?:[^\\s]+\\s+){0,7}?' +
        nounRe +
        's?\\b\\s*(?:(?:llamad[oa]|que\\s+se\\s+llame|de\\s+nombre|con\\s+(?:el\\s+)?nombre(?:\\s+de)?|nombre|:)\\s*)?',
      'i'
    )
    var m = t.match(lead)
    if (!m) return ''
    var rest = t.slice(m[0].length)
    var stop = rest.search(FIELD_STOP)
    if (stop >= 0) rest = rest.slice(0, stop)
    rest = rest.replace(/^[\s"'«“]+|[\s"'»”.,;:!?]+$/g, '').trim()
    if (!rest || rest.length < 2) return ''
    if (/^(si|sí|no|omitir|saltar|listo)$/i.test(rest)) return ''
    return rest
  }

  var VERB_CANON = [
    [/^(?:crea|creame|crealo|crear|creemos|agrega|agregame|agregar|anade|anadir|anademe|registra|registrame|registrar|haz|hazme|genera|nuevo|nueva)$/, 'crear'],
    [/^(?:edita|editar|modifica|modificar|cambia|cambiar|actualiza)$/, 'editar'],
    [/^(?:elimina|eliminar|borra|borrar|quita|quitar|suprime)$/, 'eliminar'],
    [/^(?:vende|vendeme|vender|registra una venta|cobra)$/, 'vender'],
    [/^(?:duplica|duplicar|copia|copiar|clona|clonar)$/, 'duplicar'],
    [/^(?:agenda|agendar|reserva|reservar|programa)$/, 'crear']
  ]

  /** «quiero que me crees un nuevo producto Ceviche» → «crear producto ceviche» */
  function canonText(n) {
    var t = String(n || '')
      .replace(/^(?:(?:hola|oye|porfa|por favor|apli)[\s,]+)+/, '')
      .replace(/^(?:quiero que (?:me )?|quisiera que (?:me )?|necesito que (?:me )?|puedes |podrias |me ayudas a |ayudame a |quiero |quisiera |necesito |vamos a )/, '')
      .trim()
    // "crees" "registres" "agregues" (subjuntivo)
    t = t.replace(/^(cre|agregu|registr|anad|elimin|borr|edit|modifiqu|vend|duplic|agend)(es|as|e|a)\s/, function (all, root) {
      var map = { cre: 'crear', agregu: 'crear', registr: 'crear', anad: 'crear', elimin: 'eliminar', borr: 'eliminar', edit: 'editar', modifiqu: 'editar', vend: 'vender', duplic: 'duplicar', agend: 'crear' }
      return (map[root] || all.trim()) + ' '
    })
    var parts = t.split(' ')
    var first = parts[0] || ''
    for (var i = 0; i < VERB_CANON.length; i++) {
      if (VERB_CANON[i][0].test(first)) {
        parts[0] = VERB_CANON[i][1]
        break
      }
    }
    t = parts.join(' ')
    t = t.replace(/^(\w+)\s+(?:(?:un|una|el|la|los|las|nuevo|nueva|otro|otra|mi|mis)\s+)+/, '$1 ')
    if (/^agenda(r)?\s/.test(n) || /^reserva(r)?\s/.test(n)) {
      if (!/\b(reserva|cita)\b/.test(t.split(' ').slice(1, 2).join(' '))) t = t.replace(/^crear\s+/, 'crear reserva ')
    }
    return t.replace(/\s+/g, ' ').trim()
  }

  var SKIP_ALL_RE = /^(listo|ya|ya esta|eso es todo|nada mas|termina|terminar|omitir todo|omite todo|salta todo|sin mas|asi esta bien|asi nomas|crealo ya|guardalo)$/

  function fieldValue(field, text) {
    if (field.type === 'number') {
      var n = parseNumber(text)
      if (isNaN(n)) return { error: 'Necesito un número válido para **' + field.label + '**.' }
      return { value: n }
    }
    if (field.type === 'bool') {
      if (YES_RE.test(fold(text))) return { value: true }
      if (NO_RE.test(fold(text)) || isOmit(text)) return { value: false }
      return { error: 'Responde **sí** o **no**.' }
    }
    var v = String(text || '').trim()
    if (!v) return { error: 'No entendí el valor. ¿Me lo repites?' }
    return { value: v }
  }

  /** Catálogo de acciones WRITE (variables canónicas) */
  var ACTIONS = {}

  function def(id, spec) {
    ACTIONS[id] = Object.assign({ id: id, title: id, kind: 'write', confirm: true }, spec)
  }

  function f(key, label, required, type, hint) {
    return { key: key, label: label, required: !!required, type: type || 'text', hint: hint || '' }
  }

  // —— PRODUCTOS ——
  def('crear producto', {
    title: 'crear producto',
    fields: [
      f('nombre', 'nombre del producto', true),
      f('precioVenta', 'precio de venta', true, 'number', 'Ej: 25 o S/ 25'),
      f('precioCompra', 'costo / precio de compra', false, 'number'),
      f('stock', 'stock inicial', false, 'number'),
      f('categoria', 'categoría', false),
      f('marca', 'marca', false),
      f('unidad', 'unidad', false, 'text', 'Ej: und, kg, plato'),
      f('descripcion', 'descripción', false)
    ],
    execute: async function (v, ctx, A) {
      if (!A.saveProducto) throw new Error('API saveProducto no disponible')
      var payload = {
        nombre: v.nombre,
        precioVenta: Number(v.precioVenta) || 0,
        precio: Number(v.precioVenta) || 0,
        precioCompra: Number(v.precioCompra) || 0,
        categoria: v.categoria || '',
        marca: v.marca || '',
        unidad: v.unidad || 'und',
        descripcion: v.descripcion || '',
        stock: Number(v.stock) || 0,
        stockActual: Number(v.stock) || 0,
        estado: 'Activo',
        tallas: [],
        colores: [],
        imagenes: [],
        presentaciones: []
      }
      var created = await A.saveProducto(payload, companyId(ctx))
      var stockN = Number(v.stock) || 0
      if (stockN > 0 && A.updateStockAlmacen && A.getAlmacenes) {
        try {
          var alms = await A.getAlmacenes(companyId(ctx))
          var alm = (alms || [])[0]
          if (alm && alm.id) {
            await A.updateStockAlmacen(created.id, alm.id, null, stockN, companyId(ctx))
            if (A.saveMovimientoKardex) {
              await A.saveMovimientoKardex(
                {
                  productoId: created.id,
                  productoNombre: created.nombre,
                  tipo: 'entrada',
                  cantidad: stockN,
                  almacenId: alm.id,
                  motivo: 'Stock inicial (Apli Assistent)'
                },
                companyId(ctx)
              )
            }
          }
        } catch (eStock) {
          console.warn('[PIX actions] stock inicial', eStock)
        }
      }
      return 'Producto **' + created.nombre + '** creado' + (created.id ? ' (id `' + created.id + '`)' : '') +
        ' a **' + money(created.precioVenta) + '**' +
        (stockN ? ' con stock **' + stockN + '**' : '') + '.'
    }
  })

  def('editar producto', {
    title: 'editar producto',
    fields: [
      f('nombre', 'nombre del producto a editar', true),
      f('precioVenta', 'nuevo precio de venta', false, 'number'),
      f('precioCompra', 'nuevo costo', false, 'number'),
      f('categoria', 'nueva categoría', false),
      f('marca', 'nueva marca', false),
      f('descripcion', 'nueva descripción', false)
    ],
    execute: async function (v, ctx, A) {
      var p = await findProduct(v.nombre, ctx, A)
      if (!p) throw new Error('No encontré el producto «' + v.nombre + '»')
      var patch = {}
      if (v.precioVenta != null && v.precioVenta !== '') {
        patch.precioVenta = Number(v.precioVenta)
        patch.precio = Number(v.precioVenta)
      }
      if (v.precioCompra != null && v.precioCompra !== '') patch.precioCompra = Number(v.precioCompra)
      if (v.categoria) patch.categoria = v.categoria
      if (v.marca) patch.marca = v.marca
      if (v.descripcion) patch.descripcion = v.descripcion
      if (!Object.keys(patch).length) throw new Error('No indiques qué cambiar (precio, categoría, etc.).')
      await A.updateProducto(p.id, patch, companyId(ctx))
      return 'Actualicé **' + (p.nombre || v.nombre) + '**: ' + Object.keys(patch).join(', ') + '.'
    }
  })

  def('eliminar producto', {
    title: 'eliminar producto',
    destructive: true,
    fields: [f('nombre', 'nombre del producto a eliminar', true)],
    execute: async function (v, ctx, A) {
      var p = await findProduct(v.nombre, ctx, A)
      if (!p) throw new Error('No encontré el producto «' + v.nombre + '»')
      await A.deleteProducto(p.id, companyId(ctx))
      return 'Eliminé el producto **' + p.nombre + '**.'
    }
  })

  def('duplicar producto', {
    title: 'duplicar producto',
    fields: [f('nombre', 'nombre del producto a duplicar', true), f('nuevoNombre', 'nombre de la copia', false)],
    execute: async function (v, ctx, A) {
      var p = await findProduct(v.nombre, ctx, A)
      if (!p) throw new Error('No encontré «' + v.nombre + '»')
      var copy = Object.assign({}, p)
      delete copy.id
      copy.nombre = v.nuevoNombre || (p.nombre + ' (copia)')
      var created = await A.saveProducto(copy, companyId(ctx))
      return 'Dupliqué **' + p.nombre + '** como **' + created.nombre + '**.'
    }
  })

  def('crear variante', {
    title: 'crear variante',
    fields: [
      f('nombre', 'producto base', true),
      f('talla', 'talla', false),
      f('color', 'color', false),
      f('precioVenta', 'precio', false, 'number')
    ],
    execute: async function (v, ctx, A) {
      var p = await findProduct(v.nombre, ctx, A)
      if (!p) throw new Error('No encontré el producto')
      if (!A.saveProductVariant) throw new Error('API variante no disponible')
      await A.saveProductVariant(
        {
          productoId: p.id,
          talla: v.talla || '',
          color: v.color || '',
          precioVenta: Number(v.precioVenta) || p.precioVenta || 0
        },
        companyId(ctx)
      )
      return 'Variante creada para **' + p.nombre + '**.'
    }
  })

  def('stock inicial', {
    title: 'stock inicial',
    fields: [
      f('nombre', 'producto', true),
      f('stock', 'cantidad', true, 'number'),
      f('almacen', 'almacén (nombre)', false)
    ],
    execute: async function (v, ctx, A) {
      var p = await findProduct(v.nombre, ctx, A)
      if (!p) throw new Error('Producto no encontrado')
      var alm = await resolveAlmacen(v.almacen, ctx, A)
      if (!alm) throw new Error('No hay almacén. Crea uno primero.')
      await A.updateStockAlmacen(p.id, alm.id, null, Number(v.stock), companyId(ctx))
      if (A.saveMovimientoKardex) {
        await A.saveMovimientoKardex(
          {
            productoId: p.id,
            productoNombre: p.nombre,
            tipo: 'entrada',
            cantidad: Number(v.stock),
            almacenId: alm.id,
            motivo: 'Stock inicial PIX'
          },
          companyId(ctx)
        )
      }
      return 'Stock de **' + p.nombre + '**: +**' + v.stock + '** en ' + (alm.nombre || alm.id) + '.'
    }
  })

  ;[
    ['crear categoria', 'saveCategoria', ['nombre']],
    ['crear marca', 'saveMarca', ['nombre']],
    ['crear talla', 'saveTalla', ['nombre']],
    ['crear color', 'saveColor', ['nombre']],
    ['crear unidad medida', 'saveUnidadMedida', ['nombre']]
  ].forEach(function (row) {
    def(row[0], {
      title: row[0],
      fields: [f('nombre', 'nombre', true)],
      execute: async function (v, ctx, A) {
        if (!A[row[1]]) throw new Error('API no disponible')
        await A[row[1]]({ nombre: v.nombre, name: v.nombre }, companyId(ctx))
        return 'Listo: **' + v.nombre + '** (' + row[0] + ').'
      }
    })
  })

  def('editar categoria', {
    title: 'editar categoria',
    fields: [f('nombre', 'categoría actual', true), f('nuevoNombre', 'nuevo nombre', true)],
    execute: async function (v, ctx, A) {
      throw new Error('Indica el id en UI o usa crear categoría nueva. Edición por nombre requiere catálogo cargado.')
    }
  })
  def('eliminar categoria', simpleDeleteName('categoría', 'deleteCategoria'))
  def('editar marca', {
    title: 'editar marca',
    fields: [f('nombre', 'marca', true), f('nuevoNombre', 'nuevo nombre', true)],
    execute: async function () {
      throw new Error('Usa la pantalla de marcas o dime el id. Por chat seguro: elimina y crea de nuevo.')
    }
  })
  def('eliminar marca', simpleDeleteName('marca', 'deleteMarca'))
  def('eliminar talla', simpleDeleteName('talla', 'deleteTalla'))
  def('eliminar color', simpleDeleteName('color', 'deleteColor'))

  // —— INVENTARIO ——
  def('crear almacen', {
    title: 'crear almacén',
    fields: [f('nombre', 'nombre del almacén', true), f('direccion', 'dirección', false)],
    execute: async function (v, ctx, A) {
      await A.saveAlmacen({ nombre: v.nombre, direccion: v.direccion || '' }, companyId(ctx))
      return 'Almacén **' + v.nombre + '** creado.'
    }
  })
  def('editar almacen', {
    title: 'editar almacén',
    fields: [f('nombre', 'almacén', true), f('nuevoNombre', 'nuevo nombre', false), f('direccion', 'dirección', false)],
    execute: async function (v, ctx, A) {
      var alm = await resolveAlmacen(v.nombre, ctx, A)
      if (!alm) throw new Error('Almacén no encontrado')
      var patch = {}
      if (v.nuevoNombre) patch.nombre = v.nuevoNombre
      if (v.direccion) patch.direccion = v.direccion
      await A.updateAlmacen(alm.id, patch, companyId(ctx))
      return 'Almacén actualizado.'
    }
  })
  def('eliminar almacen', {
    title: 'eliminar almacén',
    destructive: true,
    fields: [f('nombre', 'almacén a eliminar', true)],
    execute: async function (v, ctx, A) {
      var alm = await resolveAlmacen(v.nombre, ctx, A)
      if (!alm) throw new Error('No encontrado')
      await A.deleteAlmacen(alm.id)
      return 'Almacén **' + alm.nombre + '** eliminado.'
    }
  })
  def('crear tienda', {
    title: 'crear tienda',
    fields: [f('nombre', 'nombre de la tienda', true), f('direccion', 'dirección', false)],
    execute: async function (v, ctx, A) {
      if (A.saveTienda) await A.saveTienda({ nombre: v.nombre, direccion: v.direccion || '' }, companyId(ctx))
      else await A.saveAlmacen({ nombre: v.nombre, direccion: v.direccion || '', tipo: 'tienda' }, companyId(ctx))
      return 'Tienda **' + v.nombre + '** creada.'
    }
  })
  def('editar tienda', {
    title: 'editar tienda',
    fields: [f('nombre', 'tienda', true), f('nuevoNombre', 'nuevo nombre', false)],
    execute: async function (v, ctx, A) {
      var alm = await resolveAlmacen(v.nombre, ctx, A)
      if (!alm) throw new Error('Tienda no encontrada')
      var fn = A.updateTienda || A.updateAlmacen
      await fn(alm.id, { nombre: v.nuevoNombre || v.nombre }, companyId(ctx))
      return 'Tienda actualizada.'
    }
  })
  def('eliminar tienda', {
    title: 'eliminar tienda',
    destructive: true,
    fields: [f('nombre', 'tienda', true)],
    execute: async function (v, ctx, A) {
      var alm = await resolveAlmacen(v.nombre, ctx, A)
      if (!alm) throw new Error('No encontrada')
      var fn = A.deleteTienda || A.deleteAlmacen
      await fn(alm.id)
      return 'Tienda eliminada.'
    }
  })
  def('ajustar stock', {
    title: 'ajustar stock',
    fields: [
      f('nombre', 'producto', true),
      f('cantidad', 'cantidad (+ entrada / − salida)', true, 'number'),
      f('motivo', 'motivo', false),
      f('almacen', 'almacén', false)
    ],
    execute: async function (v, ctx, A) {
      var p = await findProduct(v.nombre, ctx, A)
      if (!p) throw new Error('Producto no encontrado')
      var alm = await resolveAlmacen(v.almacen, ctx, A)
      if (!alm) throw new Error('Sin almacén')
      var qty = Number(v.cantidad)
      await A.updateStockAlmacen(p.id, alm.id, null, qty, companyId(ctx))
      if (A.saveMovimientoKardex) {
        await A.saveMovimientoKardex(
          {
            productoId: p.id,
            productoNombre: p.nombre,
            tipo: qty >= 0 ? 'entrada' : 'salida',
            cantidad: Math.abs(qty),
            almacenId: alm.id,
            motivo: v.motivo || 'Ajuste PIX'
          },
          companyId(ctx)
        )
      }
      return 'Ajuste de **' + p.nombre + '**: **' + (qty >= 0 ? '+' : '') + qty + '**.'
    }
  })
  def('transferir stock', {
    title: 'transferir stock',
    fields: [
      f('nombre', 'producto', true),
      f('cantidad', 'cantidad', true, 'number'),
      f('origen', 'almacén origen', true),
      f('destino', 'almacén destino', true)
    ],
    execute: async function (v, ctx, A) {
      var p = await findProduct(v.nombre, ctx, A)
      var o = await resolveAlmacen(v.origen, ctx, A)
      var d = await resolveAlmacen(v.destino, ctx, A)
      if (!p || !o || !d) throw new Error('Falta producto u almacén')
      await A.saveTransferencia(
        {
          origenId: o.id,
          destinoId: d.id,
          origenNombre: o.nombre,
          destinoNombre: d.nombre,
          estado: 'pendiente',
          items: [{ productoId: p.id, nombre: p.nombre, cantidad: Number(v.cantidad) }]
        },
        companyId(ctx)
      )
      return 'Transferencia creada: **' + v.cantidad + '** de **' + p.nombre + '** (' + o.nombre + ' → ' + d.nombre + '). Di **aceptar transferencia** cuando llegue.'
    }
  })
  def('aceptar transferencia', {
    title: 'aceptar transferencia',
    fields: [f('id', 'id o referencia de transferencia', true)],
    execute: async function (v, ctx, A) {
      if (!A.updateTransferenciaEstado) throw new Error('API no disponible')
      await A.updateTransferenciaEstado(v.id, 'aceptada', 'Apli Assistent', companyId(ctx))
      return 'Transferencia **' + v.id + '** marcada como aceptada.'
    }
  })
  def('rechazar transferencia', {
    title: 'rechazar transferencia',
    fields: [f('id', 'id de transferencia', true)],
    execute: async function (v, ctx, A) {
      await A.updateTransferenciaEstado(v.id, 'rechazada', 'Apli Assistent', companyId(ctx))
      return 'Transferencia **' + v.id + '** rechazada.'
    }
  })
  def('eliminar transferencia', {
    title: 'eliminar transferencia',
    destructive: true,
    fields: [f('id', 'id de transferencia', true)],
    execute: async function (v, ctx, A) {
      await A.deleteTransferencia(v.id)
      return 'Transferencia eliminada.'
    }
  })
  def('inventario fisico', {
    title: 'inventario físico',
    fields: [f('almacen', 'almacén', true), f('nota', 'nota', false)],
    execute: async function (v, ctx, A) {
      var alm = await resolveAlmacen(v.almacen, ctx, A)
      if (!alm) throw new Error('Almacén no encontrado')
      await A.saveInventarioFisico(
        { almacenId: alm.id, almacenNombre: alm.nombre, estado: 'Abierto', nota: v.nota || '', lineas: [] },
        companyId(ctx)
      )
      return 'Inventario físico abierto en **' + alm.nombre + '**.'
    }
  })
  def('cerrar inventario fisico', {
    title: 'cerrar inventario físico',
    fields: [f('id', 'id del inventario', true)],
    execute: async function (v, ctx, A) {
      await A.updateInventarioFisico(v.id, { estado: 'Cerrado' }, companyId(ctx))
      return 'Inventario **' + v.id + '** cerrado.'
    }
  })

  // —— VENTAS (wizard; classic también entiende NL “vender”) ——
  def('vender', {
    title: 'vender',
    fields: [
      f('nombre', 'producto', true),
      f('cantidad', 'cantidad', true, 'number'),
      f('precioVenta', 'precio unitario (omite = precio del producto)', false, 'number'),
      f('cliente', 'cliente', false),
      f('formaPago', 'forma de pago', false, 'text', 'Ej: efectivo, yape, tarjeta')
    ],
    execute: async function (v, ctx, A) {
      var p = await findProduct(v.nombre, ctx, A)
      if (!p) throw new Error('Producto no encontrado')
      var cant = Number(v.cantidad) || 1
      var precio = v.precioVenta != null && v.precioVenta !== '' ? Number(v.precioVenta) : Number(p.precioVenta || p.precio || 0)
      var total = cant * precio
      var venta = {
        items: [
          {
            productoId: p.id,
            nombre: p.nombre,
            cantidad: cant,
            precio: precio,
            precioUnitario: precio,
            subtotal: total
          }
        ],
        total: total,
        subtotal: total,
        formaPago: v.formaPago || 'efectivo',
        tipoComprobante: 'NOTA_VENTA',
        estado: 'completada',
        clienteNombre: v.cliente || 'Clientes Varios',
        origen: 'apli-assistent'
      }
      var saved = await A.saveVenta(venta, companyId(ctx))
      try {
        var alm = await resolveAlmacen(null, ctx, A)
        if (alm && A.updateStockAlmacen) await A.updateStockAlmacen(p.id, alm.id, null, -cant, companyId(ctx))
      } catch (eS) {}
      return 'Venta registrada: **' + cant + '× ' + p.nombre + '** = **' + money(total) + '**' +
        (saved && saved.id ? ' (id `' + saved.id + '`)' : '') + '.'
    }
  })

  def('editar venta', {
    title: 'editar venta',
    fields: [f('id', 'id de venta', true), f('estado', 'nuevo estado', false), f('nota', 'nota', false)],
    execute: async function (v, ctx, A) {
      var patch = {}
      if (v.estado) patch.estado = v.estado
      if (v.nota) patch.nota = v.nota
      await A.updateVenta(v.id, patch, companyId(ctx))
      return 'Venta **' + v.id + '** actualizada.'
    }
  })
  def('eliminar venta', {
    title: 'eliminar venta',
    destructive: true,
    fields: [f('id', 'id de venta', true)],
    execute: async function (v, ctx, A) {
      await A.deleteVenta(v.id, companyId(ctx))
      return 'Venta eliminada.'
    }
  })
  def('anular venta', {
    title: 'anular venta',
    destructive: true,
    fields: [f('id', 'id de venta', true)],
    execute: async function (v, ctx, A) {
      await A.updateVenta(v.id, { estado: 'anulada' }, companyId(ctx))
      return 'Venta **' + v.id + '** anulada.'
    }
  })
  def('devolver venta', {
    title: 'devolver venta',
    destructive: true,
    fields: [f('id', 'id de venta', true), f('motivo', 'motivo', false)],
    execute: async function (v, ctx, A) {
      await A.updateVenta(v.id, { estado: 'devuelta', motivoDevolucion: v.motivo || '' }, companyId(ctx))
      return 'Venta **' + v.id + '** marcada como devuelta.'
    }
  })
  def('cobrar mesa', {
    title: 'cobrar mesa',
    fields: [f('mesa', 'número o nombre de mesa', true), f('formaPago', 'forma de pago', false)],
    execute: async function () {
      return 'Para cobrar mesa usa el módulo Mesas o dime los productos de la cuenta. (Cobro completo de layout requiere estado_mesas en vivo.)'
    }
  })
  def('cobrar cuarto', {
    title: 'cobrar cuarto',
    fields: [f('cuarto', 'cuarto', true)],
    execute: async function () {
      return 'Usa el módulo de cuartos/hotel o indica los ítems a facturar.'
    }
  })
  def('actualizar mesas', {
    title: 'actualizar mesas',
    fields: [f('nota', 'cambio deseado', true)],
    execute: async function () {
      return 'Describe el cambio en Mesas desde la UI; el layout es sensible. Puedo **crear reserva** o consultar **mesas**.'
    }
  })
  def('actualizar cuartos', {
    title: 'actualizar cuartos',
    fields: [f('nota', 'cambio', true)],
    execute: async function () {
      return 'Usa el panel de cuartos o **crear reserva** / **crear cita**.'
    }
  })

  // —— FACTURACIÓN ——
  def('emitir boleta', {
    title: 'emitir boleta',
    fields: [f('id', 'id de la venta (nota de venta)', true)],
    execute: async function (v, ctx, A) {
      await A.updateVenta(v.id, { tipoComprobante: 'BOLETA' }, companyId(ctx))
      return 'Venta **' + v.id + '** convertida a **BOLETA**.'
    }
  })
  def('emitir factura', {
    title: 'emitir factura',
    fields: [f('id', 'id de venta', true), f('ruc', 'RUC del cliente', true), f('razonSocial', 'razón social', true)],
    execute: async function (v, ctx, A) {
      await A.updateVenta(
        v.id,
        {
          tipoComprobante: 'FACTURA',
          clienteDoc: v.ruc,
          clienteNombre: v.razonSocial,
          clienteTipoDoc: 'RUC'
        },
        companyId(ctx)
      )
      return 'Venta **' + v.id + '** marcada como **FACTURA** para **' + v.razonSocial + '** (RUC ' + v.ruc + ').'
    }
  })
  def('emitir nota credito', {
    title: 'emitir nota crédito',
    fields: [f('id', 'id venta origen', true), f('monto', 'monto', true, 'number'), f('motivo', 'motivo', false)],
    execute: async function (v, ctx, A) {
      await A.saveNotaCreditoDebito(
        { tipo: 'credito', ventaId: v.id, monto: Number(v.monto), motivo: v.motivo || '' },
        companyId(ctx)
      )
      return 'Nota de crédito registrada por **' + money(v.monto) + '**.'
    }
  })
  def('emitir nota debito', {
    title: 'emitir nota débito',
    fields: [f('id', 'id venta origen', true), f('monto', 'monto', true, 'number'), f('motivo', 'motivo', false)],
    execute: async function (v, ctx, A) {
      await A.saveNotaCreditoDebito(
        { tipo: 'debito', ventaId: v.id, monto: Number(v.monto), motivo: v.motivo || '' },
        companyId(ctx)
      )
      return 'Nota de débito registrada por **' + money(v.monto) + '**.'
    }
  })

  // —— Cotiz / pedidos ——
  def('crear cotizacion', {
    title: 'crear cotización',
    fields: [
      f('nombre', 'producto', true),
      f('cantidad', 'cantidad', true, 'number'),
      f('cliente', 'cliente', false),
      f('precioVenta', 'precio', false, 'number')
    ],
    execute: async function (v, ctx, A) {
      var p = await findProduct(v.nombre, ctx, A)
      if (!p) throw new Error('Producto no encontrado')
      var cant = Number(v.cantidad) || 1
      var precio = v.precioVenta != null && v.precioVenta !== '' ? Number(v.precioVenta) : Number(p.precioVenta || 0)
      var total = cant * precio
      var saved = await A.saveCotizacion(
        {
          clienteNombre: v.cliente || '',
          items: [{ productoId: p.id, nombre: p.nombre, cantidad: cant, precio: precio }],
          total: total,
          estado: 'pendiente'
        },
        companyId(ctx)
      )
      return 'Cotización creada por **' + money(total) + '**' + (saved && saved.id ? ' (`' + saved.id + '`)' : '') + '.'
    }
  })
  def('editar cotizacion', {
    title: 'editar cotización',
    fields: [f('id', 'id', true), f('estado', 'estado', false)],
    execute: async function (v, ctx, A) {
      await A.updateCotizacion(v.id, { estado: v.estado || 'pendiente' }, companyId(ctx))
      return 'Cotización actualizada.'
    }
  })
  def('eliminar cotizacion', {
    title: 'eliminar cotización',
    destructive: true,
    fields: [f('id', 'id', true)],
    execute: async function (v, ctx, A) {
      await A.deleteCotizacion(v.id, companyId(ctx))
      return 'Cotización eliminada.'
    }
  })
  def('convertir cotizacion a venta', {
    title: 'convertir cotización a venta',
    fields: [f('id', 'id cotización', true)],
    execute: async function (v, ctx, A) {
      // Minimal: marcar cotización convertida; venta detallada vía “vender”
      await A.updateCotizacion(v.id, { estado: 'convertida' }, companyId(ctx))
      return 'Cotización **' + v.id + '** marcada convertida. Si quieres, dime **vender [producto] cantidad N** para registrar la venta.'
    }
  })
  def('crear pedido', {
    title: 'crear pedido',
    fields: [f('nombre', 'producto', true), f('cantidad', 'cantidad', true, 'number'), f('cliente', 'cliente', false)],
    execute: async function (v, ctx, A) {
      var p = await findProduct(v.nombre, ctx, A)
      if (!p) throw new Error('Producto no encontrado')
      await A.savePedido(
        {
          clienteNombre: v.cliente || '',
          items: [{ productoId: p.id, nombre: p.nombre, cantidad: Number(v.cantidad) }],
          estado: 'pendiente'
        },
        companyId(ctx)
      )
      return 'Pedido creado: **' + v.cantidad + '× ' + p.nombre + '**.'
    }
  })
  def('editar pedido', {
    title: 'editar pedido',
    fields: [f('id', 'id', true), f('estado', 'estado', true)],
    execute: async function (v, ctx, A) {
      await A.updatePedido(v.id, { estado: v.estado }, companyId(ctx))
      return 'Pedido actualizado.'
    }
  })
  def('eliminar pedido', {
    title: 'eliminar pedido',
    destructive: true,
    fields: [f('id', 'id', true)],
    execute: async function (v, ctx, A) {
      await A.deletePedido(v.id, companyId(ctx))
      return 'Pedido eliminado.'
    }
  })
  def('crear lista precios', {
    title: 'crear lista de precios',
    fields: [f('nombre', 'nombre de la lista', true)],
    execute: async function (v, ctx, A) {
      await A.saveListaPrecios({ nombre: v.nombre, precios: {} }, companyId(ctx))
      return 'Lista de precios **' + v.nombre + '** creada.'
    }
  })
  def('crear envio', {
    title: 'crear envío',
    fields: [f('destino', 'destino', true), f('pedido', 'id pedido', false), f('courrier', 'courrier', false)],
    execute: async function (v, ctx, A) {
      await A.saveEnvio(
        { destino: v.destino, pedidoId: v.pedido || '', courrier: v.courrier || '', estado: 'pendiente' },
        companyId(ctx)
      )
      return 'Envío a **' + v.destino + '** registrado.'
    }
  })
  def('editar envio', {
    title: 'editar envío',
    fields: [f('id', 'id envío', true), f('estado', 'estado', true)],
    execute: async function (v, ctx, A) {
      await A.updateEnvio(v.id, { estado: v.estado }, companyId(ctx))
      return 'Envío actualizado.'
    }
  })

  // —— Postventa / compras / finanzas / reservas / producción / CRM / RRHH / admin ——
  // Generadores compactos para el resto de variables

  function simpleCreate(title, saveKey, fields) {
    def(title, {
      title: title,
      fields: fields,
      execute: async function (v, ctx, A) {
        if (!A[saveKey]) throw new Error('API ' + saveKey + ' no disponible')
        var payload = Object.assign({}, v)
        Object.keys(payload).forEach(function (k) {
          if (k.indexOf('__') === 0) delete payload[k]
        })
        var saved = await A[saveKey](payload, companyId(ctx))
        return '**' + title + '** listo' + (saved && saved.id ? ' (`' + saved.id + '`)' : '') + '.'
      }
    })
  }

  function simpleUpdate(title, updateKey) {
    def(title, {
      title: title,
      fields: [f('id', 'id', true), f('estado', 'estado o dato a cambiar', false), f('nota', 'nota', false)],
      execute: async function (v, ctx, A) {
        if (!A[updateKey]) throw new Error('API no disponible')
        var patch = {}
        if (v.estado) patch.estado = v.estado
        if (v.nota) patch.nota = v.nota
        await A[updateKey](v.id, patch, companyId(ctx))
        return 'Actualizado.'
      }
    })
  }

  function simpleDelete(title, deleteKey) {
    def(title, {
      title: title,
      destructive: true,
      fields: [f('id', 'id', true)],
      execute: async function (v, ctx, A) {
        if (!A[deleteKey]) throw new Error('API no disponible')
        await A[deleteKey](v.id, companyId(ctx))
        return 'Eliminado.'
      }
    })
  }

  function simpleDeleteName(label, deleteKey) {
    return {
      title: 'eliminar ' + label,
      destructive: true,
      fields: [f('nombre', label + ' a eliminar', true)],
      execute: async function (v) {
        throw new Error('Para eliminar ' + label + ' «' + v.nombre + '» usa el módulo del ERP con el id, o pásame el id: eliminar ' + label.replace(/s$/, '') + ' → id')
      }
    }
  }

  simpleCreate('crear garantia', 'saveGarantia', [
    f('ventaId', 'id de venta', true),
    f('nombre', 'producto', false),
    f('motivo', 'motivo', false)
  ])
  simpleUpdate('actualizar garantia', 'updateGarantia')
  def('aplicar garantia', {
    title: 'aplicar garantia',
    fields: [f('id', 'id garantía', true), f('monto', 'monto NC', false, 'number')],
    execute: async function (v, ctx, A) {
      await A.updateGarantia(v.id, { estado: 'aplicada' }, companyId(ctx))
      if (v.monto != null && A.saveNotaCreditoDebito) {
        await A.saveNotaCreditoDebito({ tipo: 'credito', monto: Number(v.monto), garantiaId: v.id }, companyId(ctx))
      }
      return 'Garantía aplicada.'
    }
  })
  simpleCreate('crear reclamo', 'saveReclamo', [f('cliente', 'cliente', true), f('detalle', 'detalle', true)])
  simpleUpdate('actualizar reclamo', 'updateReclamo')
  def('resolver reclamo', {
    title: 'resolver reclamo',
    fields: [f('id', 'id', true)],
    execute: async function (v, ctx, A) {
      await A.updateReclamo(v.id, { estado: 'resuelto' }, companyId(ctx))
      return 'Reclamo resuelto.'
    }
  })

  simpleCreate('crear proveedor', 'saveProveedor', [
    f('nombre', 'nombre', true),
    f('ruc', 'RUC', false),
    f('telefono', 'teléfono', false)
  ])
  simpleUpdate('editar proveedor', 'updateProveedor')
  simpleDelete('eliminar proveedor', 'deleteProveedor')
  simpleCreate('crear solicitud compra', 'saveSolicitudCompra', [
    f('detalle', 'qué comprar', true),
    f('cantidad', 'cantidad', false, 'number')
  ])
  simpleUpdate('editar solicitud compra', 'updateOrdenCompra')
  simpleDelete('eliminar solicitud compra', 'deleteOrdenCompra')
  simpleCreate('crear orden compra', 'saveOrdenCompra', [
    f('proveedor', 'proveedor', true),
    f('detalle', 'detalle / ítems', true),
    f('total', 'total', false, 'number')
  ])
  simpleUpdate('editar orden compra', 'updateOrdenCompra')
  simpleDelete('eliminar orden compra', 'deleteOrdenCompra')
  simpleCreate('registrar recepcion', 'saveRecepcion', [
    f('orden', 'id orden compra', false),
    f('detalle', 'qué se recibió', true)
  ])
  simpleUpdate('editar recepcion', 'updateRecepcion')
  simpleDelete('eliminar recepcion', 'deleteRecepcion')
  simpleCreate('crear courrier', 'saveCourrier', [f('nombre', 'nombre', true), f('telefono', 'teléfono', false)])
  simpleUpdate('editar courrier', 'updateEnvio')
  simpleDelete('eliminar courrier', 'deleteRecepcion')
  simpleCreate('factura proveedor', 'saveFacturaProveedor', [
    f('proveedor', 'proveedor', true),
    f('monto', 'monto', true, 'number'),
    f('numero', 'nº factura', false)
  ])

  simpleCreate('registrar asiento', 'saveAsientoContable', [
    f('glosa', 'glosa / descripción', true),
    f('debe', 'debe', true, 'number'),
    f('haber', 'haber', true, 'number')
  ])
  simpleCreate('movimiento tesoreria', 'saveMovimientoTesoreria', [
    f('tipo', 'tipo (ingreso/egreso)', true),
    f('monto', 'monto', true, 'number'),
    f('concepto', 'concepto', true)
  ])
  def('registrar cxp', {
    title: 'registrar cxp',
    fields: [f('proveedor', 'proveedor', true), f('monto', 'monto', true, 'number')],
    execute: async function (v, ctx, A) {
      await A.saveFacturaProveedor({ proveedorNombre: v.proveedor, monto: Number(v.monto), tipo: 'cxp' }, companyId(ctx))
      return 'CxP registrada por **' + money(v.monto) + '**.'
    }
  })

  def('crear reserva', {
    title: 'crear reserva',
    fields: [
      f('cliente', 'nombre del cliente', true),
      f('fecha', 'fecha (YYYY-MM-DD)', true),
      f('hora', 'hora (HH:MM)', false),
      f('personas', 'personas', false, 'number'),
      f('nota', 'nota', false)
    ],
    execute: async function (v, ctx, A) {
      await A.saveReserva(
        {
          clienteNombre: v.cliente,
          fecha: v.fecha,
          hora: v.hora || '',
          personas: Number(v.personas) || 1,
          nota: v.nota || '',
          estado: 'confirmada'
        },
        companyId(ctx)
      )
      return 'Reserva para **' + v.cliente + '** el **' + v.fecha + '**' + (v.hora ? ' a las **' + v.hora + '**' : '') + '.'
    }
  })
  ACTIONS['crear cita'] = Object.assign({}, ACTIONS['crear reserva'], {
    id: 'crear cita',
    title: 'crear cita'
  })
  def('editar reserva', {
    title: 'editar reserva',
    fields: [f('id', 'id reserva', true), f('fecha', 'nueva fecha', false), f('hora', 'nueva hora', false), f('estado', 'estado', false)],
    execute: async function (v, ctx, A) {
      var patch = {}
      if (v.fecha) patch.fecha = v.fecha
      if (v.hora) patch.hora = v.hora
      if (v.estado) patch.estado = v.estado
      await A.updateReserva(v.id, patch, companyId(ctx))
      return 'Reserva actualizada.'
    }
  })
  def('eliminar reserva', {
    title: 'eliminar reserva',
    destructive: true,
    fields: [f('id', 'id', true)],
    execute: async function (v, ctx, A) {
      await A.deleteReserva(v.id, companyId(ctx))
      return 'Reserva eliminada.'
    }
  })
  def('completar reserva', {
    title: 'completar reserva',
    fields: [f('id', 'id', true)],
    execute: async function (v, ctx, A) {
      await A.updateReserva(v.id, { completed: true, estado: 'completada' }, companyId(ctx))
      return 'Reserva completada.'
    }
  })

  simpleCreate('crear orden produccion', 'saveOrdenProduccion', [
    f('nombre', 'producto a producir', true),
    f('cantidad', 'cantidad', true, 'number')
  ])
  simpleUpdate('editar orden produccion', 'updateOrdenProduccion')
  simpleDelete('eliminar orden produccion', 'deleteOrdenProduccion')
  simpleCreate('crear bom', 'saveBOM', [f('nombre', 'producto', true), f('materiales', 'materiales (texto)', true)])
  simpleUpdate('editar bom', 'updateBOM')
  simpleDelete('eliminar bom', 'deleteBOM')
  simpleCreate('crear ruta produccion', 'saveRutaProduccion', [f('nombre', 'nombre ruta', true), f('pasos', 'pasos', true)])
  simpleUpdate('editar ruta produccion', 'updateOrdenProduccion')
  simpleDelete('eliminar ruta produccion', 'deleteOrdenProduccion')
  simpleCreate('registrar costeo', 'saveCosteo', [f('nombre', 'producto', true), f('costo', 'costo', true, 'number')])
  simpleCreate('control calidad', 'saveControlCalidad', [
    f('nombre', 'producto / lote', true),
    f('resultado', 'resultado (ok/fallo)', true)
  ])
  simpleUpdate('editar control calidad', 'updateOrdenProduccion')
  simpleDelete('eliminar control calidad', 'deleteOrdenProduccion')
  def('estado cocina', {
    title: 'estado cocina',
    fields: [f('nota', 'qué cambiar en cocina', true)],
    execute: async function () {
      return 'La cocina se controla desde **Cocina / Preparación**. Puedo ayudarte a **crear orden produccion** o consultar pedidos.'
    }
  })

  simpleCreate('crear cliente', 'saveCliente', [
    f('nombre', 'nombre', true),
    f('documento', 'DNI/RUC', false),
    f('telefono', 'teléfono', false),
    f('email', 'email', false)
  ])
  simpleUpdate('editar cliente', 'updateCliente')
  simpleDelete('eliminar cliente', 'deleteCliente')
  simpleCreate('crear lead', 'saveLead', [f('nombre', 'nombre', true), f('estado', 'estado', false), f('telefono', 'teléfono', false)])
  simpleUpdate('editar lead', 'updateLead')
  simpleDelete('eliminar lead', 'deleteLead')
  simpleCreate('crear oportunidad', 'saveOportunidad', [
    f('nombre', 'título', true),
    f('monto', 'monto', false, 'number'),
    f('etapa', 'etapa', false)
  ])
  simpleUpdate('editar oportunidad', 'updateOportunidad')
  simpleDelete('eliminar oportunidad', 'deleteOportunidad')
  simpleCreate('crear actividad', 'saveActividad', [f('tipo', 'tipo', true), f('detalle', 'detalle', true), f('fecha', 'fecha', false)])
  simpleUpdate('editar actividad', 'updateActividad')
  simpleDelete('eliminar actividad', 'deleteActividad')
  simpleCreate('crear contacto', 'saveContacto', [f('nombre', 'nombre', true), f('telefono', 'teléfono', false), f('email', 'email', false)])
  simpleUpdate('editar contacto', 'updateContacto')
  simpleDelete('eliminar contacto', 'deleteContacto')
  def('guardar avatar bot', {
    title: 'guardar avatar bot',
    fields: [f('nombre', 'nombre del bot', true)],
    execute: async function () {
      return 'Configura el avatar en **CRM / Avatar Bot**. Aquí no guardo archivos de imagen por chat.'
    }
  })
  def('config correo', {
    title: 'config correo',
    fields: [f('host', 'host SMTP', false), f('user', 'usuario', false)],
    execute: async function () {
      return 'La config de correo está en **Configuración → Correo** (credenciales sensibles).'
    }
  })
  def('metricas marketing', {
    title: 'métricas marketing',
    fields: [f('plataforma', 'plataforma', true), f('nota', 'dato', false)],
    execute: async function () {
      return 'Revisa **Marketing** en el ERP para métricas OAuth. Puedo anotar un lead con **crear lead**.'
    }
  })

  simpleCreate('crear personal', 'savePersonal', [
    f('nombre', 'nombre', true),
    f('cargo', 'cargo', false),
    f('telefono', 'teléfono', false)
  ])
  simpleUpdate('editar personal', 'updatePersonal')
  simpleDelete('eliminar personal', 'deletePersonal')
  simpleCreate('registrar asistencia', 'saveAsistencia', [
    f('nombre', 'empleado', true),
    f('fecha', 'fecha', false),
    f('estado', 'estado (presente/falta)', false)
  ])
  simpleCreate('generar nomina', 'saveNomina', [
    f('periodo', 'periodo (ej. 2026-11)', true),
    f('total', 'total', false, 'number')
  ])
  simpleCreate('talento humano', 'saveTalentoHumano', [f('nombre', 'empleado', true), f('tipo', 'tipo evento', true)])

  simpleCreate('crear proyecto', 'saveProyecto', [f('nombre', 'nombre', true), f('descripcion', 'descripción', false)])
  simpleUpdate('editar proyecto', 'updateProyecto')
  simpleDelete('eliminar proyecto', 'deleteProyecto')
  simpleCreate('crear tarea', 'saveTarea', [f('titulo', 'título', true), f('proyecto', 'proyecto', false)])
  simpleUpdate('editar tarea', 'updateTarea')
  simpleDelete('eliminar tarea', 'deleteTarea')
  def('asignar recurso', {
    title: 'asignar recurso',
    fields: [f('proyecto', 'proyecto', true), f('nombre', 'persona', true)],
    execute: async function () {
      return 'Asigna recursos desde **Proyectos**. Puedo **crear tarea** para esa persona.'
    }
  })
  def('registrar costo proyecto', {
    title: 'registrar costo proyecto',
    fields: [f('proyecto', 'proyecto', true), f('monto', 'monto', true, 'number')],
    execute: async function () {
      return 'Registra el costo en el módulo Proyectos; monto anotado mentalmente: usa la UI para persistir líneas de costo.'
    }
  })
  simpleCreate('crear documento', 'saveDocumento', [f('titulo', 'título', true), f('detalle', 'detalle', false)])
  simpleUpdate('editar documento', 'updateDocumento')
  simpleDelete('eliminar documento', 'deleteDocumento')
  def('versionar documento', {
    title: 'versionar documento',
    fields: [f('id', 'id documento', true)],
    execute: async function () {
      return 'Versionado desde **Gestión documental** en el ERP.'
    }
  })
  def('flujo aprobacion', {
    title: 'flujo aprobación',
    fields: [f('nombre', 'nombre del flujo', true)],
    execute: async function () {
      return 'Configura flujos en Documental / Aprobaciones.'
    }
  })

  def('crear empresa', {
    title: 'crear empresa',
    fields: [f('nombre', 'nombre', true), f('ruc', 'RUC', false)],
    execute: async function (v, ctx, A) {
      if (!A.createOrUpdateCompany) throw new Error('API no disponible')
      await A.createOrUpdateCompany({ nombre: v.nombre, ruc: v.ruc || '' })
      return 'Empresa **' + v.nombre + '** creada/actualizada.'
    }
  })
  def('actualizar empresa', {
    title: 'actualizar empresa',
    fields: [f('nombre', 'nombre', false), f('ruc', 'RUC', false), f('telefono', 'teléfono', false)],
    execute: async function (v, ctx, A) {
      var patch = {}
      if (v.nombre) patch.nombre = v.nombre
      if (v.ruc) patch.ruc = v.ruc
      if (v.telefono) patch.telefono = v.telefono
      await A.createOrUpdateCompany(Object.assign({ id: companyId(ctx) }, patch))
      return 'Datos de empresa actualizados.'
    }
  })
  def('eliminar empresa', {
    title: 'eliminar empresa',
    destructive: true,
    fields: [f('confirmWord', 'escribe ELIMINAR para confirmar', true)],
    execute: async function () {
      return 'Por seguridad, eliminar empresa solo desde **Administración** en la UI.'
    }
  })
  ;[
    'crear usuario',
    'editar usuario',
    'desactivar usuario',
    'eliminar usuario',
    'claims usuario',
    'crear rol',
    'editar rol',
    'eliminar rol',
    'guardar parametro',
    'guardar integracion',
    'toggle integracion',
    'cambiar moneda',
    'logo empresa',
    'foto perfil'
  ].forEach(function (id) {
    if (ACTIONS[id]) return
    if (id === 'crear rol') {
      simpleCreate('crear rol', 'saveRol', [f('nombre', 'nombre del rol', true)])
      return
    }
    if (id === 'editar rol') {
      simpleUpdate('editar rol', 'updateRol')
      return
    }
    if (id === 'eliminar rol') {
      simpleDelete('eliminar rol', 'deleteRol')
      return
    }
    if (id === 'guardar parametro') {
      simpleCreate('guardar parametro', 'saveParametro', [f('clave', 'clave', true), f('valor', 'valor', true)])
      return
    }
    if (id === 'guardar integracion') {
      simpleCreate('guardar integracion', 'saveIntegracion', [f('tipo', 'tipo', true), f('config', 'config', false)])
      return
    }
    if (id === 'toggle integracion') {
      def(id, {
        title: id,
        fields: [f('id', 'id integración', true), f('estado', 'activo/inactivo', true)],
        execute: async function (v, ctx, A) {
          await A.updateIntegracionEstado(v.id, v.estado, companyId(ctx))
          return 'Integración actualizada.'
        }
      })
      return
    }
    def(id, {
      title: id,
      fields: [f('detalle', 'detalle de lo que necesitas', true)],
      execute: async function (v) {
        return 'La acción **' + id + '** es sensible/admin. Hazla en **Configuraciones / Administración**. Detalle: ' + v.detalle
      }
    })
  })

  async function findProduct(name, ctx, A) {
    var needle = fold(name)
    if (!needle) return null
    var list = []
    try {
      if (ctx && typeof ctx.getProductos === 'function') list = (await ctx.getProductos(companyId(ctx))) || []
      else if (A.getProductos) list = (await A.getProductos(companyId(ctx))) || []
    } catch (e) {
      list = []
    }
    if (ctx && typeof ctx.findProducts === 'function') {
      var hits = ctx.findProducts(list, name) || []
      if (hits[0]) return hits[0]
    }
    var exact = list.find(function (p) { return fold(p.nombre) === needle })
    if (exact) return exact
    var partial = list.filter(function (p) { return fold(p.nombre).indexOf(needle) >= 0 })
    return partial[0] || null
  }

  async function resolveAlmacen(name, ctx, A) {
    var list = []
    try {
      if (A.getAlmacenes) list = (await A.getAlmacenes(companyId(ctx))) || []
    } catch (e) {}
    if (!list.length) return null
    if (!name) return list[0]
    var n = fold(name)
    return list.find(function (a) { return fold(a.nombre) === n || fold(a.nombre).indexOf(n) >= 0 }) || list[0]
  }

  function matchActionId(text) {
    var n = canonText(fold(text))
    if (!n) return null
    // exact
    if (ACTIONS[n]) return n
    // strip leading verbs already canonical
    var keys = Object.keys(ACTIONS).sort(function (a, b) { return b.length - a.length })
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i]
      if (n === k || n.indexOf(k) === 0) return k
    }
    // fuzzy starts
    if (/^crear\s+producto\b/.test(n)) return 'crear producto'
    if (/^eliminar\s+producto\b/.test(n)) return 'eliminar producto'
    if (/^editar\s+producto\b/.test(n)) return 'editar producto'
    if (/^vender\b/.test(n)) return 'vender'
    if (/^crear\s+(reserva|cita)\b/.test(n)) return n.indexOf('cita') >= 0 ? 'crear cita' : 'crear reserva'
    if (/^ajustar\s+stock\b/.test(n)) return 'ajustar stock'
    if (/^crear\s+cliente\b/.test(n)) return 'crear cliente'
    if (/^crear\s+almacen\b/.test(n)) return 'crear almacen'
    return null
  }

  async function runExecute(action, values, ctx) {
    var A = api()
    var clean = {}
    Object.keys(values).forEach(function (k) {
      if (k.indexOf('__') === 0) return
      clean[k] = values[k]
    })
    return action.execute(clean, ctx || {}, A)
  }

  async function continueWizard(userText, ctx) {
    var pending = getPending()
    if (!pending || !pending.actionId) return null
    var action = ACTIONS[pending.actionId]
    if (!action) {
      clearPending()
      return null
    }
    if (CANCEL_RE.test(fold(userText))) {
      clearPending()
      return 'Ok, cancelé **' + action.title + '**.'
    }

    var values = pending.values || {}

    // Fase confirmación
    if (pending.phase === 'confirm') {
      if (YES_RE.test(fold(userText))) {
        clearPending()
        try {
          var ok = await runExecute(action, values, ctx)
          if (window.__apliPix) window.__apliPix._skipPolishOnce = true
          return ok
        } catch (err) {
          return 'No pude completar **' + action.title + '**: ' + (err && err.message ? err.message : err)
        }
      }
      if (NO_RE.test(fold(userText)) || CANCEL_RE.test(fold(userText))) {
        clearPending()
        return 'Cancelado.'
      }
      return '¿Confirmo **' + action.title + '**? Responde **sí** o **no**.'
    }

    var field = action.fields[pending.fieldIndex]
    if (!field) {
      pending.phase = 'confirm'
      setPending(pending)
      return summarizeReady(action, values)
    }

    // «listo»: saltar todos los opcionales restantes (si no falta ningún obligatorio)
    if (SKIP_ALL_RE.test(fold(userText))) {
      var missingReq = (action.fields || []).filter(function (fx) {
        return fx.required && (values[fx.key] == null || values[fx.key] === '')
      })
      if (missingReq.length) {
        pending.fieldIndex = action.fields.indexOf(missingReq[0])
        setPending(pending)
        return 'Aún falta lo obligatorio: **' + missingReq.map(function (x) { return x.label }).join('**, **') + '**.\n\n' + askField(action, missingReq[0], values)
      }
      ;(action.fields || []).forEach(function (fx) {
        if (values[fx.key] == null || values[fx.key] === '') values['__skip_' + fx.key] = true
      })
      pending.values = values
      pending.phase = 'confirm'
      setPending(pending)
      return summarizeReady(action, values)
    }

    if (field.required && isOmit(userText)) {
      return 'El **' + field.label + '** es obligatorio para **' + action.title + '**, no lo puedo omitir. ¿Cuál es? (o di **cancelar**)'
    }
    if (!field.required && isOmit(userText)) {
      values['__skip_' + field.key] = true
      values['__asked_' + field.key] = true
    } else {
      var parsed = fieldValue(field, userText)
      if (parsed.error) return parsed.error
      values[field.key] = parsed.value
      values['__asked_' + field.key] = true
    }

    // avanzar al siguiente
    var nextIdx = pending.fieldIndex + 1
    while (nextIdx < action.fields.length) {
      var nf = action.fields[nextIdx]
      if (values[nf.key] != null && values[nf.key] !== '') {
        nextIdx++
        continue
      }
      if (values['__skip_' + nf.key]) {
        nextIdx++
        continue
      }
      break
    }

    pending.values = values
    pending.fieldIndex = nextIdx

    if (nextIdx >= action.fields.length) {
      // todos opcionales restantes: no forzar; ir a confirm
      pending.phase = 'confirm'
      setPending(pending)
      return summarizeReady(action, values)
    }

    var nextField = action.fields[nextIdx]
    // Si el siguiente es opcional, preguntar; usuario puede omitir
    setPending(pending)
    return askField(action, nextField, values)
  }

  async function startWizard(actionId, userText, ctx) {
    var action = ACTIONS[actionId]
    if (!action) return null
    var values = prefillFromText(action, String(userText || ''), {})
    // saltar campos ya rellenados
    var idx = 0
    while (idx < action.fields.length && values[action.fields[idx].key] != null && values[action.fields[idx].key] !== '') {
      idx++
    }
    if (idx >= action.fields.length) {
      setPending({ actionId: actionId, values: values, fieldIndex: idx, phase: 'confirm' })
      return summarizeReady(action, values)
    }
    setPending({ actionId: actionId, values: values, fieldIndex: idx, phase: 'collect' })
    return askField(action, action.fields[idx], values)
  }

  /**
   * Entrada principal desde answerFromErp / rewriteMsgs
   * @returns {string|null}
   */
  async function handle(cmd, ctx, origUser) {
    var raw = String(origUser || cmd || '').trim()
    var pending = getPending()
    if (pending) {
      return continueWizard(raw, ctx)
    }
    var id = matchActionId(raw) || matchActionId(cmd)
    if (!id || !ACTIONS[id]) return null
    // No interceptar lecturas
    if (ACTIONS[id].kind === 'read') return null
    return startWizard(id, raw, ctx)
  }

  var WRITE_LIST = Object.keys(ACTIONS).sort()

  window.__apliPixActions = {
    handle: handle,
    matchActionId: matchActionId,
    getPending: getPending,
    clearPending: clearPending,
    ACTIONS: ACTIONS,
    WRITE_LIST: WRITE_LIST,
    version: 1
  }
  console.log('[APLI] PIX actions v1:', WRITE_LIST.length, 'comandos write con wizard')
})()
