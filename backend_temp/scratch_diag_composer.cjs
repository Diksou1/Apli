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
  console.log('PAGES', pages.map((p) => ({ url: p.url, title: p.title })))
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
  await send('Page.enable')

  const hrefEv = await send('Runtime.evaluate', {
    expression: 'location.href',
    returnByValue: true,
  })
  let href = hrefEv.result && hrefEv.result.result && hrefEv.result.result.value
  if (!/reportes\/ia/i.test(String(href || ''))) {
    await send('Page.navigate', {
      url: 'https://apli-app.com/reportes/ia?diag=' + Date.now(),
    })
    await new Promise((r) => setTimeout(r, 8000))
  }

  const expr = `(() => {
    const input = document.querySelector('input[placeholder*="Pregunta"]');
    const foot = document.querySelector('.apli-pix-composer-foot') || (input && input.closest('.mt-auto'));
    const root = document.querySelector('.apli-pix-pro-root');
    const wa = document.getElementById('apli-pix-wa-rec');
    const fix = document.getElementById('apli-pix-composer-fix');
    function box(el) {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        tag: el.tagName,
        cls: String(el.className||'').slice(0,140),
        w: Math.round(r.width), h: Math.round(r.height),
        top: Math.round(r.top), bottom: Math.round(r.bottom),
        disp: cs.display, op: cs.opacity, vis: cs.visibility,
        overflow: cs.overflow, pos: cs.position,
        style: (el.getAttribute('style')||'').slice(0,220),
        waHide: el.getAttribute('data-apli-wa-hide'),
        inView: r.bottom > 0 && r.top < innerHeight && r.width > 0 && r.height > 0
      };
    }
    return {
      url: location.href,
      vh: innerHeight, vw: innerWidth,
      flags: {
        v7fix: !!window.__apliPixComposerFixV7,
        v6fix: !!window.__apliPixComposerFixV6,
        audioV10: !!window.__apliPixAudioMsgV10,
        audioMode: window.__apliPixAudioState && window.__apliPixAudioState.mode,
        pro: document.documentElement.classList.contains('apli-pix-pro'),
        proFix: document.documentElement.classList.contains('apli-pix-pro-fix')
      },
      scripts: [...document.scripts].map(s=>s.src).filter(s=>/pix-composer|pix-audio|classic|pix-live/.test(s)),
      input: box(input),
      row: box(input && input.parentElement),
      host: box(input && input.parentElement && input.parentElement.parentElement),
      foot: box(foot),
      root: box(root),
      wa: box(wa),
      fixBar: !!fix,
      hiddenAttrs: [...document.querySelectorAll('[data-apli-wa-hide]')].map(el => box(el)),
      textPregunta: (document.body.innerText||'').includes('Pregunta'),
      cssIds: [...document.querySelectorAll('style[id^=apli-pix-composer]')].map(s=>s.id)
    };
  })()`

  const ev = await send('Runtime.evaluate', { expression: expr, returnByValue: true })
  console.log(JSON.stringify(ev.result && ev.result.result && ev.result.result.value, null, 2))
  if (ev.result && ev.result.exceptionDetails) {
    console.log('EX', JSON.stringify(ev.result.exceptionDetails))
  }
  ws.close()
})().catch((e) => console.error(e))
