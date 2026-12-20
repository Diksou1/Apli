import fs from 'fs'

function patch(path) {
  let s = fs.readFileSync(path, 'utf8')
  const old = `function hidePage() {
    var host = document.getElementById('apli-presentacion-page')
    if (host) {
      host.style.display = 'none'
      host.removeAttribute('data-ready')
    }
    if (typeof window.__apliSetOverlayMode === 'function') window.__apliSetOverlayMode('')
    try { sessionStorage.removeItem('apli_open_presentacion') } catch (e) {}
    markSidebar()
  }`
  const neu = `function hidePage() {
    var host = document.getElementById('apli-presentacion-page')
    if (host) {
      host.style.display = 'none'
      host.removeAttribute('data-ready')
    }
    showSiblings()
    if (typeof window.__apliSetOverlayMode === 'function') window.__apliSetOverlayMode('')
    try { sessionStorage.removeItem('apli_open_presentacion') } catch (e) {}
    markSidebar()
  }`
  if (!s.includes(old)) {
    // try CRLF
    const old2 = old.replace(/\n/g, '\r\n')
    const neu2 = neu.replace(/\n/g, '\r\n')
    if (s.includes(old2)) {
      s = s.split(old2).join(neu2)
      fs.writeFileSync(path, s)
      console.log('OK CRLF', path)
      return
    }
    // softer: insert showSiblings() after removeAttribute data-ready block
    if (s.includes("window.__apliSetOverlayMode('')") && s.includes('function hidePage')) {
      const marker = "if (typeof window.__apliSetOverlayMode === 'function') window.__apliSetOverlayMode('')"
      const hi = s.indexOf('function hidePage')
      const mi = s.indexOf(marker, hi)
      if (hi >= 0 && mi > hi && mi - hi < 500) {
        if (s.slice(hi, mi).includes('showSiblings()')) {
          console.log('already patched', path)
          return
        }
        s = s.slice(0, mi) + 'showSiblings()\n    ' + s.slice(mi)
        fs.writeFileSync(path, s)
        console.log('OK soft', path)
        return
      }
    }
    console.log('MISS', path)
    const i = s.indexOf('function hidePage')
    console.log(s.slice(i, i + 420))
    return
  }
  s = s.split(old).join(neu)
  fs.writeFileSync(path, s)
  console.log('OK', path)
}

patch('C:/Users/Marihuana/Downloads/Apli/dist/assets/presentacion-ventas.js')
patch('C:/Users/Marihuana/Downloads/Apli/public/assets/presentacion-ventas.js')
