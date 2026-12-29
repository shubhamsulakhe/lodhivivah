const CACHE_NAME = 'wedly-app-v1'
const OFFLINE_ASSETS = [
  '/manifest.json',
  '/android-chrome-192x192.png',
  '/android-chrome-512x512.png',
  '/apple-touch-icon.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(OFFLINE_ASSETS).catch(() => {}))
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  )
  self.clients.claim()
})

// Network-first strategy: keeps auth/API fresh, never caches /api or Supabase calls
self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match('/')
        return (
          cached ||
          new Response(
            '<!doctype html><html><body style="font-family:sans-serif;text-align:center;padding:48px;background:#fffaf6;color:#431407"><h2>Wedly Offline</h2><p>कृपया इंटरनेट कनेक्शन जांचें और पुनः प्रयास करें।</p><button onclick="location.reload()" style="margin-top:16px;padding:12px 24px;border:none;border-radius:12px;background:#c2410c;color:#fff;font-weight:bold">Retry</button></body></html>',
            { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          )
        )
      })
    )
  }
})

// Real-time lock-screen Web Push Notifications
self.addEventListener('push', (event) => {
  if (!event.data) return

  let payload = {
    title: 'Wedly',
    body: 'You have a new update on Wedly',
    url: '/dashboard',
  }

  try {
    payload = { ...payload, ...event.data.json() }
  } catch {
    payload.body = event.data.text()
  }

  const options = {
    body: payload.body,
    icon: '/android-chrome-192x192.png',
    badge: '/favicon-32x32.png',
    vibrate: [150, 80, 150],
    tag: payload.tag || 'wedly-alert',
    renotify: true,
    data: { url: payload.url || '/dashboard' },
  }

  event.waitUntil(self.registration.showNotification(payload.title, options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetUrl = event.notification.data?.url || '/dashboard'

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.navigate(targetUrl)
          return client.focus()
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl)
      }
    })
  )
})
