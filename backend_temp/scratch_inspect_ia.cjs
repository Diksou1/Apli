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
  // Prefer login or keep tab that looks like main app
  const page =
    pages.find((t) => t.url && t.url.includes('apli-app.com') && !t.url.includes('login')) ||
    pages.find((t) => t.url && t.url.includes('apli-app')) ||
    pages[0]
  console.log('USING', page && page.url)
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
  await send('Page.enable')
  await send('Page.navigate', { url: 'https://apli-app.com/reportes/ia?cb=' + Date.now() })
  await new Promise((r) => setTimeout(r, 6000))
  const ev = await send('Runtime.evaluate', {
    expression: `(() => {
      const input = document.querySelector('input[placeholder*=\"Pregunta\"], input[placeholder*=\"pregunta\"]');
      const wa = document.getElementById('apli-pix-wa-rec');
      const hidden = [...document.querySelectorAll('[data-apli-wa-hide]')];
      const row = input && input.parentElement;
      const mtAutos = [...document.querySelectorAll('div')].filter(d => /\\bmt-auto\\b/.test(d.className||'')).map(d => ({
        cls: String(d.className).slice(0,140),
        h: d.offsetHeight,
        w: d.offsetWidth,
        disp: getComputedStyle(d).display,
        op: getComputedStyle(d).opacity,
        style: (d.getAttribute('style')||'').slice(0,200),
        child: d.children.length,
        html: (d.innerHTML||'').slice(0,260)
      }));
      // any zero-height flex rows that look like composers
      const zeroRows = [...document.querySelectorAll('div.flex')].filter(d => d.offsetHeight === 0 && /items-center|gap-2/.test(d.className||'') && d.querySelector('input')).map(d => ({
        cls: d.className,
        style: (d.getAttribute('style')||'').slice(0,200),
        waHide: d.getAttribute('data-apli-wa-hide'),
        parentCls: d.parentElement && String(d.parentElement.className).slice(0,100)
      }));
      return {
        url: location.href,
        title: document.title,
        hasV7: !!window.__apliPixAudioMsgV7,
        hasV6: !!window.__apliPixAudioMsgV6,
        scripts: [...document.scripts].map(s => s.src).filter(s => /pix-audio|classic|index-apli/.test(s)),
        rootKids: (document.getElementById('root')||{}).childElementCount,
        bodyText: (document.body.innerText||'').slice(0,400),
        input: input ? {
          ph: input.placeholder,
          h: input.offsetHeight,
          parentH: row && row.offsetHeight,
          parentStyle: row && (row.getAttribute('style')||'').slice(0,220),
          waHide: row && row.getAttribute('data-apli-wa-hide'),
          parentCls: row && row.className,
          grandCls: row && row.parentElement && row.parentElement.className
        } : null,
        wa: wa ? { disp: wa.style.display, h: wa.offsetHeight, html: (wa.innerHTML||'').slice(0,120) } : null,
        hiddenCount: hidden.length,
        hidden: hidden.map(el => ({ cls: String(el.className).slice(0,100), h: el.offsetHeight, style: (el.getAttribute('style')||'').slice(0,200) })),
        mtAutos,
        zeroRows,
        fatal: (document.getElementById('apli-fatal-error')||{}).textContent || ''
      };
    })()`,
    returnByValue: true,
  })
  console.log(JSON.stringify(ev.result && ev.result.result && ev.result.result.value, null, 2))
  ws.close()
})().catch((e) => console.error(e))
