/* erp-oficio v2: fuerza el oficio real de la cuenta (no “completo/total” ni tipo de otra empresa). */
(function () {
  if (window.__apliErpOficioV2) return
  window.__apliErpOficioV2 = true

  var PROJECT = 'cubic-9dfb1'
  var FLAG = 'apli_oficio_hydrated'
  var FLAG_CO = 'apli_oficio_company'

  function norm(raw) {
    var v = String(raw || '').trim().toLowerCase()
    if (!v || v === 'total' || v === 'completo' || v.indexOf('modo total') !== -1) return null
    if (v === 'restaurante' || v === 'restaurant') return 'restaurante'
    if (v === 'hotel' || v === 'hoteles' || v === 'hospedaje') return 'hotel'
    return v
  }

  function pickType(obj) {
    if (!obj) return null
    return (
      norm(obj.businessType) ||
      norm(obj.categoria) ||
      norm(obj.tipo_negocio) ||
      norm(obj.ai_business_context && obj.ai_business_context.businessType) ||
      norm(obj.ai_quest && obj.ai_quest.resolved && obj.ai_quest.resolved.categoryId)
    )
  }

  function readJson(key) {
    try {
      var raw = localStorage.getItem(key)
      if (!raw || raw === 'undefined') return null
      return JSON.parse(raw)
    } catch (e) {
      return null
    }
  }

  function companyIds(c) {
    if (!c) return []
    var ids = [c.id, c.companyId, c.firestore_company_id, c.erp_company_id, c.iconos_company_id, c.iconosCompanyId]
    var out = []
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i] != null ? String(ids[i]) : ''
      if (id && out.indexOf(id) === -1) out.push(id)
    }
    return out
  }

  function primaryId(c) {
    var ids = companyIds(c)
    return ids[0] || ''
  }

  function fieldVal(fields, key) {
    if (!fields || !fields[key]) return null
    var f = fields[key]
    if (f.stringValue != null) return f.stringValue
    if (f.mapValue && f.mapValue.fields) {
      var inner = f.mapValue.fields
      return (inner.businessType && inner.businessType.stringValue) ||
        (inner.categoryId && inner.categoryId.stringValue) ||
        (inner.categoria && inner.categoria.stringValue) ||
        null
    }
    return null
  }

  function applyType(company, type, extra) {
    if (!company || !type) return false
    var prev = pickType(company)
    var same =
      prev === type &&
      norm(company.businessType) === type &&
      norm(company.categoria) === type
    if (same) return false
    company.businessType = type
    company.categoria = type
    company.tipo_negocio = type
    if (extra) {
      if (extra.ai_quest) company.ai_quest = extra.ai_quest
      if (extra.ai_business_context) company.ai_business_context = extra.ai_business_context
      if (extra.ai_company_brief) company.ai_company_brief = extra.ai_company_brief
    }
    try {
      localStorage.setItem('company', JSON.stringify(company))
    } catch (e) {}
    return true
  }

  function fetchDoc(path) {
    var url = 'https://firestore.googleapis.com/v1/projects/' + PROJECT +
      '/databases/(default)/documents/' + path
    return fetch(url).then(function (res) {
      if (!res.ok) return null
      return res.json()
    }).catch(function () { return null })
  }

  function typeFromDoc(doc) {
    if (!doc || !doc.fields) return null
    var fields = doc.fields
    return norm(fieldVal(fields, 'businessType')) ||
      norm(fieldVal(fields, 'categoria')) ||
      norm(fieldVal(fields, 'tipo_negocio')) ||
      norm(fieldVal(fields, 'ai_business_context')) ||
      (function () {
        try {
          var q = fields.ai_quest
          if (q && q.mapValue && q.mapValue.fields) {
            var resolved = q.mapValue.fields.resolved
            if (resolved && resolved.mapValue && resolved.mapValue.fields) {
              return norm(fieldVal(resolved.mapValue.fields, 'categoryId'))
            }
          }
        } catch (e) {}
        return null
      })()
  }

  function resolveRemoteType(id) {
    return Promise.all([
      fetchDoc('companies/' + encodeURIComponent(id) + '/info/main'),
      fetchDoc('companies/' + encodeURIComponent(id))
    ]).then(function (docs) {
      return typeFromDoc(docs[0]) || typeFromDoc(docs[1]) || null
    })
  }

  function hydrate() {
    var company = readJson('company')
    if (!company) return

    var cid = primaryId(company)
    if (!cid) return

    var flaggedCo = sessionStorage.getItem(FLAG_CO) || ''
    var flagged = sessionStorage.getItem(FLAG) || ''
    if (flaggedCo && flaggedCo !== cid) {
      sessionStorage.removeItem(FLAG)
      sessionStorage.removeItem(FLAG_CO)
      flagged = ''
    }

    // Ya validamos esta empresa en esta pestaña
    if (flagged === '1' && flaggedCo === cid) return
    if (flagged === 'pending' && flaggedCo === cid) return

    var localType = pickType(company)

    var loc = null
    try {
      loc = readJson('currentLocation') || readJson('apli_current_location') || readJson('current_location')
    } catch (e) {}
    var fromLoc = pickType(loc)

    sessionStorage.setItem(FLAG, 'pending')
    sessionStorage.setItem(FLAG_CO, cid)

    resolveRemoteType(cid).then(function (remoteType) {
      var type = remoteType || fromLoc || localType
      if (!type) {
        // Sin oficio remoto: no inventar. Dejar sesión como está.
        sessionStorage.setItem(FLAG, '1')
        sessionStorage.setItem(FLAG_CO, cid)
        return
      }

      var changed = applyType(company, type)
      sessionStorage.setItem(FLAG, '1')
      sessionStorage.setItem(FLAG_CO, cid)

      if (changed) {
        try {
          if (type !== 'hotel') {
            var portal = document.getElementById('apli-hotel-modal-portal')
            if (portal && portal.parentNode) portal.parentNode.removeChild(portal)
            var root = document.getElementById('apli-hotel-cuartos-root')
            if (root && root.parentNode) root.parentNode.removeChild(root)
          }
        } catch (e) {}
        location.reload()
      }
    }).catch(function () {
      sessionStorage.removeItem(FLAG)
    })
  }

  if (document.readyState === 'complete') setTimeout(hydrate, 200)
  else window.addEventListener('load', function () { setTimeout(hydrate, 200) })
  setTimeout(hydrate, 800)
  setTimeout(hydrate, 2500)

  // Si la app cambia company en caliente (login), revalidar
  try {
    var _setItem = localStorage.setItem.bind(localStorage)
    localStorage.setItem = function (key, val) {
      _setItem(key, val)
      if (key === 'company') {
        try {
          var next = JSON.parse(val || 'null')
          var nid = primaryId(next)
          var prev = sessionStorage.getItem(FLAG_CO) || ''
          if (nid && nid !== prev) {
            sessionStorage.removeItem(FLAG)
            sessionStorage.removeItem(FLAG_CO)
            setTimeout(hydrate, 300)
          }
        } catch (e) {}
      }
    }
  } catch (e) {}
})()
