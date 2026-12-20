// Home Play — service worker: recebe as notificações e abre o app ao tocar.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch { data = { title: 'Home Play', body: event.data && event.data.text() } }
  const base = self.registration.scope
  event.waitUntil(
    self.registration.showNotification(data.title || 'Home Play', {
      body: data.body || '',
      tag: data.tag,
      icon: base + 'icon-192.png',
      badge: base + 'icon-192.png',
      data: { url: base + (data.url || '') },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.startsWith(self.registration.scope) && 'focus' in c) {
          c.postMessage({ type: 'open-tab', tab: 'feed' })
          return c.focus()
        }
      }
      return self.clients.openWindow(url)
    }),
  )
})
