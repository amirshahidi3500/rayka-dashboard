// ============================================================================
//  app-skin.js — «پوستهٔ آفلاین» روی داشبورد داخل اپ
//
//  داشبورد همان داشبورد آنلاین است (ورود، بویه‌ها، افزودن/حذف بویه، تنظیمات). این فایل:
//   ۱) نشانگر «حالت اتصال» را نگه می‌دارد:  online (اینترنت) | sms (آفلاین، دور از بویه) | esp (آفلاین، نزدیک بویه)
//   ۲) کارت‌های ظاهرِ آفلاین (باتری، GSM/GPS، فن، LED ها، لنگر، ...) را در هر سه حالت زنده نگه می‌دارد:
//      در حالت «نزدیک» داده از خود ESP32 می‌آید و در دو حالت دیگر از آخرین اطلاعات بویه (پیامک / سرور).
//   ۳) نقشه: آنلاین ← نقشهٔ آنلاین؛ آفلاین (هر دو نوع) ← نقشهٔ آفلاین.
//   ۴) برچسب «آنلاین / آفلاین» کنار نقش (میزبان / مهمان) در نوار بالا.
//  فقط داخل اپ اندروید / لینک میزبان کار می‌کند (در PWA آیفون هیچ اثری ندارد).
// ============================================================================
(function () {
    'use strict';
    if (!(window.RaykaNative || window.__RAYKA_LOCAL)) return;

    window.__connMode = window.__connMode || 'online';
    window.__espLink = true;

    function $(id) { return document.getElementById(id); }
    function lang() { try { return currentLang(); } catch (e) { return 'fa'; } }

    var TX = {
        fa: { on: 'آنلاین', off: 'آفلاین', offEsp: 'آفلاین · نزدیک بویه', offSms: 'آفلاین · پیامک',
              fanLock: 'کنترل فن فقط وقتی فعال است که به وای‌فای بویه وصل باشید (آفلاین ← نزدیک بویه).', tip: 'تغییر حالت اتصال' },
        en: { on: 'Online', off: 'Offline', offEsp: 'Offline · near the buoy', offSms: 'Offline · SMS',
              fanLock: 'Fan control works only while connected to the buoy Wi-Fi (Offline > Near the buoy).', tip: 'Change connection mode' },
        ar: { on: 'متصل', off: 'دون اتصال', offEsp: 'دون اتصال · قرب العوامة', offSms: 'دون اتصال · رسائل',
              fanLock: 'التحكم بالمروحة يعمل فقط عند الاتصال بواي فاي العوامة (دون اتصال ← قرب العوامة).', tip: 'تغيير وضع الاتصال' }
    };
    function tx(k) { return (TX[lang()] || TX.fa)[k]; }

    // ------------------------------------------------------------------ ۱) حالت اتصال
    window.__setConnMode = function (m) {
        window.__connMode = m;
        var b = document.body; if (!b) return;
        b.classList.toggle('sx-esp', m === 'esp');
        b.classList.toggle('sx-offline', m !== 'online');
        b.classList.toggle('sx-map-online', m === 'online');
        b.classList.toggle('sx-map-offline', m !== 'online');
        if (m !== 'esp') { window.__espLink = true; try { window.dispatchEvent(new Event('esp-link')); } catch (e) {} }
        refreshTag();
        try { window.dispatchEvent(new Event('sx-conn-mode')); } catch (e) {}
    };

    // ------------------------------------------------------------------ ۲) داده‌ی جایگزین ESP32 در دو حالت دیگر
    function curBuoy() {
        try {
            var f = (typeof buoysFleet !== 'undefined') ? buoysFleet : [];
            return f.find(function (x) { return x.id === appState.buoyId; }) || f[0] || null;
        } catch (e) { return null; }
    }
    function synth() {
        var b = curBuoy(); if (!b) return null;
        var ts = b.lastUpdate ? Date.parse(b.lastUpdate) : 0;
        var m = b.meta || {};
        var intSec = m.intervalSeconds || 900;
        var fresh = b.hasData && ts && (Date.now() - ts) / 1000 <= Math.max(1800, intSec * 2.5);
        var fix = b.gpsFix, gpsOk = !!(fix && fix !== '0' && String(fix).toUpperCase() !== 'NO');
        var live = null;
        if (b.hasData) {
            live = { ts: ts ? ts / 1000 : Date.now() / 1000, lat: b.lat, lon: b.lon, bat: b.vbat, solar: b.solar, curr: b.curr, temp: b.tempOut, hum: b.rh,
                     leak: b.leak === 'WET' ? 1 : (b.leak === 'DRY' ? 0 : undefined), fix: gpsOk ? (String(fix).toUpperCase() === '2D' ? '2D' : '3D') : null, rssi: b.rssi };
        }
        return { id: b.id, now: Date.now() / 1000, live: live, noAlerts: true,
                 st: { gsm: fresh ? 2 : 1, gps: gpsOk ? 2 : 1 },
                 set: { int: intSec, mon: !!m.missionOn, relays: m.recipients || [], fan: Object.assign({ m: 0, a: 1, p: 70, l: 2, on: 0 }, m.fan || {}, (window.__fanOpt || {})[b.id] || {}) } };
    }
    // v2.7: داده‌های لحظه‌ای که مستقیم از وای‌فای بویه می‌رسد در صف ذخیره می‌شود و بعد از اتصال به اینترنت به سرور می‌رود
    var lastQ = {};
    function queueLive(st) {
        var Nb = window.RaykaNative || window.Android || null; if (!Nb || !Nb.queueTelemetry || !st || !st.live || !st.id) return;
        var L = st.live, ts = Math.floor(+L.ts || 0); if (!ts || lastQ[st.id] === ts) return;
        lastQ[st.id] = ts;
        var d = new Date(ts * 1000), z = function (n) { return (n < 10 ? '0' : '') + n; };
        var TS = z(d.getUTCFullYear() % 100) + z(d.getUTCMonth() + 1) + z(d.getUTCDate()) + z(d.getUTCHours()) + z(d.getUTCMinutes());
        var f = function (k, v, n) { return (v === null || v === undefined || isNaN(+v)) ? '' : ',' + k + '=' + (+v).toFixed(n); };
        var line = 'RAYKA:ID=' + st.id + f('LAT', L.lat, 6) + f('LON', L.lon, 6) + f('BAT', L.bat, 2) + f('SOLAR', L.solar, 2) + f('CURR', L.curr, 0) +
            f('TEMP_EXT', L.temp, 1) + f('HUM_INT', L.hum, 0) + (L.leak === undefined ? '' : ',LEAK=' + (L.leak ? 1 : 0)) + (L.fix ? ',GPS_FIX=' + L.fix : '') + f('RSSI', L.rssi, 0) + ',TS=' + TS;
        try { Nb.queueTelemetry(line, ts * 1000); } catch (e) {}
    }
    window.__esp = {
        state: function (force) {
            if (window.__connMode === 'esp' && window.SayraEspBackend) return window.SayraEspBackend.esp.state(force).then(function (st) { try { queueLive(st); } catch (e) {} return st; });
            return Promise.resolve(synth());
        },
        cmd: function (form) {
            if (window.__connMode === 'esp' && window.SayraEspBackend) return window.SayraEspBackend.esp.cmd(form);
            return smsCmd(form);   // v2.3: فن / وای‌فای / تلمتری در حالت آنلاین و آفلاین-دور با پیامک
        }
    };
    // ارسال فرمان به بویه از راه buoy-command (آفلاین: پیامک از همین گوشی؛ آنلاین: سرویس سرور — کدش در مرحلهٔ بعد)
    function smsCmd(form) {
        var fail = { ok: false, status: 0, json: null, text: '' };
        var b = curBuoy(); if (!form || !b || typeof sb === 'undefined' || !sb.functions) return Promise.resolve(fail);
        var body = null;
        if (form.kind === 'fan') {
            body = { buoy_id: b.id, kind: 'fan' };
            var cur = Object.assign({ m: 0, a: 1, p: 70, l: 2, on: 0 }, (b.meta || {}).fan || {}, (window.__fanOpt || {})[b.id] || {});
            var AL = { mode: 'm', auto: 'a', pct: 'p', level: 'l', m: 'm', a: 'a', p: 'p', l: 'l', on: 'on' };   // نام‌های فرم UI ← کلیدهای پروتکل
            Object.keys(AL).forEach(function (k) { if (form[k] !== undefined && form[k] !== null && form[k] !== '') cur[AL[k]] = Math.round(+form[k]); });
            if (form.pct !== undefined && form.auto === undefined) cur.a = 0;
            cur.m = cur.m ? 1 : 0; cur.a = cur.a ? 1 : 0; cur.on = cur.on ? 1 : 0;
            cur.p = Math.max(0, Math.min(100, cur.p | 0)); cur.l = Math.max(1, Math.min(3, cur.l | 0));
            Object.assign(body, cur);
        } else if (form.kind === 'wifi') body = { buoy_id: b.id, kind: 'wifi', on: form.on === undefined ? true : !!(+form.on) };
        else if (form.kind === 'telem') body = { buoy_id: b.id, kind: 'telem' };
        if (!body) return Promise.resolve(fail);
        return Promise.resolve(sb.functions.invoke('buoy-command', { body: body })).then(function (r) {
            var d = r && r.data, ok = !(r && r.error) && !!d && d.ok !== false;
            if (ok && body.kind === 'fan') { window.__fanOpt = window.__fanOpt || {}; window.__fanOpt[b.id] = { m: body.m, a: body.a, p: body.p, l: body.l, on: body.on }; }
            return { ok: ok, status: ok ? 200 : 0, json: ok ? { ok: 1, state: d && d.state } : d, text: '' };
        }, function () { return fail; });
    }

    // ------------------------------------------------------------------ ۳) ظاهر
    var css = document.createElement('style');
    css.textContent = [
        '.sx-ll-qr:empty{display:none}',
        /* نقشه: آنلاین = کاشی‌های اینترنتی، آفلاین = نقشهٔ داخل اپ */
        'html body.sx-map-online .sxm-cv,html body.sx-map-online .sxm-tag,html body.sx-map-online .sxm-compass{display:none!important}',
        'html body.sx-map-online .leaflet-container{background:#c9d3de!important}',
        'html body.sx-map-offline .leaflet-tile-pane,html body.sx-map-offline .leaflet-control-attribution{display:none!important}',
        /* برچسب آنلاین / آفلاین در نوار بالا */
        '.sx-conn-tag{display:inline-flex;align-items:center;gap:4px;border:0;cursor:pointer;white-space:nowrap;padding:2px 8px;border-radius:999px;font-size:.62rem;font-weight:800;line-height:1.6;color:#fff;background:rgba(16,185,129,.22);border:1px solid rgba(16,185,129,.55);transition:background .3s,border-color .3s}',
        '.sx-conn-tag i{width:6px;height:6px;border-radius:50%;background:#10b981;box-shadow:0 0 6px #10b981;animation:sxcPulse 2s ease-in-out infinite}',
        '.sx-conn-tag.off{background:rgba(245,158,11,.2);border-color:rgba(245,158,11,.6)}.sx-conn-tag.off i{background:#f59e0b;box-shadow:0 0 6px #f59e0b}',
        '.sx-conn-tag.esp{background:rgba(14,165,233,.2);border-color:rgba(14,165,233,.6)}.sx-conn-tag.esp i{background:#0ea5e9;box-shadow:0 0 6px #0ea5e9}',
        'html[data-bs-theme=light] .sx-conn-tag{color:#0f172a}',
        '@keyframes sxcPulse{50%{opacity:.35;transform:scale(.7)}}',
        /* نوار بالا: نقش (میزبان/مهمان) و برچسب آنلاین/آفلاین زیر هم؛ نشانگرها فشرده تا جا شوند */
        '.sx-rt{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;line-height:1;flex-shrink:0}',
        '.sx-rt .role-badge{margin:0!important}.sx-rt .sx-conn-tag{font-size:.54rem;padding:1px 7px;line-height:1.5}',
        '.sx-island-end{flex-shrink:0;gap:6px!important}',
        /* v2.3: فاصلهٔ بیشتر، بدون بریدگی (overflow/ارتفاع)، و کمی نزدیک‌تر به دکمهٔ منو */
        '.sx-island{overflow:visible!important}',
        '.sx-island-badges{flex:1 1 auto;min-width:0;justify-content:flex-start;flex-wrap:nowrap!important;gap:9px!important;overflow:visible!important;padding:4px 2px 6px!important;margin-inline-start:4px;height:auto!important;min-height:30px;border:0!important}',
        '.sx-island-badges .status-badge,.sx-island-badges .sxu-pill{font-size:.6rem!important;flex-shrink:0;min-width:0;height:auto!important;line-height:1.25!important;padding-block:5px!important;border-bottom:0!important;text-decoration:none!important;overflow:visible!important}',
        '@media (max-width:420px){.sx-conn-tag .sxc-sub{display:none}.sx-island-badges .status-badge i{margin-inline-end:2px!important}}'
    ].join('\n');
    document.head.appendChild(css);

    // ------------------------------------------------------------------ ۴) برچسب نوار بالا + یادداشت فن
    function refreshTag() {
        var t = $('sx-conn-tag'); if (!t) return;
        var m = window.__connMode;
        t.className = 'sx-conn-tag' + (m === 'esp' ? ' esp' : (m === 'sms' ? ' off' : ''));
        var main = m === 'online' ? tx('on') : tx('off');
        var sub = m === 'esp' ? ' · ' + (lang() === 'fa' ? 'بویه' : lang() === 'ar' ? 'عوامة' : 'buoy') : (m === 'sms' ? ' · SMS' : '');
        t.innerHTML = '<i></i><span>' + main + '</span><span class="sxc-sub">' + sub + '</span>';
        t.title = tx('tip');
    }
    function mountTag() {
        var rb = $('user-role-badge'); if (!rb || $('sx-conn-tag')) return;
        var t = document.createElement('button'); t.type = 'button'; t.id = 'sx-conn-tag';
        var w = document.createElement('span'); w.className = 'sx-rt';
        rb.parentNode.insertBefore(w, rb); w.appendChild(rb); w.appendChild(t);
        t.addEventListener('click', function () { try { if (window.__raykaOpenModeSheet) window.__raykaOpenModeSheet({ source: 'tag' }); } catch (e) {} });
        refreshTag();
    }
    function mountFanNote() {
        return; var m = document.querySelector('.sx-fan-main'); if (!m || m.querySelector('.sx-fan-lock')) return;
        var n = document.createElement('div'); n.className = 'sx-fan-lock'; n.textContent = tx('fanLock');
        m.insertBefore(n, m.firstChild);
    }
    var BN = {
        fa: { sms: '<b>حالت آفلاین فعال است:</b> اطلاعات از پیامک‌های بویه که روی همین گوشی دریافت می‌شود خوانده می‌شود.',
              esp: '<b>آفلاین · نزدیک بویه:</b> اتصال مستقیم به وای‌فای بویه؛ داده‌ها لحظه‌ای است.',
              btn: 'آفلاین', desc: 'آنلاین: اطلاعات از سرور. آفلاین: نزدیک بویه (وای‌فای مستقیم) یا دور از بویه (پیامک بویه).' },
        en: { sms: '<b>Offline mode:</b> data is read from the buoy SMS received on this phone.',
              esp: '<b>Offline · near the buoy:</b> connected directly to the buoy Wi-Fi; data is live.',
              btn: 'Offline', desc: 'Online: data from the server. Offline: near the buoy (direct Wi-Fi) or far from it (buoy SMS).' },
        ar: { sms: '<b>وضع عدم الاتصال:</b> تُقرأ البيانات من رسائل العوامة المستلمة على هذا الهاتف.',
              esp: '<b>دون اتصال · قرب العوامة:</b> اتصال مباشر بواي فاي العوامة؛ البيانات لحظية.',
              btn: 'دون اتصال', desc: 'متصل: البيانات من الخادم. دون اتصال: قرب العوامة (واي فاي مباشر) أو بعيداً عنها (رسائل العوامة).' }
    };
    if (window.__RAYKA_WEB) {   // نسخهٔ وب (آیفون/ویندوز/مک): پیامک روی این دستگاه نیست؛ داده‌های ذخیره‌شده نمایش داده می‌شود
        BN.fa.sms = '<b>حالت آفلاین:</b> آخرین داده‌های ذخیره‌شده روی این دستگاه نمایش داده می‌شود. (دریافت پیامک در مرورگر ممکن نیست.)';
        BN.en.sms = '<b>Offline mode:</b> showing the last data saved on this device. (Browsers cannot receive SMS.)';
        BN.ar.sms = '<b>وضع عدم الاتصال:</b> تُعرض آخر البيانات المحفوظة على هذا الجهاز. (لا يمكن للمتصفح استقبال الرسائل.)';
    }
    function fixTexts() {
        var t = BN[lang()] || BN.fa, m = window.__connMode;
        var b = $('txt-offline-banner'); if (b && m !== 'online') { var h = m === 'esp' ? t.esp : t.sms; if (b.innerHTML !== h) b.innerHTML = h; }
        var ob = $('txt-mode-offline-btn'); if (ob && ob.textContent !== t.btn) ob.textContent = t.btn;
        var d = $('txt-connmode-desc'); if (d && d.textContent !== t.desc) d.textContent = t.desc;
        var u = $('local-server-url'); if (u) { var w = u.closest('.mt-3'); if (w && w.style.display !== 'none') w.style.display = 'none'; }
    }
    function boot() {
        window.__setConnMode(window.__connMode);
        mountTag();
        setInterval(function () { mountTag(); mountFanNote(); refreshTag(); fixTexts(); }, 1500);
        window.addEventListener('sx-lang', refreshTag);
    }
    if (document.readyState === 'complete') boot(); else window.addEventListener('load', boot);
})();
