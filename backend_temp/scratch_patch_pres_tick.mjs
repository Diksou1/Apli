import fs from 'fs'

function patch(path) {
  let s = fs.readFileSync(path, 'utf8')
  const old = `    if (!onPres) {
      if (want) {
        try { sessionStorage.removeItem('apli_open_presentacion') } catch (e2) {}
      }
      var host = document.getElementById('apli-presentacion-page')
      if (host && host.style.display !== 'none') hidePage()
      else markSidebar()
      return
    }`
  const neu = `    if (!onPres) {
      if (want) {
        try { sessionStorage.removeItem('apli_open_presentacion') } catch (e2) {}
      }
      var host = document.getElementById('apli-presentacion-page')
      if (host && host.style.display !== 'none') hidePage()
      else {
        showSiblings()
        markSidebar()
      }
      return
    }`
  if (!s.includes(old)) {
    console.log('MISS tick', path)
    return
  }
  s = s.split(old).join(neu)
  fs.writeFileSync(path, s)
  console.log('OK tick', path)
}

patch('C:/Users/Marihuana/Downloads/Apli/dist/assets/presentacion-ventas.js')
patch('C:/Users/Marihuana/Downloads/Apli/public/assets/presentacion-ventas.js')
