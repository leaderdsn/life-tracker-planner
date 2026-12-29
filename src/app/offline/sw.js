// The build inserts the exact files and revision belonging to this application shell.
const files = __PRECACHE_FILES__
const prefix = 'life-tracker-shell:' + self.registration.scope + ':'
const cacheName = prefix + __SHELL_REVISION__
const shell = new URL('index.html', self.registration.scope).href
const assets = new Set(files.map((file) => new URL(file, self.registration.scope).href))

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) =>
    cache.addAll([...assets].map((url) => new Request(url, { cache: 'reload' }))),
  ))
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter((key) => key.startsWith(prefix) && key !== cacheName).map((key) => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  url.search = ''
  const entry = request.mode === 'navigate' && (url.href === self.registration.scope || url.href === shell)
  if (!entry && !assets.has(request.url)) return
  event.respondWith((async () => {
    const cache = await caches.open(cacheName)
    return await cache.match(entry ? shell : request.url) ?? fetch(request)
  })())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const existing = list.find((client) => client.url.startsWith(self.registration.scope))
    return existing ? existing.focus() : self.clients.openWindow(self.registration.scope)
  }))
})
