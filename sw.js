const CACHE_NAME = 'sayra-pwa-v47-fc153616';

// لیست تمام CDNها و فایل‌های داخلی که باید آفلاین ذخیره شوند
const ASSETS_TO_CACHE = [
  "./",
  "./app.bundle.js?v=4.7",
  "./icon-192-dark.png",
  "./icon-192.png",
  "./icon-512-dark.png",
  "./icon-512.png",
  "./index.html",
  "./lib/bootstrap/bootstrap.bundle.min.js",
  "./lib/bootstrap/bootstrap.min.css",
  "./lib/fontawesome/css/all.min.css",
  "./lib/fontawesome/webfonts/fa-brands-400.woff2",
  "./lib/fontawesome/webfonts/fa-regular-400.woff2",
  "./lib/fontawesome/webfonts/fa-solid-900.woff2",
  "./lib/fontawesome/webfonts/fa-v4compatibility.woff2",
  "./lib/jsQR.js",
  "./lib/leaflet/images/layers-2x.png",
  "./lib/leaflet/images/layers.png",
  "./lib/leaflet/images/marker-icon-2x.png",
  "./lib/leaflet/images/marker-icon.png",
  "./lib/leaflet/images/marker-shadow.png",
  "./lib/leaflet/leaflet.css",
  "./lib/qrcode.js",
  "./lib/xlsx.full.min.js",
  "./libs.js",
  "./skin/fonts/Vazirmatn.woff2",
  "./skin/local-theme.css",
  "./guide/ios-auto-1.webp",
  "./guide/ios-auto-2.webp",
  "./guide/ios-auto-3.webp",
  "./guide/ios-auto-4.webp",
  "./guide/ios-auto-5.webp",
  "./guide/ios-auto-6.webp",
  "./guide/ios-auto-7.webp",
  "./guide/ios-auto-8.webp",
  "./guide/ios-auto-9.webp"
];

// ۱. رویداد Install: ذخیره فایل‌ها در Cache
// (هر فایل جدا ذخیره می‌شود؛ اگر یکی در دسترس نبود، نصب سرویس‌ورکر و اعلان‌ها شکست نمی‌خورد)
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(ASSETS_TO_CACHE.map((url) => cache.add(url)))
    )
  );
  self.skipWaiting();
});

// ۲. رویداد Activate: پاک‌سازی کش‌های قدیمی
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// ۳. رویداد Fetch: دریافت اطلاعات
self.addEventListener('fetch', (event) => {
  // ۱. عدم ذخیره‌سازی درخواست‌های مستقیم دیتابیس Supabase و WebSocket
  if (event.request.url.includes('supabase.co') || event.request.url.startsWith('wss://')) {
    return;
  }

  // ۲. عدم کش کردن درخواست‌های غیر GET (مانند POST/PUT)
  if (event.request.method !== 'GET') {
    return;
  }

  // نقشه/تایل و هر آدرس دیگر (cross-origin) را سرویس‌ورکر دست نمی‌زند
  if (new URL(event.request.url).origin !== self.location.origin) return;
  // هر فایل کامل دریافت می‌شود (روی شبکه‌ای که وسط انتقال قطع می‌شود تا 4 بار تلاش دوباره)؛ هرگز فایل نصفه به صفحه نمی‌رسد.
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function fetchFull(req) {
    let last;
    for (let i = 0; i < 4; i++) {
      try {
        const r = await fetch(req, { cache: 'no-cache' });
        if (r.status !== 200) return r;
        const buf = await r.arrayBuffer();
        const h = new Headers(); const ct = r.headers.get('content-type'); if (ct) h.set('content-type', ct);
        return new Response(buf, { status: 200, headers: h });
      } catch (e) { last = e; await sleep(600 * (i + 1)); }
    }
    throw last;
  }
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = (await cache.match(event.request, { ignoreSearch: true })) ||
      (event.request.mode === 'navigate' ? (await cache.match('./index.html')) || (await cache.match('./')) : undefined);
    const net = fetchFull(event.request).then((r) => {
      if (r && r.status === 200) cache.put(event.request, r.clone()).catch(() => {});
      return r;
    });
    if (!cached) return net.catch(() => Response.error());
    const timeout = new Promise((res) => setTimeout(() => res(cached), 4000));
    return Promise.race([net.catch(() => cached), timeout]);
  })());
});

// ۴. رویداد Push: اعلان هشدار (نشتی / باتری کم) حتی وقتی برنامه کاملاً بسته است
//    سرور (تابع push-alerts) تا وقتی کاربر در برنامه «دیدم» را نزند، هر ۲۰ ثانیه یک پیام تازه می‌فرستد
//    و هر پیام با renotify دوباره صدا و لرزش می‌دهد.
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    try { data = { body: event.data.text() }; } catch (_) { data = {}; }
  }

  const title = data.title || 'هشدار رایکا';
  const options = {
    body: data.body || '',
    tag: data.tag || 'rayka-alert',   // همه‌ی هشدارها یک tag دارند: اعلان جدید جای قبلی را می‌گیرد و دوباره صدا می‌دهد
    renotify: true,
    requireInteraction: true,         // تا کاربر لمس نکند از صفحه نمی‌رود
    silent: false,
    vibrate: [500, 200, 500, 200, 900],
    icon: './icon-192.png',
    badge: './icon-192.png',
    data: { url: data.url || './' }
  };

  event.waitUntil((async () => {
    // اگر برنامه همین الان جلوی چشم کاربر است، آلارم داخل خود برنامه (صدا + صفحهٔ قرمز) کار را انجام می‌دهد
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const visible = list.some((c) => c.visibilityState === 'visible');
    if (visible && options.tag !== 'rayka-test') return;
    await self.registration.showNotification(title, options);
  })());
});

// ۵. لمس اعلان: برنامه را باز کن (یا اگر باز است جلو بیاور) تا صفحهٔ هشدار و دکمهٔ «دیدم» دیده شود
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
