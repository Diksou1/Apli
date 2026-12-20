const http = require('http')
const WebSocket = require('ws')

function get(u) {
  return new Promise((res, rej) =>
    http.get(u, (r) => {
      let d = ''
      r.on('data', (c) => (d += c))
      r.on('end', () => res(d))
    }).on('error', rej)
  )
}

;(async () => {
  const list = JSON.parse(await get('http://127.0.0.1:9222/json/list'))
  const pages = list.filter((t) => t.type === 'page')
  console.log(
    'PAGES',
    pages.map((p) => ({ url: p.url, title: p.title }))
  )
  const page =
    pages.find(
      (t) =>
        t.url &&
        (t.url.includes('reportes/ia') ||
          t.url.includes('apli-app') ||
          t.url.includes('4173'))
    ) || pages[0]
  if (!page) {
    console.log('no page')
    return
  }
  console.log('USING', page.url)
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  let id = 0
  const pending = new Map()
  const send = (m, p = {}) =>
    new Promise((r) => {
      const my = ++id
      pending.set(my, r)
      ws.send(JSON.stringify({ id: my, method: m, params: p }))
    })
  ws.on('message', (raw) => {
    const m = JSON.parse(raw)
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m)
      pending.delete(m.id)
    }
  })
  await new Promise((res, rej) => {
    ws.on('open', res)
    ws.on('error', rej)
  })
  await send('Runtime.enable')
  const expr = `(() => {
    const input = document.querySelector('input[placeholder*=\"Pregunta\"], input[placeholder*=\"pregunta\"]');
    const wa = document.getElementById('apli-pix-wa-rec');
    const hidden = [...document.querySelectorAll('[data-apli-wa-hide]')];
    const row = input && input.parentElement;
    const mtAutos = [...document.querySelectorAll('div')].filter(d => /\\bmt-auto\\b/.test(d.className||'')).map(d => ({
      cls: String(d.className).slice(0,120),
      h: d.offsetHeight,
      w: d.offsetWidth,
      disp: getComputedStyle(d).display,
      vis: getComputedStyle(d).visibility,
      op: getComputedStyle(d).opacity,
      style: (d.getAttribute('style')||'').slice(0,180),
      child: d.children.length,
      html: (d.innerHTML||'').slice(0,220)
    }));
    return {
      url: location.href,
      hasV7: !!window.__apliPixAudioMsgV7,
      hasV6: !!window.__apliPixAudioMsgV6,
      scripts: [...document.scripts].map(s => s.src).filter(s => /pix-audio|pix-live|classic/.test(s)),
      input: input ? {
        ph: input.placeholder,
        h: input.offsetHeight,
        disp: getComputedStyle(input).display,
        parentH: row && row.offsetHeight,
        parentStyle: row && (row.getAttribute('style')||'').slice(0,200),
        waHide: row && row.getAttribute('data-apli-wa-hide'),
        parentCls: row && row.className
      } : null,
      wa: wa ? {
        disp: wa.style.display,
        h: wa.offsetHeight,
        html: (wa.innerHTML||'').slice(0,120),
        parentCls: wa.parentElement && wa.parentElement.className
      } : null,
      hiddenCount: hidden.length,
      hidden: hidden.map(el => ({
        tag: el.tagName,
        cls: String(el.className).slice(0,100),
        h: el.offsetHeight,
        style: (el.getAttribute('style')||'').slice(0,200)
      })),
      mtAutos,
      inputs: [...document.querySelectorAll('input')].map(i => ({
        ph: i.placeholder,
        h: i.offsetHeight,
        type: i.type,
        style: (i.getAttribute('style')||'').slice(0,80),
        pStyle: i.parentElement ? (i.parentElement.getAttribute('style')||'').slice(0,100) : ''
      })).slice(0,20),
      textHasPregunta: (document.body.innerText||'').includes('Pregunta'),
      pixTitle: !!(document.body.innerText||'').includes('Cerebro')
    };
  })()`
  const ev = await send('Runtime.evaluate', {
    expression: expr,
    returnByValue: true,
  })
  console.log(JSON.stringify(ev.result && ev.result.result && ev.result.result.value, null, 2))
  if (ev.result && ev.result.exceptionDetails) {
    console.log('EX', JSON.stringify(ev.result.exceptionDetails, null, 2))
  }
  ws.close()
})().catch((e) => console.error(e))
