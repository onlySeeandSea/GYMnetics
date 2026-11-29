/**
 * Builds the service worker script at build time (see the `gymneticsServiceWorker` plugin in vite.config.ts).
 *
 * Strategy:
 * - Precache the app shell: index.html, hashed JS/CSS, icons, manifest. The app then opens with no network.
 * - Page loads: network first (to pick up new releases), cached index.html when offline.
 * - Static files: cache first. Hashed file names change on every release, so this never serves stale code.
 * - Lookups ignore Vary: module scripts are requested with an Origin header, the precache requests without one.
 * - Never cache /api/ requests or other origins. Data lives in the app's local store and syncs on its own.
 * - A new version waits until the user accepts the update prompt (message "SKIP_WAITING"), so a running session
 *   never has its code swapped underneath it.
 */
export function buildServiceWorker(files: string[], version: string): string {
  const precache = ['./', ...Array.from(new Set(files.map((f) => `./${f.replace(/^\.?\//, '')}`))).sort()]
  return `/* GYMnetics service worker, generated at build time. Do not edit. */
const VERSION = ${JSON.stringify(version)}
const CACHE = 'gymnetics-' + VERSION
const PRECACHE = ${JSON.stringify(precache)}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })))))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('gymnetics-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting()
})

// Reminder notifications: open (or focus) the app on the reminder's screen.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const route = (event.notification.data && event.notification.data.route) || '/'
  const target = new URL('./#' + route, self.registration.scope).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return c.navigate(target).then((w) => (w || c).focus())
      return self.clients.openWindow(target)
    }),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin || url.pathname.includes('/api/')) return
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.open(CACHE).then((c) => c.match('./index.html', { ignoreVary: true })).then((r) => r || Response.error())),
    )
    return
  }
  event.respondWith(
    caches.open(CACHE).then((cache) => cache.match(req, { ignoreSearch: true, ignoreVary: true }).then((hit) => hit || fetch(req))),
  )
})
`
}

/** Short stable hash for the cache version (FNV-1a). */
export function versionOf(parts: string[]): string {
  let h = 0x811c9dc5
  for (const ch of parts.join('\n')) {
    h ^= ch.charCodeAt(0)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}
