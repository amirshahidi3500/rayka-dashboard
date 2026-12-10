const CACHE_NAME = 'sayra-pwa-v5.2.99ed9272';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './sayra-boot.js?v=5.2.99ed9272',
  './sayra-sync.js?v=5.2.99ed9272',
  './skin/qr.js?v=5.2.99ed9272',
  './skin/sayra-glass.css?v=5.2.99ed9272',
  './lib/leaflet/leaflet.css',
  './icon-192.png',
  './icon-192-dark.png'
];

function fetchTimed(req, ms, extraOpts) {
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), ms || 8500) : null;
  const opts = Object.assign({}, extraOpts || {}, ctrl ? { signal: ctrl.signal } : {});
  return fetch(req, opts).then((res) => {
    if (timer) clearTimeout(timer);
    return res;
  }).catch((err) => {
    if (timer) clearTimeout(timer);
    throw err;
  });
}

async function preCacheGently(cache, urls) {
  for (let i = 0; i < urls.length; i += 2) {
    const pair = urls.slice(i, i + 2);
    await Promise.allSettled(pair.map(async (u) => {
      try {
        const res = await fetchTimed(u, 8500, { cache: 'no-cache' });
        if (res && res.status === 200) await cache.put(u, res);
      } catch (e) {}
    }));
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await preCacheGently(cache, CORE_ASSETS);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => (k === CACHE_NAME ? Promise.resolve() : caches.delete(k))));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.searchParams.get('reset') === '1') return;

  const isChunk = url.pathname.includes('/chunks/') && url.searchParams.has('v');

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (isChunk) {
      const exactHit = await cache.match(event.request);
      if (exactHit) return exactHit;
      try {
        const netRes = await fetchTimed(event.request, 8500);
        if (netRes && netRes.status === 200) cache.put(event.request, netRes.clone()).catch(() => {});
        return netRes;
      } catch (e) {
        return (await cache.match(event.request, { ignoreSearch: true })) || Response.error();
      }
    }

    try {
      const res = await fetchTimed(event.request, 8500, { cache: 'no-cache' });
      if (res && res.status === 200) cache.put(event.request, res.clone()).catch(() => {});
      return res;
    } catch (e) {
      const hit = await cache.match(event.request, { ignoreSearch: true });
      if (hit) return hit;
      if (event.request.mode === 'navigate') {
        const idxHit = await cache.match('./index.html') || await cache.match('./');
        if (idxHit) return idxHit;
      }
      return Response.error();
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
