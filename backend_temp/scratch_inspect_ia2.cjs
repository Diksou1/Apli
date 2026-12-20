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
    pages.find((t) => t.url && /reportes\/ia/i.test(t.url)) ||
    pages.find((t) => t.url && /apli-app\.com/i.test(t.url) && !/login/i.test(t.url)) ||
    pages[0]
  if (!page) return console.log('no page')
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

  // If not on reportes/ia but has session, navigate
  const cur = await send('Runtime.evaluate', {
    expression: 'location.href',
    returnByValue: true,
  })
  let href = cur.result && cur.result.result && cur.result.result.value
  if (!/reportes\/ia/i.test(String(href || ''))) {
    await send('Page.enable')
    await send('Page.navigate', {
      url: 'https://apli-app.com/reportes/ia?fix=' + Date.now(),
    })
    await new Promise((r) => setTimeout(r, 7000))
  }

  const ev = await send('Runtime.evaluate', {
    expression: `(() => {
      const q = (s) => document.querySelector(s);
      const inputs = [...document.querySelectorAll('input, textarea')].map(i => ({
        tag: i.tagName, type: i.type, ph: i.placeholder, h: i.offsetHeight, w: i.offsetWidth,
        disp: getComputedStyle(i).display, op: getComputedStyle(i).opacity,
        parentH: i.parentElement && i.parentElement.offsetHeight,
        parentStyle: i.parentElement && (i.parentElement.getAttribute('style')||'').slice(0,180),
        parentCls: i.parentElement && String(i.parentElement.className).slice(0,120),
        grandCls: i.parentElement && i.parentElement.parentElement && String(i.parentElement.parentElement.className).slice(0,140)
      }));
      const feet = [...document.querySelectorAll('div')].filter(d => /mt-auto|composer-foot|Pregunta/.test(String(d.className||'')+String(d.textContent||'').slice(0,40))).slice(0,8);
      const mt = [...document.querySelectorAll('div')].filter(d => /\\bmt-auto\\b/.test(d.className||'')).map(d => ({
        cls: String(d.className).slice(0,160),
        h: d.offsetHeight, w: d.offsetWidth,
        disp: getComputedStyle(d).display, op: getComputedStyle(d).opacity, vis: getComputedStyle(d).visibility,
        style: (d.getAttribute('style')||'').slice(0,200),
        html: (d.innerHTML||'').slice(0,300),
        rect: (() => { const r=d.getBoundingClientRect(); return {top:r.top,bottom:r.bottom,h:r.height}; })()
      }));
      const roots = [...document.querySelectorAll('.apli-pix-pro-root, [class*=\"max-w-5xl\"]')].map(d => ({
        cls: String(d.className).slice(0,160),
        h: d.offsetHeight, rect: (()=>{const r=d.getBoundingClientRect(); return {top:r.top,bottom:r.bottom,h:r.height}})()
      }));
      return {
        url: location.href,
        v8: !!window.__apliPixAudioMsgV8,
        v7: !!window.__apliPixAudioMsgV7,
        mode: window.__apliPixAudioState && window.__apliPixAudioState.mode,
        scripts: [...document.scripts].map(s=>s.src).filter(s=>/pix-audio|classic/.test(s)),
        textHasPregunta: (document.body.innerText||'').includes('Pregunta'),
        textHasCerebro: (document.body.innerText||'').includes('Cerebro'),
        inputs,
        mt,
        roots,
        wa: !!document.getElementById('apli-pix-wa-rec'),
        hidden: [...document.querySelectorAll('[data-apli-wa-hide]')].length,
        bodySlice: (document.body.innerText||'').slice(0,350)
      };
    })()`,
    returnByValue: true,
  })
  console.log(JSON.stringify(ev.result && ev.result.result && ev.result.result.value, null, 2))
  ws.close()
})().catch((e) => console.error(e))
