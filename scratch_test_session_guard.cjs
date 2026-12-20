/**
 * Prueba el guardia de sesión contra localhost:4173 usando Chrome vía CDP.
 * Tres escenarios:
 *   1. Cuenta borrada  -> el backend responde 401/404  => debe cerrar sesión
 *   2. Backend caído   -> fetch falla (sin red)        => debe MANTENER la sesión
 *   3. Cuenta válida   -> el backend responde 200      => debe MANTENER la sesión
 */
const { spawn } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const PORT = 9333
const BASE = 'http://localhost:4173'
const EMPRESA = 'b79a362c-0000-0000-0000-000000000000'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

class Cdp {
  constructor(ws) {
    this.ws = ws
    this.seq = 0
    this.pending = new Map()
    this.logs = []
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data)
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result)
      } else if (msg.method === 'Runtime.consoleAPICalled') {
        const text = (msg.params.args || [])
          .map((a) => (a.value !== undefined ? a.value : a.description || ''))
          .join(' ')
        this.logs.push(text)
      }
    })
  }
  send(method, params = {}) {
    const id = ++this.seq
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }
  async evaluate(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + JSON.stringify(r.result))
    return r.result.value
  }
  async goto(url) {
    await this.send('Page.navigate', { url })
    await sleep(1200)
  }
}

const overrideMe = (behavior) => `(() => {
  const original = window.fetch;
  window.fetch = (input, init) => {
    const url = String((input && input.url) || input || '');
    if (url.includes('/saas/me')) { ${behavior} }
    return original(input, init);
  };
})()`

const CASOS = [
  {
    nombre: '1. Cuenta borrada (backend responde 401 de verdad)',
    inyectar: null,
    esperaSesion: false
  },
  {
    nombre: '2. Backend caido / sin red',
    inyectar: overrideMe(`return Promise.reject(new TypeError('Failed to fetch'));`),
    esperaSesion: true
  },
  {
    nombre: '3. Cuenta valida (backend responde 200)',
    inyectar: overrideMe(`return Promise.resolve(new Response(JSON.stringify({
      user: { id: 'usuario-vivo-123', email: 'vivo@empresa.com', name: 'CUENTA VIVA', role: 'owner', company_id: '${EMPRESA}' },
      company: { id: '${EMPRESA}', name: 'EMPRESA VIVA' }
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));`),
    esperaSesion: true
  }
]

const SEMBRAR_SESION = `
  localStorage.setItem('token', 'sesion.de.prueba.local');
  localStorage.setItem('user', JSON.stringify({ id: 'usuario-de-prueba', email: 'prueba@local.test', name: 'CUENTA DE PRUEBA', role: 'owner', companyId: '${EMPRESA}' }));
  localStorage.setItem('company', JSON.stringify({ id: '${EMPRESA}', companyId: '${EMPRESA}', name: 'EMPRESA DE PRUEBA' }));
  'sembrado'
`

async function main() {
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'apli-cdp-'))
  const chrome = spawn(CHROME, [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${perfil}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    'about:blank'
  ], { stdio: 'ignore' })

  let paginas = null
  for (let i = 0; i < 40; i++) {
    try {
      paginas = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
      if (paginas.some((p) => p.type === 'page')) break
    } catch { /* Chrome aún no levantó */ }
    await sleep(500)
  }
  const pagina = (paginas || []).find((p) => p.type === 'page')
  if (!pagina) throw new Error('No se pudo abrir Chrome en modo depuración')

  const ws = new WebSocket(pagina.webSocketDebuggerUrl)
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true })
    ws.addEventListener('error', rej, { once: true })
  })
  const cdp = new Cdp(ws)
  await cdp.send('Runtime.enable')
  await cdp.send('Page.enable')

  const resultados = []

  for (const caso of CASOS) {
    let scriptId = null

    await cdp.goto(`${BASE}/login`)
    await cdp.evaluate('localStorage.clear(), "limpio"')
    await cdp.evaluate(SEMBRAR_SESION)

    if (caso.inyectar) {
      const r = await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: caso.inyectar })
      scriptId = r.identifier
    }

    cdp.logs.length = 0
    await cdp.goto(`${BASE}/dashboard`)
    await sleep(9000)

    const estado = await cdp.evaluate(
      '({ ruta: location.pathname, token: localStorage.getItem("token"), usuario: localStorage.getItem("user") })'
    )
    const avisoGuardia = cdp.logs.filter((l) => l.includes('__apliSessionGuard'))

    if (scriptId) await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: scriptId })

    const sesionViva = Boolean(estado.token)
    const ok = sesionViva === caso.esperaSesion
    resultados.push({ nombre: caso.nombre, ok, estado, avisoGuardia })

    console.log(`${ok ? 'PASA' : 'FALLA'} - ${caso.nombre}`)
    console.log(`    ruta final: ${estado.ruta}`)
    console.log(`    token: ${estado.token ? 'sigue presente' : 'borrado'} (se esperaba ${caso.esperaSesion ? 'presente' : 'borrado'})`)
    if (avisoGuardia.length) console.log(`    guardia: ${avisoGuardia[0]}`)
    console.log()
  }

  chrome.kill()
  try { fs.rmSync(perfil, { recursive: true, force: true }) } catch { /* el perfil temporal queda */ }

  const fallos = resultados.filter((r) => !r.ok)
  console.log(fallos.length === 0 ? 'TODAS LAS PRUEBAS PASAN' : `${fallos.length} PRUEBA(S) FALLAN`)
  process.exit(fallos.length === 0 ? 0 : 1)
}

main().catch((e) => { console.error('Error en la prueba:', e); process.exit(1) })
