(function () {
  if (!document.getElementById('apli-periodo-icon-pad')) {
    var st = document.createElement('style')
    st.id = 'apli-periodo-icon-pad'
    st.textContent =
      'input[placeholder="Seleccionar período"],' +
      'input[placeholder="Seleccionar periodo"]{' +
      'padding-right:2.75rem !important;box-sizing:border-box !important;}' +
      'input[placeholder="Seleccionar período"]::-webkit-calendar-picker-indicator,' +
      'input[placeholder="Seleccionar periodo"]::-webkit-calendar-picker-indicator{' +
      'opacity:0;display:none;width:0;height:0;}'
    document.head.appendChild(st)
  }

  function esDashboard() {
    var p = location.pathname || '/'
    return p === '/' || p === '' || /\/dashboard\/?$/i.test(p)
  }

  function texto(el) {
    return String(el && el.textContent || '').replace(/\s+/g, ' ').trim()
  }

  function valorAlLado(label) {
    var nodes = document.querySelectorAll('div, span, p, label')
    for (var i = 0; i < nodes.length; i++) {
      if (texto(nodes[i]) !== label) continue
      var box = nodes[i].parentElement
      if (!box) continue
      var nums = box.querySelectorAll('div, p, span')
      for (var j = 0; j < nums.length; j++) {
        if (nums[j] === nodes[i]) continue
        var t = texto(nums[j])
        if (t && t !== label) return t
      }
    }
    return '0'
  }

  function empresa() {
    var w = document.getElementById('apli-dash-welcome') || document.getElementById('apli-dash-welcome-live')
    var raw = texto(w).replace(/^Bienvenidos a\s+/i, '')
    return raw || 'Apli'
  }

  function stamp() {
    var d = new Date()
    var p = function (n) { return String(n).padStart(2, '0') }
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes())
  }

  function recolectar() {
    return {
      empresa: empresa(),
      ventas: valorAlLado('Ventas'),
      perdidas: valorAlLado('Pérdidas'),
      netas: valorAlLado('Ventas netas (Utilidad bruta)'),
      ticket: valorAlLado('Ticket Promedio'),
      clientes: valorAlLado('Clientes Atendidos'),
      periodo: texto(document.querySelector('[style*="text-secondary"] span')) || ''
    }
  }

  function bajar(blob, nombre) {
    var url = URL.createObjectURL(blob)
    var a = document.createElement('a')
    a.href = url
    a.download = nombre
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(function () { URL.revokeObjectURL(url) }, 800)
  }

  function excel(d) {
    var html = '<html><head><meta charset="UTF-8"></head><body>' +
      '<h2>Dashboard Apli</h2><p>' + d.empresa + '</p>' +
      '<table border="1"><tr><th>Concepto</th><th>Valor</th></tr>' +
      '<tr><td>Ventas</td><td>' + d.ventas + '</td></tr>' +
      '<tr><td>Pérdidas</td><td>' + d.perdidas + '</td></tr>' +
      '<tr><td>Ventas netas (Utilidad bruta)</td><td>' + d.netas + '</td></tr>' +
      '<tr><td>Ticket promedio</td><td>' + d.ticket + '</td></tr>' +
      '<tr><td>Clientes atendidos</td><td>' + d.clientes + '</td></tr>' +
      '</table></body></html>'
    bajar(new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel' }), 'dashboard-apli-' + stamp() + '.xls')
  }

  function pdf(d) {
    var w = window.open('', '_blank')
    if (!w) {
      alert('Permite ventanas emergentes para descargar el PDF')
      return
    }
    w.document.write(
      '<html><head><title>Dashboard Apli</title><style>' +
      'body{font-family:Arial,sans-serif;padding:28px;color:#111827}' +
      'h1{font-size:22px;margin:0 0 6px}h2{font-size:15px;margin:22px 0 8px}' +
      'p{margin:4px 0;color:#4b5563}table{border-collapse:collapse;width:100%}' +
      'th,td{border:1px solid #e5e7eb;padding:8px 10px;text-align:left}' +
      'th{background:#f3f4f6}</style></head><body>' +
      '<h1>Dashboard Apli</h1><p>' + d.empresa + '</p>' +
      '<h2>Resumen</h2><table><tr><th>Concepto</th><th>Valor</th></tr>' +
      '<tr><td>Ventas</td><td>' + d.ventas + '</td></tr>' +
      '<tr><td>Pérdidas</td><td>' + d.perdidas + '</td></tr>' +
      '<tr><td>Ventas netas</td><td>' + d.netas + '</td></tr>' +
      '<tr><td>Ticket promedio</td><td>' + d.ticket + '</td></tr>' +
      '<tr><td>Clientes atendidos</td><td>' + d.clientes + '</td></tr>' +
      '</table><p style="margin-top:24px;font-size:12px">Generado por Apli</p>' +
      '<script>window.onload=function(){window.print()}<\/script></body></html>'
    )
    w.document.close()
  }

  document.addEventListener('click', function (ev) {
    if (!esDashboard()) return
    var btn = ev.target && ev.target.closest ? ev.target.closest('button') : null
    if (!btn) return
    var t = texto(btn)
    if (t !== 'Excel' && t !== 'PDF') return
    if (!document.body.innerText.includes('Tipo de gráfico')) return
    ev.preventDefault()
    ev.stopPropagation()
    var d = recolectar()
    if (t === 'Excel') excel(d)
    else pdf(d)
  }, true)
})()
