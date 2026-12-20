/* APLI boot cache guard: never serve a cached HTML shell for navigations. */
self.addEventListener('install', function (event) {
  self.skipWaiting()
})

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) { return caches.delete(k) }))
    }).then(function () {
      return self.clients.claim()
    })
  )
})

self.addEventListener('fetch', function (event) {
  var req = event.request
  if (req.method !== 'GET') return
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-store', credentials: 'same-origin' }).catch(function () {
        return fetch(req)
      })
    )
    return
  }
  var url = new URL(req.url)
  if (url.origin === self.location.origin && /\.(js|css|html)(\?|$)/i.test(url.pathname + url.search)) {
    event.respondWith(
      fetch(req, { cache: 'no-store', credentials: 'same-origin' }).catch(function () {
        return fetch(req)
      })
    )
  }
})
