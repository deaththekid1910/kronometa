const CACHE_NAME = 'kronometa-v4'

const STATIC_ASSETS = [
  '/',
  '/dashboard',
  '/manifest.json',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS)
    })
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      )
    )
  )
  self.clients.claim()
})

// Push del servidor → muestra la notificación aunque la app esté cerrada
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }

  const title = data.title || 'KronoMeta'
  const options = {
    body:  data.body || '',
    icon:  '/icons/icon-192x192.png',
    badge: '/icons/badge-96.png',
    tag:   data.tag || undefined,
    requireInteraction: !!data.urgent,
    vibrate: data.urgent ? [300, 120, 300, 120, 300] : [200, 100, 200],
    timestamp: Date.now(),
    data: { url: data.url || '/dashboard', ask: data.ask || null },
  }
  // Botones Sí/No del Horario (los navegadores que no los admiten los ignoran)
  if (Array.isArray(data.actions) && data.actions.length) options.actions = data.actions

  event.waitUntil(self.registration.showNotification(title, options))
})

// Botón Sí/No de un bloque del Horario → guarda la respuesta sin abrir la app.
// Si no se puede guardar (sin conexión, sesión vencida…), abre la pregunta en la app.
async function answerFromNotification(notification, done) {
  const data = notification.data || {}
  const ask = data.ask
  try {
    const res = await fetch('/api/schedule/answer', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ b: ask.b, d: ask.d, u: ask.u, s: ask.s, done }),
    })
    if (!res.ok) throw new Error('HTTP ' + res.status)
    await self.registration.showNotification('KronoMeta · Respuesta guardada', {
      body: `${ask.t ? '"' + ask.t + '"' : 'Bloque'} · ${done ? '✅ Cumplido' : '❌ No cumplido'}`,
      icon: '/icons/icon-192x192.png',
      badge: '/icons/badge-96.png',
      tag: notification.tag || undefined,
      silent: true,
      data: { url: data.url || '/schedule' },
    })
    // Avisa a la app si está abierta para que refresque el resumen
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    list.forEach(c => c.postMessage({ type: 'schedule-answer', b: ask.b, d: ask.d, done }))
  } catch {
    if (self.clients.openWindow) await self.clients.openWindow(data.url || '/schedule')
  }
}

// Clic en una notificación → enfoca/abre la app en la URL indicada
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const ask = event.notification.data && event.notification.data.ask
  if (ask && (event.action === 'yes' || event.action === 'no')) {
    event.waitUntil(answerFromNotification(event.notification, event.action === 'yes'))
    return
  }
  const url = (event.notification.data && event.notification.data.url) || '/dashboard'

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // Si ya hay una ventana abierta, enfócala y navega
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus()
          if ('navigate' in client) client.navigate(url).catch(() => {})
          return
        }
      }
      // Si no, abre una nueva
      if (self.clients.openWindow) return self.clients.openWindow(url)
    })
  )
})

self.addEventListener('fetch', (event) => {
  // Solo cachea GET requests
  if (event.request.method !== 'GET') return

  // No cachea llamadas a Supabase
  if (event.request.url.includes('supabase.co')) return

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const clone = response.clone()
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, clone)
        })
        return response
      })
      .catch(() => {
        return caches.match(event.request)
      })
  )
})