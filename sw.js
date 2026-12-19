const MANIFEST_V = '5.2.a34687e1';
const CACHE_NAME = 'sayra-pwa-v' + MANIFEST_V;
const CHUNK_COUNTS = {
  libs: 21,
  app: 14,
  imu: 2,
  esp: 1,
  map: 17,
  font: 5,
  jsqr: 10,
  xlsx: 30
};
const CORE_ASSETS = [
  './',
  './index.html',
  './auth-complete.html',
  './manifest.json',
  './cert/sayra-ca.crt',
  './cert/sayra-ca.mobileconfig',
  './sayra-boot.js?v=' + MANIFEST_V,
  './sayra-sync.js?v=' + MANIFEST_V,
  './skin/qr.js?v=' + MANIFEST_V,
  './skin/sayra-glass.css?v=' + MANIFEST_V,
  './lib/leaflet/leaflet.css',
  './lib/leaflet/images/marker-icon.png',
  './lib/leaflet/images/marker-icon-2x.png',
  './lib/leaflet/images/marker-shadow.png',
  './lib/leaflet/images/layers.png',
  './icon-192.png',
  './icon-192-dark.png'
];
const BG_GUIDE_ASSETS = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `./guide/ios-auto-${n}.webp`);

function buildChunkUrls(keys) {
  const urls = [];
  for (const key of keys) {
    const count = CHUNK_COUNTS[key] || 0;
    for (let i = 0; i < count; i++) {
      urls.push(`./chunks/${key}.${String(i).padStart(2, '0')}.txt?v=${MANIFEST_V}`);
    }
  }
  return urls;
}

function fetchTimed(req, ms, extraOpts) {
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), ms || 4500) : null;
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
  for (let i = 0; i < urls.length; i += 4) {
    const batch = urls.slice(i, i + 4);
    await Promise.allSettled(batch.map(async (u) => {
      try {
        if (await cache.match(u)) return;
        const res = await fetchTimed(u, 6000);
        if (res && res.status === 200) await cache.put(u, res);
      } catch (e) {}
    }));
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const bootChunks = buildChunkUrls(['libs', 'app', 'imu', 'esp', 'font']);
    await preCacheGently(cache, CORE_ASSETS.concat(bootChunks));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => (k === CACHE_NAME ? Promise.resolve() : caches.delete(k))));
    await self.clients.claim();
    try {
      const cache = await caches.open(CACHE_NAME);
      preCacheGently(cache, buildChunkUrls(['map', 'jsqr', 'xlsx']).concat(BG_GUIDE_ASSETS)).catch(() => {});
    } catch (e) {}
  })());
});

self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') { self.skipWaiting(); return; }
  if (event.data.type === 'SHOW_ALERT_NOTIF' && self.registration && self.registration.showNotification) {
    event.waitUntil(self.registration.showNotification(event.data.title || 'هشدار سامانه سایرا', {
      body: event.data.body || '',
      tag: event.data.tag || 'rayka-alert',
      renotify: true,
      requireInteraction: true,
      silent: false,
      vibrate: [500, 200, 500, 200, 900],
      icon: './icon-192.png',
      badge: './icon-192.png',
      data: { url: './' }
    }));
  }
});

self.addEventListener('fetch', (event) => {
  const reqUrl = new URL(event.request.url);
  if (event.request.method === 'POST' && /\/auth-complete\.html$/i.test(reqUrl.pathname)) {
    event.respondWith(new Response('<!doctype html><html><body>OK</body></html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' }
    }));
    return;
  }
  if (event.request.method !== 'GET') return;
  const url = reqUrl;
  if (url.origin !== self.location.origin) return;
  if (url.searchParams.get('reset') === '1') return;

  const isNav = event.request.mode === 'navigate' || url.pathname === '/' || /\/index\.html$/i.test(url.pathname);
  const isImmutable = url.pathname.includes('/chunks/') || url.searchParams.has('v') || /\.(?:png|webp|woff2|css)$/i.test(url.pathname);

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);

    if (isImmutable && !isNav) {
      const exactHit = await cache.match(event.request);
      if (exactHit) return exactHit;
      try {
        const netRes = await fetchTimed(event.request, 5000);
        if (netRes && netRes.status === 200) cache.put(event.request, netRes.clone()).catch(() => {});
        return netRes;
      } catch (e) {
        return (await cache.match(event.request, { ignoreSearch: true })) || Response.error();
      }
    }

    try {
      const res = await fetchTimed(event.request, isNav ? 1600 : 3000, { cache: 'no-cache' });
      if (res && res.status === 200) cache.put(event.request, res.clone()).catch(() => {});
      return res;
    } catch (e) {
      const hit = await cache.match(event.request, { ignoreSearch: true });
      if (hit) return hit;
      if (isNav) {
        const idxHit = (await cache.match('./index.html')) || (await cache.match('./'));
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
