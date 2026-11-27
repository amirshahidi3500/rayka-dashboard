// ============================================================================
//  web-native.js — فقط در نسخهٔ PWA (آیفون / ویندوز / مک) بارگذاری می‌شود.
//  جای «پل بومی اندروید» را می‌گیرد تا همهٔ بخش‌های اپ (ورود آفلاین، داده‌های ذخیره‌شده، نزدیک بویه،
//  دور (میزبان/مهمان) ...) در مرورگر هم کار کنند. تنها چیزی که نیست «واسط پیامک» است
//  (مرورگر/آیفون نمی‌تواند پیامک بگیرد یا بفرستد).
//   • داده‌ها: هر بار که اینترنت هست، بویه‌ها + تلمتری + هشدارها در حافظهٔ دستگاه ذخیره می‌شود.
//   • بدون اینترنت: همین داده‌ها به صفحه داده می‌شود (ورود با رمز ذخیره‌شده، نقشه، نمودار، ...).
// ============================================================================
(function () {
    'use strict';
    if (window.RaykaNative) return;
    var P = 'rayka_f_', CK = 'rayka_web_cache_v1', DIRTY = 'rayka_web_dirty', CMDS = 'rayka_web_cmds';
    function lg(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function ls(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
    function jp(s, d) { try { var v = JSON.parse(s); return v == null ? d : v; } catch (e) { return d; } }
    window.__RAYKA_WEB = true;
    try { var st = document.createElement('style'); st.textContent = '.cd[data-a=farself]{display:none!important}'; document.head.appendChild(st); } catch (e) {}

    // ------------------------------------------------------------------ حافظهٔ داده (آخرین وضعیت سرور)
    var cache = jp(lg(CK), { buoys: [], telemetry: [], alerts: [], owner_id: '', at: 0 });
    function saveCache() {
        // سقف حجم: localStorage حدود ۵MB است؛ اگر پر شد، تلمتری قدیمی‌تر را کم می‌کنیم
        var tries = 0;
        while (!ls(CK, JSON.stringify(cache)) && tries++ < 6) cache.telemetry = cache.telemetry.slice(Math.floor(cache.telemetry.length / 3));
    }
    function pull() {
        if (typeof sb === 'undefined' || !sb.from || navigator.onLine === false) return;
        var uid = (typeof currentUser !== 'undefined' && currentUser && currentUser.uid) || '';
        if (!uid) return;
        Promise.resolve(sb.from('buoys').select('*')).then(function (r) {
            if (!r || r.error || !Array.isArray(r.data)) return;
            cache.buoys = r.data; cache.owner_id = uid; cache.at = Date.now();
            var ids = r.data.map(function (b) { return b.id; }), all = [];
            var jobs = ids.map(function (id) {
                return Promise.resolve(sb.from('telemetry').select('*').eq('buoy_id', id).order('device_ts', { ascending: false }).limit(400)).then(function (t) {
                    if (t && !t.error && Array.isArray(t.data)) all = all.concat(t.data);
                }).catch(function () {});
            });
            jobs.push(Promise.resolve(sb.from('buoy_alerts').select('*').order('created_at', { ascending: false }).limit(100)).then(function (a) {
                if (a && !a.error && Array.isArray(a.data)) cache.alerts = a.data;
            }).catch(function () {}));
            return Promise.all(jobs).then(function () { if (all.length) cache.telemetry = all; saveCache(); });
        }).catch(function () {});
    }
    setInterval(pull, 90000); setTimeout(pull, 6000);
    window.addEventListener('online', function () { setTimeout(pull, 1500); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) setTimeout(pull, 1200); });

    // ------------------------------------------------------------------ «LocalApi» در جاوااسکریپت (روی داده‌های ذخیره‌شده)
    function dataJson() {
        return { now: new Date().toISOString(), owner_id: cache.owner_id || 'local', buoys: cache.buoys, telemetry: cache.telemetry, alerts: cache.alerts, commands: jp(lg(CMDS), []) };
    }
    function api(method, path, body) {
        var p = path.split('?')[0], b = jp(body, {});
        if (method === 'GET' && p === '/api/ping') return [200, { ok: true, role: 'host', web: true }];
        if (method === 'GET' && p === '/api/data') return [200, dataJson()];
        if (method === 'GET' && p === '/api/commands') return [200, { commands: jp(lg(CMDS), []) }];
        if (method === 'POST' && p === '/api/rpc/ack_all_buoy_alerts') { cache.alerts = cache.alerts.map(function (a) { return Object.assign({}, a, { acked_at: a.acked_at || new Date().toISOString() }); }); saveCache(); return [200, {}]; }
        if (method === 'POST' && p === '/api/buoy-update') {
            // تغییر تنظیمات بویه: روی داده‌های ذخیره‌شده اعمال می‌شود و بعد از اتصال به سرور می‌رود (فهرست dirty)
            cache.buoys = cache.buoys.map(function (x) { return x.id === b.id ? Object.assign({}, x, b.patch || {}, { meta: Object.assign({}, x.meta || {}, (b.patch && b.patch.meta) || {}) }) : x; });
            var d = jp(lg(DIRTY), []); d.push({ id: b.id, patch: b.patch || {}, at: Date.now() }); ls(DIRTY, JSON.stringify(d)); saveCache();
            return [200, { ok: true }];
        }
        if (method === 'POST' && p === '/api/fn/buoy-command') {
            // ارسال فرمان از مرورگر ممکن نیست مگر آنلاین؛ در حالت آفلاین فقط یک صف دارد که منتظر اینترنت می‌ماند
            var c = jp(lg(CMDS), []), id = 'web-' + Date.now();
            c.push({ id: id, buoy_id: b.buoy_id, kind: b.kind, status: 'queued', payload: b, created_at: new Date().toISOString() }); ls(CMDS, JSON.stringify(c.slice(-30)));
            return [200, { ok: true, state: 'queued', queued_local: true }];
        }
        return [404, {}];
    }

    // ------------------------------------------------------------------ پل بومی (نسخهٔ وب)
    var N = {
        fileGet: function (n) { return lg(P + n) || ''; },
        fileSet: function (n, v) { return ls(P + n, v); },
        fileDelete: function (n) { try { localStorage.removeItem(P + n); } catch (e) {} },
        fleetSave: function (j) { var a = jp(j, null); if (a && a.length) { cache.buoys = a; saveCache(); } },
        fleetDirty: function () { return lg(DIRTY) || '[]'; },
        fleetClearDirty: function () { try { localStorage.removeItem(DIRTY); } catch (e) {} },
        localApi: function (id, m, p, body) {
            var r = api(m, p, body);
            setTimeout(function () { if (window.__raykaLocalResult) window.__raykaLocalResult(id, r[0], JSON.stringify(r[1])); }, 0);
        },
        // «نزدیک بویه»: درخواست مستقیم به http://192.168.4.1 — در PWA با https فقط وقتی مرورگر اجازه دهد کار می‌کند
        espFetch: function (id, m, p, body, ct) {
            var done = function (s, t) { if (window.__raykaEspResult) window.__raykaEspResult(id, s, t); };
            var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 6000);
            fetch('http://192.168.4.1' + p, { method: m, body: m === 'GET' ? undefined : body, headers: ct ? { 'Content-Type': ct } : {}, signal: c.signal, cache: 'no-store' })
                .then(function (r) { return r.text().then(function (x) { clearTimeout(t); done(r.status, x); }); })
                .catch(function () { clearTimeout(t); done(0, ''); });
        },
        espWifiOn: function () { return false; },
        openWifiSettings: function () {},
        openUrl: function (u) { try { window.open(u, '_blank'); } catch (e) { location.href = u; } },
        vibrate: function (ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} },
        stopAlarm: function () {}, testAlarm: function () {}, setRelayKey: function () {},
        saveFile: function (name, mime, data) {
            try { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: mime || 'application/octet-stream' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 500); } catch (e) {}
        },
        appVersion: function () { return 'pwa-2.7'; },
        hostInfo: function () { return JSON.stringify({ enabled: false, running: false, port: 8080, hostToken: '', guestToken: '', addresses: [], unsupported: true }); },
        hostSet: function () {}, hostNewTokens: function () {},
        // ---- واسط پیامک: در مرورگر وجود ندارد (بخشش در رابط پنهان می‌شود)
        relayStatus: function () { return JSON.stringify({ serviceEnabled: false, onlineEnabled: false, offlineEnabled: false, mainUrl: '', localUrl: '', keySet: false, keyMasked: '', version: 'pwa', storage: 'browser', web: true }); },
        relayInbox: function () { return '[]'; }, relayOutgoing: function () { return '[]'; }, relaySave: function () { return false; },
        relayToggleService: function () {}, relayFlush: function () {}, relayCheckNow: function () {}, relayAddNumber: function () { return 'invalid'; },
        relayRemoveNumber: function () {}, relayRequestPermissions: function () {}, relayBatterySettings: function () {}
    };
    window.RaykaNative = N;
})();
