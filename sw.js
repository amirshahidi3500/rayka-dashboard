const CACHE_NAME = 'sayra-pwa-v5.0.0';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './sayra-sync.js',
  './sayra-app.js',
  './libs.js',
  './skin/sayra-glass.css',
  './skin/qr.js',
  './skin/local-map.js',
  './skin/fonts/Vazirmatn.woff2',
  './icon-192.png',
  './icon-512.png',
  './icon-192-dark.png',
  './icon-512-dark.png',
  './lib/leaflet/leaflet.css',
  './lib/leaflet/images/layers.png',
  './lib/leaflet/images/layers-2x.png',
  './lib/leaflet/images/marker-icon.png',
  './lib/leaflet/images/marker-icon-2x.png',
  './lib/leaflet/images/marker-shadow.png',
  './lib/fontawesome/css/all.min.css',
  './lib/fontawesome/webfonts/fa-solid-900.woff2',
  './lib/fontawesome/webfonts/fa-regular-400.woff2',
  './lib/fontawesome/webfonts/fa-brands-400.woff2',
  './lib/fontawesome/webfonts/fa-v4compatibility.woff2',
  './lib/jsQR.js',
  './lib/xlsx.full.min.js',
  './guide/ios-auto-1.webp',
  './guide/ios-auto-2.webp',
  './guide/ios-auto-3.webp',
  './guide/ios-auto-4.webp',
  './guide/ios-auto-5.webp',
  './guide/ios-auto-6.webp',
  './guide/ios-auto-7.webp',
  './guide/ios-auto-8.webp',
  './guide/ios-auto-9.webp'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(ASSETS_TO_CACHE.map((url) => cache.add(url)))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.map((k) => (k !== CACHE_NAME ? caches.delete(k) : null)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (event.request.url.includes('supabase.co') || event.request.url.startsWith('wss://')) return;
  if (new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const res = await fetch(event.request, { cache: 'no-cache' });
      if (res && res.status === 200) cache.put(event.request, res.clone()).catch(() => {});
      return res;
    } catch (e) {
      return (await cache.match(event.request, { ignoreSearch: true })) ||
        (event.request.mode === 'navigate' ? (await cache.match('./index.html')) : Response.error());
    }
  })());
});

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { try { data = { body: event.data.text() }; } catch (_) {} }
  const title = data.title || 'هشدار سامانه سایرا';
  const options = {
    body: data.body || '',
    tag: data.tag || 'rayka-alert',
    renotify: true,
    requireInteraction: true,
    silent: false,
    vibrate: [500, 200, 500, 200, 900],
    icon: './icon-192.png',
    badge: './icon-192.png',
    data: { url: data.url || './' }
  };
  event.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const visible = list.some((c) => c.visibilityState === 'visible');
    if (visible && options.tag !== 'rayka-test') return;
    await self.registration.showNotification(title, options);
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) {
      if ('focus' in c) { await c.focus(); return; }
    }
    if (self.clients.openWindow) await self.clients.openWindow(url);
  })());
});
