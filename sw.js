const CACHE_NAME = 'sayra-pwa-25f577ff';

// لیست تمام CDNها و فایل‌های داخلی که باید آفلاین ذخیره شوند
const ASSETS_TO_CACHE = [
  "./",
  "./app-config.js",
  "./app-ctl.js",
  "./app-mode.js",
  "./app-perf.js",
  "./app-share.js",
  "./app-shim.js",
  "./app-skin.js",
  "./app-sys.js",
  "./icon-192-dark.png",
  "./icon-192.png",
  "./icon-512-dark.png",
  "./icon-512.png",
  "./index.html",
  "./lib/bootstrap/bootstrap.bundle.min.js",
  "./lib/bootstrap/bootstrap.min.css",
  "./lib/chart.umd.min.js",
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
  "./lib/leaflet/leaflet.js",
  "./lib/qrcode.js",
  "./lib/supabase.js",
  "./lib/xlsx.full.min.js",
  "./local-supabase.js",
  "./skin/esp-backend.js",
  "./skin/local-cards.js",
  "./skin/local-config.js",
  "./skin/local-ctl.js",
  "./skin/local-fan.js",
  "./skin/local-link.js",
  "./skin/local-map-data.js",
  "./skin/local-map.js",
  "./skin/local-power.js",
  "./skin/local-theme.css",
  "./skin/local-ui.js",
  "./skin/qr.js",
  "./web-native.js"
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

  // ۳. استراتژی: اول بررسی کش (سریع‌تر و بدون خطا در آفلاین)، در صورت عدم وجود -> دریافت از شبکه
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((cachedResponse) => {
      if (cachedResponse) {
        // اگر فایل در کش بود، همان را برمی‌گرداند و در پس‌زمینه اپدیت می‌کند
        fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, networkResponse);
            });
          }
        }).catch(() => {/* آنلاین نیست، نادیده بگیر */});

        return cachedResponse;
      }

      // اگر در کش نبود، از شبکه دریافت کن (ناوبری آفلاین ← index.html)
      return fetch(event.request).catch(() => event.request.mode === 'navigate' ? caches.match('./index.html') : Response.error()).then((networkResponse) => {
        if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
          return networkResponse;
        }

        const responseToCache = networkResponse.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, responseToCache);
        });

        return networkResponse;
      });
    })
  );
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
