/* ==== web-native.js ==== */
// ============================================================================
//  web-native.js — پل اختصاصی نسخهٔ PWA v3.0 (آیفون / ویندوز / مک)
//  • حفظ کامل بویه‌های ثبت‌شده در حالت آفلاین (بدون ساخت بویه جدید یا خطای در دسترس نبودن)
//  • ارسال فرمان آفلاین روی آیفون: باز کردن فوری اپ Messages روی سیم‌کارت همان بویه با متن آماده (کاربر فقط ارسال را می‌زند)
//  • خواندن پیامک برای ۱ تا ۱۰۰+ بویه با سیم‌کارت‌های مختلف (آنلاین و آفلاین) با یک شورت‌کات واحد
//  • پنجرهٔ راه‌اندازی یک‌بارهٔ شورت‌کات در اولین ورود آیفون + دکمهٔ مستقیم ساخت/نصب شورت‌کات
// ============================================================================
(function () {
    'use strict';
    if (window.RaykaNative) return;

    var P = 'rayka_f_',
        CK = 'rayka_web_cache_v1',
        DIRTY = 'rayka_web_dirty',
        CMDS = 'rayka_web_cmds',
        INBOX = 'rayka_web_inbox_v1',
        OUTBOX = 'rayka_web_outbox_v1',
        SC_NAME_KEY = 'rayka_ios_sc_read',
        SC_URL_KEY = 'rayka_ios_sc_icloud_url',
        SC_DONE_KEY = 'rayka_ios_sc_setup_done_v1';

    var origVibrate = (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function')
        ? navigator.vibrate.bind(navigator) : null;
    var origAnchorClick = (typeof HTMLAnchorElement !== 'undefined' && HTMLAnchorElement.prototype.click)
        ? HTMLAnchorElement.prototype.click : null;

    function lg(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function ls(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
    function jp(s, d) { try { var v = JSON.parse(s); return v == null ? d : v; } catch (e) { return d; } }
    function isIOS() {
        try { return /iP(hone|ad|od)/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
        catch (e) { return false; }
    }
    function lang() { try { return typeof currentLang === 'function' ? currentLang() : (document.documentElement.lang || 'fa'); } catch (e) { return 'fa'; } }
    function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function toast(m, k) { try { if (typeof sxToast === 'function') sxToast(m, k || 'ok'); } catch (e) {} }
    function siteBase() {
        var u = (location.origin && location.origin !== 'null') ? (location.origin + location.pathname) : ((window.RAYKA_CFG && window.RAYKA_CFG.SITE_URL) || 'https://sayra-buoy.amirsh00.ir/');
        return u.replace(/\/?$/, '/');
    }
    function getReadShortcutName() {
        var cfg = (window.RAYKA_CFG && window.RAYKA_CFG.IOS_SHORTCUT_NAME) || 'SAYRA-SMS';
        return (lg(SC_NAME_KEY) || cfg).trim() || 'SAYRA-SMS';
    }
    function setReadShortcutName(n) { var v = String(n || '').trim() || 'SAYRA-SMS'; ls(SC_NAME_KEY, v); return v; }
    function getShortcutInstallUrl() {
        var v = (lg(SC_URL_KEY) || (window.RAYKA_CFG && window.RAYKA_CFG.IOS_SHORTCUT_URL) || '').trim();
        return /^https:\/\/(www\.)?icloud\.com\/shortcuts\/[A-Za-z0-9_-]+/i.test(v) ? v : '';
    }
    function setShortcutInstallUrl(u) {
        var v = String(u || '').trim();
        if (!v) { ls(SC_URL_KEY, ''); return ''; }
        if (!/^https:\/\/(www\.)?icloud\.com\/shortcuts\/[A-Za-z0-9_-]+/i.test(v)) return null;
        ls(SC_URL_KEY, v);
        return v;
    }

    window.__RAYKA_WEB = true;

    // ------------------------------------------------------------------ حافظهٔ داده (بویه‌های ثبت‌شده + تله‌متری + هشدارها)
    var cache = jp(lg(CK), { buoys: [], telemetry: [], alerts: [], owner_id: '', at: 0 });
    if (!Array.isArray(cache.buoys)) cache.buoys = [];
    if (!Array.isArray(cache.telemetry)) cache.telemetry = [];
    if (!Array.isArray(cache.alerts)) cache.alerts = [];

    function saveCache() {
        var tries = 0;
        while (!ls(CK, JSON.stringify(cache)) && tries++ < 6) {
            cache.telemetry = cache.telemetry.slice(Math.floor(cache.telemetry.length / 3));
        }
    }

    function snapshotLiveFleetToCache() {
        try {
            if (typeof buoysFleet === 'undefined' || !Array.isArray(buoysFleet) || !buoysFleet.length) return;
            var owner = (typeof currentUser !== 'undefined' && currentUser) ? (currentUser.role === 'host' ? currentUser.uid : currentUser.hostUid) : (cache.owner_id || 'local');
            var byId = {};
            (cache.buoys || []).forEach(function (r) { if (r && r.id) byId[r.id] = r; });
            var merged = buoysFleet.map(function (b) {
                var old = byId[b.id] || {};
                var sim = normDigits(b.simNumber || old.sim_number || (b.meta && b.meta.buoySim) || lg('rayka_sim_' + b.id) || '');
                return Object.assign({}, old, {
                    id: b.id,
                    owner_id: old.owner_id || b.ownerId || owner,
                    name: b.name || old.name || b.id,
                    location_name: b.locationName || old.location_name || '—',
                    lat: b.lat != null ? b.lat : (old.lat != null ? old.lat : 0),
                    lon: b.lon != null ? b.lon : (old.lon != null ? old.lon : 0),
                    meta: Object.assign({}, old.meta || {}, b.meta || {}, sim ? { buoySim: sim } : {}),
                    pair_status: b.pairStatus || old.pair_status || 'connected',
                    pair_error: b.pairError || old.pair_error || null,
                    relay_phone: b.relayPhone || old.relay_phone || null,
                    sim_number: sim || old.sim_number || ''
                });
            });
            cache.buoys = merged;
            if (owner) cache.owner_id = owner;
            cache.at = Date.now();
            saveCache();
        } catch (e) {}
    }

    function pull() {
        if (typeof sb === 'undefined' || !sb || !sb.from || navigator.onLine === false) return;
        if (window.__connMode && window.__connMode !== 'online') return;
        var uid = (typeof currentUser !== 'undefined' && currentUser && currentUser.uid) || '';
        if (!uid) return;
        Promise.resolve(sb.from('buoys').select('*')).then(function (r) {
            if (!r || r.error || !Array.isArray(r.data) || !r.data.length) return;
            // حفظ شماره سیم‌کارت ذخیره‌شده محلی اگر در ردیف سرور خالی باشد
            var oldById = {};
            cache.buoys.forEach(function (x) { if (x && x.id) oldById[x.id] = x; });
            cache.buoys = r.data.map(function (row) {
                var o = oldById[row.id] || {};
                var sim = normDigits(row.sim_number || (row.meta && row.meta.buoySim) || o.sim_number || lg('rayka_sim_' + row.id) || '');
                if (sim) {
                    row = Object.assign({}, row, { sim_number: sim, meta: Object.assign({}, row.meta || {}, { buoySim: sim }) });
                    ls('rayka_sim_' + row.id, sim);
                }
                return row;
            });
            cache.owner_id = uid; cache.at = Date.now();
            var ids = r.data.map(function (b) { return b.id; }), all = [];
            var jobs = ids.map(function (id) {
                return Promise.resolve(sb.from('telemetry').select('*').eq('buoy_id', id).order('device_ts', { ascending: false }).limit(400)).then(function (t) {
                    if (t && !t.error && Array.isArray(t.data)) all = all.concat(t.data);
                }).catch(function () {});
            });
            jobs.push(Promise.resolve(sb.from('buoy_alerts').select('*').order('created_at', { ascending: false }).limit(100)).then(function (a) {
                if (a && !a.error && Array.isArray(a.data)) cache.alerts = a.data;
            }).catch(function () {}));
            return Promise.all(jobs).then(function () {
                if (all.length) {
                    var seen = {}, merged = [];
                    all.concat(cache.telemetry).forEach(function (row) {
                        if (!row || !row.buoy_id) return;
                        var key = row.buoy_id + '|' + (row.device_ts || row.created_at || row.id);
                        if (!seen[key]) { seen[key] = 1; merged.push(row); }
                    });
                    merged.sort(function (a, b) {
                        return String(a.device_ts || a.created_at || '').localeCompare(String(b.device_ts || b.created_at || ''));
                    });
                    cache.telemetry = merged.slice(-1500);
                }
                saveCache();
            });
        }).catch(function () {});
    }
    setInterval(pull, 90000);
    setTimeout(pull, 3000);
    window.addEventListener('online', function () { setTimeout(pull, 1500); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) setTimeout(pull, 1200); });

    // ------------------------------------------------------------------ پارسر دقیق پیامک (پشتیبانی از ۱ تا ۱۰۰+ بویه)
    var LOW_BAT_V = 6.0;
    var FUTURE_TOLERANCE_MS = 10 * 60 * 1000;
    var SEQ_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var PHONE_RE = /^\+?[0-9]{10,15}$/;

    function normDigits(s) {
        return String(s == null ? '' : s)
            .replace(/[۰-۹]/g, function (d) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); })
            .replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); })
            .replace(/[\s\-]/g, '');
    }
    function cleanPhone(v) {
        var p = normDigits(v);
        return PHONE_RE.test(p) ? p : null;
    }
    function last10(phone) {
        var d = normDigits(phone).replace(/\D/g, '');
        return d.length >= 10 ? d.slice(-10) : d;
    }
    function numVal(s) {
        if (s === undefined || s === null || s === '') return null;
        var n = parseFloat(String(s).replace(/[^\d.\-]/g, ''));
        return isNaN(n) ? null : n;
    }
    function flagVal(s) {
        if (s === undefined || s === null || s === '') return null;
        var u = String(s).trim().toUpperCase();
        if (u === '1' || u === 'ON' || u === 'TRUE' || u === 'YES') return true;
        if (u === '0' || u === 'OFF' || u === 'FALSE' || u === 'NO') return false;
        return null;
    }
    function sktVal(s) {
        if (s === undefined || s === null || s === '') return null;
        var f = flagVal(s);
        if (f !== null) return f;
        var n = parseInt(String(s).trim(), 10);
        return isNaN(n) ? null : n !== 0;
    }
    function allKnownBuoys() {
        var out = [], seen = {};
        var src = ((typeof buoysFleet !== 'undefined' && Array.isArray(buoysFleet)) ? buoysFleet : []).concat(cache.buoys || []);
        src.forEach(function (b) {
            if (b && b.id && !seen[b.id]) { seen[b.id] = 1; out.push(b); }
        });
        return out;
    }
    function findBuoyByPhone(senderPhone) {
        var s10 = last10(senderPhone);
        if (!s10 || s10.length < 10) return null;
        var list = allKnownBuoys();
        for (var i = 0; i < list.length; i++) {
            var b = list[i];
            var sim = b.sim_number || b.simNumber || (b.meta && b.meta.buoySim) || lg('rayka_sim_' + b.id) || '';
            if (last10(sim) === s10) return b.id;
        }
        return null;
    }
    function resolveBuoyId(rawId, senderPhone) {
        var up = String(rawId || '').trim().toUpperCase();
        var list = allKnownBuoys();
        var i, b;
        if (up) {
            // ۱) تطبیق دقیق (مثل RAYKA-01 یا RAYKA-100)
            for (i = 0; i < list.length; i++) {
                b = list[i];
                if (b.id.toUpperCase() === up) return b.id;
            }
            // ۱.۵) تطبیق بدون پیشوند RAYKA-/SAYRA- و بدون حساسیت به _ و - (582134-014 ← RAYKA-582134-014)
            var normId = function (s) { return String(s || '').toUpperCase().replace(/[\s_]+/g, '-').replace(/^(RAYKA|SAYRA)-?/, ''); };
            var nUp = normId(up);
            if (nUp) {
                for (i = 0; i < list.length; i++) { if (normId(list[i].id) === nUp) return list[i].id; }
                if (nUp.length >= 3 && !/^\d+$/.test(nUp)) {
                    var hits = list.filter(function (x) { var nb = normId(x.id); return nb.length > nUp.length && nb.slice(-nUp.length - 1) === '-' + nUp; });
                    if (hits.length === 1) return hits[0].id;
                }
            }
            // ۲) تطبیق با شمارهٔ عددی (1 -> 01 -> RAYKA-01، یا 47 -> RAYKA-47، یا 100 -> RAYKA-100)
            if (/^\d+$/.test(up)) {
                var nInt = parseInt(up, 10);
                var pad2 = nInt < 10 ? ('0' + nInt) : String(nInt);
                for (i = 0; i < list.length; i++) {
                    b = list[i];
                    var bid = b.id.toUpperCase();
                    if (bid === 'RAYKA-' + pad2 || bid === 'RAYKA-' + up || bid === 'SAYRA-' + pad2 || bid === 'SAYRA-' + up) return b.id;
                    var tail = bid.match(/(\d+)$/);
                    if (tail && parseInt(tail[1], 10) === nInt) return b.id;
                }
                return 'RAYKA-' + pad2;
            }
            // ۳) تطبیق پسوند یا پارت‌نامبر
            for (i = 0; i < list.length; i++) {
                b = list[i];
                if (b.partNumber && String(b.partNumber).toUpperCase() === up) return b.id;
            }
            return up;
        }
        // ۴) اگر ID نبود، از شماره سیم‌کارت فرستنده (در صورت ارسال از شورت‌کات) تشخیص بده
        var byPh = findBuoyByPhone(senderPhone);
        if (byPh) return byPh;
        return '';
    }
    function fallbackBuoyId() {
        try { if (typeof appState !== 'undefined' && appState && appState.buoyId) return appState.buoyId; } catch (e) {}
        if (cache.buoys && cache.buoys.length) return cache.buoys[0].id;
        try { if (typeof buoysFleet !== 'undefined' && buoysFleet.length) return buoysFleet[0].id; } catch (e) {}
        return '';
    }
    function parseSms(raw, senderPhone) {
        if (!raw || typeof raw !== 'string') return null;
        var trimmed = raw.replace(/§/g, '_').trim();
        var m = trimmed.match(/RA[IY]KA:[^\r\n]*/i);
        var hasPrefix = !!m;
        var line = m ? m[0].trim() : trimmed;
        var body = line.replace(/^RA[IY]KA:/i, '');
        var kv = {};
        body.split(',').forEach(function (part) {
            var idx = part.indexOf('=');
            if (idx === -1) return;
            kv[part.slice(0, idx).trim().toUpperCase()] = part.slice(idx + 1).trim();
        });
        var id = resolveBuoyId(kv.ID || '', senderPhone);
        if (!id && hasPrefix && (kv.WIFI !== undefined || kv.DASH !== undefined || kv.AP !== undefined || kv.DISP !== undefined || kv.DISPLAY !== undefined || kv.SKT !== undefined || kv.RS485 !== undefined || kv.ROBOT !== undefined || kv.PWR !== undefined || kv.POWER !== undefined || kv.FAN !== undefined || kv.MISSION !== undefined || kv.INT !== undefined || kv.RELAYS !== undefined || kv.ACK !== undefined || kv.NACK !== undefined || kv.ALERT !== undefined)) {
            id = fallbackBuoyId();
        }
        if (!id) return null;
        return {
            id: id,
            pair: (kv.PAIR || '').trim().toUpperCase(),
            ack: (kv.ACK || '').trim().toUpperCase(),
            nack: (kv.NACK || '').trim().toUpperCase(),
            alert: (kv.ALERT || '').trim().toUpperCase(),
            kv: kv,
            raw: line
        };
    }
    function parseTs10(s) {
        if (!s || !/^\d{10}$/.test(String(s).trim())) return null;
        var t = String(s).trim();
        var ms = Date.UTC(2000 + parseInt(t.slice(0, 2), 10), parseInt(t.slice(2, 4), 10) - 1, parseInt(t.slice(4, 6), 10), parseInt(t.slice(6, 8), 10), parseInt(t.slice(8, 10), 10), 0);
        return isNaN(ms) ? null : new Date(ms).toISOString();
    }
    function extractStatePatch(p) {
        var kv = p.kv || {}, patch = {}, changed = [];
        var wv = flagVal(kv.WIFI !== undefined ? kv.WIFI : (kv.DASH !== undefined ? kv.DASH : kv.AP));
        if (wv !== null) { patch.wifi = wv; changed.push({ k: 'wifi', v: wv }); }
        var dv = flagVal(kv.DISP !== undefined ? kv.DISP : kv.DISPLAY);
        if (dv !== null) { patch.display = dv; changed.push({ k: 'display', v: dv }); }
        var sv = sktVal(kv.SKT !== undefined ? kv.SKT : kv.RS485);
        if (sv !== null) { patch.rs485 = sv; changed.push({ k: 'rs485', v: sv }); }
        var rv = flagVal(kv.ROBOT !== undefined ? kv.ROBOT : (kv.PWR !== undefined ? kv.PWR : (kv.POWER !== undefined ? kv.POWER : kv.OP)));
        if (rv !== null) { patch.robot = rv; changed.push({ k: 'robot', v: rv }); }
        if (kv.FAN && /^\d+:\d+:\d+:\d+:\d+$/.test(kv.FAN.trim())) {
            var fp = kv.FAN.trim().split(':').map(function (x) { return parseInt(x, 10); });
            patch.fan = { m: fp[0] ? 1 : 0, a: fp[1] ? 1 : 0, p: Math.max(0, Math.min(100, fp[2] | 0)), l: Math.max(1, Math.min(3, fp[3] | 0)), on: fp[4] ? 1 : 0 };
            changed.push({ k: 'fan', v: patch.fan });
        }
        if (kv.FANM !== undefined || kv.FANA !== undefined || kv.FANP !== undefined || kv.FANL !== undefined || kv.FANON !== undefined) {
            var _i = function (v, d) { var n = parseInt(String(v == null ? '' : v).replace(/[^\d]/g, ''), 10); return isFinite(n) ? n : d; };
            patch.fan = { m: _i(kv.FANM, 0) ? 1 : 0, a: _i(kv.FANA, 1) ? 1 : 0, p: Math.max(0, Math.min(100, _i(kv.FANP, 70))), l: Math.max(1, Math.min(3, _i(kv.FANL, 2))), on: _i(kv.FANON, 0) ? 1 : 0 };
            changed.push({ k: 'fan', v: patch.fan });
        }
        if (kv.INT !== undefined && kv.INT !== '') {
            var iv = parseInt(String(kv.INT).replace(/[^\d]/g, ''), 10);
            if (isFinite(iv) && iv >= 30 && iv <= 604800) { patch.intervalSeconds = iv; changed.push({ k: 'interval', v: iv }); }
        }
        var mv = flagVal(kv.MISSION);
        if (mv !== null) { patch.missionOn = mv; changed.push({ k: 'mission', v: mv }); }
        var msIso = parseTs10(kv.START), meIso = parseTs10(kv.END);
        if (msIso) patch.missionStart = msIso;
        if (meIso) patch.missionEnd = meIso;
        if (kv.RELAYS) {
            var rlist = kv.RELAYS.split(/[;|]/).map(cleanPhone).filter(Boolean);
            if (rlist.length) { patch.recipients = rlist; patch.mainIdx = 0; patch.relayPhone = rlist[0]; changed.push({ k: 'relays', v: rlist }); }
        }
        return changed.length ? { patch: patch, changed: changed } : null;
    }
    function applyLivePatchToUi(buoyId, patch, syncOnline) {
        if (!patch || !buoyId) return;
        try {
            if (typeof buoysFleet !== 'undefined' && Array.isArray(buoysFleet)) {
                var b = buoysFleet.find(function (x) { return x.id === buoyId; });
                if (b) {
                    b.meta = Object.assign({}, b.meta || {}, patch);
                    if (typeof patch.relayPhone === 'string') b.relayPhone = patch.relayPhone;
                    if ('display' in patch) b.display = patch.display;
                    if ('rs485' in patch) b.rs485 = patch.rs485;
                    if ('wifi' in patch) b.wifi = patch.wifi;
                    if (patch.fan) { window.__fanOpt = window.__fanOpt || {}; window.__fanOpt[b.id] = patch.fan; }
                    try { localStorage.setItem('sayra_meta_' + b.id, JSON.stringify(b.meta)); } catch (e) {}
                    if (typeof appState !== 'undefined' && b.id === appState.buoyId) {
                        if (typeof applyBuoyConfigToApp === 'function') applyBuoyConfigToApp(b);
                        if (typeof syncSwitchesFromBuoy === 'function') syncSwitchesFromBuoy(b);
                        if ('wifi' in patch) {
                            var wt = document.getElementById('wifiToggle');
                            if (wt) wt.checked = !!patch.wifi;
                        }
                    }
                    // در حالت آنلاین نیز وضعیت کلیدها را با Supabase همگام کن
                    if (syncOnline && navigator.onLine && (!window.__connMode || window.__connMode === 'online') && typeof saveBuoyMeta === 'function') {
                        try { saveBuoyMeta(b); } catch (e) {}
                    }
                }
            }
            if (patch.fan) {
                try { window.dispatchEvent(new Event('esp-settings')); } catch (e) {}
            }
        } catch (e) {}
    }
    function formatStateSummary(buoyId, changes) {
        if (!changes || !changes.length) return '';
        var l = lang();
        var L = {
            fa: { wifi: 'وای‌فای', display: 'نمایشگر', rs485: 'سوکت RS485', robot: 'بویه', fan: 'فن', interval: 'بازه ارسال', mission: 'ماموریت', relays: 'شماره‌ها', on: 'روشن', off: 'خاموش', upd: 'به‌روز شد' },
            en: { wifi: 'Wi-Fi', display: 'Display', rs485: 'RS485', robot: 'Buoy', fan: 'Fan', interval: 'Interval', mission: 'Mission', relays: 'Numbers', on: 'ON', off: 'OFF', upd: 'updated' },
            ar: { wifi: 'الواي فاي', display: 'الشاشة', rs485: 'مقبس RS485', robot: 'العوامة', fan: 'المروحة', interval: 'الفترة', mission: 'المهمة', relays: 'الأرقام', on: 'تشغيل', off: 'إيقاف', upd: 'تم التحديث' }
        }[l] || {};
        var b = findBuoy(buoyId);
        var prefix = (b && b.name ? (b.name + ' (' + buoyId + '): ') : (buoyId ? buoyId + ': ' : ''));
        return prefix + changes.map(function (c) {
            var nm = L[c.k] || c.k;
            if (typeof c.v === 'boolean') return nm + ' ' + (c.v ? L.on : L.off);
            return nm + ' ' + L.upd;
        }).join(' · ');
    }
    function deviceTsMs(kv, receivedAtMs) {
        var ts = kv && kv.TS;
        if (ts && /^\d{10}$/.test(ts)) {
            var yy = 2000 + parseInt(ts.slice(0, 2), 10),
                mo = parseInt(ts.slice(2, 4), 10) - 1,
                dd = parseInt(ts.slice(4, 6), 10),
                hh = parseInt(ts.slice(6, 8), 10),
                mi = parseInt(ts.slice(8, 10), 10);
            var cand = Date.UTC(yy, mo, dd, hh, mi, 0);
            if (!isNaN(cand) && cand <= receivedAtMs + FUTURE_TOLERANCE_MS) return cand;
        }
        return receivedAtMs;
    }
    function telemetryRowFromParsed(p, receivedAtMs, rowId) {
        var kv = p.kv;
        var lat = numVal(kv.LAT), bat = numVal(kv.BAT);
        if (lat === null && bat === null) return null;
        var dms = deviceTsMs(kv, receivedAtMs);
        return {
            id: rowId,
            buoy_id: p.id,
            lat: lat,
            lon: numVal(kv.LON),
            alt: numVal(kv.ALT),
            battery_voltage: bat,
            solar_voltage: numVal(kv.SOLAR),
            current_ma: numVal(kv.CURR),
            temp_ext: numVal(kv.TEMP_EXT),
            hum_int: numVal(kv.HUM_INT),
            leak: flagVal(kv.LEAK),
            skt: kv.SKT !== undefined && kv.SKT !== '' ? parseInt(kv.SKT, 10) : null,
            op: kv.OP !== undefined && kv.OP !== '' ? parseInt(kv.OP, 10) : null,
            gps_fix: kv.GPS_FIX || null,
            rssi: numVal(kv.RSSI),
            device_ts: new Date(dms).toISOString(),
            raw_sms: p.raw,
            source: 'pwa_sms',
            created_at: new Date(receivedAtMs).toISOString()
        };
    }
    function detectAlerts(p) {
        var out = [];
        function hasK(k) { return out.some(function (x) { return x.kind === k; }); }
        if (p.alert === 'LEAK') out.push({ kind: 'leak', explicit: true });
        if (p.alert === 'BATT' || p.alert === 'BATTERY' || p.alert === 'LOWBAT' || p.alert === 'LOW_BAT') out.push({ kind: 'battery', explicit: true });
        if (flagVal(p.kv.LEAK) === true && !hasK('leak')) out.push({ kind: 'leak', explicit: false });
        var v = numVal(p.kv.BAT);
        if (v !== null && v > 0 && v < LOW_BAT_V && !hasK('battery')) out.push({ kind: 'battery', explicit: false });
        return out;
    }

    // ------------------------------------------------------------------ ساخت فرمان پیامکی آفلاین + باز کردن مستقیم اپ Messages
    function newSeq() {
        var out = '', i;
        var arr = new Uint8Array(5);
        try { crypto.getRandomValues(arr); } catch (e) { for (i = 0; i < 5; i++) arr[i] = Math.floor(Math.random() * 256); }
        for (i = 0; i < 5; i++) out += SEQ_CHARS[arr[i] % SEQ_CHARS.length];
        return out;
    }
    function tsOfIso(iso) {
        var d = new Date(iso);
        if (isNaN(d.getTime())) return null;
        var z = function (n) { return (n < 10 ? '0' : '') + n; };
        return z(d.getUTCFullYear() % 100) + z(d.getUTCMonth() + 1) + z(d.getUTCDate()) + z(d.getUTCHours()) + z(d.getUTCMinutes());
    }
    function buildSmsHref(phone, message) {
        var sep = isIOS() ? '&' : '?';
        return 'sms:' + String(phone == null ? '' : phone).replace(/[^\d+]/g, '') + sep + 'body=' + encodeURIComponent(message);
    }
    function openNativeSms(phone, message) {
        if (!phone || !message) return false;
        try {
            var href = buildSmsHref(phone, message);
            var a = document.createElement('a');
            a.href = href;
            a.style.display = 'none';
            document.body.appendChild(a);
            if (origAnchorClick) origAnchorClick.call(a); else a.click();
            setTimeout(function () { try { a.remove(); } catch (e) {} }, 300);
            return true;
        } catch (e) {
            try { location.href = buildSmsHref(phone, message); return true; } catch (x) { return false; }
        }
    }
    function buildReadShortcutHref(name) {
        return 'shortcuts://run-shortcut?name=' + encodeURIComponent(name || getReadShortcutName());
    }
    function mergeBuoyMeta(buoyId, patch) {
        if (!patch || typeof patch !== 'object') return;
        cache.buoys = cache.buoys.map(function (b) {
            if (b.id !== buoyId) return b;
            var nm = Object.assign({}, b.meta || {}, patch);
            var nb = Object.assign({}, b, { meta: nm });
            if (typeof patch.relayPhone === 'string') nb.relay_phone = patch.relayPhone;
            if (typeof patch.buoySim === 'string' && patch.buoySim) nb.sim_number = patch.buoySim;
            return nb;
        });
        var d = jp(lg(DIRTY), []);
        d.push({ id: buoyId, patch: { meta: patch }, at: Date.now() });
        ls(DIRTY, JSON.stringify(d.slice(-60)));
        saveCache();
    }
    function findBuoy(buoyId) {
        var i;
        if (typeof buoysFleet !== 'undefined' && Array.isArray(buoysFleet)) {
            for (i = 0; i < buoysFleet.length; i++) if (buoysFleet[i].id === buoyId) return buoysFleet[i];
        }
        for (i = 0; i < cache.buoys.length; i++) if (cache.buoys[i].id === buoyId) return cache.buoys[i];
        return null;
    }
    function getBuoySim(buoy) {
        if (!buoy) return '';
        var cRow = null;
        for (var i = 0; i < cache.buoys.length; i++) if (cache.buoys[i].id === buoy.id) { cRow = cache.buoys[i]; break; }
        return normDigits(
            buoy.sim_number || buoy.simNumber ||
            (buoy.meta && buoy.meta.buoySim) ||
            (cRow && (cRow.sim_number || (cRow.meta && cRow.meta.buoySim))) ||
            lg('rayka_sim_' + buoy.id) || ''
        );
    }
    function saveBuoySim(buoyId, sim) {
        var clean = cleanPhone(sim);
        if (!clean || !buoyId) return null;
        ls('rayka_sim_' + buoyId, clean);
        mergeBuoyMeta(buoyId, { buoySim: clean });
        try {
            if (typeof buoysFleet !== 'undefined' && Array.isArray(buoysFleet)) {
                var b = buoysFleet.find(function (x) { return x.id === buoyId; });
                if (b) { b.simNumber = clean; b.meta = Object.assign({}, b.meta || {}, { buoySim: clean }); }
            }
        } catch (e) {}
        return clean;
    }

    // ------------------------------------------------------------------ ساخت، تأیید ۳ دکمه‌ای و صف ارسال گروهی فرمان‌های آفلاین
    var CMDT = {
        fa: {
            askT: 'تأیید فرمان آفلاین',
            askD: 'می‌خواهید همین الان پیامک این فرمان باز شود یا به صف ارسال گروهی اضافه شود تا چند فرمان را یکجا بفرستید؟',
            btnSendNow: 'تأیید فرمان',
            btnAdd: 'افزودن فرمان',
            btnCancel: 'لغو',
            inQueueHint: 'هم‌اکنون {n} فرمان در صف ارسال این بویه است.',
            addedToast: 'به صف فرمان‌های آفلاین اضافه شد ({n} فرمان)',
            batchTitle: 'صف فرمان‌های آفلاین ({n})',
            batchSub: 'می‌توانید کلیدهای دیگر را هم بزنید؛ در پایان «ارسال» را لمس کنید تا همه با یک پیامک آماده شوند.',
            batchSend: 'ارسال',
            batchCancel: 'لغو',
            batchCancelled: 'صف فرمان‌های آفلاین لغو شد.',
            batchSplit: 'بستهٔ ۱ از {tot} در Messages باز شد؛ بعد از ارسال، دکمهٔ بستهٔ بعدی را بزنید.',
            nextChunk: 'ارسال بستهٔ بعدی ({i}/{tot})',
            on: 'روشن', off: 'خاموش',
            robot: 'برق ربات', display: 'نمایشگر', rs485: 'سوکت RS485', wifi: 'وای‌فای',
            fan: 'فن', fanAuto: 'خودکار', fanMan: 'دستی',
            telem: 'تله‌متری آنی', interval: 'بازه ارسال', mission: 'مأموریت', relays: 'شماره‌های پیامک',
            sec: 'ثانیه', min: 'دقیقه', hr: 'ساعت'
        },
        en: {
            askT: 'Confirm Offline Command',
            askD: 'Send this command via SMS right now, or add it to the batch queue to send multiple commands in one SMS?',
            btnSendNow: 'Confirm & Send',
            btnAdd: 'Add Command',
            btnCancel: 'Cancel',
            inQueueHint: 'Currently {n} command(s) queued for this buoy.',
            addedToast: 'Added to offline command queue ({n})',
            batchTitle: 'Offline Command Queue ({n})',
            batchSub: 'You can tap more controls; tap Send when ready to open one combined SMS.',
            batchSend: 'Send',
            batchCancel: 'Cancel',
            batchCancelled: 'Offline command queue cancelled.',
            batchSplit: 'SMS part 1 of {tot} opened in Messages; tap next part after sending.',
            nextChunk: 'Send next SMS part ({i}/{tot})',
            on: 'ON', off: 'OFF',
            robot: 'Robot Power', display: 'Display', rs485: 'RS485 Socket', wifi: 'Wi-Fi',
            fan: 'Fan', fanAuto: 'Auto', fanMan: 'Manual',
            telem: 'Instant Telemetry', interval: 'Interval', mission: 'Mission', relays: 'SMS Numbers',
            sec: 's', min: 'min', hr: 'h'
        },
        ar: {
            askT: 'تأكيد الأمر دون اتصال',
            askD: 'هل تريد إرسال هذا الأمر الآن أم إضافته إلى قائمة الأوامر لإرسال عدة أوامر معاً في رسالة واحدة؟',
            btnSendNow: 'تأكيد الأمر',
            btnAdd: 'إضافة أمر',
            btnCancel: 'إلغاء',
            inQueueHint: 'يوجد حالياً {n} أمر في القائمة لهذه العوامة.',
            addedToast: 'تمت الإضافة إلى قائمة الأوامر ({n})',
            batchTitle: 'قائمة الأوامر دون اتصال ({n})',
            batchSub: 'يمكنك اختيار أزرار أخرى، وعند الانتهاء اضغط «إرسال» لفتح رسالة واحدة مجمّعة.',
            batchSend: 'إرسال',
            batchCancel: 'إلغاء',
            batchCancelled: 'تم إلغاء قائمة الأوامر.',
            batchSplit: 'تم فتح الرسالة 1 من {tot}؛ اضغط لإرسال الجزء التالي بعد الإرسال.',
            nextChunk: 'إرسال الجزء التالي ({i}/{tot})',
            on: 'تشغيل', off: 'إيقاف',
            robot: 'طاقة الروبوت', display: 'الشاشة', rs485: 'منفذ RS485', wifi: 'واي فاي',
            fan: 'المروحة', fanAuto: 'تلقائي', fanMan: 'يدوي',
            telem: 'تلمتري فوري', interval: 'فترة الإرسال', mission: 'المهمة', relays: 'أرقام الرسائل',
            sec: 'ث', min: 'د', hr: 'س'
        }
    };
    function cmdt(k) { return (CMDT[lang()] || CMDT.fa)[k]; }

    function fmtIntSec(sec) {
        if (sec >= 3600 && sec % 3600 === 0) return (sec / 3600) + ' ' + cmdt('hr');
        if (sec >= 60 && sec % 60 === 0) return (sec / 60) + ' ' + cmdt('min');
        return sec + ' ' + cmdt('sec');
    }

    function parseCommandSpec(body) {
        var buoyId = String((body && body.buoy_id) || fallbackBuoyId() || '').trim();
        var kind = String((body && body.kind) || '');
        if (!buoyId) return { err: [400, { error: 'buoy_id is required' }] };
        var buoy = findBuoy(buoyId);
        if (!buoy) {
            snapshotLiveFleetToCache();
            buoy = findBuoy(buoyId) || allKnownBuoys()[0] || null;
        }
        if (!buoy) return { err: [404, { error: 'Buoy not found' }] };

        var items = []; // [{ dedupKey, parts: [...], patch: {...}, label: '...' }]
        var b01 = function (v) { return v ? '1' : '0'; };

        if (kind === 'switch') {
            if (typeof body.display === 'boolean') {
                items.push({ dedupKey: 'disp', parts: ['DISP=' + b01(body.display)], patch: { display: body.display }, label: cmdt('display') + ': ' + cmdt(body.display ? 'on' : 'off') });
            }
            if (typeof body.rs485 === 'boolean') {
                items.push({ dedupKey: 'skt', parts: ['SKT=' + b01(body.rs485)], patch: { rs485: body.rs485 }, label: cmdt('rs485') + ': ' + cmdt(body.rs485 ? 'on' : 'off') });
            }
            if (typeof body.robot === 'boolean') {
                items.push({ dedupKey: 'robot', parts: ['ROBOT=' + b01(body.robot)], patch: { robot: body.robot }, label: cmdt('robot') + ': ' + cmdt(body.robot ? 'on' : 'off') });
            }
            if (!items.length) return { err: [200, { ok: false, state: 'bad_params' }] };
        } else if (kind === 'interval') {
            var sec = Math.round(Number(body.seconds));
            if (!isFinite(sec) || sec < 30 || sec > 604800) return { err: [200, { ok: false, state: 'bad_params' }] };
            items.push({ dedupKey: 'interval', parts: ['INT=' + sec], patch: { intervalSeconds: sec }, label: cmdt('interval') + ': ' + fmtIntSec(sec) });
        } else if (kind === 'mission') {
            var sTs = tsOfIso(body.start), eTs = tsOfIso(body.end);
            if (!sTs || !eTs || new Date(body.end) <= new Date(body.start)) return { err: [200, { ok: false, state: 'bad_params' }] };
            var on = !!body.on;
            items.push({
                dedupKey: 'mission',
                parts: ['MISSION=' + b01(on), 'START=' + sTs, 'END=' + eTs],
                patch: { missionOn: on, missionStart: new Date(body.start).toISOString(), missionEnd: new Date(body.end).toISOString() },
                label: cmdt('mission') + ': ' + cmdt(on ? 'on' : 'off')
            });
        } else if (kind === 'relays') {
            if (!Array.isArray(body.recipients)) return { err: [200, { ok: false, state: 'bad_params' }] };
            var list = [];
            for (var i = 0; i < body.recipients.length; i++) {
                var p = cleanPhone(body.recipients[i]);
                if (!p) return { err: [200, { ok: false, state: 'bad_params' }] };
                if (list.indexOf(p) === -1) list.push(p);
            }
            var mainIdx = parseInt(body.main_idx, 10);
            if (list.length < 1 || list.length > 8 || isNaN(mainIdx) || mainIdx < 0 || mainIdx >= list.length) {
                return { err: [200, { ok: false, state: 'bad_params' }] };
            }
            var main = list[mainIdx], ordered = [main];
            for (var j = 0; j < list.length; j++) if (j !== mainIdx) ordered.push(list[j]);
            items.push({
                dedupKey: 'relays',
                parts: ['RELAYS=' + ordered.join(';')],
                patch: { recipients: list, mainIdx: mainIdx, relayPhone: main },
                label: cmdt('relays') + ' (' + list.length + ')'
            });
        } else if (kind === 'fan') {
            var m = Math.max(0, Math.min(1, parseInt(body.m, 10) || 0));
            var a = Math.max(0, Math.min(1, body.a === undefined ? 1 : (parseInt(body.a, 10) || 0)));
            var pc = Math.max(0, Math.min(100, body.p === undefined ? 70 : (parseInt(body.p, 10) || 0)));
            var l = Math.max(1, Math.min(3, parseInt(body.l, 10) || 2));
            var fon = Math.max(0, Math.min(1, parseInt(body.on, 10) || 0));
            var flab = cmdt('fan') + ': ' + (fon ? (m ? (cmdt('fanMan') + ' ' + pc + '%') : cmdt('fanAuto')) : cmdt('off'));
            items.push({
                dedupKey: 'fan',
                parts: ['FANM=' + m, 'FANA=' + a, 'FANP=' + pc, 'FANL=' + l, 'FANON=' + fon],
                patch: { fan: { m: m, a: a, p: pc, l: l, on: fon } },
                label: flab
            });
        } else if (kind === 'wifi') {
            var won = body.on !== false;
            items.push({ dedupKey: 'wifi', parts: ['WIFI=' + b01(won)], patch: { wifi: won }, label: cmdt('wifi') + ': ' + cmdt(won ? 'on' : 'off') });
        } else if (kind === 'telem') {
            items.push({ dedupKey: 'telem', parts: ['TELEM=1'], patch: {}, label: cmdt('telem') });
        } else {
            return { err: [400, { error: 'Unknown kind' }] };
        }

        return { buoy: buoy, kind: kind, items: items };
    }

    function dispatchCommandItems(buoy, items, openMessagesNow) {
        // تقسیم هوشمند اگر طول پیامک از ۱۶۰ کاراکتر بیشتر شد (مثلاً همراه با لیست طولانی RELAYS)
        var chunks = [], curParts = [], curPatch = {}, curKeys = [];
        var prefixSample = 'RAYKA:SET,ID=' + buoy.id + ',SEQ=XXXX,';
        for (var i = 0; i < items.length; i++) {
            var it = items[i];
            var candidate = prefixSample + curParts.concat(it.parts).join(',');
            if (curParts.length > 0 && candidate.length > 160) {
                chunks.push({ parts: curParts, patch: curPatch, keys: curKeys });
                curParts = []; curPatch = {}; curKeys = [];
            }
            curParts = curParts.concat(it.parts);
            Object.assign(curPatch, it.patch || {});
            curKeys.push(it.dedupKey);
        }
        if (curParts.length) chunks.push({ parts: curParts, patch: curPatch, keys: curKeys });
        if (!chunks.length) return [200, { ok: false, state: 'bad_params' }];

        var sim = getBuoySim(buoy);
        var all = jp(lg(CMDS), []);
        var out = jp(lg(OUTBOX), []);
        var created = [];

        for (var c = 0; c < chunks.length; c++) {
            var ch = chunks[c];
            var seq = newSeq();
            var message = 'RAYKA:SET,ID=' + buoy.id + ',SEQ=' + seq + ',' + ch.parts.join(',');
            if (message.length > 160) return [200, { ok: false, state: 'too_long' }];
            var now = Date.now() + c, id = 'lc-' + now + '-' + seq;
            all.push({
                id: id, buoy_id: buoy.id, kind: 'set', phone: sim || '—', message: message,
                status: 'sent', error: null, cmd_key: ch.keys.join('+'), seq: seq,
                payload: { patch: ch.patch }, created_at: new Date(now).toISOString(), acked_at: null
            });
            out.unshift({ id: id, phone: sim || '—', body: message, fetchedAt: now, sentAt: now, mode: 'pwa_sms', status: 'SENT', seq: seq, buoy_id: buoy.id });
            created.push({ id: id, seq: seq, message: message, phone: sim, keys: ch.keys });
        }
        ls(CMDS, JSON.stringify(all.slice(-100)));
        ls(OUTBOX, JSON.stringify(out.slice(0, 150)));

        var first = created[0];
        var extras = created.slice(1);
        if (sim) {
            if (openMessagesNow !== false) openNativeSms(sim, first.message);
            showSmsComposerSheet(sim, first.message, first.seq, buoy.id, false, extras);
            if (extras.length) toast(cmdt('batchSplit').replace('{tot}', String(created.length)), 'ok');
        } else {
            showSmsComposerSheet('', first.message, first.seq, buoy.id, true, extras);
        }
        return [200, { ok: true, state: 'queued', command_id: first.id, seq: first.seq, sms_phone: sim, sms_body: first.message, count: created.length, chunks: created }];
    }

    // ---- صف فرمان‌های آفلاین و نوتیفیکیشن شناور بالای صفحه (دقیقاً هم‌شکل #sxu-toasts)
    var batchQueue = { buoy: null, items: [] };
    var batchEl = null;
    var bqMini = false;
    var BQT = {
        fa: { title: 'فرمان‌های در صف', sub: 'فرمان بعدی را بزنید؛ در پایان «ارسال» را لمس کنید.', add: 'فرمان جدید' },
        en: { title: 'Queued commands', sub: 'Add more commands; tap “Send” when done.', add: 'New command' },
        ar: { title: 'الأوامر في القائمة', sub: 'أضف أوامر أخرى؛ ثم اضغط «إرسال» عند الانتهاء.', add: 'أمر جديد' }
    };
    function bqt(k) { return (BQT[lang()] || BQT.fa)[k]; }

    function ensureToastHost() {
        try { if (typeof window.__sxuEnsureHost === 'function') return window.__sxuEnsureHost(); } catch (e) {}
        var h = document.getElementById('sxu-toasts');
        if (!h) { h = document.createElement('div'); h.id = 'sxu-toasts'; document.body.appendChild(h); }
        return h;
    }

    function resolveGroup(g, resp) { if (g && !g.done && typeof g.cb === 'function') { g.done = true; try { g.cb(resp); } catch (e) {} } }
    function dropItem(it, resp) {
        var g = it && it.group; if (!g) return;
        g.left--; if (g.left <= 0) resolveGroup(g, resp || [200, { ok: true, state: 'cancelled' }]);
    }
    function clearBatchQueue(silent, cancelPending) {
        if (cancelPending) batchQueue.items.forEach(function (it) { dropItem(it); });
        batchQueue = { buoy: null, items: [] };
        if (batchEl) {
            var el = batchEl; batchEl = null;
            el.classList.remove('open'); el.classList.add('gone');
            setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 350);
        }
        if (!silent) toast(cmdt('batchCancelled'), 'ok');
    }

    // cb = پاسخی که صفحه منتظرش است. تا زمان «ارسال» پاسخ نمی‌دهیم تا کلید در حالت خاکستریِ «در انتظار تأیید» بماند (مثل حالت آنلاین)
    function addToBatchQueue(buoy, items, cb) {
        if (batchQueue.buoy && batchQueue.buoy.id !== buoy.id) {
            batchQueue.items.forEach(function (it) { dropItem(it); });
            batchQueue = { buoy: buoy, items: [] };
        } else { batchQueue.buoy = buoy; }
        var group = cb ? { cb: cb, left: items.length, done: false, firstKey: items[0] && items[0].dedupKey } : null;
        for (var i = 0; i < items.length; i++) {
            var it = items[i]; it.group = group;
            var found = -1;
            for (var j = 0; j < batchQueue.items.length; j++) {
                if (batchQueue.items[j].dedupKey === it.dedupKey) { found = j; break; }
            }
            if (found >= 0) { dropItem(batchQueue.items[found]); batchQueue.items[found] = it; }
            else batchQueue.items.push(it);
        }
        renderBatchFloatingToast();
    }

    function renderBatchFloatingToast() {
        ensureSmsSheetCss();
        if (!batchQueue.buoy || !batchQueue.items.length) { clearBatchQueue(true); return; }
        var host = ensureToastHost();
        var n = batchQueue.items.length;
        var chipsHtml = batchQueue.items.map(function (it, idx) {
            return '<span class="sx-bq-chip"><span>' + esc(it.label) + '</span>' +
                '<button type="button" data-rm="' + idx + '" aria-label="Remove">&times;</button></span>';
        }).join('');
        var inner =
            '<div class="ti"><i class="fa-solid fa-layer-group"></i></div>' +
            '<div class="tb">' +
              '<div class="tt">' + esc(bqt('title')) + '</div>' +
              '<div class="sx-bq-list">' + chipsHtml + '</div>' +
              '<div class="tbtns">' +
                '<button type="button" class="tbn" id="sx-bq-send"><i class="fa-solid fa-paper-plane me-1"></i>' + esc(cmdt('batchSend')) + ' (' + n + ')</button>' +
                '<button type="button" class="tbn ghost" id="sx-bq-cancel">' + esc(cmdt('batchCancel')) + '</button>' +
              '</div>' +
            '</div>' +
            '<button class="tc sx-bq-chev" type="button" id="sx-bq-x" aria-label="List"><i class="fa-solid fa-chevron-down"></i></button>';

        if (!batchEl || !batchEl.parentNode) {
            batchEl = document.createElement('div');
            batchEl.id = 'sx-wbatch-toast';
            batchEl.className = 'sxu-t sticky sx-batch-toast sx-bq-theme' + (bqMini ? ' expanded' : '');
            batchEl.setAttribute('role', 'region');
            batchEl.innerHTML = inner;
            host.insertBefore(batchEl, host.firstChild);
            requestAnimationFrame(function () {
                if (!batchEl) return;
                batchEl.classList.add('show');
                setTimeout(function () { if (batchEl) batchEl.classList.add('open'); }, 50);
            });
        } else {
            batchEl.innerHTML = inner;
            batchEl.classList.add('show', 'open');
        }
        var rmBtns = batchEl.querySelectorAll('[data-rm]');
        for (var r = 0; r < rmBtns.length; r++) {
            (function (btn) {
                btn.onclick = function (ev) {
                    ev.stopPropagation();
                    var idx = parseInt(btn.getAttribute('data-rm'), 10);
                    if (!isNaN(idx)) { var gone = batchQueue.items.splice(idx, 1)[0]; dropItem(gone); }
                    if (!batchQueue.items.length) clearBatchQueue(true);
                    else renderBatchFloatingToast();
                };
            })(rmBtns[r]);
        }
        var bCancel = batchEl.querySelector('#sx-bq-cancel'), bClose = batchEl.querySelector('#sx-bq-x'), bSend = batchEl.querySelector('#sx-bq-send');
        if (bCancel) bCancel.onclick = function (ev) { ev.stopPropagation(); clearBatchQueue(false, true); };
        if (bClose) bClose.onclick = function (ev) { ev.stopPropagation(); bqMini = !bqMini; batchEl.classList.toggle('expanded', bqMini); };
        if (bSend) bSend.onclick = function (ev) {
            ev.stopPropagation();
            var bObj = batchQueue.buoy, list = batchQueue.items.slice();
            bqMini = false; clearBatchQueue(true);
            if (bObj && list.length) sendQueue(bObj, list);
        };
    }

    // ارسال همهٔ فرمان‌های صف: Messages یک‌بار باز می‌شود؛ بعد به صفحه‌های منتظرِ پاسخ جواب می‌دهیم تا منتظر ACK بمانند
    function sendQueue(buoy, list) {
        var local = list.filter(function (it) { return !it.server; });
        var srv = list.filter(function (it) { return !!it.server; });
        if (local.length) {
            var res = dispatchCommandItems(buoy, local, srv.length === 0);
            var info = (res && res[1]) || {}, chunks = info.chunks || [], seen = [];
            local.forEach(function (it) {
                var g = it.group; if (!g || seen.indexOf(g) >= 0) return; seen.push(g);
                if (!info.ok) { resolveGroup(g, res); return; }
                var ch = null;
                for (var k = 0; k < chunks.length; k++) if (chunks[k].keys && chunks[k].keys.indexOf(g.firstKey) >= 0) { ch = chunks[k]; break; }
                ch = ch || chunks[0];
                resolveGroup(g, [200, { ok: true, state: 'queued', command_id: ch && ch.id, seq: ch && ch.seq }]);
            });
        }
        if (srv.length) {
            var created = srv.map(function (it) { return { id: it.server.id, seq: it.server.seq, message: it.server.message, phone: it.server.phone }; });
            var first = created[0], extras = created.slice(1);
            openNativeSms(first.phone, first.message);
            showSmsComposerSheet(first.phone, first.message, first.seq, buoy.id, false, extras);
            if (extras.length) toast(cmdt('batchSplit').replace('{tot}', String(created.length)), 'ok');
        }
    }

    // آنلاین (آیفون): سرور فرمان را ساخت ولی ارسالش با پیامک خود آیفون است؛ به همان صف شناور می‌رود
    function queueServerCommand(b, data, kind, params) {
        var label = kind, buoyObj = { id: b.id, simNumber: data.phone, sim_number: data.phone };
        try {
            var sp = parseCommandSpec(Object.assign({ buoy_id: b.id, kind: kind }, params || {}));
            if (!sp.err && sp.items && sp.items.length) label = sp.items.map(function (it) { return it.label; }).join(' · ');
        } catch (e) {}
        addToBatchQueue(buoyObj, [{ dedupKey: 'srv:' + data.command_id, label: label, parts: [], patch: {}, server: { id: data.command_id, seq: data.seq, message: data.message, phone: data.phone } }], null);
    }
    function clientDelivery() { return isIOS() && window.__connMode !== 'sms'; }

    // ---- پنجرهٔ تأیید فرمان: همان پنجرهٔ «بله / خیر»ِ خود اپ (confirmAsync). اگر صفحه همین الان تأیید گرفته، دوباره نمی‌پرسد.
    var CFT = {
        fa: { d: 'فرمان «{c}» به صف ارسال اضافه شود؟' },
        en: { d: 'Add “{c}” to the send queue?' },
        ar: { d: 'هل تريد إضافة «{c}» إلى قائمة الإرسال؟' }
    };
    function promptOfflineCommandAsync(body, doneCb) {
        var spec = parseCommandSpec(body);
        if (spec.err) { doneCb(spec.err); return; }
        var add = function () { addToBatchQueue(spec.buoy, spec.items, doneCb); };
        if (Date.now() - (window.__sxLastConfirm || 0) < 20000) { add(); return; }
        var T = CFT[lang()] || CFT.fa;
        var msg = T.d.replace('{c}', spec.items.map(function (it) { return it.label; }).join(' · '));
        var ask;
        try { ask = (typeof confirmAsync === 'function') ? confirmAsync(msg) : Promise.resolve(window.confirm(msg)); } catch (e) { ask = Promise.resolve(window.confirm(msg)); }
        Promise.resolve(ask).then(function (yes) { if (yes) add(); else doneCb([200, { ok: true, state: 'cancelled' }]); });
    }

    function createLocalCommand(body) {
        var spec = parseCommandSpec(body);
        if (spec.err) return spec.err;
        return dispatchCommandItems(spec.buoy, spec.items, true);
    }

    // ------------------------------------------------------------------ پنجرهٔ کمکی ارسال فرمان + ورود سیم‌کارت در صورت نبود
    var smsSheet = null;
    function ensureSmsSheetCss() {
        if (document.getElementById('sx-wsms-css')) return;
        var st = document.createElement('style');
        st.id = 'sx-wsms-css';
        st.textContent =
            '#sx-wsms-ov,#sx-ios-onb{position:fixed;inset:0;z-index:10090;display:none;align-items:flex-end;justify-content:center;background:rgba(2,6,23,.74);-webkit-backdrop-filter:blur(7px);backdrop-filter:blur(7px);padding:10px}' +
            '#sx-ios-onb{align-items:center;z-index:10100}' +
            '#sx-wsms-ov.show,#sx-ios-onb.show{display:flex}' +
            '#sx-wsms-box,#sx-ios-onb .box{width:min(100%,450px);max-height:94dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;border-radius:24px;padding:14px 14px calc(env(safe-area-inset-bottom,0px) + 14px);background:linear-gradient(170deg,rgba(30,41,59,.98),rgba(15,23,42,.99));border:1px solid rgba(56,189,248,.42);box-shadow:0 24px 60px rgba(0,0,0,.68);color:#f1f5f9;transform:translateY(24px);opacity:0;transition:transform .38s cubic-bezier(.22,1,.36,1),opacity .28s ease}' +
            '#sx-wsms-ov.in #sx-wsms-box,#sx-ios-onb.in .box{transform:none;opacity:1}' +
            'html[data-bs-theme=light] #sx-wsms-box,html[data-bs-theme=light] #sx-ios-onb .box{background:linear-gradient(170deg,#fff,#eef4fb);color:#0f172a;border-color:#9fb6d4}' +
            '#sx-wsms-box .code{direction:ltr;word-break:break-all;font-family:monospace;font-size:.76rem;padding:9px 10px;border-radius:12px;background:rgba(148,163,184,.14);border:1px solid rgba(148,163,184,.25);margin:8px 0 12px}' +
            '#sx-wsms-box .acts,#sx-ios-onb .acts{display:flex;flex-direction:column;gap:8px}' +
            /* فیلم راهنمای واقعی UI آیفون */
            '.sx-sc-anim{margin:9px 0 10px;border-radius:18px;padding:10px;background:rgba(2,6,23,.62);border:1px solid rgba(56,189,248,.3)}' +
            'html[data-bs-theme=light] .sx-sc-anim{background:#0f172a;color:#f1f5f9;border-color:rgba(14,165,233,.45)}' +
            '.sx-sca-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px}' +
            '.sx-sca-title{font-size:.74rem;font-weight:700;color:#7dd3fc;display:flex;align-items:center;gap:6px}' +
            '.sx-sca-stepcnt{font-size:.68rem;font-weight:700;padding:2px 8px;border-radius:999px;background:rgba(56,189,248,.18);color:#bae6fd;border:1px solid rgba(56,189,248,.35);white-space:nowrap}' +
            '.sx-sca-prog{height:4px;border-radius:999px;background:rgba(148,163,184,.22);overflow:hidden;margin-bottom:8px;direction:ltr}' +
            '.sx-sca-prog-in{height:100%;width:11%;background:linear-gradient(90deg,#38bdf8,#22c55e);border-radius:999px;transition:width .35s ease}' +
            '.sx-real-wrap{display:flex;justify-content:center;align-items:center}' +
            '.sx-real-phone{position:relative;width:min(100%,214px);aspect-ratio:360/780;border-radius:26px;overflow:hidden;background:#000;border:3px solid rgba(148,163,184,.42);box-shadow:0 14px 34px rgba(0,0,0,.62);cursor:pointer;transition:width .28s ease}' +
            '.sx-real-phone.zoom{width:min(100%,310px)}' +
            '.sx-real-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;opacity:0;transform:scale(1.03);transition:opacity .38s ease,transform .45s ease;pointer-events:none;-webkit-user-select:none;user-select:none}' +
            '.sx-real-img.on{opacity:1;transform:scale(1)}' +
            '.sx-real-zoom-btn{position:absolute;top:8px;right:8px;z-index:6;border:0;width:28px;height:28px;border-radius:999px;background:rgba(15,23,42,.74);color:#e2e8f0;font-size:.74rem;display:flex;align-items:center;justify-content:center;cursor:pointer;border:1px solid rgba(148,163,184,.38)}' +
            /* نقطهٔ لمس متحرک روی دکمهٔ واقعی آیفون */
            '.sx-tap-dot{position:absolute;z-index:5;width:36px;height:36px;margin:-18px 0 0 -18px;border-radius:50%;background:rgba(56,189,248,.28);border:2.5px solid #38bdf8;box-shadow:0 0 18px rgba(56,189,248,.85);pointer-events:none;animation:sxRealTap 1.45s ease-in-out infinite;transition:left .35s ease,top .35s ease}' +
            '.sx-tap-dot::after{content:"";position:absolute;inset:-8px;border-radius:50%;border:2px solid rgba(56,189,248,.75);animation:sxRealRipple 1.45s ease-out infinite}' +
            '.sx-tap-dot.alt{width:28px;height:28px;margin:-14px 0 0 -14px;background:rgba(34,197,94,.24);border-color:#4ade80;box-shadow:0 0 14px rgba(34,197,94,.75);animation-delay:.35s}' +
            '.sx-tap-dot.alt::after{border-color:rgba(74,222,128,.7);animation-delay:.35s}' +
            '@keyframes sxRealTap{0%,100%{transform:scale(.9)}45%{transform:scale(1.12)}65%{transform:scale(.78)}}' +
            '@keyframes sxRealRipple{0%{transform:scale(.6);opacity:.95}100%{transform:scale(1.65);opacity:0}}' +
            '.sx-sca-cap{font-size:.75rem;color:#e2e8f0;margin:8px 0 7px;line-height:1.65;min-height:3.2em;text-align:center;font-weight:500}' +
            '.sx-sca-ctrls{display:flex;align-items:center;justify-content:center;gap:6px;margin-bottom:7px;direction:ltr}' +
            '.sx-sca-btn{border:1px solid rgba(148,163,184,.32);background:rgba(30,41,59,.88);color:#e2e8f0;border-radius:999px;height:28px;padding:0 11px;font-size:.72rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:5px}' +
            '.sx-sca-btn.play{background:#0284c7;border-color:#38bdf8;color:#fff}' +
            '.sx-sca-dots{display:flex;justify-content:center;flex-wrap:wrap;gap:4px;direction:ltr}' +
            '.sx-sca-dot{border:0;width:21px;height:21px;border-radius:999px;font-size:.64rem;font-weight:700;background:rgba(148,163,184,.2);color:#94a3b8;cursor:pointer;transition:.2s;padding:0;line-height:21px;text-align:center}' +
            '.sx-sca-dot.on{background:#38bdf8;color:#06202e;box-shadow:0 0 10px rgba(56,189,248,.6)}' +
            '.sx-kw-box{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:12px;background:rgba(56,189,248,.12);border:1px dashed rgba(56,189,248,.45);margin-top:8px}' +
            '.sx-kw-box code{direction:ltr;font-family:monospace;font-size:.9rem;font-weight:800;color:#38bdf8;letter-spacing:.4px}' +
            '.sx-step-badge{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;background:rgba(255,255,255,.22);font-size:.72rem;font-weight:800;margin-inline-end:6px}' +
            /* پنجرهٔ اجازهٔ ۳ دکمه‌ای فرمان آفلاین */
            '#sx-wcmd-ov{position:fixed;inset:0;z-index:10095;display:none;align-items:center;justify-content:center;padding:14px;background:rgba(2,6,23,.68);-webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px)}' +
            '#sx-wcmd-ov.show{display:flex}' +
            '#sx-wcmd-box{width:min(100%,410px);border-radius:22px;padding:16px 15px;background:linear-gradient(170deg,rgba(30,41,59,.98),rgba(15,23,42,.99));border:1px solid rgba(56,189,248,.42);box-shadow:0 22px 54px rgba(0,0,0,.66);color:#f1f5f9;transform:translateY(14px) scale(.97);opacity:0;transition:transform .18s cubic-bezier(.22,1,.36,1),opacity .15s ease}' +
            '#sx-wcmd-ov.in #sx-wcmd-box{transform:none;opacity:1}' +
            'html[data-bs-theme=light] #sx-wcmd-box{background:linear-gradient(170deg,#fff,#eef4fb);color:#0f172a;border-color:#9fb6d4}' +
            '#sx-wcmd-box .wcmd-preview{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-radius:14px;background:rgba(56,189,248,.13);border:1px solid rgba(56,189,248,.34);margin:10px 0 12px}' +
            '#sx-wcmd-box .wcmd-preview b{font-size:.9rem}' +
            '#sx-wcmd-box .wcmd-preview code{direction:ltr;font-family:monospace;font-size:.74rem;padding:2px 7px;border-radius:7px;background:rgba(15,23,42,.45);color:#7dd3fc}' +
            'html[data-bs-theme=light] #sx-wcmd-box .wcmd-preview code{background:rgba(15,23,42,.08);color:#0369a1}' +
            '#sx-wcmd-box .wcmd-btns{display:grid;grid-template-columns:1fr 1fr;gap:8px}' +
            '#sx-wcmd-box .wcmd-btns .wcmd-cancel{grid-column:1/-1}' +
            /* نوتیف شناور بالای صفحه (دقیقاً هم‌شکل #sxu-toasts) برای صف فرمان‌های گروهی */
            '.sxu-t.sx-batch-toast{max-height:200px!important;height:auto!important;align-items:center!important;padding:4px 4px 6px 4px!important}' +
            '.sxu-t.sx-batch-toast.open{width:min(94vw,430px)!important;min-height:80px!important;max-height:200px!important;border-radius:22px!important}' +
            '.sxu-t.sx-batch-toast .tb{padding:0 6px 0 10px!important}' +
            '.sx-bq-list{display:none;flex-wrap:wrap;gap:5px;margin:6px 0 7px;max-height:112px;overflow-y:auto}' +
            '.sx-bq-chip{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;background:rgba(15,23,42,.32);border:1px solid rgba(255,255,255,.32);font-size:.71rem;font-weight:700;color:#fff;line-height:1.45}' +
            '.sx-bq-chip button{border:0;background:transparent;color:rgba(255,255,255,.85);padding:0 2px;font-size:.78rem;line-height:1;cursor:pointer}' +
            '.sxu-t.sx-batch-toast .tbtns{display:flex;gap:6px;margin-top:3px}' +
            '.sxu-t.sx-batch-toast .tbn{padding:3px 12px!important;font-size:.72rem!important;white-space:nowrap}' +
            '.sxu-t.sx-bq-theme{--c:#14b8a6;--c2:#4338ca}' +
            '.sxu-t.sx-bq-theme.expanded .sx-bq-list{display:flex}' +
            '.sxu-t.sx-bq-theme .tt{white-space:nowrap}' +
            '.sxu-t.sx-bq-theme .sx-bq-chev i{transition:transform .25s ease}' +
            '.sxu-t.sx-bq-theme.expanded .sx-bq-chev i{transform:rotate(180deg)}';
        document.head.appendChild(st);
    }
    var SMT = {
        fa: {
            t: 'پیامک فرمان آمادهٔ ارسال است',
            d: 'اپ پیامک آیفون (Messages) روی سیم‌کارت این بویه باز شد؛ فقط دکمهٔ ارسال را بزنید. اگر باز نشد دکمهٔ زیر را لمس کنید:',
            needSimT: 'شمارهٔ سیم‌کارت بویه لازم است',
            needSimD: 'شمارهٔ سیم‌کارت این بویه در حافظهٔ آفلاین پیدا نشد. یک بار وارد کنید تا ذخیره شود و مستقیم اپ پیامک باز شود:',
            simPh: '09xxxxxxxxx',
            simBad: 'شماره موبایل معتبر نیست (۱۰ تا ۱۵ رقم)',
            saveAndSend: 'ذخیره و باز کردن Messages',
            open: 'باز کردن دوباره Messages',
            readAck: 'ثبت پیامک تأیید بویه (از کلیپ‌بورد)',
            close: 'بستن',
            phone: 'شماره بویه'
        },
        en: {
            t: 'Command SMS ready to send',
            d: 'Messages opened for this buoy SIM — just tap Send. If it did not open automatically, tap below:',
            needSimT: 'Buoy SIM number needed',
            needSimD: 'This buoy SIM is not cached offline yet. Enter it once to save and open Messages immediately:',
            simPh: '09xxxxxxxxx',
            simBad: 'Invalid mobile number (10-15 digits)',
            saveAndSend: 'Save & Open Messages',
            open: 'Open Messages again',
            readAck: 'Import buoy ACK SMS (from clipboard)',
            close: 'Close',
            phone: 'Buoy SIM'
        },
        ar: {
            t: 'رسالة الأمر جاهزة للإرسال',
            d: 'تم فتح تطبيق الرسائل على رقم هذه العوامة؛ اضغط إرسال فقط. وإن لم يُفتح اضغط أدناه:',
            needSimT: 'رقم شريحة العوامة مطلوب',
            needSimD: 'رقم شريحة هذه العوامة غير محفوظ محلياً بعد. أدخله مرة واحدة لحفظه وفتح الرسائل فوراً:',
            simPh: '09xxxxxxxxx',
            simBad: 'رقم الجوال غير صالح (10-15 رقماً)',
            saveAndSend: 'حفظ وفتح الرسائل',
            open: 'فتح الرسائل مجدداً',
            readAck: 'استيراد رسالة تأكيد العوامة (من الحافظة)',
            close: 'إغلاق',
            phone: 'رقم العوامة'
        }
    };
    function smt(k) { return (SMT[lang()] || SMT.fa)[k]; }

    function showSmsComposerSheet(phone, message, seq, buoyId, askSim, extraChunks) {
        extraChunks = Array.isArray(extraChunks) ? extraChunks : [];
        ensureSmsSheetCss();
        if (!smsSheet) {
            smsSheet = document.createElement('div');
            smsSheet.id = 'sx-wsms-ov';
            smsSheet.innerHTML = '<div id="sx-wsms-box" role="dialog" aria-modal="true"></div>';
            document.body.appendChild(smsSheet);
            smsSheet.addEventListener('click', function (e) { if (e.target === smsSheet) hideSmsSheet(); });
        }
        var box = smsSheet.firstChild;
        if (askSim) {
            box.innerHTML =
                '<div class="d-flex justify-content-between align-items-center mb-1">' +
                  '<h6 class="fw-bold mb-0"><i class="fa-solid fa-sim-card text-warning me-2"></i>' + esc(smt('needSimT')) + '</h6>' +
                  '<span class="badge bg-info text-dark" dir="ltr">' + esc(buoyId || '') + '</span>' +
                '</div>' +
                '<p class="small text-muted mb-2" style="line-height:1.6">' + esc(smt('needSimD')) + '</p>' +
                '<input class="form-control mb-2" dir="ltr" inputmode="tel" type="tel" id="sx-wsms-sim" placeholder="' + esc(smt('simPh')) + '">' +
                '<div class="code">' + esc(message) + '</div>' +
                '<div class="acts">' +
                  '<button type="button" class="btn btn-success w-100" id="sx-wsms-savego"><i class="fa-solid fa-comment-sms me-2"></i>' + esc(smt('saveAndSend')) + '</button>' +
                  '<button type="button" class="btn btn-sm btn-link text-muted" id="sx-wsms-close">' + esc(smt('close')) + '</button>' +
                '</div>';
            box.querySelector('#sx-wsms-savego').onclick = function () {
                var val = (box.querySelector('#sx-wsms-sim').value || '').trim();
                var saved = saveBuoySim(buoyId, val);
                if (!saved) { toast(smt('simBad'), 'err'); return; }
                openNativeSms(saved, message);
                showSmsComposerSheet(saved, message, seq, buoyId, false, extraChunks);
            };
            box.querySelector('#sx-wsms-close').onclick = hideSmsSheet;
        } else {
            var href = buildSmsHref(phone, message);
            box.innerHTML =
                '<div class="d-flex justify-content-between align-items-center mb-1">' +
                  '<h6 class="fw-bold mb-0"><i class="fa-solid fa-paper-plane text-info me-2"></i>' + esc(smt('t')) + '</h6>' +
                  '<span class="badge bg-warning text-dark" dir="ltr">SEQ: ' + esc(seq || '—') + '</span>' +
                '</div>' +
                '<p class="small text-muted mb-2" style="line-height:1.6">' + esc(smt('d')) + '</p>' +
                '<div class="small text-muted">' + esc(smt('phone')) + ': <b dir="ltr">' + esc(phone) + '</b> · <span dir="ltr">' + esc(buoyId || '') + '</span></div>' +
                '<div class="code">' + esc(message) + '</div>' +
                '<div class="acts">' +
                  '<a class="btn btn-success w-100" id="sx-wsms-go" href="' + esc(href) + '"><i class="fa-solid fa-comment-sms me-2"></i>' + esc(smt('open')) + '</a>' +
                  (extraChunks.length ? '<button type="button" class="btn btn-warning w-100 fw-bold text-dark" id="sx-wsms-next"><i class="fa-solid fa-forward me-1"></i>' + esc(cmdt('nextChunk').replace('{i}', '2').replace('{tot}', String(extraChunks.length + 1))) + '</button>' : '') +
                  '<button type="button" class="btn btn-outline-info btn-sm w-100" id="sx-wsms-ack"><i class="fa-solid fa-bolt me-1"></i>' + esc(smt('readAck')) + '</button>' +
                  '<button type="button" class="btn btn-sm btn-link text-muted" id="sx-wsms-close">' + esc(smt('close')) + '</button>' +
                '</div>';
            var nextBtn = box.querySelector('#sx-wsms-next');
            if (nextBtn && extraChunks.length) {
                nextBtn.onclick = function () {
                    var nxt = extraChunks[0], rest = extraChunks.slice(1);
                    openNativeSms(phone, nxt.message);
                    showSmsComposerSheet(phone, nxt.message, nxt.seq, buoyId, false, rest);
                };
            }
            box.querySelector('#sx-wsms-ack').onclick = function () { hideSmsSheet(); readViaShortcut(); };
            box.querySelector('#sx-wsms-close').onclick = hideSmsSheet;
        }
        smsSheet.classList.add('show');
        requestAnimationFrame(function () { requestAnimationFrame(function () { smsSheet.classList.add('in'); }); });
    }
    function hideSmsSheet() {
        if (!smsSheet) return;
        smsSheet.classList.remove('in');
        setTimeout(function () { if (smsSheet) smsSheet.classList.remove('show'); }, 320);
    }

    // ------------------------------------------------------------------ راه‌اندازی و نصب خودکار شورت‌کات در آیفون (فیلم واقعی UI آیفون · ۹ مرحله)
    var ONB = {
        fa: {
            t: 'راه‌اندازی یک‌بارهٔ پیامک خودکار آیفون',
            d: 'یک‌بار: شورت‌کات را با دکمهٔ ۱ بسازید یا نصب کنید (این شورت‌کات دیگر Safari را باز نمی‌کند) و بعد طبق تصاویر زیر اتوماسیون را بسازید:',
            step1Btn: 'ساخت / نصب شورت‌کات SAYRA-SMS (بدون باز شدن Safari)',
            step1Done: 'نصب باز شد ✓ (حالا طبق فیلم مرحلهٔ ۲ را بزنید)',
            animHead: 'فیلم واقعی تنظیم Automation آیفون',
            stepOf: 'مرحله {i} از {n}',
            play: 'پخش',
            pause: 'توقف',
            zoomTip: 'بزرگ‌نمایی تصویر',
            caps: [
                '۱) در اپ Shortcuts وارد بخش Automation شوید و علامت + پایین صفحه را بزنید.',
                '۲) روی دکمهٔ Automation (زیر نوار Search) بزنید.',
                '۳) پایین لیست در بخش Communication، گزینهٔ Message (آیکون سبز) را انتخاب کنید.',
                '۴) روی Sender آبیِ سمت چپ (قبل از is) بزنید و آن را به Message تغییر دهید؛ سپس فلش کنار where را باز کنید.',
                '۵) مقابل contains عبارت RAYKA: را پیست کنید، Automation روشن و Confirm Before Run خاموش باشد؛ بعد روی Search پایین بزنید.',
                '۶) در Search عبارت Run را بنویسید و روی Run Shortcut بزنید.',
                '۷) روی Shortcut بزنید و از لیست، SAYRA-SMS را انتخاب کنید.',
                '۸) فلش کنار SAYRA-SMS را باز کنید و روی Choose Variable (مقابل Input) بزنید.',
                '۹) از منوی بازشده، گزینهٔ Message را انتخاب کنید و در پایان فلش < بالا سمت چپ را بزنید تا ذخیره شود.'
            ],
            kwLbl: 'متن کادر contains:',
            copyBtn: 'کپی',
            copiedBtn: 'کپی شد ✓',
            step2Btn: 'کپی RAYKA: و باز کردن Shortcuts',
            kwToast: 'عبارت RAYKA: کپی شد؛ در کادر Message contains پیست کنید.',
            btnDone: 'انجام شد (دیگر نشان نده)',
            btnLater: 'بعداً',
            openingIcloud: 'در حال باز کردن صفحهٔ نصب شورت‌کات SAYRA-SMS…',
            openingCreate: 'اپ Shortcuts آیفون باز شد و آدرس گیرندهٔ سایرا کپی شد.'
        },
        en: {
            t: 'One-Time iPhone Auto-SMS Setup',
            d: 'Install the Shortcut once using Step 1, then follow the real iPhone guide below to connect Automation:',
            step1Btn: 'Create / install SAYRA-SMS Shortcut (no Safari)',
            step1Done: 'Installer opened ✓ (Now follow Step 2 below)',
            animHead: 'Real iPhone Automation Guide',
            stepOf: 'Step {i} of {n}',
            play: 'Play',
            pause: 'Pause',
            zoomTip: 'Zoom screenshot',
            caps: [
                '1) Open Shortcuts -> Automation and tap + at the bottom.',
                '2) Tap the Automation button right under the Search bar.',
                '3) Under Communication, tap Message (green icon).',
                '4) Tap the blue Sender on the left (before "is") to change it to Message, then expand the arrow next to "where".',
                '5) Paste RAYKA: after "contains", keep Automation ON and Confirm Before Run OFF, then tap Search below.',
                '6) Type Run in Search and tap Run Shortcut.',
                '7) Tap Shortcut and select SAYRA-SMS from the list.',
                '8) Expand the arrow next to SAYRA-SMS and tap Choose Variable next to Input.',
                '9) Pick Message from the menu, then tap < at top-left to save.'
            ],
            kwLbl: 'Text for "contains":',
            copyBtn: 'Copy',
            copiedBtn: 'Copied ✓',
            step2Btn: 'Copy RAYKA: & Open Shortcuts',
            kwToast: 'RAYKA: copied — paste it into Message contains.',
            btnDone: 'Done (don’t show again)',
            btnLater: 'Later',
            openingIcloud: 'Opening SAYRA-SMS Shortcut installer…',
            openingCreate: 'Opened iPhone Shortcuts editor (SAYRA URL copied).'
        },
        ar: {
            t: 'إعداد استقبال رسائل آيفون (لمرة واحدة)',
            d: 'ثبّت الاختصار بالزر ١ ثم اتبع العرض الحقيقي لشاشة آيفون أدناه لإعداد Automation:',
            step1Btn: 'إنشاء / تثبيت اختصار SAYRA-SMS (بدون Safari)',
            step1Done: 'تم فتح التثبيت ✓ (أكمل الخطوة ٢ الآن)',
            animHead: 'شرح حقيقي لإعداد Automation على آيفون',
            stepOf: 'الخطوة {i} من {n}',
            play: 'تشغيل',
            pause: 'إيقاف',
            zoomTip: 'تكبير الصورة',
            caps: [
                '١) في Shortcuts افتح قسم Automation واضغط + في الأسفل.',
                '٢) اضغط زر Automation أسفل شريط Search.',
                '٣) في قسم Communication اختر Message (الأيقونة الخضراء).',
                '٤) اضغط كلمة Sender الزرقاء يسار is وغيّرها إلى Message، ثم افتح السهم بجانب where.',
                '٥) الصق RAYKA: بعد contains واجعل Automation مفعّلاً وConfirm Before Run مطفأً، ثم اضغط Search بالأسفل.',
                '٦) اكتب Run في البحث واضغط Run Shortcut.',
                '٧) اضغط Shortcut واختر SAYRA-SMS من القائمة.',
                '٨) افتح السهم بجانب SAYRA-SMS واضغط Choose Variable أمام Input.',
                '٩) اختر Message من القائمة ثم اضغط السهم < أعلى اليسار للحفظ.'
            ],
            kwLbl: 'نص حقل contains:',
            copyBtn: 'نسخ',
            copiedBtn: 'تم النسخ ✓',
            step2Btn: 'نسخ RAYKA: وفتح Shortcuts',
            kwToast: 'تم نسخ RAYKA: الصقه في حقل Message contains.',
            btnDone: 'تم الإعداد (لا تُظهر مجدداً)',
            btnLater: 'لاحقاً',
            openingIcloud: 'جارٍ فتح صفحة تثبيت SAYRA-SMS…',
            openingCreate: 'تم فتح محرر Shortcuts ونسخ رابط سايرا.'
        }
    };
    function onbt(k) { return (ONB[lang()] || ONB.fa)[k]; }

    // مختصات دقیق نقطهٔ لمس روی ۹ اسکرین‌شات واقعی آیفون (درصد X و Y)
    var REAL_STEPS = [
        { img: 'guide/ios-auto-1.webp', x: 50.0, y: 92.2 },
        { img: 'guide/ios-auto-2.webp', x: 24.4, y: 56.8 },
        { img: 'guide/ios-auto-3.webp', x: 35.0, y: 92.2 },
        { img: 'guide/ios-auto-4.webp', x: 18.2, y: 32.8, x2: 28.9, y2: 26.4 },
        { img: 'guide/ios-auto-5.webp', x: 35.0, y: 87.0, x2: 68.2, y2: 27.4 },
        { img: 'guide/ios-auto-6.webp', x: 36.0, y: 24.6 },
        { img: 'guide/ios-auto-7.webp', x: 32.0, y: 27.6 },
        { img: 'guide/ios-auto-8.webp', x: 74.7, y: 59.0 },
        { img: 'guide/ios-auto-9.webp', x: 48.0, y: 57.4, x2: 9.7, y2: 7.8 }
    ];

    function copyTextSafe(txt) {
        var s = String(txt || '');
        try {
            if (navigator.clipboard && window.isSecureContext) {
                navigator.clipboard.writeText(s).catch(function () {});
                return true;
            }
        } catch (e) {}
        try {
            var ta = document.createElement('textarea');
            ta.value = s;
            ta.setAttribute('readonly', '');
            ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0';
            document.body.appendChild(ta);
            ta.focus();
            ta.select();
            ta.setSelectionRange(0, s.length);
            document.execCommand('copy');
            ta.remove();
            return true;
        } catch (e) { return false; }
    }

    function openShortcutInstaller() {
        var icloud = getShortcutInstallUrl();
        var recvUrl = siteBase() + '?sms_in=';
        if (icloud) {
            toast(onbt('openingIcloud'), 'ok');
            var w = null;
            try { w = window.open(icloud, '_blank'); } catch (e) {}
            if (!w) { try { location.href = icloud; } catch (e) {} }
            return;
        }
        openShortcutRecipe();
    }

    function copyKeywordAndOpenShortcuts() {
        copyTextSafe('RAYKA:');
        toast(onbt('kwToast'), 'ok');
        setTimeout(function () {
            try { location.href = 'shortcuts://'; } catch (e) {}
        }, 250);
    }

    var onbShownThisSession = false, onbAnimTimer = null;

    function stopOnbAnim() {
        if (onbAnimTimer) { clearInterval(onbAnimTimer); onbAnimTimer = null; }
    }

    function openIosSetupWizard(manual) {
        ensureSmsSheetCss();
        stopOnbAnim();
        var ov = document.getElementById('sx-ios-onb');
        if (!ov) {
            ov = document.createElement('div');
            ov.id = 'sx-ios-onb';
            ov.innerHTML = '<div class="box" role="dialog" aria-modal="true"></div>';
            document.body.appendChild(ov);
        }
        var caps = onbt('caps') || ONB.fa.caps;
        var total = REAL_STEPS.length;
        var imgsHtml = REAL_STEPS.map(function (st, idx) {
            return '<img class="sx-real-img' + (idx === 0 ? ' on' : '') + '" src="' + esc(st.img) + '" alt="Step ' + (idx + 1) + '" loading="' + (idx < 2 ? 'eager' : 'lazy') + '">';
        }).join('');
        var dotsHtml = REAL_STEPS.map(function (_, idx) {
            return '<button type="button" class="sx-sca-dot' + (idx === 0 ? ' on' : '') + '" data-sc="' + idx + '">' + (idx + 1) + '</button>';
        }).join('');

        var box = ov.firstChild;
        box.innerHTML =
            '<div class="d-flex align-items-center justify-content-center gap-2 mb-1">' +
              '<i class="fa-solid fa-wand-magic-sparkles text-info" style="font-size:1.25rem"></i>' +
              '<h6 class="fw-bold mb-0">' + esc(onbt('t')) + '</h6>' +
            '</div>' +
            '<p class="small text-muted text-center mb-2" style="line-height:1.55;font-size:.75rem">' + esc(onbt('d')) + '</p>' +
            '<button type="button" class="btn btn-primary w-100 fw-bold" id="sx-onb-go">' +
              '<span class="sx-step-badge">1</span><i class="fa-solid fa-bolt me-1"></i><span id="sx-onb-go-txt">' + esc(onbt('step1Btn')) + '</span>' +
            '</button>' +
            '<div class="sx-sc-anim">' +
              '<div class="sx-sca-head">' +
                '<span class="sx-sca-title"><i class="fa-solid fa-film"></i>' + esc(onbt('animHead')) + '</span>' +
                '<span class="sx-sca-stepcnt" id="sx-sca-cnt"></span>' +
              '</div>' +
              '<div class="sx-sca-prog"><div class="sx-sca-prog-in" id="sx-sca-prog"></div></div>' +
              '<div class="sx-real-wrap">' +
                '<div class="sx-real-phone" id="sx-real-phone" title="' + esc(onbt('zoomTip')) + '">' +
                  imgsHtml +
                  '<span class="sx-tap-dot" id="sx-tap-1"></span>' +
                  '<span class="sx-tap-dot alt" id="sx-tap-2" style="display:none"></span>' +
                  '<button type="button" class="sx-real-zoom-btn" id="sx-real-zoom" aria-label="Zoom"><i class="fa-solid fa-magnifying-glass-plus"></i></button>' +
                '</div>' +
              '</div>' +
              '<div class="sx-sca-cap" id="sx-sca-cap"></div>' +
              '<div class="sx-sca-ctrls">' +
                '<button type="button" class="sx-sca-btn" id="sx-sca-prev" aria-label="Previous"><i class="fa-solid fa-chevron-left"></i></button>' +
                '<button type="button" class="sx-sca-btn play" id="sx-sca-play"><i class="fa-solid fa-pause"></i><span>' + esc(onbt('pause')) + '</span></button>' +
                '<button type="button" class="sx-sca-btn" id="sx-sca-next" aria-label="Next"><i class="fa-solid fa-chevron-right"></i></button>' +
              '</div>' +
              '<div class="sx-sca-dots">' + dotsHtml + '</div>' +
              '<div class="sx-kw-box">' +
                '<div class="d-flex align-items-center gap-2">' +
                  '<span class="small text-muted" style="font-size:.7rem">' + esc(onbt('kwLbl')) + '</span>' +
                  '<code>RAYKA:</code>' +
                '</div>' +
                '<button type="button" class="btn btn-sm btn-info py-0 px-2 fw-bold" id="sx-onb-copy"><i class="fa-regular fa-copy me-1"></i>' + esc(onbt('copyBtn')) + '</button>' +
              '</div>' +
            '</div>' +
            '<div class="acts">' +
              '<button type="button" class="btn btn-outline-info w-100 fw-bold" id="sx-onb-step2">' +
                '<span class="sx-step-badge" style="background:rgba(56,189,248,.22)">2</span><i class="fa-solid fa-arrow-up-right-from-square me-1"></i>' + esc(onbt('step2Btn')) +
              '</button>' +
              '<div class="d-flex justify-content-between align-items-center mt-1">' +
                '<button type="button" class="btn btn-sm btn-success px-3" id="sx-onb-done"><i class="fa-solid fa-check me-1"></i>' + esc(onbt('btnDone')) + '</button>' +
                '<button type="button" class="btn btn-sm btn-link text-muted" id="sx-onb-later">' + esc(onbt('btnLater')) + '</button>' +
              '</div>' +
            '</div>';

        var cur = 0, playing = true;
        var imgs = box.querySelectorAll('.sx-real-img');
        var dots = box.querySelectorAll('.sx-sca-dot');
        var capEl = box.querySelector('#sx-sca-cap');
        var cntEl = box.querySelector('#sx-sca-cnt');
        var progEl = box.querySelector('#sx-sca-prog');
        var tap1 = box.querySelector('#sx-tap-1');
        var tap2 = box.querySelector('#sx-tap-2');
        var playBtn = box.querySelector('#sx-sca-play');
        var phoneEl = box.querySelector('#sx-real-phone');
        var zoomBtn = box.querySelector('#sx-real-zoom');

        function renderStep(idx) {
            cur = (idx + total) % total;
            var s = REAL_STEPS[cur];
            for (var k = 0; k < imgs.length; k++) {
                imgs[k].classList.toggle('on', k === cur);
                dots[k].classList.toggle('on', k === cur);
            }
            if (capEl) capEl.textContent = caps[cur] || '';
            if (cntEl) cntEl.textContent = onbt('stepOf').replace('{i}', String(cur + 1)).replace('{n}', String(total));
            if (progEl) progEl.style.width = (((cur + 1) / total) * 100).toFixed(1) + '%';
            if (tap1) { tap1.style.left = s.x + '%'; tap1.style.top = s.y + '%'; }
            if (tap2) {
                if (s.x2 != null && s.y2 != null) {
                    tap2.style.display = 'block';
                    tap2.style.left = s.x2 + '%';
                    tap2.style.top = s.y2 + '%';
                } else {
                    tap2.style.display = 'none';
                }
            }
        }

        function updatePlayBtn() {
            if (!playBtn) return;
            playBtn.innerHTML = playing
                ? '<i class="fa-solid fa-pause"></i><span>' + esc(onbt('pause')) + '</span>'
                : '<i class="fa-solid fa-play"></i><span>' + esc(onbt('play')) + '</span>';
        }

        function startCycle() {
            stopOnbAnim();
            if (!playing) return;
            onbAnimTimer = setInterval(function () { renderStep(cur + 1); }, 3400);
        }

        for (var d = 0; d < dots.length; d++) {
            (function (idx) {
                dots[idx].onclick = function () { renderStep(idx); startCycle(); };
            })(d);
        }
        box.querySelector('#sx-sca-prev').onclick = function () { renderStep(cur - 1); startCycle(); };
        box.querySelector('#sx-sca-next').onclick = function () { renderStep(cur + 1); startCycle(); };
        playBtn.onclick = function () {
            playing = !playing;
            updatePlayBtn();
            if (playing) startCycle(); else stopOnbAnim();
        };
        function toggleZoom(ev) {
            if (ev) ev.stopPropagation();
            if (!phoneEl) return;
            var z = phoneEl.classList.toggle('zoom');
            if (zoomBtn) zoomBtn.innerHTML = z ? '<i class="fa-solid fa-magnifying-glass-minus"></i>' : '<i class="fa-solid fa-magnifying-glass-plus"></i>';
        }
        phoneEl.onclick = toggleZoom;
        zoomBtn.onclick = toggleZoom;

        renderStep(0);
        updatePlayBtn();
        startCycle();

        function closeOnb(markDone) {
            stopOnbAnim();
            if (markDone) ls(SC_DONE_KEY, '1');
            ov.classList.remove('in');
            setTimeout(function () { ov.classList.remove('show'); }, 300);
        }

        box.querySelector('#sx-onb-go').onclick = function () {
            var bGo = box.querySelector('#sx-onb-go');
            var tGo = box.querySelector('#sx-onb-go-txt');
            if (bGo) { bGo.classList.remove('btn-primary'); bGo.classList.add('btn-success'); }
            if (tGo) tGo.textContent = onbt('step1Done');
            renderStep(0);
            playing = true; updatePlayBtn(); startCycle();
            openShortcutInstaller();
        };
        box.querySelector('#sx-onb-copy').onclick = function () {
            copyTextSafe('RAYKA:');
            var cb = box.querySelector('#sx-onb-copy');
            if (cb) {
                cb.classList.remove('btn-info'); cb.classList.add('btn-success');
                cb.innerHTML = '<i class="fa-solid fa-check me-1"></i>' + esc(onbt('copiedBtn'));
                setTimeout(function () {
                    cb.classList.remove('btn-success'); cb.classList.add('btn-info');
                    cb.innerHTML = '<i class="fa-regular fa-copy me-1"></i>' + esc(onbt('copyBtn'));
                }, 2000);
            }
            toast(onbt('kwToast'), 'ok');
        };
        box.querySelector('#sx-onb-step2').onclick = function () { copyKeywordAndOpenShortcuts(); };
        box.querySelector('#sx-onb-done').onclick = function () { closeOnb(true); };
        box.querySelector('#sx-onb-later').onclick = function () { closeOnb(false); };

        ov.classList.add('show');
        requestAnimationFrame(function () { requestAnimationFrame(function () { ov.classList.add('in'); }); });
    }

    function maybeShowIosFirstRunPrompt() {
        if (document.hidden || onbShownThisSession || !isIOS() || lg(SC_DONE_KEY) === '1') return;
        try { if (!(typeof currentUser !== 'undefined' && currentUser && currentUser.role === 'host')) return; } catch (e) { return; }
        var sh = document.getElementById('app-shell');
        if (!sh || sh.offsetParent === null || document.querySelector('.sxm-ov')) return;
        onbShownThisSession = true;
        openIosSetupWizard(false);
    }
    setInterval(maybeShowIosFirstRunPrompt, 3500);

    // ------------------------------------------------------------------ ورود و پردازش پیامک بویه (۱ تا ۱۰۰+ بویه، آنلاین و آفلاین)
    function processAckNack(p) {
        if (!p.ack && !p.nack) return false;
        var seq = p.ack || p.nack;
        var arr = jp(lg(CMDS), []);
        var changed = false;
        for (var i = arr.length - 1; i >= 0; i--) {
            var c = arr[i];
            if (!c || c.seq !== seq || String(c.buoy_id || '').toUpperCase() !== p.id.toUpperCase()) continue;
            if (c.status === 'acked' || c.status === 'rejected') break;
            if (p.ack) {
                c.status = 'acked';
                c.acked_at = new Date().toISOString();
                if (c.payload && c.payload.patch) mergeBuoyMeta(c.buoy_id, c.payload.patch);
            } else {
                c.status = 'rejected';
                c.error = 'nack';
            }
            changed = true;
            break;
        }
        if (changed) ls(CMDS, JSON.stringify(arr.slice(-100)));
        return changed;
    }

    function extractRaykaLines(rawText) {
        var text = String(rawText || '').replace(/§/g, '_').trim();
        if (!text) return [];
        var matches = text.match(/RA[IY]KA:[\s\S]*?(?=(?:RA[IY]KA:)|$)/gi);
        if (matches && matches.length) {
            return matches.map(function (s) { return s.replace(/[\r\n]+/g, ' ').trim(); }).filter(Boolean);
        }
        return text.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    }

    function importSms(rawText, sender) {
        var lines = extractRaykaLines(rawText);
        if (!lines.length) return { ok: false, count: 0, unknown: 0, dup: 0, unused: 0, telem: 0, acks: 0, states: 0, alerts: 0 };

        var now = Date.now();
        var inbox = jp(lg(INBOX), []);
        var unknown = 0, unknownIds = {}, knownIds = allKnownBuoys().map(function (x) { return x.id; });
        var count = 0, dupSkipped = 0, telem = 0, acks = 0, states = 0, alertsAdded = 0, lastTelRow = null, lastBuoyId = '', unused = 0, unusedKeys = '', processed = 0, prevLatest = {};
        function latestTsOf(id) { var m = 0; cache.telemetry.forEach(function (t) { if (t.buoy_id === id) { var v = Date.parse(t.device_ts) || 0; if (v > m) m = v; } }); return m; }
        var stateUpdates = [], allChanges = [];

        lines.forEach(function (line, idx) {
            var p = parseSms(line, sender);
            if (!p) return;
            if (knownIds.length > 0 && !findBuoy(p.id)) { unknown++; unknownIds[p.id] = 1; return; }
            var recvMs = now + idx;
            // پیامکی که قبلاً ثبت شده (مثلاً فایل inbox.txt دوباره خوانده شود) نادیده گرفته می‌شود تا وضعیت قدیمی دوباره اعمال نشود
            var dupInbox = inbox.some(function (m) { return m.body === p.raw; });
            if (dupInbox) { dupSkipped++; return; }
            var useful = false;
            processed++;
            lastBuoyId = p.id;
            if (prevLatest[p.id] === undefined) prevLatest[p.id] = latestTsOf(p.id);
            if (!dupInbox) {
                inbox.unshift({
                    id: 'in-' + recvMs + '-' + idx,
                    sender: sender || p.id,
                    body: p.raw,
                    receivedAt: recvMs,
                    sentAt: null,
                    mode: 'pwa_sms',
                    syncedMain: false,
                    syncedLocal: true
                });
            }

            if (processAckNack(p)) { acks++; useful = true; }

            if (!p.nack) {
                var sp = extractStatePatch(p);
                if (sp) {
                    mergeBuoyMeta(p.id, sp.patch);
                    stateUpdates.push({ id: p.id, patch: sp.patch });
                    allChanges = allChanges.concat(sp.changed);
                    states++; useful = true;
                }
            }

            var row = telemetryRowFromParsed(p, recvMs, 'sms-' + recvMs + '-' + idx);
            if (row) {
                useful = true;
                if (!lastTelRow || row.device_ts >= lastTelRow.device_ts) lastTelRow = row;
                var dupTel = cache.telemetry.some(function (t) { return t.buoy_id === row.buoy_id && t.device_ts === row.device_ts; });
                if (!dupTel) {
                    cache.telemetry.push(row);
                    if (cache.telemetry.length > 1500) cache.telemetry = cache.telemetry.slice(-1500);
                }
                telem++;
                try {
                    if (typeof window.cacheTelemetryLocally === 'function') {
                        window.cacheTelemetryLocally(row, false).catch(function () {});
                    }
                } catch (e) {}
            }

            var hits = detectAlerts(p);
            if (hits.length) {
                useful = true;
                var owner = cache.owner_id || ((typeof currentUser !== 'undefined' && currentUser && currentUser.uid) || 'local');
                hits.forEach(function (hit) {
                    var aid = 'local-' + recvMs + '-' + hit.kind;
                    var aRow = {
                        id: aid, owner_id: owner, buoy_id: p.id, kind: hit.kind,
                        lat: row ? row.lat : null, lon: row ? row.lon : null,
                        battery_voltage: row ? row.battery_voltage : null,
                        solar_voltage: row ? row.solar_voltage : null,
                        temp_ext: row ? row.temp_ext : null, hum_int: row ? row.hum_int : null,
                        rssi: row ? row.rssi : null,
                        device_ts: row ? row.device_ts : new Date(recvMs).toISOString(),
                        raw_sms: p.raw,
                        created_at: new Date(recvMs).toISOString(),
                        updated_at: new Date(recvMs).toISOString(),
                        acked_at: null, acked_by: null
                    };
                    cache.alerts.unshift(aRow);
                    alertsAdded++;
                });
                if (cache.alerts.length > 100) cache.alerts = cache.alerts.slice(0, 100);
            }
            if (useful) count++; else { unused++; unusedKeys = Object.keys(p.kv || {}).join(','); }
        });

        var older = false, latestStr = '';
        if (lastTelRow) {
            older = (Date.parse(lastTelRow.device_ts) || 0) < (prevLatest[lastTelRow.buoy_id] || 0);
            var ld = new Date(lastTelRow.device_ts), z2 = function (n) { return (n < 10 ? '0' : '') + n; };
            latestStr = [lastTelRow.battery_voltage != null ? lastTelRow.battery_voltage + 'V' : '', lastTelRow.rssi != null ? lastTelRow.rssi + 'dBm' : '', z2(ld.getHours()) + ':' + z2(ld.getMinutes())].filter(Boolean).join(' · ');
        }
        var summary = formatStateSummary(lastBuoyId, allChanges);
        if (processed > 0) { ls(INBOX, JSON.stringify(inbox.slice(0, 200))); saveCache(); }
        if (count > 0) {
            applyImportedNow(lastTelRow && !older ? lastTelRow : null, stateUpdates);
            try { window.dispatchEvent(new CustomEvent('rayka-web-sms', { detail: { count: count, telem: telem, acks: acks, states: states, buoyId: lastBuoyId, summary: summary, alerts: alertsAdded } })); } catch (e) {}
        }

        return { ok: count > 0, count: count, unknown: unknown, unknownIds: Object.keys(unknownIds).join(', '), known: knownIds.join(', '), dup: dupSkipped, unused: unused, unusedKeys: unusedKeys, older: older, latest: latestStr, telem: telem, acks: acks, states: states, buoyId: lastBuoyId, summary: summary, alerts: alertsAdded };
    }

    function applyImportedNow(lastTelRow, stateUpdates) {
        var tries = 0;
        function run() {
            tries++;
            var ready = (typeof buoysFleet !== 'undefined' && Array.isArray(buoysFleet) && buoysFleet.length > 0);
            if (!ready && tries < 30) { setTimeout(run, 300); return; }
            try {
                var isOnline = !window.__connMode || window.__connMode === 'online';
                if (Array.isArray(stateUpdates) && stateUpdates.length) {
                    stateUpdates.forEach(function (u) { applyLivePatchToUi(u.id, u.patch, isOnline); });
                }
                if (window.__raykaOnSms) window.__raykaOnSms();
                if (lastTelRow && typeof window.applyTelemetryToBuoy === 'function') {
                    window.applyTelemetryToBuoy(lastTelRow, { alreadyOnServer: false });
                    if (navigator.onLine) { setTimeout(flushUnsyncedSms, 500); }
                }
            } catch (e) {}
        }
        run();
    }

    var READ_TX = {
        fa: {
            ok: 'پیامک بویه خوانده و روی داشبورد اعمال شد ({n} پیامک)',
            ackOk: 'تأیید بویه (ACK) دریافت و اعمال شد',
            bad: 'پیامک معتبر سایرا (RAYKA:...) در ورودی پیدا نشد',
            askRun: 'اجرای شورت‌کات «{name}» برای خواندن پیامک‌های بویه‌ها؟',
            launching: 'در حال اجرای شورت‌کات «{name}»…',
            fileOk: '{n} پیامک از فایل خوانده و روی داشبورد ثبت شد',
            fileBad: 'در فایل انتخاب‌شده پیامک معتبر سایرا (RAYKA:...) پیدا نشد',
            allDup: 'پیامک جدیدی نبود؛ همهٔ این پیامک‌ها قبلاً ثبت شده‌اند'
        },
        en: {
            ok: 'Buoy SMS imported & applied ({n} message(s))',
            ackOk: 'Buoy confirmation (ACK) imported & applied',
            bad: 'No valid SAYRA SMS (RAYKA:...) found',
            askRun: 'Run Shortcut "{name}" to read buoy SMS?',
            launching: 'Running Shortcut "{name}"…',
            fileOk: 'Imported {n} SMS message(s) from file',
            fileBad: 'No valid SAYRA SMS (RAYKA:...) found in the selected file',
            allDup: 'No new SMS — all of them were already imported'
        },
        ar: {
            ok: 'تمت قراءة رسالة العوامة وتطبيقها ({n})',
            ackOk: 'تم استلام تأكيد العوامة (ACK) وتطبيقه',
            bad: 'لم يتم العثور على رسالة سايرا صالحة (RAYKA:...)',
            askRun: 'تشغيل اختصار «{name}» لقراءة رسائل العوامات؟',
            launching: 'جارٍ تشغيل الاختصار «{name}»…',
            fileOk: 'تمت قراءة {n} رسالة من الملف وتطبيقها',
            fileBad: 'لا توجد رسالة سايرا صالحة في الملف المحدد',
            allDup: 'لا توجد رسائل جديدة — كلها مسجلة سابقاً'
        }
    };
    function rtx(k) { return (READ_TX[lang()] || READ_TX.fa)[k]; }

    // ====================================================================================
    //  ثبت پیامک بویه داخل همین اپ نصب‌شده (بدون باز شدن Safari)
    //   • با اینترنت: شورت‌کات خودش پیامک را مستقیم به سرور می‌فرستد (Get Contents of URL) و اپ لازم نیست کاری کند.
    //   • بدون اینترنت: شورت‌کات پیامک را در فایل inbox.txt و کلیپ‌بورد می‌گذارد؛ اینجا با یک لمس ثبت می‌شود.
    // ====================================================================================
    var NT = {
        fa: {
            clipNo: 'در کلیپ‌بورد پیامک بویه (RAYKA:) نبود؛ متن پیامک را اینجا پیست کنید.',
            clipDenied: 'اجازهٔ کلیپ‌بورد داده نشد؛ متن پیامک را اینجا پیست کنید.',
            pasteT: 'ثبت پیامک بویه', pasteGo: 'ثبت پیامک', close: 'بستن', pastePh: 'متن پیامک (RAYKA:...) را اینجا پیست کنید',
            noticeT: 'این صفحه در Safari باز شد، نه در اپ سایرا',
            noticeD: 'شورت‌کات قدیمی «Open URL» را اجرا کرده است. پیامک فقط در حافظهٔ Safari ثبت شد و داخل اپ نصب‌شده دیده نمی‌شود. همین حالا «کپی پیامک» را بزنید، اپ سایرا را باز کنید و «ثبت پیامک از کلیپ‌بورد» را بزنید. برای اینکه دیگر Safari باز نشود، شورت‌کات را با راهنمای جدید بسازید.',
            noticeCopy: 'کپی پیامک', copied: 'پیامک کپی شد؛ اپ سایرا را باز کنید و «ثبت پیامک از کلیپ‌بورد» را بزنید.', noticeGuide: 'راهنمای شورت‌کات جدید',
            recT: 'ساخت شورت‌کات SAYRA-SMS (یک‌بار)',
            recD: 'این شورت‌کات پیامک بویه را بدون باز شدن Safari ذخیره می‌کند و (با اینترنت) مستقیم به سرور می‌فرستد.',
            recSteps: [
                'در اپ Shortcuts دکمهٔ + را بزنید و نام شورت‌کات را SAYRA-SMS بگذارید.',
                'اکشن «Get Text from Input» را اضافه کنید (ورودی: Shortcut Input).',
                'اکشن «Append to File»: متن مرحلهٔ ۲ را به فایل SAYRA/inbox.txt اضافه کند (Make New Line روشن).',
                'اکشن «Copy to Clipboard» را با همان متن اضافه کنید.',
                'اکشن «Show Notification»: عنوان «سایرا»، متن «پیامک جدید بویه ذخیره شد؛ اپ سایرا را باز کنید». این همان اعلان خود آیفون است.',
                'اکشن «Text» بگذارید و کلید واسط را در آن بنویسید. برای اشتراک با iCloud این متن را خالی بگذارید و در تنظیمات شورت‌کات (i ← Setup) برایش Import Question بسازید.',
                'آخر از همه «Get Contents of URL»: آدرس = آدرس سرور (دکمهٔ کپی)، Method = POST، Headers: X-Relay-Key = متن مرحلهٔ ۶ و Content-Type = application/json، و Request Body (JSON) با یک فیلد متنی sms برابر متن مرحلهٔ ۲.',
                'بدون اینترنت مرحلهٔ ۷ خطا می‌دهد؛ مشکلی نیست، چون پیامک قبلاً در فایل و کلیپ‌بورد ذخیره شده است.'
            ],
            copyUrl: 'کپی آدرس سرور', copyHdr: 'کپی نام هدر (X-Relay-Key)', copyKey: 'کپی کلید واسط من', openSc: 'باز کردن Shortcuts',
            urlCopied: 'آدرس سرور کپی شد', hdrCopied: 'نام هدر کپی شد', keyCopied: 'کلید کپی شد', noKey: 'کلید در دسترس نیست (آنلاین و با حساب میزبان وارد شوید)',
            secure: 'کلید واسط محرمانه است. اگر شورت‌کات را با iCloud به دیگران می‌دهید، کلید را داخلش نگذارید؛ در تنظیمات شورت‌کات برای آن یک Import Question بسازید.'
        },
        en: {
            clipNo: 'No buoy SMS (RAYKA:) on the clipboard; paste the SMS text here.',
            clipDenied: 'Clipboard access was denied; paste the SMS text here.',
            pasteT: 'Import buoy SMS', pasteGo: 'Import SMS', close: 'Close', pastePh: 'Paste the SMS text (RAYKA:...) here',
            noticeT: 'This page opened in Safari, not in the SAYRA app',
            noticeD: 'The old Shortcut runs “Open URL”. The SMS was saved only in Safari’s storage and is not visible inside the installed app. Tap “Copy SMS” now, open the SAYRA app and tap “Import SMS from clipboard”. To stop Safari from opening, rebuild the Shortcut with the new guide.',
            noticeCopy: 'Copy SMS', copied: 'SMS copied; open the SAYRA app and tap “Import SMS from clipboard”.', noticeGuide: 'New Shortcut guide',
            recT: 'Build the SAYRA-SMS Shortcut (one time)',
            recD: 'This Shortcut stores the buoy SMS without opening Safari and (when online) sends it straight to the server.',
            recSteps: [
                'In Shortcuts tap + and name the shortcut SAYRA-SMS.',
                'Add “Get Text from Input” (input: Shortcut Input).',
                'Add “Append to File”: append the text from step 2 to SAYRA/inbox.txt (Make New Line on).',
                'Add “Copy to Clipboard” with the same text.',
                'Add “Show Notification”: title “SAYRA”, body “New buoy SMS saved; open the SAYRA app”. This is the iPhone’s own notification.',
                'Add a “Text” action holding your relay key. Before sharing via iCloud leave it empty and add an Import Question for it in the shortcut settings (i → Setup).',
                'Last, “Get Contents of URL”: URL = server address (copy button), Method = POST, Headers: X-Relay-Key = the text from step 6 and Content-Type = application/json, Request Body (JSON) with a text field sms set to the text from step 2.',
                'Offline, step 7 fails — that is fine, the SMS was already saved to the file and clipboard.'
            ],
            copyUrl: 'Copy server address', copyHdr: 'Copy header name (X-Relay-Key)', copyKey: 'Copy my relay key', openSc: 'Open Shortcuts',
            urlCopied: 'Server address copied', hdrCopied: 'Header name copied', keyCopied: 'Key copied', noKey: 'Key unavailable (sign in online with the host account)',
            secure: 'The relay key is secret. If you share the Shortcut via iCloud, do not leave the key inside it; add an Import Question for it in the shortcut settings.'
        },
        ar: {
            clipNo: 'لا توجد رسالة عوامة (RAYKA:) في الحافظة؛ الصق نص الرسالة هنا.',
            clipDenied: 'تم رفض إذن الحافظة؛ الصق نص الرسالة هنا.',
            pasteT: 'استيراد رسالة العوامة', pasteGo: 'استيراد', close: 'إغلاق', pastePh: 'الصق نص الرسالة (RAYKA:...) هنا',
            noticeT: 'فُتحت هذه الصفحة في Safari وليس في تطبيق سايرا',
            noticeD: 'الاختصار القديم ينفذ «Open URL». حُفظت الرسالة في ذاكرة Safari فقط ولا تظهر داخل التطبيق المثبّت. اضغط «نسخ الرسالة» الآن ثم افتح تطبيق سايرا واضغط «استيراد الرسالة من الحافظة». ولمنع فتح Safari أعد بناء الاختصار بالدليل الجديد.',
            noticeCopy: 'نسخ الرسالة', copied: 'تم نسخ الرسالة؛ افتح تطبيق سايرا واضغط «استيراد الرسالة من الحافظة».', noticeGuide: 'دليل الاختصار الجديد',
            recT: 'إنشاء اختصار SAYRA-SMS (مرة واحدة)',
            recD: 'يحفظ هذا الاختصار رسالة العوامة دون فتح Safari ويرسلها مباشرة إلى الخادم عند توفر الإنترنت.',
            recSteps: [
                'في تطبيق Shortcuts اضغط + وسمِّ الاختصار SAYRA-SMS.',
                'أضف الإجراء «Get Text from Input» (المدخل: Shortcut Input).',
                'أضف «Append to File»: أضف نص الخطوة 2 إلى الملف SAYRA/inbox.txt (Make New Line مفعّل).',
                'أضف «Copy to Clipboard» بالنص نفسه.',
                'أضف «Show Notification»: العنوان «سايرا» والنص «تم حفظ رسالة عوامة جديدة؛ افتح تطبيق سايرا». هذا إشعار الآيفون نفسه.',
                'أضف إجراء «Text» يحوي مفتاح الوسيط. قبل المشاركة عبر iCloud اتركه فارغاً وأضف له Import Question في إعدادات الاختصار (i ← Setup).',
                'أخيراً «Get Contents of URL»: العنوان = عنوان الخادم (زر النسخ)، Method = POST، Headers: X-Relay-Key = نص الخطوة 6 وContent-Type = application/json، وفي Request Body (JSON) حقل نصي sms يساوي نص الخطوة 2.',
                'بدون إنترنت تفشل الخطوة 7؛ لا مشكلة لأن الرسالة حُفظت مسبقاً في الملف والحافظة.'
            ],
            copyUrl: 'نسخ عنوان الخادم', copyHdr: 'نسخ اسم الترويسة (X-Relay-Key)', copyKey: 'نسخ مفتاحي', openSc: 'فتح Shortcuts',
            urlCopied: 'تم نسخ عنوان الخادم', hdrCopied: 'تم نسخ اسم الترويسة', keyCopied: 'تم نسخ المفتاح', noKey: 'المفتاح غير متاح (سجّل الدخول متصلاً بحساب المضيف)',
            secure: 'مفتاح الوسيط سري. إن شاركت الاختصار عبر iCloud فلا تترك المفتاح داخله؛ أضف له Import Question في إعدادات الاختصار.'
        }
    };
    function nt(k) { return (NT[lang()] || NT.fa)[k]; }
    function isStandalone() {
        try { return window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches); }
        catch (e) { return false; }
    }
    function closeSheet(id) { var e = document.getElementById(id); if (e && e.parentNode) e.parentNode.removeChild(e); }
    function openSheet(id, html) {
        closeSheet(id);
        var ov = document.createElement('div');
        ov.id = id;
        ov.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:10095;display:flex;align-items:flex-end;justify-content:center;background:rgba(2,6,23,.58);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)';
        var box = document.createElement('div');
        box.setAttribute('dir', lang() === 'en' ? 'ltr' : 'rtl');
        box.style.cssText = 'width:min(100%,480px);max-height:90vh;overflow:auto;border-radius:22px 22px 0 0;padding:16px 16px calc(env(safe-area-inset-bottom,0px) + 16px);background:var(--bs-body-bg,#0f172a);color:var(--bs-body-color,#e5e7eb);border:1px solid rgba(148,163,184,.35)';
        box.innerHTML = html;
        ov.appendChild(box);
        ov.addEventListener('click', function (e) { if (e.target === ov) closeSheet(id); });
        document.body.appendChild(ov);
        return box;
    }

    function handleImportText(txt, sender) {
        var r = importSms(txt, sender);
        reportImport(r, false);
        return r;
    }

    function openPasteSheet(prefill, note) {
        var box = openSheet('sx-paste-ov',
            '<h6 class="fw-bold mb-2"><i class="fa-solid fa-paste text-info me-2"></i>' + esc(nt('pasteT')) + '</h6>' +
            (note ? '<p class="small text-muted mb-2">' + esc(note) + '</p>' : '') +
            '<textarea id="sx-paste-ta" class="form-control form-control-sm mb-2" dir="ltr" rows="4" placeholder="' + esc(nt('pastePh')) + '"></textarea>' +
            '<div class="d-grid gap-2"><button type="button" class="btn btn-primary" id="sx-paste-go">' + esc(nt('pasteGo')) + '</button>' +
            '<button type="button" class="btn btn-sm btn-link text-muted" id="sx-paste-x">' + esc(nt('close')) + '</button></div>');
        var ta = box.querySelector('#sx-paste-ta'); ta.value = prefill || '';
        box.querySelector('#sx-paste-x').onclick = function () { closeSheet('sx-paste-ov'); };
        box.querySelector('#sx-paste-go').onclick = function () {
            var r = handleImportText(ta.value, 'Manual');
            if (r.ok || r.dup) closeSheet('sx-paste-ov');
        };
    }

    // دکمهٔ اصلی داخل اپ: پیامک ذخیره‌شده توسط شورت‌کات را از کلیپ‌بورد می‌خواند (iOS یک‌بار «Paste» را می‌پرسد)
    function readFromClipboard() {
        try {
            if (navigator.clipboard && navigator.clipboard.readText) {
                navigator.clipboard.readText().then(function (t) {
                    if (t && /RA[IY]KA:/i.test(t)) handleImportText(t, 'Clipboard');
                    else openPasteSheet('', nt('clipNo'));
                }).catch(function () { openPasteSheet('', nt('clipDenied')); });
                return;
            }
        } catch (e) {}
        openPasteSheet('', nt('clipDenied'));
    }
    function readViaShortcut() { readFromClipboard(); }

    // خواندن فایل inbox.txt (یا هر فایل متنی) که شورت‌کات ساخته؛ چند فایل هم پشتیبانی می‌شود. پیامک‌های تکراری نادیده گرفته می‌شوند.
    function importFromFile() {
        var inp = document.createElement('input');
        inp.type = 'file';
        inp.multiple = true;
        inp.accept = '.txt,.log,.csv,text/plain';
        inp.style.display = 'none';
        inp.onchange = function () {
            var files = [].slice.call(inp.files || []);
            if (!files.length) { inp.remove(); return; }
            var out = [], left = files.length;
            var finish = function () {
                var r = importSms(out.join('\n'), 'SMS File');
                reportImport(r, true);
                inp.remove();
            };
            files.forEach(function (f, i) {
                var fr = new FileReader();
                fr.onload = function () { out[i] = String(fr.result || ''); if (--left === 0) finish(); };
                fr.onerror = function () { out[i] = ''; if (--left === 0) finish(); };
                fr.readAsText(f, 'utf-8');
            });
        };
        document.body.appendChild(inp);
        inp.click();
    }

    function extractUrlSmsParams() {
        var raw = null, from = '';
        try {
            var params = new URLSearchParams(location.search || '');
            raw = params.get('sms_in') || params.get('sms');
            from = params.get('from') || params.get('sender') || '';
        } catch (e) {}
        if (!raw && location.search) {
            var m = location.search.match(/[?&](?:sms_in|sms)=([^&]+)/i);
            if (m && m[1]) {
                try { raw = decodeURIComponent(m[1].replace(/\+/g, ' ')); }
                catch (e) { raw = m[1].replace(/\+/g, ' '); }
            }
        }
        if (!raw && location.hash && /sms_in=|sms=/i.test(location.hash)) {
            try {
                var hp = new URLSearchParams(location.hash.replace(/^#/, ''));
                raw = hp.get('sms_in') || hp.get('sms');
                if (!from) from = hp.get('from') || hp.get('sender') || '';
            } catch (e) {}
            if (!raw) {
                var hm = location.hash.match(/(?:sms_in|sms)=([^&]+)/i);
                if (hm && hm[1]) {
                    try { raw = decodeURIComponent(hm[1].replace(/\+/g, ' ')); }
                    catch (e) { raw = hm[1].replace(/\+/g, ' '); }
                }
            }
        }
        return { raw: raw, from: from };
    }

    // شورت‌کاتِ قدیمی (Open URL) صفحه را در Safari باز می‌کند، نه در اپ نصب‌شده. حافظهٔ Safari جداست؛ پس به کاربر راه نجات می‌دهیم.
    function showSafariNotice(raw) {
        var box = openSheet('sx-safari-ov',
            '<h6 class="fw-bold mb-2"><i class="fa-brands fa-safari text-warning me-2"></i>' + esc(nt('noticeT')) + '</h6>' +
            '<p class="small mb-3" style="line-height:1.7">' + esc(nt('noticeD')) + '</p>' +
            '<div class="d-grid gap-2"><button type="button" class="btn btn-primary" id="sx-sf-copy"><i class="fa-regular fa-copy me-2"></i>' + esc(nt('noticeCopy')) + '</button>' +
            '<button type="button" class="btn btn-outline-info btn-sm" id="sx-sf-guide">' + esc(nt('noticeGuide')) + '</button>' +
            '<button type="button" class="btn btn-sm btn-link text-muted" id="sx-sf-x">' + esc(nt('close')) + '</button></div>');
        box.querySelector('#sx-sf-copy').onclick = function () { copyTextSafe(raw); toast(nt('copied'), 'ok'); };
        box.querySelector('#sx-sf-guide').onclick = function () { closeSheet('sx-safari-ov'); openShortcutRecipe(); };
        box.querySelector('#sx-sf-x').onclick = function () { closeSheet('sx-safari-ov'); };
    }

    function checkIncomingUrlSms() {
        try {
            var q = extractUrlSmsParams();
            if (!q.raw) return;
            var r = importSms(q.raw, q.from || 'iOS Shortcut');
            try {
                var p = new URLSearchParams(location.search || '');
                p.delete('sms_in'); p.delete('sms'); p.delete('from'); p.delete('sender');
                var qs = p.toString();
                history.replaceState(null, '', location.pathname + (qs ? '?' + qs : ''));
            } catch (e) {}
            if (isIOS() && !isStandalone()) { setTimeout(function () { showSafariNotice(q.raw); }, 700); return; }
            setTimeout(function () { reportImport(r, false); }, 900);
        } catch (e) {}
    }

    // راهنمای ساخت شورت‌کات با دکمه‌های کپی (آدرس سرور، نام هدر، کلید واسط)
    function ingestUrl() {
        var base = 'https://gyjynftzwdcfjjgyuetr.supabase.co';
        try { if (typeof SUPABASE_URL === 'string' && SUPABASE_URL) base = SUPABASE_URL; } catch (e) {}
        return base.replace(/\/+$/, '') + '/functions/v1/ingest-buoy-sms';
    }
    function openShortcutRecipe() {
        var key = '';
        try { if (typeof relayKeyValue === 'string' && relayKeyValue) key = relayKeyValue; } catch (e) {}
        var box = openSheet('sx-recipe-ov',
            '<h6 class="fw-bold mb-1"><i class="fa-solid fa-wand-magic-sparkles text-info me-2"></i>' + esc(nt('recT')) + '</h6>' +
            '<p class="small text-muted mb-2">' + esc(nt('recD')) + '</p>' +
            '<ol class="small" style="padding-inline-start:1.2rem;line-height:1.75">' + nt('recSteps').map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
            '<div class="small p-2 rounded mb-2" dir="ltr" style="background:rgba(148,163,184,.14);word-break:break-all;font-family:monospace">' + esc(ingestUrl()) + '</div>' +
            '<div class="d-grid gap-2">' +
            '<button type="button" class="btn btn-outline-info btn-sm" id="sx-rc-url"><i class="fa-regular fa-copy me-1"></i>' + esc(nt('copyUrl')) + '</button>' +
            '<button type="button" class="btn btn-outline-info btn-sm" id="sx-rc-hdr"><i class="fa-regular fa-copy me-1"></i>' + esc(nt('copyHdr')) + '</button>' +
            '<button type="button" class="btn btn-outline-warning btn-sm" id="sx-rc-key"><i class="fa-solid fa-key me-1"></i>' + esc(nt('copyKey')) + '</button>' +
            '<button type="button" class="btn btn-primary" id="sx-rc-open"><i class="fa-solid fa-up-right-from-square me-1"></i>' + esc(nt('openSc')) + '</button>' +
            '<button type="button" class="btn btn-sm btn-link text-muted" id="sx-rc-x">' + esc(nt('close')) + '</button></div>' +
            '<p class="small text-warning mt-2 mb-0" style="line-height:1.6">' + esc(nt('secure')) + '</p>');
        // کلید را از قبل می‌گیریم تا دکمهٔ کپی هنگام لمس همزمان (بدون await) کپی کند؛ iOS کپی بعد از await را رد می‌کند
        if (!key) {
            try {
                if (typeof sb !== 'undefined' && sb && sb.rpc && navigator.onLine !== false) {
                    Promise.resolve(sb.rpc('get_my_relay_key')).then(function (r) { if (r && !r.error && typeof r.data === 'string') key = r.data; }).catch(function () {});
                }
            } catch (e) {}
        }
        box.querySelector('#sx-rc-url').onclick = function () { copyTextSafe(ingestUrl()); toast(nt('urlCopied'), 'ok'); };
        box.querySelector('#sx-rc-hdr').onclick = function () { copyTextSafe('X-Relay-Key'); toast(nt('hdrCopied'), 'ok'); };
        box.querySelector('#sx-rc-key').onclick = function () { if (key) { copyTextSafe(key); toast(nt('keyCopied'), 'ok'); } else toast(nt('noKey'), 'err'); };
        box.querySelector('#sx-rc-open').onclick = function () { try { location.href = 'shortcuts://create-shortcut'; } catch (e) {} };
        box.querySelector('#sx-rc-x').onclick = function () { closeSheet('sx-recipe-ov'); };
    }


    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', checkIncomingUrlSms);
    else setTimeout(checkIncomingUrlSms, 150);
    window.addEventListener('pageshow', checkIncomingUrlSms);
    window.addEventListener('hashchange', checkIncomingUrlSms);

    // ====================================================================================
    //  حالت آفلاین (پیامک): دکمهٔ شناور شیشه‌ای «ثبت پیامک» پایین سمت چپ، به‌جای دکمهٔ صدای موج
    //  + وقتی به اپ برمی‌گردید (iOS)، اعلان داخلی «پیامک جدید ثبت شود؟»
    // ====================================================================================
    var NF = {
        fa: { fab: 'ثبت پیامک بویه', ask: 'ممکن است پیامک جدید بویه رسیده باشد. اطلاعات جدید ثبت شود؟' },
        en: { fab: 'Import buoy SMS', ask: 'A new buoy SMS may have arrived. Import the new data?' },
        ar: { fab: 'استيراد رسالة العوامة', ask: 'قد تكون وصلت رسالة جديدة من العوامة. هل تريد استيراد البيانات الجديدة؟' }
    };
    function nf(k) { return (NF[lang()] || NF.fa)[k]; }
    function ensureSmsFab() {
        if (document.getElementById('sx-sms-fab')) return;
        var st = document.createElement('style');
        st.id = 'sx-sms-fab-css';
        st.textContent =
            'html.sx-sms-mode #sx-ocean-btn{display:none!important}' +
            '#sx-sms-fab{position:fixed;left:14px;bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:2500;width:40px;height:40px;padding:0;border-radius:50%;display:none;align-items:center;justify-content:center;color:var(--bs-body-color,#e0f2fe);font-size:1rem;' +
            'background:linear-gradient(145deg,rgba(255,255,255,.24),rgba(255,255,255,.06));border:1px solid rgba(255,255,255,.34);-webkit-backdrop-filter:blur(14px) saturate(170%);backdrop-filter:blur(14px) saturate(170%);' +
            'box-shadow:0 6px 18px rgba(0,0,0,.30),inset 0 1px 0 rgba(255,255,255,.38);-webkit-tap-highlight-color:transparent}' +
            'html[data-bs-theme=light] #sx-sms-fab{color:#0c4a6e;background:linear-gradient(145deg,rgba(255,255,255,.7),rgba(255,255,255,.3));border-color:rgba(15,23,42,.18)}' +
            'html.sx-sms-mode #sx-sms-fab{display:flex}#sx-sms-fab:active{transform:scale(.93)}' +
            '#sx-sms-fab.pulse::after{content:"";position:absolute;top:-4px;left:-4px;right:-4px;bottom:-4px;border-radius:50%;border:2px solid rgba(56,189,248,.85);animation:sxFabPulse 1.4s ease-out infinite}' +
            '#sx-sms-fab .dot{position:absolute;top:2px;right:2px;width:9px;height:9px;border-radius:50%;background:#f59e0b;display:none}#sx-sms-fab.pulse .dot{display:block}' +
            '@keyframes sxFabPulse{0%{transform:scale(.9);opacity:.9}100%{transform:scale(1.5);opacity:0}}';
        document.head.appendChild(st);
        var b = document.createElement('button');
        b.id = 'sx-sms-fab'; b.type = 'button';
        b.innerHTML = '<i class="fa-solid fa-envelope-open-text"></i><span class="dot"></span>';
        b.title = nf('fab'); b.setAttribute('aria-label', nf('fab'));
        b.addEventListener('click', function () { b.classList.remove('pulse'); readFromClipboard(); });
        document.body.appendChild(b);
    }
    function syncSmsFab() {
        try {
            var a = document.getElementById('auth-screen');
            var on = window.__RAYKA_WEB === true && window.__connMode === 'sms' && !(a && a.offsetHeight > 0);
            document.documentElement.classList.toggle('sx-sms-mode', !!on);
            if (on) ensureSmsFab();
            var f = document.getElementById('sx-sms-fab'); if (f) { f.title = nf('fab'); f.setAttribute('aria-label', nf('fab')); }
        } catch (e) {}
    }
    setInterval(syncSmsFab, 700);
    var hiddenAt = 0, lastAskAt = 0;
    document.addEventListener('visibilitychange', function () {
        try {
            if (document.hidden) { hiddenAt = Date.now(); return; }
            if (!isIOS() || window.__connMode !== 'sms' || !document.documentElement.classList.contains('sx-sms-mode')) return;
            var now = Date.now();
            if (!hiddenAt || now - hiddenAt < 3000 || now - lastAskAt < 25000) return;
            if (document.querySelector('.modal.show,#sx-paste-ov,#sx-safari-ov,#sx-recipe-ov')) return;
            lastAskAt = now;
            var f = document.getElementById('sx-sms-fab'); if (f) f.classList.add('pulse');
            if (typeof sxAsk === 'function') sxAsk(nf('ask'), function () { var g = document.getElementById('sx-sms-fab'); if (g) g.classList.remove('pulse'); readFromClipboard(); });
        } catch (e) {}
    });
    window.addEventListener('rayka-web-sms', function () { var f = document.getElementById('sx-sms-fab'); if (f) f.classList.remove('pulse'); });

    (function () { try { var o = window.sxConfirmYes; if (typeof o === 'function' && !o.__w) { var w = function () { window.__sxLastConfirm = Date.now(); return o.apply(this, arguments); }; w.__w = 1; window.sxConfirmYes = w; } } catch (e) {} })();

    // ---- گزارش واضح بعد از خواندن پیامک: چه چیزی ثبت شد، یا چرا چیزی تغییر نکرد
    var IMP_TX = {
        fa: { unknownId: 'شناسهٔ «{id}» با هیچ‌کدام از بویه‌های شما نمی‌خواند (بویه‌های شما: {k})', unkn: '{n} پیامک برای بویهٔ ناشناس نادیده گرفته شد', unused: 'پیامک بویه شناخته شد ولی چیزی برای نمایش نداشت (کلیدها: {k})', older: 'زمان این پیامک از آخرین داده قدیمی‌تر است' },
        en: { unknownId: 'ID “{id}” matches none of your buoys (yours: {k})', unkn: '{n} SMS for an unknown buoy were ignored', unused: 'Buoy SMS recognised but had nothing to show (keys: {k})', older: 'This SMS is older than the latest data' },
        ar: { unknownId: 'المعرّف «{id}» لا يطابق أي عوامة لديك (عوامتك: {k})', unkn: 'تم تجاهل {n} رسالة لعوامة غير معروفة', unused: 'تم التعرف على رسالة العوامة لكن لا تحتوي على ما يُعرض (المفاتيح: {k})', older: 'هذه الرسالة أقدم من آخر البيانات' }
    };
    function reportImport(r, fromFile) {
        var T = IMP_TX[lang()] || IMP_TX.fa, msg, kind = 'ok';
        if (r.ok) {
            msg = r.summary ? r.summary : (r.acks > 0 && r.telem === 0 ? rtx('ackOk') : (fromFile ? rtx('fileOk') : rtx('ok')).replace('{n}', r.count));
            if (r.latest) msg += ' · ' + r.latest;
            if (r.older) msg += ' — ' + T.older;
            if (r.unknown) msg += ' · ' + T.unkn.replace('{n}', r.unknown);
            try { if (typeof sxFeedback === 'function') sxFeedback('success'); } catch (e) {}
        } else if (r.unknown) { msg = T.unknownId.replace('{id}', r.unknownIds || '?').replace('{k}', r.known || '-'); kind = 'err'; }
        else if (r.unused) { msg = T.unused.replace('{k}', r.unusedKeys || '-'); kind = 'err'; }
        else if (r.dup) { msg = rtx('allDup'); }
        else { msg = fromFile ? rtx('fileBad') : rtx('bad'); kind = 'err'; }
        toast(msg, kind);
    }

    // ---- بعد از اتصال به اینترنت: پیامک‌های ثبت‌شده در حالت آفلاین به سرور می‌روند (از راه ingest-buoy-sms؛ ثبت مستقیم تلمتری توسط RLS برای کاربر بسته است)
    var UPL = { busy: false, blockedUntil: 0, p: null };
    function ingestUrl2() {
        var base = 'https://gyjynftzwdcfjjgyuetr.supabase.co';
        try { if (typeof SUPABASE_URL === 'string' && SUPABASE_URL) base = SUPABASE_URL; } catch (e) {}
        return base.replace(/\/+$/, '') + '/functions/v1/ingest-buoy-sms';
    }
    function getRelayKeyAsync() {
        try { if (typeof relayKeyValue === 'string' && relayKeyValue) return Promise.resolve(relayKeyValue); } catch (e) {}
        try {
            if (typeof sb !== 'undefined' && sb && sb.rpc && navigator.onLine) {
                return Promise.resolve(sb.rpc('get_my_relay_key')).then(function (r) { return (r && !r.error && typeof r.data === 'string') ? r.data : ''; }).catch(function () { return ''; });
            }
        } catch (e) {}
        return Promise.resolve('');
    }
    function markSmsSynced(id) {
        var inbox = jp(lg(INBOX), []);
        inbox.forEach(function (m) { if (m.id === id) { m.syncedMain = true; m.syncedAt = Date.now(); delete m.syncErr; delete m.syncSkip; } });
        ls(INBOX, JSON.stringify(inbox));
    }
    // سرور پیامک را دید ولی نپذیرفت (مثلاً بویه برای این حساب پیدا نشد): علت ذخیره می‌شود و بی‌نهایت تکرار نمی‌شود
    function markSmsFailed(id, reason) {
        var inbox = jp(lg(INBOX), []);
        inbox.forEach(function (m) { if (m.id === id) { m.syncedMain = false; m.syncSkip = true; m.syncErr = String(reason || '').slice(0, 160); } });
        ls(INBOX, JSON.stringify(inbox));
    }
    // شناسهٔ بویه را همان‌طور که اپ تشخیص داده (مثلاً ID=14 یا 582134-014) به شناسهٔ دقیق بویه تبدیل می‌کند؛ سرور فقط شناسهٔ دقیق را می‌پذیرد
    function canonicalSms(body, sender) {
        try {
            var p = parseSms(body, sender);
            if (!p || !p.id || !findBuoy(p.id)) return String(body || '');
            var line = String(p.raw);
            if (/(^|[:,])\s*ID\s*=/i.test(line)) return line.replace(/(^|[:,])(\s*)ID\s*=\s*[^,]*/i, function (m, a, sp) { return a + sp + 'ID=' + p.id; });
            return line.replace(/^(RA[IY]KA:)/i, '$1ID=' + p.id + ',');
        } catch (e) { return String(body || ''); }
    }
    function senderForServer(s) { var d = String(s || '').replace(/\D/g, ''); return d.length >= 7 ? String(s) : undefined; }
    var UP_TX = {
        fa: { sent: '{n} پیامک ثبت‌شده در حالت آفلاین به سرور ارسال شد', bad: '{n} پیامک به سرور رسید ولی پذیرفته نشد (بویه برای این حساب پیدا نشد یا هنوز تأیید نشده)', key: 'کلید واسط نامعتبر است؛ دوباره وارد شوید یا کلید جدید بگیرید' },
        en: { sent: '{n} offline message(s) uploaded to the server', bad: '{n} message(s) reached the server but were not accepted (buoy not found for this account or not confirmed)', key: 'Relay key is invalid; sign in again or get a new key' },
        ar: { sent: 'تم رفع {n} رسالة مسجّلة دون اتصال إلى الخادم', bad: 'وصلت {n} رسالة إلى الخادم لكن لم تُقبل (العوامة غير موجودة لهذا الحساب أو غير مؤكدة)', key: 'مفتاح الوسيط غير صالح؛ سجّل الدخول مجدداً أو احصل على مفتاح جديد' }
    };
    function upt(k) { var l = 'fa'; try { l = lang(); } catch (e) {} return (UP_TX[l] || UP_TX.fa)[k]; }
    function freshRelayKey() {
        try {
            if (typeof sb !== 'undefined' && sb && sb.rpc && navigator.onLine) {
                return Promise.resolve(sb.rpc('get_my_relay_key')).then(function (r) { return (r && !r.error && typeof r.data === 'string') ? r.data : ''; }).catch(function () { return ''; });
            }
        } catch (e) {}
        return Promise.resolve('');
    }
    // یک‌بار: پیامک‌هایی که قبلاً اشتباهاً «ارسال‌شده» علامت خورده بودند (سرور ۲۰۲/نادیده گرفته بود) دوباره در صف قرار می‌گیرند
    (function migrateInbox47() {
        try {
            if (lg('rayka_mig_v47') === '1') return;
            var inbox = jp(lg(INBOX), []), lim = Date.now() - 7 * 86400000;
            inbox.forEach(function (m) {
                if (m && m.mode === 'pwa_sms' && m.syncedMain === true && !m.syncedAt && (m.receivedAt || 0) > lim && !/ALERT\s*=|LEAK\s*=\s*1/i.test(m.body || '')) m.syncedMain = false;
            });
            ls(INBOX, JSON.stringify(inbox));
            ls('rayka_mig_v47', '1');
        } catch (e) {}
    })();
    function flushUnsyncedSms(force) {
        try {
            if (force === true) UPL.blockedUntil = 0;
            if (UPL.busy) return UPL.p || Promise.resolve();
            if (!navigator.onLine || Date.now() < UPL.blockedUntil) return Promise.resolve();
            if (window.__connMode && window.__connMode !== 'online') return Promise.resolve();
            var pend = jp(lg(INBOX), []).filter(function (m) { return m.syncedMain === false && m.mode === 'pwa_sms' && !m.syncSkip; });
            if (!pend.length) return Promise.resolve();
            UPL.busy = true;
            var sent = 0, rejected = 0, keyBad = false;
            UPL.p = getRelayKeyAsync().then(function (key) {
                if (!key) { UPL.blockedUntil = Date.now() + 600000; return; }
                var list = pend.slice().reverse().slice(0, 200), i = 0, retriedKey = false;     // قدیمی‌ترین اول
                function next() {
                    if (i >= list.length) return Promise.resolve();
                    var m = list[i++];
                    var payload = { sms: canonicalSms(m.body, m.sender) };
                    var snd = senderForServer(m.sender); if (snd) payload.sender = snd;
                    return fetch(ingestUrl2(), { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Relay-Key': key }, body: JSON.stringify(payload) })
                        .then(function (r) {
                            return r.text().then(function (txt) {
                                if (r.status === 200) { markSmsSynced(m.id); sent++; return next(); }
                                if (r.status === 202) {
                                    if (/waiting for buoy pairing/i.test(txt)) return next();                // بویه هنوز اتصال را تأیید نکرده؛ بعداً دوباره
                                    markSmsFailed(m.id, txt); rejected++; return next();                    // نادیده گرفته شد؛ علت ذخیره شد
                                }
                                if (r.status === 400) { markSmsFailed(m.id, txt || 'invalid'); rejected++; return next(); }
                                if (r.status === 401) {
                                    if (!retriedKey) {                                                       // کلید قدیمی/عوض‌شده؟ یک‌بار کلید تازه بگیر
                                        retriedKey = true;
                                        return freshRelayKey().then(function (k2) { if (k2 && k2 !== key) { key = k2; i--; return next(); } keyBad = true; throw new Error('http 401'); });
                                    }
                                    keyBad = true; throw new Error('http 401');
                                }
                                throw new Error('http ' + r.status);
                            });
                        });
                }
                return next().catch(function () { UPL.blockedUntil = Date.now() + 600000; });
            }).then(function () {
                UPL.busy = false; UPL.p = null;
                if (sent > 0) toast(upt('sent').replace('{n}', sent), 'ok');
                if (rejected > 0) toast(upt('bad').replace('{n}', rejected), 'err');
                if (keyBad) toast(upt('key'), 'err');
            }, function () { UPL.busy = false; UPL.p = null; });
            return UPL.p;
        } catch (e) { UPL.busy = false; return Promise.resolve(); }
    }
    window.addEventListener('online', function () { UPL.blockedUntil = 0; setTimeout(flushUnsyncedSms, 3000); });
    setInterval(flushUnsyncedSms, 60000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') setTimeout(flushUnsyncedSms, 1200); });
    window.addEventListener('pageshow', function () { setTimeout(flushUnsyncedSms, 1500); });
    setTimeout(flushUnsyncedSms, 8000);

    window.__raykaWebSms = {
        flushUnsynced: flushUnsyncedSms,
        canonicalSms: canonicalSms,
        clientDelivery: clientDelivery,
        queueServerCommand: queueServerCommand,
        parseSms: parseSms,
        importSms: importSms,
        readViaShortcut: readViaShortcut,
        readFromClipboard: readFromClipboard,
        openShortcutRecipe: openShortcutRecipe,
        importFromFile: importFromFile,
        openShortcutInstaller: openShortcutInstaller,
        openSetupWizard: function () { openIosSetupWizard(true); },
        maybeOpenSetupWizardIfPending: function () { if (isIOS() && lg(SC_DONE_KEY) !== '1') openIosSetupWizard(false); },
        copyKeywordAndOpenShortcuts: copyKeywordAndOpenShortcuts,
        getShortcutInstallUrl: getShortcutInstallUrl,
        setShortcutInstallUrl: setShortcutInstallUrl,
        getReadShortcutName: getReadShortcutName,
        setReadShortcutName: setReadShortcutName,
        buildReadShortcutHref: buildReadShortcutHref,
        buildSmsHref: buildSmsHref,
        openNativeSms: openNativeSms,
        showComposer: showSmsComposerSheet,
        hideComposer: hideSmsSheet,
        clearBatchQueue: function () { clearBatchQueue(true); },
        getBatchCount: function () { return batchQueue.items.length; },
        snapshotFleet: snapshotLiveFleetToCache,
        saveBuoySim: saveBuoySim,
        getInbox: function () { return jp(lg(INBOX), []); },
        getOutbox: function () { return jp(lg(OUTBOX), []); },
        getCommands: function () { return jp(lg(CMDS), []); },
        clearHistory: function () { ls(INBOX, '[]'); ls(OUTBOX, '[]'); }
    };

    // ------------------------------------------------------------------ «LocalApi» در جاوااسکریپت
    function dataJson() {
        return {
            now: new Date().toISOString(),
            owner_id: cache.owner_id || 'local',
            buoys: cache.buoys,
            telemetry: cache.telemetry,
            alerts: cache.alerts,
            commands: jp(lg(CMDS), [])
        };
    }
    function api(method, path, body) {
        var p = path.split('?')[0], b = jp(body, {});
        if (method === 'GET' && p === '/api/ping') return [200, { ok: true, role: 'host', web: true }];
        if (method === 'GET' && p === '/api/data') return [200, dataJson()];
        if (method === 'GET' && p === '/api/commands') return [200, { commands: jp(lg(CMDS), []) }];
        if (method === 'POST' && p === '/api/rpc/ack_all_buoy_alerts') {
            cache.alerts = cache.alerts.map(function (a) { return Object.assign({}, a, { acked_at: a.acked_at || new Date().toISOString() }); });
            saveCache();
            return [200, { ok: true }];
        }
        if (method === 'POST' && p === '/api/buoy-update') {
            cache.buoys = cache.buoys.map(function (x) {
                return x.id === b.id
                    ? Object.assign({}, x, b.patch || {}, { meta: Object.assign({}, x.meta || {}, (b.patch && b.patch.meta) || {}) })
                    : x;
            });
            var d = jp(lg(DIRTY), []);
            d.push({ id: b.id, patch: b.patch || {}, at: Date.now() });
            ls(DIRTY, JSON.stringify(d.slice(-60)));
            saveCache();
            return [200, { ok: true }];
        }
        if (method === 'POST' && p === '/api/fn/buoy-command') {
            return createLocalCommand(b);
        }
        return [404, {}];
    }

    // ------------------------------------------------------------------ پل بومی (نسخهٔ وب)
    var N = {
        fileGet: function (n) { return lg(P + n) || ''; },
        fileSet: function (n, v) { return ls(P + n, v); },
        fileDelete: function (n) { try { localStorage.removeItem(P + n); } catch (e) {} },
        fleetSave: function (j) {
            var a = jp(j, null);
            if (a && a.length) {
                var oldById = {};
                cache.buoys.forEach(function (x) { if (x && x.id) oldById[x.id] = x; });
                cache.buoys = a.map(function (row) {
                    var o = oldById[row.id] || {};
                    var sim = normDigits(row.sim_number || (row.meta && row.meta.buoySim) || o.sim_number || lg('rayka_sim_' + row.id) || '');
                    if (sim) {
                        row = Object.assign({}, row, { sim_number: sim, meta: Object.assign({}, row.meta || {}, { buoySim: sim }) });
                        ls('rayka_sim_' + row.id, sim);
                    }
                    return row;
                });
                saveCache();
            }
        },
        fleetDirty: function () { return lg(DIRTY) || '[]'; },
        fleetClearDirty: function (id) {
            if (!id) { try { localStorage.removeItem(DIRTY); } catch (e) {} return; }
            var d = jp(lg(DIRTY), []).filter(function (x) { return x && x.id !== id; });
            ls(DIRTY, JSON.stringify(d));
        },
        queueTelemetry: function (line, tsMs) {
            if (!line) return;
            importSms(line, 'Buoy WiFi');
        },
        localApi: function (id, m, p, body) {
            var path = String(p || '').split('?')[0];
            if (m === 'POST' && path === '/api/fn/buoy-command') {
                promptOfflineCommandAsync(jp(body, {}), function (r) {
                    if (window.__raykaLocalResult) window.__raykaLocalResult(id, r[0], JSON.stringify(r[1]));
                });
                return;
            }
            var r = api(m, p, body);
            Promise.resolve().then(function () { if (window.__raykaLocalResult) window.__raykaLocalResult(id, r[0], JSON.stringify(r[1])); });
        },
        espFetch: function (id, m, p, body, ct) {
            var done = function (s, t) { if (window.__raykaEspResult) window.__raykaEspResult(id, s, t); };
            var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 6000);
            fetch('http://192.168.4.1' + p, { method: m, body: m === 'GET' ? undefined : body, headers: ct ? { 'Content-Type': ct } : {}, signal: c.signal, cache: 'no-store' })
                .then(function (r) { return r.text().then(function (x) { clearTimeout(t); done(r.status, x); }); })
                .catch(function () { clearTimeout(t); done(0, ''); });
        },
        espWifiOn: function () { return false; },
        openWifiSettings: function () {
            try { window.open('http://192.168.4.1', '_blank'); } catch (e) {}
        },
        openUrl: function (u) { try { window.open(u, '_blank'); } catch (e) { location.href = u; } },
        vibrate: function (pattern) {
            if (!origVibrate) return;
            try {
                var p = typeof pattern === 'string' ? JSON.parse(pattern) : pattern;
                origVibrate(p);
            } catch (e) {}
        },
        stopAlarm: function () {},
        testAlarm: function () {},
        setRelayKey: function () {},
        saveFile: function (dataUrl, name, mime) {
            try {
                var a = document.createElement('a');
                a.href = dataUrl;
                a.download = name || 'download';
                document.body.appendChild(a);
                if (origAnchorClick) origAnchorClick.call(a); else a.click();
                setTimeout(function () { a.remove(); }, 500);
            } catch (e) {}
        },
        appVersion: function () { return 'pwa-3.6'; },
        hostInfo: function () { return JSON.stringify({ enabled: false, running: false, port: 8080, hostToken: '', guestToken: '', addresses: [], unsupported: true }); },
        hostSet: function () {},
        hostNewTokens: function () {},
        relayStatus: function () {
            var inb = jp(lg(INBOX), []), outb = jp(lg(OUTBOX), []);
            return JSON.stringify({
                serviceEnabled: false, onlineEnabled: false, offlineEnabled: true,
                mainUrl: '', localUrl: '', keySet: false, keyMasked: '',
                total: inb.length, synced: 0, queued: outb.length,
                version: 'pwa-3.6', storage: 'browser', web: true, allowed: []
            });
        },
        relayInbox: function (lim) { return JSON.stringify(jp(lg(INBOX), []).slice(0, lim || 80)); },
        relayOutgoing: function (lim) { return JSON.stringify(jp(lg(OUTBOX), []).slice(0, lim || 80)); },
        relaySave: function () { return false; },
        relayToggleService: function () {},
        relayFlush: function () {},
        relayCheckNow: function () {},
        relayAddNumber: function () { return 'invalid'; },
        relayRemoveNumber: function () {},
        relayRequestPermissions: function () {},
        relayBatterySettings: function () {}
    };
    window.RaykaNative = N;
})();
;

/* ==== app-config.js ==== */
// ============================================================================
//  app-config.js — ثابت‌های پیکربندی اپ (فقط همین‌جا تغییر دهید)
// ============================================================================
window.RAYKA_CFG = Object.assign({
    // مصرف هر ارسال پیامک بویه بر حسب mAh. مقدار دقیق بعداً جایگزین شود (فقط همین یک عدد).
    CONSUMPTION_PER_TX_MAH: 3.0,
    // وقتی کد Supabase برای رمز امنیتی / تأیید ایمیل آماده شد true شود؛ تا آن موقع فقط حالت آزمایشی محلی است.
    SEC_BACKEND_READY: true,
    // مدت باز ماندن کادر کدرشده بعد از وارد کردن رمز (میلی‌ثانیه)
    SEC_UNLOCK_MS: 3 * 60 * 1000,
    // نشانی سایت آنلاین (برای QR اشتراک‌گذاری)
    SITE_URL: 'https://sayra-buoy.amirsh00.ir',
    // حدنصاب شارژ ایمن بویه در پایان ماموریت (٪) و ولتاژ اسمی باتری ۲ سلولی برای محاسبهٔ Wh
    SAFE_MIN_PCT: 20,
    NOMINAL_V: 7.4,
    // لینک اشتراک iCloud شورت‌کات آیفون (پس از یک‌بار ساخت شورت‌کات SAYRA-SMS روی آیفون و Share > Copy iCloud Link، لینک را اینجا قرار دهید تا برای همهٔ کاربران با یک لمس نصب شود)
    IOS_SHORTCUT_URL: 'https://www.icloud.com/shortcuts/236fa3bf8cee4aaab1e27d4e4195ee7f',
    IOS_SHORTCUT_NAME: 'SAYRA-SMS'
}, window.RAYKA_CFG || {});
;

/* ==== app-perf.js ==== */
// ============================================================================
//  app-perf.js — بهینه‌سازی واقعی سرعت اسکرول، لمس دکمه‌ها و حالت مصرف بهینه (v3.6)
//   ۱) حذف content-visibility:auto و IntersectionObserver حین اسکرول (عامل اصلی لگ اسکرول در iOS Safari)
//   ۲) touch-action:manipulation روی تمام دکمه‌ها/کلیدها برای واکنش فوری بدون تأخیر لمس
//   ۳) «مصرف بهینه»: خاموش‌کردن واقعی blur، سایه‌ها و انیمیشن‌های اضافی (فقط انیمیشن آفلاین و نوتیف صف می‌ماند)
//   ۴) توقف خودکار انیمیشن‌ها در پس‌زمینه (html.sx-hid)
// ============================================================================
(function () {
    'use strict';
    var KEY = 'sx_lite';
    function $(id) { return document.getElementById(id); }
    function lang() { try { return currentLang(); } catch (e) { return 'fa'; } }
    function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }

    var weak = false;
    try { weak = (navigator.deviceMemory && navigator.deviceMemory <= 3) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4); } catch (e) {}
    function isLite() { var p = ls(KEY); return p === '1' || (p === null && !!weak); }

    var TX = {
        fa: { t: 'بهینه‌سازی مصرف', d: 'مصرف بهینه همهٔ انیمیشن‌ها، شیشه‌ای/blur و سایه‌های سنگین را خاموش می‌کند تا بیشترین سرعت را داشته باشید؛ فقط انیمیشن‌های آفلاین می‌مانند.', on: 'مصرف بهینه', off: 'مصرف عادی' },
        en: { t: 'Power optimisation', d: 'Optimised mode turns off animations, glass blur and heavy shadows for maximum speed; only offline animations stay.', on: 'Optimised', off: 'Normal' },
        ar: { t: 'تحسين الاستهلاك', d: 'الوضع المحسّن يوقف الحركات والزجاج والظلال لأقصى سرعة؛ وتبقى حركات الوضع غير المتصل فقط.', on: 'مُحسَّن', off: 'عادي' }
    };
    function tx(k) { return (TX[lang()] || TX.fa)[k]; }

    var K = 'html body.sx-lite>:not(#sxms):not(#sx-ios-onb):not(#sx-wcmd-ov):not(#sxu-toasts)';
    var css = document.createElement('style');
    css.id = 'sx-perf-css';
    css.textContent = [
        /* واکنش فوری لمس و اسکرول روان در iOS و اندروید */
        'html,body{-webkit-overflow-scrolling:touch}',
        'button,a,label,input,select,.btn,.nav-link-custom,.nav-link-sub,.sx-ctl-row,.sx-systab,.sxt-btn,.sx-seg button,.sx-conn-tag,.sxf-power,.sxf-seg button,.sxf-levels button,.sxm-b,.sx-acc-head,.sx-cal-day{touch-action:manipulation;-webkit-tap-highlight-color:transparent}',
        /* سبک‌تر کردن blur سنگین در حالت عادی بدون تغییر ظاهر شیشه‌ای */
        '.sx-island,.offcanvas,.modal-content{-webkit-backdrop-filter:blur(8px)!important;backdrop-filter:blur(8px)!important}',
        'html.sx-hid *,html.sx-hid *::before,html.sx-hid *::after{animation-play-state:paused!important}',
        /* حالت مصرف بهینه: غلبهٔ کامل بر همهٔ transitionها و blurها */
        'html body.sx-lite *,html body.sx-lite *::before,html body.sx-lite *::after{-webkit-backdrop-filter:none!important;backdrop-filter:none!important;text-shadow:none!important}',
        K + ',' + K + ' *:not(.spinner-border):not(.spinner-grow),' + K + ' *::before,' + K + ' *::after{animation:none!important;transition:none!important;filter:none!important}',
        'html body.sx-lite .card,html body.sx-lite .sx-box,html body.sx-lite .sx-set-block,html body.sx-lite .sx-island{box-shadow:none!important}',
        'html body.sx-lite .sx-island,html body.sx-lite .offcanvas,html body.sx-lite #sxms .pn{background-color:rgba(15,23,42,.97)!important}',
        'html[data-bs-theme=light] body.sx-lite .sx-island,html[data-bs-theme=light] body.sx-lite .offcanvas{background-color:rgba(255,255,255,.98)!important}',
        'html body.sx-lite .sx-pbc:not(.open) .sx-pbc-in{filter:none!important;opacity:.12}',
        'html body.sx-lite .sx-pane.on{animation:none!important}'
    ].join('\n');
    document.head.appendChild(css);

    function apply() {
        var lite = isLite();
        if (document.body) document.body.classList.toggle('sx-lite', lite);
        var sw = $('sx-opt-sw'); if (sw) sw.checked = lite;
        var l = $('sx-opt-state'); if (l) { l.textContent = lite ? tx('on') : tx('off'); l.classList.toggle('on', lite); }
        var t = $('sx-opt-title'); if (t) t.textContent = tx('t');
        var d = $('sx-opt-desc'); if (d) d.textContent = tx('d');
    }
    window.__sxOptBlock = function () {
        var w = document.createElement('div'); w.className = 'sx-set-block sx-opt'; w.id = 'sx-opt-block';
        w.innerHTML = '<div class="sx-set-title"><i class="fa-solid fa-leaf text-success"></i><span id="sx-opt-title"></span></div>' +
            '<label class="sx-opt-row"><span class="sx-opt-state" id="sx-opt-state"></span><span class="form-check form-switch"><input class="form-check-input" type="checkbox" id="sx-opt-sw"></span></label>' +
            '<p class="text-muted small mb-0 mt-2" id="sx-opt-desc"></p>';
        w.querySelector('#sx-opt-sw').addEventListener('change', function () { ls(KEY, this.checked ? '1' : '0'); apply(); });
        setTimeout(apply, 0);
        return w;
    };
    window.__sxPerf = { isLite: isLite, apply: apply };

    document.addEventListener('visibilitychange', function () { document.documentElement.classList.toggle('sx-hid', document.hidden); });

    function boot() {
        apply();
        // فقط زمانی که زبان عوض شود یا تب تنظیمات باز باشد برچسب را هماهنگ کن (بدون اسکن سنگین کارت‌ها)
        window.addEventListener('sx-lang', apply);
        setInterval(function () { if (!document.hidden && $('sx-opt-sw')) apply(); }, 5000);
    }
    if (document.body) boot(); else window.addEventListener('DOMContentLoaded', boot);
})();
;

/* ==== app-skin.js ==== */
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
        try { if (typeof renderFleetLists === 'function') renderFleetLists(); } catch (e) {}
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
            var stt = d && d.state;
            if (ok && body.kind === 'fan' && stt !== 'cancelled') { window.__fanOpt = window.__fanOpt || {}; window.__fanOpt[b.id] = { m: body.m, a: body.a, p: body.p, l: body.l, on: body.on }; }
            return { ok: ok, status: ok ? 200 : 0, json: ok ? { ok: 1, state: stt } : d, text: '' };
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

    // لیفلت با مختصات تهی (بویه‌ای که هنوز موقعیت ندارد) خطای unhandled نمی‌دهد
    try {
        if (window.L && L.Map) {
            ['flyTo', 'setView', 'panTo'].forEach(function (m) {
                var o = L.Map.prototype[m]; if (!o) return;
                L.Map.prototype[m] = function (ll) {
                    var ok = ll && (Array.isArray(ll) ? (ll[0] != null && ll[1] != null) : (ll.lat != null && ll.lng != null));
                    return ok ? o.apply(this, arguments) : this;
                };
            });
        }
    } catch (e) {}
    if (window.__RAYKA_WEB) {   // نسخهٔ وب (آیفون/ویندوز/مک): فرمان با Messages؛ پیامک بویه با یک لمس از کلیپ‌بورد/فایل شورت‌کات ثبت می‌شود
        var __bnBtn = function (cls, icon, js, txt) { return '<button type="button" class="btn btn-sm ' + cls + '" onclick="' + js + '"><i class="fa-solid ' + icon + ' me-1"></i>' + txt + '</button>'; };
        var __bnW = 'window.__raykaWebSms&&window.__raykaWebSms.';
        BN.fa.sms = '<b>حالت آفلاین (پیامک):</b> فرمان‌ها با Messages ارسال می‌شود. پیامک بویه را (که شورت‌کات ذخیره کرده) با یک لمس در همین اپ ثبت کنید. ' +
            '<div class="d-flex flex-wrap gap-2 mt-2">' + __bnBtn('btn-primary', 'fa-paste', __bnW + 'readViaShortcut()', 'ثبت پیامک از کلیپ‌بورد') +
            __bnBtn('btn-outline-success', 'fa-file-lines', __bnW + 'importFromFile()', 'خواندن فایل پیامک') +
            __bnBtn('btn-outline-info', 'fa-comment-sms', "showSection(\'relay-settings\')", 'راهنمای شورت‌کات') + '</div>';
        BN.en.sms = '<b>Offline mode (SMS):</b> commands open in Messages. Import the buoy SMS your Shortcut saved with one tap, inside this app. ' +
            '<div class="d-flex flex-wrap gap-2 mt-2">' + __bnBtn('btn-primary', 'fa-paste', __bnW + 'readViaShortcut()', 'Import SMS from clipboard') +
            __bnBtn('btn-outline-success', 'fa-file-lines', __bnW + 'importFromFile()', 'Read SMS file') +
            __bnBtn('btn-outline-info', 'fa-comment-sms', "showSection(\'relay-settings\')", 'Shortcut guide') + '</div>';
        BN.ar.sms = '<b>وضع عدم الاتصال (SMS):</b> تُرسل الأوامر عبر Messages. استورد رسالة العوامة التي حفظها الاختصار بلمسة واحدة داخل هذا التطبيق. ' +
            '<div class="d-flex flex-wrap gap-2 mt-2">' + __bnBtn('btn-primary', 'fa-paste', __bnW + 'readViaShortcut()', 'استيراد الرسالة من الحافظة') +
            __bnBtn('btn-outline-success', 'fa-file-lines', __bnW + 'importFromFile()', 'قراءة ملف الرسائل') +
            __bnBtn('btn-outline-info', 'fa-comment-sms', "showSection(\'relay-settings\')", 'دليل الاختصار') + '</div>';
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
        setInterval(function () { if (document.hidden) return; mountTag(); mountFanNote(); refreshTag(); fixTexts(); }, 2500);
        window.addEventListener('sx-lang', refreshTag);
    }
    var skinBooted = false;
    function bootSkinOnce() { if (skinBooted) return; skinBooted = true; boot(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(bootSkinOnce, 50); });
    else setTimeout(bootSkinOnce, 50);
    window.addEventListener('load', bootSkinOnce);
})();
;

/* ==== skin/local-config.js ==== */
window.SAYRA_LOCAL={"ssid": "SAYRA-Buoy", "pass": "SAYRA-1405", "host": "sayra.local", "ip": "192.168.4.1", "code": "", "warnBatt": 6.6, "warnTemp": 45, "pins": {"tx": 4, "rx": 5, "ri": 14, "leak": -1, "vbat": 1, "solar": 2, "sda": 8, "scl": 9, "ow": 10, "fan": -1, "disp": -1, "skt": 6, "robot": 7}};
;

/* ==== skin/qr.js ==== */
/* qr.js — تولیدکنندهٔ QR کوچک و آفلاین (حالت بایت، سطح تصحیح M، نسخه ۱ تا ۱۰ ≈ تا ۲۱۳ بایت).
 * استفاده:  sayraQR('متن')  →  رشتهٔ <svg>  */
(function () {
  'use strict';
  var ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26], BLK = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
  function raw(v) {
    var r = (16 * v + 128) * v + 64;
    if (v >= 2) { var a = Math.floor(v / 7) + 2; r -= (25 * a - 10) * a - 55; if (v >= 7) r -= 36; }
    return r;
  }
  function mul(x, y) { var z = 0; for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 255; }
  function rs(data, d) {
    var div = [], i, j; for (i = 0; i < d - 1; i++) div.push(0); div.push(1);
    var root = 1;
    for (i = 0; i < d; i++) { for (j = 0; j < d; j++) { div[j] = mul(div[j], root); if (j + 1 < d) div[j] ^= div[j + 1]; } root = mul(root, 2); }
    var res = []; for (i = 0; i < d; i++) res.push(0);
    data.forEach(function (b) { var f = b ^ res.shift(); res.push(0); div.forEach(function (c, k) { res[k] ^= mul(c, f); }); });
    return res;
  }
  function utf8(s) { return Array.prototype.slice.call(new TextEncoder().encode(s)); }
  function make(text) {
    var bytes = utf8(text), ver, cap;
    for (ver = 1; ver <= 10; ver++) { cap = Math.floor(raw(ver) / 8) - ECC[ver] * BLK[ver]; if (bytes.length + 2 + (ver >= 10 ? 1 : 0) <= cap) break; }
    if (ver > 10) throw new Error('QR: متن بلند است');
    var bits = [];
    function put(val, n) { for (var i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
    put(4, 4); put(bytes.length, ver >= 10 ? 16 : 8); bytes.forEach(function (b) { put(b, 8); });
    var capBits = cap * 8;
    put(0, Math.min(4, capBits - bits.length)); while (bits.length % 8) bits.push(0);
    for (var pad = 0xEC; bits.length < capBits; pad ^= 0xEC ^ 0x11) put(pad, 8);
    var data = []; for (var i = 0; i < bits.length; i += 8) { var b = 0; for (var k = 0; k < 8; k++) b = (b << 1) | bits[i + k]; data.push(b); }
    // بلوک‌ها + تصحیح خطا
    var nb = BLK[ver], el = ECC[ver], rc = Math.floor(raw(ver) / 8), ns = nb - rc % nb, sl = Math.floor(rc / nb), blocks = [], p = 0;
    for (i = 0; i < nb; i++) { var dat = data.slice(p, p + sl - el + (i < ns ? 0 : 1)); p += dat.length; var ec = rs(dat, el); if (i < ns) dat.push(0); blocks.push(dat.concat(ec)); }
    var cw = [];
    for (i = 0; i < blocks[0].length; i++) blocks.forEach(function (bl, j) { if (i !== sl - el || j >= ns) cw.push(bl[i]); });
    // ماتریس
    var size = ver * 4 + 17, m = [], f = [];
    for (i = 0; i < size; i++) { m.push(new Array(size).fill(false)); f.push(new Array(size).fill(false)); }
    function sf(x, y, v) { m[y][x] = v; f[y][x] = true; }
    for (i = 0; i < size; i++) { sf(6, i, i % 2 === 0); sf(i, 6, i % 2 === 0); }
    function finder(cx, cy) { for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) { var d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy; if (x >= 0 && x < size && y >= 0 && y < size) sf(x, y, d !== 2 && d !== 4); } }
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    var pos = [];
    if (ver > 1) { var na = Math.floor(ver / 7) + 2, step = Math.ceil((ver * 4 + 4) / (na * 2 - 2)) * 2; pos = [6]; for (var ps = size - 7; pos.length < na; ps -= step) pos.splice(1, 0, ps); }
    pos.forEach(function (ax, a) { pos.forEach(function (ay, b) {
      if ((a === 0 && b === 0) || (a === 0 && b === pos.length - 1) || (a === pos.length - 1 && b === 0)) return;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) sf(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }); });
    function fmt(mask) {
      var d = mask, r = d; for (var q = 0; q < 10; q++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      var bt = ((d << 10) | r) ^ 0x5412, g = function (n) { return ((bt >>> n) & 1) !== 0; }, q2;
      for (q2 = 0; q2 <= 5; q2++) sf(8, q2, g(q2)); sf(8, 7, g(6)); sf(8, 8, g(7)); sf(7, 8, g(8));
      for (q2 = 9; q2 < 15; q2++) sf(14 - q2, 8, g(q2));
      for (q2 = 0; q2 < 8; q2++) sf(size - 1 - q2, 8, g(q2));
      for (q2 = 8; q2 < 15; q2++) sf(8, size - 15 + q2, g(q2));
      sf(8, size - 8, true);
    }
    fmt(0);
    if (ver >= 7) {
      var r = ver; for (i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
      var vb = (ver << 12) | r;
      for (i = 0; i < 18; i++) { var bit = ((vb >>> i) & 1) !== 0, a = size - 11 + i % 3, b2 = Math.floor(i / 3); sf(a, b2, bit); sf(b2, a, bit); }
    }
    var idx = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) for (var j = 0; j < 2; j++) {
        var x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
        if (!f[y][x] && idx < cw.length * 8) { m[y][x] = ((cw[idx >>> 3] >>> (7 - (idx & 7))) & 1) !== 0; idx++; }
      }
    }
    function mask(k) {
      for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) {
        var inv; switch (k) {
          case 0: inv = (x + y) % 2 === 0; break; case 1: inv = y % 2 === 0; break; case 2: inv = x % 3 === 0; break; case 3: inv = (x + y) % 3 === 0; break;
          case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break; case 5: inv = x * y % 2 + x * y % 3 === 0; break;
          case 6: inv = (x * y % 2 + x * y % 3) % 2 === 0; break; default: inv = ((x + y) % 2 + x * y % 3) % 2 === 0;
        }
        if (!f[y][x] && inv) m[y][x] = !m[y][x];
      }
    }
    function penalty() {
      var s = 0, x, y, rows = [], cols = [];
      for (y = 0; y < size; y++) { rows.push(m[y].map(function (v) { return v ? 1 : 0; }).join('')); }
      for (x = 0; x < size; x++) { var c = ''; for (y = 0; y < size; y++) c += m[y][x] ? 1 : 0; cols.push(c); }
      rows.concat(cols).forEach(function (ln) {
        (ln.match(/0{5,}|1{5,}/g) || []).forEach(function (r) { s += 3 + r.length - 5; });
        s += 40 * ((ln.match(/(?=(10111010000|00001011101))/g) || []).length);
      });
      for (y = 0; y < size - 1; y++) for (x = 0; x < size - 1; x++) { var v = m[y][x]; if (v === m[y][x + 1] && v === m[y + 1][x] && v === m[y + 1][x + 1]) s += 3; }
      var dark = 0; m.forEach(function (r) { r.forEach(function (v) { if (v) dark++; }); });
      s += (Math.ceil(Math.abs(dark * 20 - size * size * 10) / (size * size)) - 1) * 10;
      return s;
    }
    var best = 0, bp = 1e9;
    for (var k2 = 0; k2 < 8; k2++) { mask(k2); fmt(k2); var pn = penalty(); if (pn < bp) { bp = pn; best = k2; } mask(k2); }
    mask(best); fmt(best);
    return m;
  }
  window.sayraQR = function (text, px) {
    var m = make(text), n = m.length, q = 4, d = '';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (m[y][x]) d += 'M' + (x + q) + ' ' + (y + q) + 'h1v1h-1z';
    var t = n + 2 * q;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + t + ' ' + t + '" width="' + (px || 160) + '" height="' + (px || 160) + '" shape-rendering="crispEdges"><rect width="' + t + '" height="' + t + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
  };
})();
;

/* ==== skin/local-link.js ==== */
/* local-link.js — بلوک «لینک سرور محلی» با QR در تنظیمات بویه.
 * در برنامهٔ آفلاین (روی ESP32) و در برنامهٔ آنلاین هر دو کار می‌کند. نیاز: qr.js و local-config.js */
(function () {
  'use strict';
  var C = window.SAYRA_LOCAL || { ssid: 'SAYRA-Buoy', pass: '', host: 'sayra.local', ip: '192.168.4.1' };
  var L = {
    fa: { title: 'لینک سرور محلی (آفلاین)', hint: 'وای‌فای بویه را با پیامک زیر روشن کنید، به آن وصل شوید و در اپ «آفلاین ← نزدیک بویه» را بزنید.',
      wifi: 'اتصال به وای‌فای بویه', open: 'باز کردن داشبورد محلی', ssid: 'نام وای‌فای', pass: 'رمز', link: 'لینک', copy: 'کپی', copied: 'کپی شد',
      scanWifi: 'QR را با دوربین گوشی اسکن کنید تا به وای‌فای بویه وصل شوید', scanLink: 'پس از اتصال، این QR یا لینک را باز کنید',
      actTitle: 'روشن کردن وای‌فای بویه با پیامک', actHint: 'وای‌فای بویه فقط وقتی پیامک فعال‌ساز برسد روشن می‌شود. شمارهٔ سیم‌کارت بویه و کد فعال‌ساز را بنویسید:',
      sim: 'شمارهٔ سیم‌کارت بویه', code: 'کد فعال‌ساز', min: 'مدت روشن ماندن (دقیقه)', send: 'ارسال پیامک فعال‌سازی', off: 'پیامک خاموش‌کردن وای‌فای',
      needs: 'شماره و کد را وارد کنید', smsQr: 'یا این QR را با گوشی دیگری اسکن کنید تا پیامک آماده باز شود', same: 'بویه پس از دریافت پیامک جواب می‌دهد: وای‌فای روشن می‌شود و ظرف حدود ۳۰ ثانیه می‌توانید وصل شوید.' },
    en: { title: 'Local server link (offline)', hint: 'Turn the buoy Wi-Fi on with the SMS below, join it, then choose Offline > Near the buoy in the app.',
      wifi: 'Join the buoy Wi-Fi', open: 'Open the local dashboard', ssid: 'Wi-Fi name', pass: 'Password', link: 'Link', copy: 'Copy', copied: 'Copied',
      scanWifi: 'Scan with the phone camera to join the buoy Wi-Fi', scanLink: 'After joining, open this QR or link',
      actTitle: 'Turn on the buoy Wi-Fi by SMS', actHint: 'The buoy Wi-Fi starts only when the activation SMS arrives. Enter the buoy SIM number and the activation code:',
      sim: 'Buoy SIM number', code: 'Activation code', min: 'Stay on for (minutes)', send: 'Send activation SMS', off: 'SMS to turn Wi-Fi off',
      needs: 'Enter the number and the code', smsQr: 'or scan this QR with another phone to open the ready SMS', same: 'The buoy answers after the SMS: Wi-Fi turns on and you can join within about 30 seconds.' },
    ar: { title: 'رابط الخادم المحلي (دون اتصال)', hint: 'شغّل واي فاي العوامة بالرسالة أدناه، وتصل به، ثم اختر «دون اتصال ← قرب العوامة» في التطبيق.',
      wifi: 'الاتصال بواي فاي العوامة', open: 'فتح اللوحة المحلية', ssid: 'اسم الشبكة', pass: 'كلمة المرور', link: 'الرابط', copy: 'نسخ', copied: 'تم النسخ',
      scanWifi: 'امسح الرمز بكاميرا الهاتف للاتصال بواي فاي العوامة', scanLink: 'بعد الاتصال افتح هذا الرمز أو الرابط',
      actTitle: 'تشغيل واي فاي العوامة برسالة SMS', actHint: 'يعمل واي فاي العوامة فقط عند وصول رسالة التفعيل. أدخل رقم شريحة العوامة ورمز التفعيل:',
      sim: 'رقم شريحة العوامة', code: 'رمز التفعيل', min: 'مدة التشغيل (دقيقة)', send: 'إرسال رسالة التفعيل', off: 'رسالة إيقاف الواي فاي',
      needs: 'أدخل الرقم والرمز', smsQr: 'أو امسح الرمز بهاتف آخر لفتح الرسالة الجاهزة', same: 'ترد العوامة بعد الرسالة: يعمل الواي فاي ويمكنك الاتصال خلال نحو ٣٠ ثانية.' }
  };
  var CPY = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15"/></svg>';
  function lang() { try { return L[currentLang()] || L.fa; } catch (e) { return L.fa; } }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k) || ''; localStorage.setItem(k, v); } catch (e) { return ''; } }
  function qr(t, px) { try { return window.sayraQR(t, px); } catch (e) { return ''; } }

  var WIFI = 'WIFI:T:' + (C.pass ? 'WPA' : 'nopass') + ';S:' + C.ssid + ';' + (C.pass ? 'P:' + C.pass + ';' : '') + ';';
  var URL = 'http://' + C.ip + '/';
  var isLocal = false;                                   // داخل برنامهٔ ESP32 هستیم؟

  function full(text, cap) {
    var o = document.createElement('div'); o.className = 'sx-ll-full';
    o.innerHTML = '<div class="sx-ll-fbox"><div class="sx-ll-fcap"></div>' + qr(text, 600) + '<div class="sx-ll-fhint">✕</div></div>';
    o.querySelector('.sx-ll-fcap').textContent = cap || '';
    o.addEventListener('click', function () { o.remove(); });
    document.body.appendChild(o);
  }
  function smsHref(num, code, min) {
    var body = 'RAYKA:DASH,CODE=' + code + (min === 0 ? ',MIN=0' : ',MIN=' + min);
    var ios = /iP(hone|ad|od)/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    return { href: 'sms:' + num + (ios ? '&body=' : '?body=') + encodeURIComponent(body), body: body };
  }

  function build() {
    var t = lang(), box = document.createElement('div');
    box.className = 'sx-set-block'; box.id = 'sx-locallink';
    box.innerHTML =
      '<div class="sx-set-title"><i class="fa-solid fa-wifi text-info"></i><span>' + esc(t.title) + '</span></div>' +
      '<p class="text-muted small mb-2">' + esc(t.hint) + '</p>' +
      '<div class="sx-ll-grid">' +
        '<div class="sx-ll-card"><b>' + esc(t.wifi) + '</b><div class="sx-ll-qr">' + qr(WIFI, 150) + '</div>' +
          '<div class="sx-ll-row"><span>' + esc(t.ssid) + '</span><code dir="ltr">' + esc(C.ssid) + '</code></div>' +
          (C.pass ? '<div class="sx-ll-row"><span>' + esc(t.pass) + '</span><code dir="ltr">' + esc(C.pass) + '</code><button type="button" class="sx-ll-copy" title="' + esc(t.copy) + '" data-copy="' + esc(C.pass) + '">' + CPY + '</button></div>' : '') +
          '<div class="text-muted small">' + esc(t.scanWifi) + '</div></div>' +
      '</div>' +
      (isLocal ? '' :
      '<div class="sx-ll-act"><b>' + esc(t.actTitle) + '</b><p class="text-muted small mb-2">' + esc(t.actHint) + '</p>' +
        '<div class="sx-set-grid">' +
          '<div class="sx-set-field"><label>' + esc(t.sim) + '</label><input class="form-control form-control-sm" dir="ltr" inputmode="tel" id="sxllSim"></div>' +
          '<div class="sx-set-field"><label>' + esc(t.code) + '</label><input class="form-control form-control-sm" dir="ltr" id="sxllCode" autocomplete="off"></div>' +
          '<div class="sx-set-field"><label>' + esc(t.min) + '</label><input class="form-control form-control-sm" dir="ltr" inputmode="numeric" id="sxllMin" value="60"></div>' +
        '</div>' +
        '<div class="d-flex gap-2 flex-wrap mt-2"><a class="btn btn-sm btn-primary" id="sxllOn"><i class="fa-solid fa-tower-cell me-1"></i>' + esc(t.send) + '</a>' +
        '<a class="btn btn-sm btn-outline-danger" id="sxllOff">' + esc(t.off) + '</a></div>' +
        '<div class="text-muted small mt-2" id="sxllMsg">' + esc(t.same) + '</div>' +
        '<div class="sx-ll-qr mt-2" id="sxllQr" title="⤢"></div><div class="text-muted small">' + esc(t.smsQr) + '</div></div>');
    box.addEventListener('click', function (e) {
      var qb = e.target.closest('.sx-ll-qr');
      if (qb) { full(qb.getAttribute('data-full') === 'wifi' ? WIFI : (qb.getAttribute('data-full') === 'url' ? URL : qb.getAttribute('data-raw')), qb.getAttribute('data-cap') || qb.parentNode.querySelector('b').textContent); return; }
      var b = e.target.closest('.sx-ll-copy'); if (!b) return;
      var v = b.getAttribute('data-copy');
      try { navigator.clipboard.writeText(v); } catch (x) { var ta = document.createElement('textarea'); ta.value = v; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (y) {} ta.remove(); }
      b.classList.add('ok'); setTimeout(function () { b.classList.remove('ok'); }, 1200);
    });
    return box;
  }

  function wireSms(box) {
    var sim = box.querySelector('#sxllSim'), code = box.querySelector('#sxllCode'), min = box.querySelector('#sxllMin');
    if (!sim) return;
    sim.value = ls('sx_ll_sim'); code.value = ls('sx_ll_code');
    function upd() {
      var t = lang(), n = (sim.value || '').replace(/[^\d+]/g, ''), c = (code.value || '').trim(), m = Math.max(1, Math.min(1440, parseInt(min.value, 10) || 60));
      ls('sx_ll_sim', sim.value); ls('sx_ll_code', code.value);
      var on = box.querySelector('#sxllOn'), off = box.querySelector('#sxllOff'), q = box.querySelector('#sxllQr');
      if (!n || !c) { on.removeAttribute('href'); off.removeAttribute('href'); q.innerHTML = ''; box.querySelector('#sxllMsg').textContent = t.needs; return; }
      var a = smsHref(n, c, m), b = smsHref(n, c, 0);
      on.href = a.href; off.href = b.href; q.innerHTML = qr(a.href, 120); q.setAttribute('data-raw', a.href); q.setAttribute('data-cap', lang().actTitle);
      box.querySelector('#sxllMsg').textContent = t.same;
    }
    [sim, code, min].forEach(function (e) { e.addEventListener('input', upd); }); upd();
  }

  function mount() {
    var host = document.getElementById('sys-tab-general') || document.querySelector('#sec-settings .card');
    if (!host || document.getElementById('sx-locallink')) return;
    var box = build();
    box.classList.add('mb-4');
    host.appendChild(box);                                  // تنظیمات سیستم (نه تنظیمات بویه)
    wireSms(box);
  }
  var css = document.createElement('style');
  css.textContent =
    '.sx-ll-grid{display:grid;grid-template-columns:1fr;gap:8px;max-width:340px;margin-inline:auto}' +
    '.sx-ll-card{border:1px solid rgba(56,189,248,.28);background:linear-gradient(160deg,rgba(56,189,248,.08),rgba(15,23,42,.35));border-radius:14px;padding:8px 6px;display:flex;flex-direction:column;gap:5px;align-items:center;text-align:center;min-width:0}' +
    '.sx-ll-card>b{font-size:.74rem}.sx-ll-card .text-muted{font-size:.62rem!important;line-height:1.35}' +
    '.sx-ll-qr{background:#fff;border-radius:10px;padding:4px;line-height:0;display:inline-block;cursor:zoom-in;transition:transform .15s}.sx-ll-qr:hover{transform:scale(1.04)}.sx-ll-qr svg{width:100%;max-width:116px;height:auto}' +
    '.sx-ll-row{display:flex;align-items:center;gap:5px;flex-wrap:wrap;justify-content:center;font-size:.7rem;min-width:0;max-width:100%}.sx-ll-row code{background:rgba(148,163,184,.15);padding:1px 5px;border-radius:6px;word-break:break-all;font-size:.68rem}' +
    '.sx-ll-copy{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9px;border:1px solid rgba(148,163,184,.45);background:rgba(30,41,59,.9);color:#cbd5e1;padding:0;cursor:pointer;transition:.15s}.sx-ll-copy:hover{border-color:#38bdf8;color:#38bdf8}.sx-ll-copy.ok{background:#16a34a;border-color:#16a34a;color:#fff}' +
    '.sx-ll-full{position:fixed;inset:0;z-index:99999;background:rgba(2,6,23,.92);display:flex;align-items:center;justify-content:center;cursor:zoom-out;animation:sxllin .18s ease}@keyframes sxllin{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}' +
    '.sx-ll-fbox{background:#fff;border-radius:18px;padding:14px;width:min(92vw,88vh,560px);text-align:center;line-height:0}.sx-ll-fbox svg{width:100%;height:auto}.sx-ll-fcap{color:#0f172a;font-weight:700;font-size:1rem;line-height:1.6;margin-bottom:6px}.sx-ll-fhint{color:#64748b;font-size:1rem;line-height:1.6;margin-top:4px}' +
    '.sx-ll-act{margin-top:12px;border-top:1px solid rgba(148,163,184,.2);padding-top:10px}';
  document.head.appendChild(css);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
;

/* ==== skin/local-map-data.js ==== */
window.SAYRA_MAP={"region":[42.0,20.0,66.0,41.0],"S":10000,"world":[[-3,-714990,7112,2808,18088,3176,17043,1168,7968,1468,26475,1188,-2291,1807,398,1476,4146,125,-594,-1887,962,-1062,6193,0,2875,1184,2995,-215,147,851,-2639,748,2951,1446,2328,-382,2404,-1387,7,-952,3228,-1105,12583,-3035,7679,361,3165,3506,7190,1358,-5964,1643,5246,240,3736,-2265,5060,-751,11881,569,7900,-867,1357,1880,6147,582,729,-894,-1451,-2334,15887,-882,4044,399,-2454,1766,6889,1549,3488,-771,-1170,-258,1231,-942,-3814,-2659,157,-1020,6365,-2101,16338,1339,73,2358,5371,3502,8337,-3140,-7529,-1148,5410,-396,-405,-649,9658,-617,4598,4186,3564,-68,3105,-1355,360,-696,-1901,-641,540,-617,6487,-2052,10147,-964,9436,1180,3488,-658,438,641,-1161,806,12489,1510,13895,3827,14392,742,14649,2237,1234,831,-311,1455,1481,1254,148,1546,-485,1453,-4644,2779,181,1785,7103,2335,10846,-186,707,-1181,-7676,-2461,7578,-805,2585,622,5055,-1888,744,-346,-952,-1655,1241,-771,-1494,-1339,1646,-650,14617,1058,3306,-2569,2042,549,-479,498,884,536,5053,465,-6,-752,4550,-94,-2205,-829,2357,-998,-362,-748,7962,-1743,593,437,-2716,1669,3890,952,533,420,-1165,394,794,1045,5699,952,-927,703,1102,146,-562,360,1079,1058,-1462,779,1131,268,-1058,2588,1489,1917,8943,788,7918,2786,9921,925,242,1559,2683,1273,19746,1201,-1852,1159,3552,1293,4306,360,1815,-498,-684,-530,659,-265,2365,1592,3977,122,1846,-924,44,1260,2167,294,-3167,307,-715,1106,463,1145,1992,589,4344,83,5267,-1424,-5215,-971,107,-751,3969,151,-2334,-1387,5407,449,-2758,-1128,5526,1241,5433,-812,-2834,-1586,782,-1320,1333,-26,3354,2941,-1361,2545,5927,978,2306,1537,-9295,352,-1211,666,64,1051,8554,1975,1310,-1358,-1876,-462,7229,-773,-1853,-2103,4502,1732,7335,-1009,-627,384,1369,638,-4961,452,643,739,-959,323,4021,1879,-5903,316,-459,1726,2309,2327,9278,1160,4198,1846,20181,1918,13932,-855,6779,-1889,5378,-3429,4087,573,4300,-1421,436,-1613,-2667,-205,-10228,1436,1783,-1253,3393,-328,-1524,-318,1852,-161,-1502,-406,3147,-674,-4351,240,-1176,-761,2131,-584,-6050,-1974,3913,115,-651,-1523,823,-605,3877,2991,8007,220,-502,452,2846,527,5430,-1085,-896,-1266,2234,770,6456,-295,1779,-672,-739,-602,-4711,747,450,-683,9192,-3079,804,121,-843,700,1459,135,25,1136,8091,274,7004,-1355,762,-852,8742,282,5000,-978,10335,1567,10701,-1497,36557,-2421,7301,489,2456,1162,2866,-332,-42,-3589,5449,-3726,-5481,-938,-585,-334,1022,-115,-706,-853,673,52,-3907,-1177,5763,-412,-5537,-1748,4225,-1224,137,-1264,-4806,-718,-3388,589,-1787,-803,1557,-654,-1643,-962,6218,-662,-4725,-1238,3242,-570,-1847,-1506,-4496,-724,-3956,3012,-2634,-2592,-3423,-456,-926,-1773,-2608,-610,4948,-127,-348,-703,2982,-1084,4460,522,1406,-704,3608,1678,2445,-120,895,-1150,-521,-2615,-3089,-3431,-3270,-1254,1002,-421,-6147,-1510,-2225,-1838,381,-1437,-3372,-1153,778,-293,-1621,-691,579,-974,-2448,-879,529,-2467,-3377,-5985,-6515,-2050,2325,-1001,5422,337,-842,-731,2068,-415,7991,1657,951,1940,-1963,2597,4117,1855,7510,912,4755,-477,1095,1608,2816,451,-1455,704,520,684,6731,714,1995,1018,-2825,1159,7654,764,658,255,-2247,573,420,496,4443,111,-3816,1542,952,681,-509,529,3334,896,-1943,634,2002,2220,2858,933,318,571,-1326,357,2727,1113,3465,-128,2998,2080,2070,227,-2133,2845,5912,1814,182,1203,1566,611,2993,-650,3701,1498,2420,-941,-142,-1128,4148,842,3736,-1017,1841,1266,1416,-1315,4995,1592,-1624,1610,666,967,5577,1197,278,-696,5945,2633,8411,816,810,1225,1214,50,-962,250,841,525,-957,54,494,996,6843,1216,-2116,484,863,491,-829,1155,982,1208,5715,2170,29280,4759,3026,-324,2242,1008,10298,-350,404,449,-2255,479,-442,991,10520,3305,5235,399,6543,-1121,4506,1473,6297,-230,12689,2936,2855,-893,4835,747,16640,-347,6874,2415,8740,799,8002,-1357,8632,513,1077,-217,81,-1429,11779,2718,3615,-517,664,-1102,1762,-142,-394,-567,15988,2159,6146,-1863,5525,2307,2798,-11,122,-1737,5295,1328,-3528,-1529,1011,-855,-1123,-460,1209,-1356,1911,2154,1521,-586,3602,1957,306,-1147,7194,2410,2204,-876,1439,610,-1733,603,3844,177,6212,3213,-3075,289,1677,855,10015,-73,3758,900,8968,-1486,2977,311,24375,-4546,14334,-1183,1001,-814,-1773,-1046,79,-1099,4972,2209,912,-1297,5605,-2150,2663,867,4849,-350,8078,2638,3265,-586,-1423,1850,1230,1241,-2359,966,4381,2542,22765,2892,12263,-4606,-1205,-1310,1740,-582,-1610,-938,7911,309,5359,-1364,1314,-1738,-3934,-2155,-13573,-1869,-3834,-2736,577,-359,9657,1568,-876,-728,865,-80,5852,1111,837,936,5096,-55,3851,1290,1263,-537,5840,2015,-598,-1886,6618,536,1692,-886,7140,1400,-1381,-1498,5652,-56,15464,2422,-16694,-3339,2245,-1436,25586,3295,6732,2379,13694,1065,4572,1598,7017,-1704,4313,996,2623,2419,5302,1154,4317,-2593,581,2069,4239,-946,-2848,-2165,2497,-255,-1387,-656,16,-885,3807,-33,-641,-841,842,-235,-15,-1791,2822,2043,375,-1365,6735,452,4459,-1234,2430,1200,3011,-1486,3799,2152,-516,1011,1918,1289,-1101,382,2471,2528,3810,1614,4601,151,1672,1146,10278,-962,10691,529,4487,1102,5167,-252,6342,-2061,-2624,-2013,6027,1751,4117,62,1645,2308,1513,-140,1353,-2327,4988,1119,5283,-3053,793,1921,7219,39,6837,-1539,-83,-1253,5081,1011,10362,-1076,1894,-613,-442,-1052,6946,720,7636,-1365,7007,615,4954,-2260,10312,1813,3527,-750,176,-1540,-1271,-657,3176,532,457,-912,2008,1747,3468,-1139,-1064,-794,-2345,244,1927,-630,-677,-992,-3608,-909,1040,-1709,-3330,-2163,981,-214,-741,-1006,719,-120,2033,604,-174,-679,1102,-10,2204,1600,4359,567,3748,2220,1645,9,1716,-2223,1175,1441,3147,64,1426,-362,382,-643,-1192,-625,1913,-1017,1406,1202,874,-392,-1188,-1815,4626,142,-2705,-2409,4624,1397,-98,-959,-3369,-1687,3899,94,-775,-1216,6320,590,7730,-1167,9549,889,3946,-1025,987,233,-1479,1111,6422,-874,5787,969,1575,-1131,-1434,-2611,542,-598,1387,-1006,1211,489,2822,-881,64,2242,3505,258,6026,-481,5666,-1643,2273,199,615,905,4632,84,-1446,2147,1648,520,-1832,1176,1539,1025,8826,-2547,-43,-1142,-2638,168,1372,-1006,-693,-777,2764,931,2164,-1880,2975,56,780,-1170,-978,-256,3487,-983,1196,330,-2203,1176,2386,367,5747,-2550,7897,406,2827,-2759,2237,548,-1415,329,288,1175,3718,625,6434,-1812,2684,344,2830,-1966,1353,850,5182,-740,5809,-2942,-840,-780,-4705,-5,983,-1158,8815,-1116,4892,-3602,-698,-1131,846,470,177,-974,1702,-603,-1419,-1101,514,-1049,5718,-63,4078,-2022,877,778,-2099,1770,-1805,252,475,1672,-877,2239,965,1243,5008,450,5751,-3185,6962,-390,285,-1554,3049,1427,-1723,1070,2128,412,11866,-739,4988,-1193,4437,1004,4679,-928,-3667,-896,12302,-250,1692,-1326,-6868,-1070,6946,166,2234,-942,-3414,-1195,9099,452,15130,-4916,1790,1304,-1531,2298,737,154,3818,-3818,3019,-1540,-3808,-1728,-2513,2065,-1956,-1310,1180,-189,-606,-694,-1501,2,-293,-1508,-2438,-493,2373,-677,-1246,-1421,3971,1036,581,-1049,-851,-1718,-15487,2439,-3905,-145,5512,-2023,4344,-14,1684,-1050,4623,-536,-3480,-2263,-22,-1183,-4101,-226,424,-1734,-3207,531,812,1319,-2606,-286,-3204,1482,-965,-184,1049,-1127,-683,-625,-11628,125,-6074,1965,189,745,-2421,-219,4260,-1610,-612,-560,1665,-1005,-945,-1439,3176,1132,8342,-1066,-3065,-4,936,-878,-4668,415,-261,-716,2111,-262,-4454,381,876,-475,-439,-535,-1839,-244,-1018,1041,-2959,-1063,-3116,1107,787,-842,-3931,-321,4688,-1275,-1498,-876,-5614,83,2101,-674,-1412,-412,-4529,546,377,2525,-2047,1957,3262,709,-8321,98,-366,-677,4043,-856,121,-1737,-1913,-1245,2379,-1092,-816,-407,4379,-988,-8980,871,4074,-969,417,-1690,5979,-2852,-231,-1346,-2578,1027,-3285,-589,-5076,831,-6561,-1136,-128,1413,-1385,179,221,961,-856,184,-3713,-769,1722,-1229,-2255,-1660,-2323,1040,-425,-1090,-1790,-374,-82,-1000,-2195,86,4223,-1484,-2399,-1112,1094,-662,-604,-563,-3327,-475,-4861,823,-11940,-1895,16087,-94,1156,-1416,-2771,-448,8705,-2487,-3596,-989,1956,-1521,-3419,141,1276,-384,-4295,-1040,2371,-741,4221,412,-511,-726,1839,-1314,-4611,-2002,4199,-254,1315,-1250,-6728,-1616,8611,-923,3728,-3190,2884,-682,-236,-972,-2954,-414,2137,-455,-2787,-537,8032,-1133,-5148,-973,8156,43,-104,-1122,-1942,-429,616,-560,-5590,-1410,7976,-986,4575,716,3972,2354,1099,-1039,-2672,-764,3714,-723,217,-1284,13279,-1094,1697,-1602,-6811,-428,-4571,1452,-16799,-371,-9250,-1780,-4197,450,-1537,-1449,-2897,-634,-1688,672,291,990,-3562,191,-3652,1495,1145,875,-510,417,-2711,-243,-2170,-757,1849,-2141,2346,-442,-1228,-315,4328,-1976,-5720,490,-1445,1046,-3452,-187,1944,-285,-677,-872,-4353,119,150,-598,-3231,-708,1328,-724,-597,-625,2687,-376,-668,-648,3722,-694,-4107,248,-4827,-1285,-5058,529,2405,-1364,9650,436,-13444,-2011,3259,-1062,16486,241,-26882,-3574,-6094,-1605,4149,-575,21870,938,2150,-1394,-4332,488,554,-730,-8579,-239,1010,-715,13247,44,-1706,-1208,3371,-258,-17681,164,-807,-750,13786,-716,-2354,-197,2667,-586,-3601,-139,2771,-914,-2830,-210,6009,-1252,-10104,407,4942,-1130,-3184,-631,7650,-51,-1830,-860,5643,474,173,-662,-4599,-591,14678,-1403,1411,-652,-3506,-837,6239,308,2085,-665,-4918,-386,4244,-279,8820,-2499,-32771,-2328,1624,-691,26374,-532,-2747,957,1152,231,13932,876,8861,-1546,-1860,-1127,19332,-2110,-1400,-832,2420,-247,-3457,-311,3614,-700,11992,201,2454,-1399,-726,-379,-7193,-1,4573,-498,-1190,-332,-14164,677,10329,-1604,13518,228,-194,-853,1021,-253,1634,783,7737,-1225,7898,460,3838,-547,-5987,-615,9815,-584,-935,-239,1805,-144,-1318,-293,863,-291,8194,490,9008,-957,-4301,-928,1177,-217,15649,476,4692,-728,-2813,-540,1392,-272,32266,-1369,-1213,-340,739,-237,8748,-183,6450,-1554,0,-56472,-3600000,0,0,56472,17024,451,5929,-1107,16404,225,-4463,-396,6293,-1120,6324,500,709,827,69233,-2334,1979,-1226,6150,-966,45929,-157,43831,-2721,-993,559,1412,71,24155,-1297,-9191,267,14235,691,-21332,2289,18490,-74,-3215,193,4671,575,-27410,386,-54793,2393,-2337,693,8311,-112,-3947,627,-27633,588,34224,73,-21533,2250,1447,813,13069,68,-3362,592,1353,334,-16107,2116,-5538,-723,-16110,479,3796,-677,-7830,582,4054,354,-6603,514,-2722,703,271,921,-4673,223,2700,324,-29611,2485,7843,-347,-30709,3467,-3122,1563,11588,-1575,6686,465,11041,-839,6888,-2432,11198,-1135,-1349,661,46483,423,2322,-482,-1317,-1056,3685,-1510,4400,-202,633,207,-522,1103,10322,806,9649,-2092,29757,-197,1935,873,14446,669,6376,1600,-15795,1123,29050,718,5334,2442,25159,2538,-3539,1740,-19421,4293,10809,1682,656,296,-1240,658,-11802,1920,-20601,1379,-892,323,820,632,6138,1071,89018,2618,-8583,1409,-10551,268,5765,186,-5603,174,4099,220,-1547,346,8470,17,-13372,349,1778,212,-1625,418,-5707,-10,1510,317,-3373,667,-5894,1,10433,358,-7575,733,1539,146,-2313,603,769,290,5926,308,-2360,1111,15356,-567,12793,801,-13951,786,7556,13,-8054,1105,19326,-478,-8303,75,3122,265,-5560,638,3681,313,-42307,4370,3058,909,-5669,-576,-1493,453,6941,1801,-12149,-863,-20348,1353,-15585,3711,4755,1696,15299,601,3863,1857,3215,151,-5811,973,-7238,-1211,-1316,520,2739,-17,-650,527,-15825,112,-5744,-1099,-11443,2783,-2961,1258,5219,2928,-1682,419,1461,860,-1893,850,1520,1371,-1342,734,915,587,3771,-13,8213,-2837,5547,980,-3665,730,2433,753,7248,527,3905,-1082,5806,642,13604,-1505,2168,-839,-618,-427,-4834,-618,12870,-594,-395,634,1385,307,-91,888,1348,164,8361,-1137,1434,-342,-497,-584,14459,-3072,7297,587,-5402,1329,9010,-826,2108,323,-1410,1134,10216,712,-12479,1572,2383,988,-1685,68,2015,1227,9229,-1590,1854,-1592,-529,674,7381,1197,6011,-2672,9123,-201,562,439,-2588,936,-2897,223,1453,155,-1436,1148,7074,7,-11354,2293,10714,-556,-6536,2012,5010,1059,-6474,424,-3403,913,591,592,-6905,1259,-13711,-732,-11870,761,-692,532,1027,628,10666,856,-1506,368,416,568,4516,476,19464,-3367,8961,-107,-1840,1190,-9610,2285,2904,1715,19879,943,188,1027,2307,224,-3854,721,16778,622,2124,1301,6056,-895,3342,-2463,8807,-397,-5919,2085,-604,971,4791,-293,5427,983,7104,2846,18243,874,6474,-1193,7489,21,-841,439,557,258,-6355,982,1456,453,300,2042,11325,131,2818,1822,9014,-781,-677,-931,2133,-754,-417,-473,5492,-693,17724,1650,21180,-1500,27304,2332,11313,-814,17478,545,3143,-1041,22788,250,29054,1836,2506,803,-5218,188,686,638,10989,1815,1297,-796,-1370,-621,1689,-149,-735,-551,969,-477,10923,-404,6433,606,-339,782,1774,337,2574,-1455,7750,493,319,966,-2256,1286,-569,1615,3280,1560,5869,754,2582,-511,-2905,-1637,6311,531,1716,-745,176,-752,-5258,-815,2626,-402,-1201,-461,40,-1091,5762,497,-3968,-1790,-7351,-1148,5303,-171,-1429,-1719,-3001,-1189,1639,-651,11880,1958,13752,716,276,616,-1954,185,-2157,1702,6005,757,-5615,1601,1,868,2944,561,7960,-1543,2417,827,3067,-1281,-1973,-372,2526,-229,898,-1163,-2139,-1068,754,-674,-528,-591,-12840,-3469,876,-288,-1279,-398,3145,-435,14370,103,1743,845,31016,-2325,15648,2708,32658,249,1965,-638,-926,-1587,5441,-1267,23407,1111,3698,846,-3420,119,3099,911,-9454,207,557,1501,-1145,493,-10979,289,6171,1146,-1909,536,923,726,-955,126,2967,1049,-15792,234,-328,1284,1337,995,-1314,-52,609,811,-2237,1987,-12594,786,-747,641,1194,1405,-1947,1074,23665,-1726,17820,1780,-7376,816,1821,360,-3093,189,-532,1035,-31055,560,-4331,1611,454,1405,-1686,1572,3885,1418,9474,-641,-946,-1228,-5283,-1032,6403,193,1163,-772,11944,796,4476,-928,4647,733,21362,-298,-2638,-1441,1079,-298,4544,743,15762,-2066,6489,1224,10628,-1035,5594,1374,7702,324,17240,-1938,9166,1969,9305,284,-497,736,2259,1086,-564,1648,-2380,1298,11750,-976,647,-1113,-6052,-2764,3071,-1508,10574,1010,-88,-865,4118,-1275,12679,2061,982,-230,-845,-546,1333,-1302,4301,-1018,13498,-731,-1299,-1065,723,-746,8756,309,7966,-1793,9524,1855,984,1097,-2419,1144,-273,1563,1208,758,10379,-1540,-4542,3176,45,876,1540,435,8450,-854,8656,-2993,-631,-2708,19983,1439,1412,-1066,-5369,-2409,1616,-669,18127,2581,6053,-1141,3856,726,2519,-612,3388,1349,1136,-562,3444,855,1554,1153,6886,-254,13225,2034,7690,-270,15133,1854,12686,2739,70,977,2822,1427,323,1325,4388,3481,-413,1525,-8305,5272,1786,1945,-1006,314,864,176,-558,786,1029,1184,-2316,1381,-318,2150,-2749,3280,-5344,2591,1219,3693,-4630,2521,5161,273,299,1227,8866,-2214,1179,589,-648,490,862,1218,3590,406,494,569,-1118,530,1973,513,-1859,208,1000,775,-6357,1310,5215,938,-2155,2228,3140,1577,-2964,654,5320,555,-3208,239,-2647,1477,1456,337,-2037,727,4181,550,-406,847,1241,538,-3132,-47,3424,493,-2297,375,2004,1043,2334,-203,236,812,-4825,592,-6180,-783,918,397,-1419,245,2170,2934,-1639,111,1315,1242,1731,-452,866,1259,2658,345,632,-2292,-934,-1082,1953,-352,767,1210,2461,-1461,-640,2227,826,285,-1700,474,1939,1561,-1316,713,40,1604,2911,670,5674,-1005,-773,819,2163,2016,-3220,1013,2319,841,-650,648,6146,-1,-2283,1118,594,808,3732,291,3025,-1051,964,830,-2060,1100,223,879,2750,-567,611,927,-1434,852,4336,-617,-1818,1398,1450,385,2867,-909,-335,582,1275,428,-3888,914,1055,434,-1254,1021,302,1025,2058,1193,7903,-1201,782,1307,-2034,860,3109,183,1038,1184,2101,-980,1768,341,-2666,993,1766,454,-769,752,786,581,1846,-579,-581,-926,2272,-357,-783,467,2492,477,552,1155,1207,-79,-107,899,2269,-1691,878,475,-1148,823,1735,-134,-1506,1030,4922,563,-51,834,1541,210,-212,1256,1221,-79,-1449,997,2128,-206,4664,1696,3365,-426,1626,1864,372,-883,3411,-499,768,2013,4162,394,376,1290,7333,772,-47,864,1370,-366,6642,1953,3393,-631,-182,-1346,1032,171,-469,-619,2153,-1027,-231,-631,-3253,-283,-24,1510,-3186,591,247,-1175,-6770,-1021,-6070,-3308,-1152,-2239,-2964,-178,3618,-569,-1950,-640,1696,-743,-359,-1110,-1750,284,-229,839,-3172,-96,-1330,1294,-1983,-809,711,-1965,-1778,210,-13,1423,-2371,263,-2547,-1677,-1600,413,611,-1188,-3050,-651,-3858,-3022,-3295,-424,-3475,846,-107,-1191,1836,-701,-718,-835,-3336,501,-2371,-1132,1662,-677,-353,-1051,3664,-684,-3789,-507,-98,-1152,-2722,-1026,-105,-1015,3496,-1958,4268,-541,-511,1320,3380,-530,-463,1543,799,198,2443,-1234,245,1231,4596,-455,-1613,-1725,-1318,855,-1839,-375,1482,-1048,-1188,-1539,-1516,90,-411,1511,-2813,670,-248,-1455,-2869,469,1111,-1793,-816,-854,-2193,2793,-6981,-291,-926,-886,2464,-1621,-1892,-1025,2458,-626,-1860,-812,-5669,4758,-6008,598,995,-615,-1620,-222,3007,-1186,-3299,96,1420,-534,-1507,-676,1150,-859,-2242,309,-1137,-856,3836,-1445,-42,-1099,-2889,-386,-2644,997,-2072,-685,-109,1482,-910,-110,-1559,-778,633,-1415,-2533,904,816,-664,-841,-708,2762,-1145,-3758,-537,3168,-1052,-5778,-918,-1500,1355,133,-823,-1524,-230,1145,-934,-872,-921,2512,-1036,-3692,-2015,3775,-1243,-4517,-1110,202,-709,5343,27,2890,1409,-517,-670,2333,-190,-7381,-2090,5182,-907,-3636,-1182,955,-1035,12108,-2018,-1472,836,1796,-66,-3252,1121,1802,104,-1117,580,13856,1531,-528,-851,-3134,593,-5227,-1345,-523,-1370,6006,-1206,-3004,254,1076,-1226,-4920,-468,5936,-730,-929,-1307,2237,238,1864,-2111,2411,214,3479,-1630,44,-1916,-1368,-1571,6610,-3444,-1459,-843,-3789,738,713,-582,-1142,-278,292,-1006,2369,-162,254,-1309,6708,594,1199,-680,-3269,-577,-68,-883,-4414,-163,1235,-697,-268,-1099,7276,469,380,-748,-1042,-848,4366,-1665,-3428,-422,3120,-817,-184,-607,-4336,443,2881,-923,-4247,-326,-1706,-1573,-3876,-351,5550,-508,4159,1577,3634,-1441,-199,-1045,-2992,734,-658,-107,1356,-1135,-646,-387,-13491,-486,3287,-899,-2369,-881,948,-376,5800,886,5073,-1233,-67,1029,4799,692,52,-1224,-3833,-711,3847,-396,128,-945,-3236,-308,3554,-737,-8221,226,991,-587,-1054,-318,1955,-283,601,-1120,-2049,-77,2837,-1375,1322,967,4520,307,607,-1353,-2718,-2833,2113,939,2765,-654,1936,1712,1327,-204,453,-982,-1260,-1279,35,-1577,-3517,-427,-2203,1369,-1358,-2132,-1002,131,-433,1429,-2049,-1054,-1468,1456,-8355,713,4190,-1215,-3557,214,4333,-1225,-3663,-191,2470,-1637,2355,581,6527,-1001,-3460,-1600,4109,221,-2519,-2395,-8044,486,2091,-632,-2774,-600,7752,-333,-494,-1010,-8446,-800,935,-813,6059,-43,5875,909,510,-538,-3382,-1285,724,-280,-719,-480,-5648,-468,-8212,1405,5757,-3086,-848,-1394,-6530,-1457,-1753,3192,-5644,99,1888,-2404,-4962,371,-5125,-1272,8077,-168,2370,-1318,-13935,-1704,13499,-341,-771,-577,-30570,-6014,-18857,-1371,1551,-680,-21516,-2080,3545,-456,-3036,-292,2337,-235,-2833,-430,2721,-487,-1866,-797,-16951,-692,-22277,1098,1702,-660,-14437,1538,-6001,-729,-7312,1213,-2289,-619,622,-957,-7486,1943,720,-649,-1244,-111,834,-711,-2676,1396,1850,-1429,-151,-993,6856,-2561,-1619,-505,11283,-3131,3450,-1917,4462,1041,23581,-1385,-822,-1234,-6611,-3157,-15818,-2169,-1702,870,-24678,2147,-17383,519,-13457,2081,1125,-550,-1054,-651,-9052,-515,42550,-5781,779,-1858,-3894,-1260,-25712,-1154,-21918,3810,-13444,4836,2401,-2441,6464,-2470,-1604,-318,-1345,1066,-4415,713,-2048,-922,1665,-1408,4661,-2125,6678,-952,62,-767,8367,-1208,3545,-1501,2826,121,-2136,-951,2020,-1714,6491,-1047,822,664,-1609,1159,1175,1338,38968,-544,4663,-1224,1418,-1069,-1731,-1914,-5346,-2056,-7869,-746,-22682,312,14141,-1956,19987,971,1794,-2130,6810,-1944,-2979,-1496,7625,-1321,-7756,-483,1710,-729,7158,-280,7341,1232,15153,-1652,52,1291,1214,819,16417,1403,4191,-580,44,-1552,4213,-1527,15271,-11,3916,-612,-3146,-720,31974,-4020,29630,-798,1277,-536,-1237,-469,-11714,-240,-826,158,1659,518,-958,169,-6430,-649,1560,962,-3204,-876,-5141,-98,1992,594,-1033,195,-10749,-912,141,-668,7600,-422,14382,395,-385,-821,-27379,-859,6260,-386,-3139,-1092,-1187,-996,1997,-494,-1676,-668,7968,547,1609,-1491,46714,2358,-7190,-1741,-16748,-1754,8625,-4526,-2483,-618,5606,-293,3259,1760,2877,-587,64,-1269,-1123,-918,-7122,-2096,9251,-136,-2140,-599,1613,-284,14823,162,17711,5498,13609,2649,4878,1833,6738,-483,1609,1581,10908,1462,-3788,144,16604,313,18799,2016,25750,673,8078,-320,1166,-465,-3208,-504,3291,-518,9763,1624,2336,-2327,968,168,-7400,-2797,2358,-654,-653,-326,4647,-515,3342,1113,1990,-830,13833,2819,1236,-183,-1395,-1263,680,-131,9252,2777,-960,772,902,1615,12242,2746,1829,2045,7118,2255,6487,115,16069,3103,15608,-2297,11971,1686,8182,2253,-2518,473,1084,328,18822,-1,2986,608,-2872,569,5333,-439,9010,1064,16803,-647,-9693,1910,13953,245,2033,224,-1429,466,1030,398,55067,997,17216,1588,-17295,947,58,1073,-4736,-669,-59434,1939,11318,3081,-9833,-64,5829,1750,-2974,771,-25810,-2096,-34311,3922,-1600,982,-299,1422,4194,3954,4408,654,-402,688,3083,2373,8132,-76,-2742,1646,4040,2048,18693,3564,5856,-246,2189,1741,10347,1250,2853,1522,10366,2600,23543,2698,10371,2367,34147,2910,12638,-723,6043,930,-650,797,3308,695,11590,-763,2733,335,-199,721,7357,-174,-6135,2313,10627,4524,-1635,1386,3425,527,524,2156,9735,622,9583,-1234,4435,703,-1241,414,175,977,9403,3637,-3558,772,-9687,-1680,-8307,633,6912,965,-7574,1024,396,2176,9770,3894,6834,369,4417,-1223,5051,510,-782,474,1193,796,-4954,2736,10113,-1230,8004,2515,11915,1665,622,902,-844,260,1697,1254,-1430,44,3507,1232,-856,111,2707,2569,-11407,1014,-1873,555,-2055,2286,5742,1355,1464,-166,-567,-522,657,-811,8930,-1676,1578,504,-1328,1174,796,846,6647,2057,-4364,1001,1584,878,2645,117,1171,-1645,8307,-1225,666,-698,-1389,-1391,3026,-119,735,-461,-791,-597,1427,-1068,-594,-607,3179,-296,2660,1538,714,-810,5025,456,-1905,1179,2107,1595,43,1840,-3114,1607,-366,1462,6279,525,6660,-1328,1885,1861,4162,581,3383,-529,1087,-1090,-1552,-1883,-3219,-883,-143,-1009,-2231,-914,1313,-557,22122,-11,4,733,4450,-2286,2020,2355,2990,-739,-11,802,3148,235,5707,-2280,7114,419,2578,1882,3248,-1222,-1393,-2461,4336,-1416,5182,2662],[-566683,-367364,-181,-1913,-8010,-9045,-710,-2887,-5973,-3092,-16412,-4084,-13465,-1626,-6956,202,-5408,1825,1058,-1561,-838,-1477,1006,-1533,-684,8,3025,-1223,-2608,663,2333,-1640,-689,-3636,-1855,272,-547,-3807,-1304,-1161,2259,-2436,-655,-1176,1482,425,-1563,-2461,-7158,-2744,-5682,-138,-12894,3371,1662,265,-512,740,-1856,0,730,-468,-2229,-723,-151,-3382,1554,-3435,-831,-4268,695,-1423,5241,-1615,-1214,-1674,1572,-246,3415,189,352,1582,-2713,322,5711,1597,1706,-2223,-223,-4512,-4876,-1325,-1434,1086,489,1397,-2353,1285,-5083,-1473,-511,-1306,6950,-1961,-6418,-2585,-3869,-4239,1441,-3722,-1220,-1646,918,-1663,-1147,-944,523,-555,-3639,-1517,-839,-1416,2057,-1223,-1692,-1308,-5098,698,-2962,-955,233,-803,-1145,294,638,-768,-4053,-404,-4026,-3570,-327,-1731,-2139,-2063,-440,-1709,1993,-4036,6368,-4392,8068,-596,2347,-1380,92,-3053,-1099,-2327,-5436,-1217,4874,939,1398,-1786,-1654,72,102,-1724,-1914,-95,-2325,-2294,-7732,-3211,-840,-1446,-3582,-1974,-2744,-3638,1057,-111,884,1435,254,-760,-1206,-4581,-1629,-2156,-4470,-1207,-3978,3899,1624,-1999,-4362,-801,4300,374,2336,-1785,-5265,-1818,-2001,-2296,-603,-3433,-2739,-1804,2429,1057,2052,-5820,-6542,-650,3122,317,1476,-414,-420,-517,2255,666,6110,-7191,-722,-516,-8000,1876,-2362,-696,-2015,-2582,-1742,444,-6711,-2368,-82,634,-3379,-615,1250,-625,-1504,-1297,800,-480,-1835,-4214,191,-3730,-3114,-1300,-8189,1969,-3494,2818,1710,1645,2019,-862,-1613,-1055,1492,119,774,296,-66,1457,1661,219,664,-2159,-2188,-1130,1938,336,718,2973,3822,1073,2414,1965,-2800,1914,2,-1035,-6234,-2937,-2640,955,-2771,-490,1960,108,1757,-1125,-3468,-168,1259,-590,-1236,-137,137,-962,-1229,485,2805,-2191,-4301,968,-4981,2744,3364,51,2368,-1320,-764,1193,1434,199,-2811,486,576,684,-843,2114,2569,1173,922,-664,-1035,-953,1266,734,1569,-606,2704,2045,6828,60,-935,848,-7100,475,-1377,-1392,-1298,614,1595,840,-4684,54,-1304,-2021,1692,1178,1453,-660,-3417,-1892,360,-2131,-1601,-444,-370,840,-218,-897,-2575,1184,2421,987,-3498,907,3306,65,-735,752,1845,1653,1181,-82,-876,645,1858,-22,-2892,661,353,-1338,-1092,-1099,-1247,1295,-37,-924,-3022,-780,1290,825,-1174,342,1930,1223,-1713,515,856,2156,-1544,1784,1849,-1569,544,550,1927,-899,3052,1569,-815,-1722,2129,-197,1115,2000,-1288,-1415,-637,1486,1446,1123,2669,-2844,-658,-1175,-3288,-1089,4083,-1,-1154,507,1707,1933,-2028,2433,2007,317,21,1396,-6102,3700,-1833,-514,2061,-315,-440,-1022,1091,782,4396,-2147,-1745,-968,-5559,2319,2855,-1835,-1115,448,562,-864,-1576,-478,2880,205,-2259,-814,-784,-1515,-1625,4390,700,-5136,-2473,1261,-821,1913,2458,-1670,-1894,2661,1285,629,-1942,-19,-446,-967,-1125,967,974,498,-1849,136,825,886,-1036,383,402,1304,2759,-2435,66,1786,-1849,1980,1001,-412,-114,1367,-1853,-986,-1439,1269,-66,-966,-996,199,581,2340,-1608,-819,-242,962,3296,750,1235,-961,-764,1263,1378,137,-310,1498,2985,-18,-2507,1130,1614,1545,-1957,-1107,-632,-2422,-2201,-641,-2547,3414,894,170,819,-1269,-237,1074,2701,-596,-2492,1198,1127,590,-2364,-766,-301,1756,-1566,-922,-971,608,546,477,-2129,656,3471,969,1532,-1736,3365,-298,-3358,1030,-1712,2354,4790,-1255,-1218,852,1013,1345,-1809,-1030,-2610,1678,2769,506,-2554,643,2483,1403,3665,-2287,-1677,2371,-2438,1059,490,1609,2296,-881,-1402,764,-584,1905,2217,407,-2357,297,215,-1325,-1569,-632,470,-938,-952,-2259,-1817,1432,509,1981,-968,1549,1031,996,-879,1011,816,1118,3147,-211,-2490,126,-860,1286,1951,1258,2036,-1240,-351,1493,1359,367,-3452,605,1307,447,-1629,-295,-2420,2457,434,621,-1639,-71,2172,512,2098,-2474,-1044,2407,4189,-318,114,-738,1099,682,-344,-803,2029,-220,450,-1167,699,743,1350,-470,696,1402,-930,-832,-1070,392,-1713,2253,4252,-1061,-3911,1402,689,559,-1818,649,105,2157,-515,-2521,-1508,-632,-8119,1240,1680,378,-646,596,755,712,2121,-866,-1372,-621,2767,-578,-985,783,1707,143,-1210,327,2104,218,-965,233,828,519,-2569,-615,-1394,1147,591,346,-1342,148,2039,2128,1471,136,652,-1302,-30,1425,1419,-620,-837,981,1159,1290,-2119,607,-554,732,825,655,-1172,-362,-235,830,-3248,562,1078,-586,-1897,-650,1943,-532,-5273,1488,-769,1126,1492,2033,-2675,-1924,-4593,-1372,2385,532,-114,-1494,876,-34,-643,-648,-2396,584,-581,2185,3630,2599,1231,-92,259,1057,1665,-437,-1089,279,480,980,1627,-575,485,1269,1023,-655,-440,1000,1197,793,359,2096,1056,-30,1066,-1901,-84,2014,1022,247,2565,-465,-897,-451,1336,-480,-1079,-756,832,-242,-832,-1067,1057,1555,908,-1033,-3426,-1657,-1767,605,1477,-714,2925,697,-280,-1309,2328,-200,-1744,1376,1375,626,1087,-1791,-2161,-2388,2473,259,-4,1128,2537,1200,-797,306,444,952,1793,1487,-3433,-2955,273,3463,2585,2738,2163,394,-1415,434,-2644,-1611,808,3284,2845,1509,2121,-1439,1837,267,-4261,1699,-1914,-313,1437,1347,-934,1566,6701,2296,1297,2533,69,1645,-1308,-1606,-2180,1947,-2436,586,554,1023,-1619,-66,1739,667,1034,3136,1881,-358,-226,1284,-497,-736,-1583,375,1494,1079,-2055,1467,267,1447,1724,809,473,2167,1304,-610,-1304,3285,246,2264,3009,-335,-3043,2800,2491,962,1748,-2575,-445,4634,-2730,-377,-1513,1031,2435,1880,3420,746,0,2674,-1231,-2832,-1832,-427,-3479,2231,-1546,-1026,527,-1112,-825,-574,-3733,-488,-2449,548,2650,2384,-1203,-895,-1830,342,-1424,5157,2121,5058,173,5755,2528,1349,796,-667,-273,2056,1816,2777,147,2234,-3335,7731,803,3695,-2036,3257,673,2777,-811,1000,728,1924,1469,-866,2516,817,637,3264,-620,586,888,1782,484,-1167,883,234,1817,7123,2166,2075,-630,2040,4160,4505,2415,7609,-294,2144,3938,5994,-1372,4394,1937,1001,1603,6156,-1342,1811,410,3154,-2024,13812,657,2671,957,-438,1433,1086,-137,1849,1259,815,-222,5014,-1781,1971,-351,2717,3334,5347,1499,7390,1263,446,-476,4604,1714,1651,-338,1305,1924,5248,-60,3663,-1040,1454,931,3076,2021,1768,-1380,8201,843,7402,1078,2077,-1063,1074,-1346,-475,694,4572,560,498,808,-785,1338,1865,995,10176,1207,3618,-561,5873,-863,1237,905,8117,-2333,12265,530,3280,-6110,4989,-4698,2487,-159,2975,-974,1032,-6205,2778,-3219,3048,-12606,4699,-3459,2845,-10021,4994,-4579,5425,-4241,2689,-2185,4254,-1412,565,-23,2669,-1013,-75,320,1064,1080,-493,329,4933,-5780,8483,82,1283,-3840,3091,-360,4255,-4364,3541,526,1272,-758,2376,-5118,8167,-471,3170,-2680,6043,-557,-547,-581,677,517,483,-2048,3531,50,1668,-1810,1728,-454,2181,-4802,5015,-1469,4495,-3917,5255,-7860,4412,-3609,3238,762,1891,1718,-278,472,1641,-3423,4424,1351,1861,-2742,3437,486,3805,7528,7925,5682,2907,2429,6448,-1435,4089,1030,1559,-1264,-1109,-41,-4275,-1675,-338,1339,931,-1046,102,216,1475,-2669,-2862,241,-1176,-6657,4205,-918,1428,1067,-494,1256,735,505,2134,-1254,3411,1113,2445,-1653,2989,3397,1327,1209,3061,1500,-561,-1975,2808,4452,4714,603,2755,-848,4506,4200,1875,409,-1583,0,1508,4491,1037,1086,1177,655,-978,1788,1576,-690,420,212,2392,-1608,798,1754,1833,2749,-394,258,1325,-626,1133,-576,-451,-376,2069,1291,2434,2281,2148,912,-1061,79,1217,1144,-1709,364,1588,3357,-599,-520,1729,1236,272,527,779,-740,485,904,135,-1021,504,2644,3741,1385,-361,-29,2278,2035,1302,-825,655,752,-100,940,1823,-2216,-750,-470,1283,1110,982,-751,409,-819,-1787,-890,999,85,1510,1904,849,-1509,819,614,4053,678,-484,-906,1501,-324,5488,-1782,1001,3133,2311,-2385,4546,1390,3773,-3509,2831,0,2253,-4698,4381,-2700,5457,1839,592,-536,1364,1733,1514,1299,-1683,2654,-1067,-2860,1602,-1112,2712,403,-1508,-627,553,-838,-827,173,1583,0,-1036,-341,620,-1099,-757,-409,1235,-74,-1917,-1986,4183,-373,-666,-4315,2808,-247,943,1303,621,-751,-144,-636,-1367,-3114,193,-843,-1153,-546,614,-1856,-1439,-743,-1771,1294,104,-775,-693,-6958,-3590,-142,-1381,4320,-4454,345,-1803,-2890,-322,-1303,-1781,-4246,-408,-2243,5734,325,1321,-341,-689,-1303,552,0,-2885,-2061,620,-1508,894,-1713,4314,-342,-683,-3352,1098,-409,-756,-279,1855,-6243,-475,-682,-2718,-2740,3454,582,774,-787,1908,-3103,751,1943,-1708,0,-1651,-2882,683,-1612,1477,1614,1956,-672,-64,672,957,-594,1665,-5736,4209,-4082,1131,-1170,3888,-5556,3154,1031,-2465,3215,-2066,-2459,-2738,-1888,2526,-3645,921,-2112,4549,2433,2662,-684,-100,348,1676,-2811,1123,2358,372,-354,947,758,314,-8262,7050,-2762,4380,-8983,6961,870,1912,1489,-1623,1454,-28,-894,180,1098,856,-347,751,-1154,131,-929,1753,1116,1245,-2180,-392,-54,943,-970,-1073,-1173,819,484,-1539,-1383,-1284,-7822,1164,2487,-1067,-7898,3040,-5565,546,-6922,3678,-8163,610,-9297,5906,-5787,5893,875,-430,-310,789,-13740,10553,-2569,718,-376,-758,4730,-2253,-4283,1802,-3302,220,1416,1268,-892,373,-1231,-1062,-856,1670,-1851,-1563,2297,172,-962,-415,1633,-453,-3823,-117,-2852,-2116,-8021,-2921,-3194,-243,-7100,2769,-5067,436,-3815,2108,857,120,-4843,1125,-2241,2403,-8864,1431,-3284,2115,-10673,3545,-9309,7106,-2007,-588,-13078,4175,-2018,3208,-2798,2206,-10136,4673,-5320,6897,-1731,3750,4551,1767,-979,1710,-2034,135,3106,2929,493,3820,-2634,1880,-1839,3247,-1679,6828,-6296,5466,-930,2224,-5131,5733,-7564,5132,2943,-1501,-317,1780,-944,-634,-3711,1899,-651,1380,814,-294,-63,1964,-635,481,-389,-1784,-2403,2881,1446,-1298,465,786,1333,-286,-3483,1381,-96,999,-378,-1242,-358,1156,-2969,973,1378,-68,-1716,296,-33,1593,-1273,200,-334,-938,-1864,699,1356,83,1425,2600,-2241,-2143,-1881,959,937,-1294,-2538,893,1234,646,-911,511,-323,-685,-230,3284,2166,3223,1073,-1275,212,739,-1614,441,-61,1635,-2277,2446,-694,-256,584,-478,-2902,502,-1816,3895,-3214,395,-2347,1420,967,115,-1253,755,-762,2637,790,1017,-614,820,962,484,-3358,335,102,827,-474,-1505,-1130,1252,-1057,-287,-3331,4517,-2703,730,-2410,2964,812,466,-2983,1636,-730,3486,-1717,294,334,1410,-3685,4248,-69,2754,-3756,6265,801,3443,-1842,1313,-3894,376,-373,1719,-3181,1656,-51,-1308,-1762,-378,-8762,4716,2546,-3103,-1081,-4929,1782,-2445,859,-8009,2324,-3345,1837,-382,5722,-4626,1114,-3906,1370,482,334,-1395,1585,-82,930,-2875,2567,-635,731,-5772,1752,-2096,2433,-1070,1419,-3368,2624,-1172,-668,-1148,2329,-4067,1075,101,-1746,2984,2913,-1846,2381,-5975,149,-3190,2878,-2639,1148,-3723,2206,-2600,-547,-3284,1287,-3009,2847,-780,-1072,-21,715,-625,284,2177,999,144,2449,-2969,1594,165,1320,-3973,2700,-2070,-1054,-3503,-4467,-2264,-3290,6592,-11370,7834,-2346,2619,-1339,-804,-1828,3599,290,-1216,-689,962,-524,-670,-162,2345,-516,-1325,1250,5982,-506,2471,-227,-2165,-748,4510,-2002,2651,-6246,3295,-1153,2443,-968,-496,701,2256,-1248,-2176,-2005,521,-1661,-791,-1793,2235,-6187,2274,-714,2298,-5162,3341,-332,1200,5568,-862,1828,1006,2134,-2728,280,885,1216,-347,347,636,-1406,819,75,-811,-893,108,-124,2141,-1231,-439,1421,1828,280,-1559,-148,950,815,47,-852,2280,567,2623,-9038,8598,-7256,3780,-23,1422,-1113,700,-261,3785,-1518,1510,-154,-1383,-448,1204,-86,3229,-2775,1538,-61,2633,-3341,3330,275,1066,-1023,932,1068,-181,318,1086,-2305,1436,-1827,2904,-1990,4078,1089,-844,-39,703,-1363,208,-1066,4745,-7286,5651,-3215,107,-1321,2972,-2629,-395,-3217,1011,-4345,3143,-8909,280,-1825,1201,-83,5765,-2318,844,-106,2091,-4010,2319,-2184,3385,-3930,3011,-814,2793,2174,1384,-405,1139,-1014,1331,-2294,-34,-2043,1529,-1812,4128,53,2497,1066,293,345,-2062,3420,-1408,-1852,2951,-1142,239,176,1034,-1158,785,634,480,6763,-32,833,903,-61,-779,1674,-176,-1587,1019,-1746,-698,961,1112,-2156,-940,-1570,805,-751,-916,-2662,1111,-1058,-397,635,-2314,-896,-657,-3917,2489,-1074,-708,312,2482,1640,-1468,-8939,8227,-1278,9149,-5095,4280,-223,2480,3033,3340,-1503,-769,1224,2487,-537,1169,958,4071,-1946,2371,592,1948,-1559,1418,-403,5027,-1669,2183,1655,4761,1684,1140,929,-488,-687,769,-1265,-869,1254,2913,1396,551,-1327,-309,888,6266,962,1024,-665,883,796,1182,-732,586,762,6696,1307,3534,-668,-373,-432,997,578,2537,-994,2168,2240,-1284,-667,841,3288,475,1511,-878,2054,329,-5129,1261,-3872,-335,173,3832,1048,-2767,1175,376,-1158,2073,1924,553,-3294,648,-334,1553,1055,-662,-256,588,2338,679,-3038,839,111,-1095,-727,-79,-2443,8164,-2492,2488,-626,1797,731,1491,-688,521,7593,-2060,7241,-503,1386,685,2350,-1901,-45,1129,1076,345,1501,-2635,-1803,-1977,-560,1462,-3049,-4693,3221,752,-2713,-269,5395,4147,-422,1262,598,-252,850,-1643,-1926,-260,688,-1477,-1047,403,154,-956,1284,559,452,-631,-606,-2562,-1178,371,532,1034,-1397,-2315,-329,2247,-2731,-2675,1486,442,-803,-920,751,478,421,-830,404,1177,1670,-606,1484,2115,1044,-510,1046,922,-759,4405,2127,2287,-1485,637,-354,1232,-939,-361,1215,-1228,-1624,931,-236,1023,1481,541,-2976,1264,505,861,1522,-522,-862,1213,1267,-47,-683,1750,-1515,-331,-2076,3579,-2208,-1083,-545,887,1023,901,-1713,-210,744,657,-1093,789,2861,73,1009,1680,-782,-1241,-3319,96,990,3699,-3317,-1999,-135,-1137,-4476,1294,-1023,1229,600,968,2290,-2355,170,1044,2266,956,-2610,-613,-1331,1196,-260,2261,1991,1040,-2161,1207,1627,-1112,-1853,-924,823,-1410,-673,-608,-593,1160,-647,-1268,-3281,-266,-3341,2058,-560,941,1355,-850,820,2538,-1105,911,3649,1659,-4816,-1797,-1769,1145,-745,-1074,241,1526,1875,1057,463,1515,-869,591,967,1336,-1727,-1189,783,-1809,-2196,-1904,-2289,1061,-2204,-724,1225,2497,-2487,-2825,-839,937,-4934,-122,3207,1262,-3174,-197,5717,558,1983,2575,-1297,1645,949,-1645,-1372,-689,316,-879,-5389,-1105,1521,1232,-1444,-141,-49,869,-3636,-305,485,849,3258,165,-2864,129,-552,1247,-204,-1347,-1391,-635,-4916,610,2398,-626,-1163,-537,-4885,1808,497,1062,-2959,573,406,907,6098,809,-6531,-82,2278,1403,599,1497,8148,251,738,681,-627,888,-332,-1372,-7239,65,731,1983,-1426,-1715,-1529,14,1782,-378,-2465,-2045,547,568,-1372,137,-773,1451,241,2467,1835,395,1187,1837,719,-367,-1489,-781,1939,603,-212,931,2791,1346,1750,-190,3253,-3100,-2662,3184,1855,875,-3910,-441,-810,1068,2932,2567,-378,1166,-1068,557,895,-1742,-6297,-4124,-1388,-167,188,726,-1358,-1348,-159,2955,-143,-1298,-1133,-386,-372,1385,1754,989,-2147,-708,-2043,-2377,-955,204,1660,1645,940,4126,1034,436,-2194,-1135,-1948,245,-1138,3010,758,170,-3681,1329,181,2097,-866,-296,-569,979,1850,137,2956,-2262,1420,1374,2249,-306,228,-1133,2327,-1093,-2396,2600,-4183,-546,-2783,1817,326,1829,3014,432,-2202,578,956,1309,-3346,-2538,-763,1229,360,-1217,-906,329,305,-610,-1950,-1168,-615,-2473,-8149,5617,546,2091,888,106,2463,-2130,-2122,2335,4354,642,-6331,-906,-1566,535,868,486,-547,1434,-2331,-327,1028,873,-515,1720,4723,-3109,-1260,700,1035,1233,-1197,-891,-2713,2380,4929,-437,-3220,1079,1514,1645,-1236,-484,1517,1293,3807,157,-3597,328,3618,4187,1612,424,-2350,-627,-1118,1984,386,-2624,-3386,-3515,-426,801,2180,2078,-1812,4431,1208,1920,-1639,-1788,1845,-4655,-5911,-4776,-1381,-334,-341,1964,165,-1379,-959,-661,-1023,590,-528,2191,2667,375,2587,2509,-2983,-2349,-2971,293,1323,1677,3122,31,-2494,151,-585,4983,-2760,1609,1867,1412,-9050,-2532,1509,-621,-1167,-1986,-1235,689,426,-1666,-2102,875,-946,1678,2200,610,832,3401,4735,651,-4183,102,-723,1332,-1809,143,-1839,1488,399,1112,-2352,-87,1805,1869,-1551,-630,-2466,904,-1606,1371,1543,-132,-277,1230,-823,-714,-2875,647,-24,836,-1494,-671,-2350,790,801,1004,4338,852,-3814,-232,836,943,-1183,-64,-432,998,1843,614,-2783,-184,-569,1282,6443,-1849,-5418,2464,-62,1508,3663,-255,-3686,398,-1543,-1211,-1526,1484,1698,-147,-736,1202,826,931,-1820,-1683,-1953,852,552,3364,2327,1160,-2048,-198,-1813,-3005,-5983,1772,-2352,3014,757,-273,-347,1645,-751,-826,-1235,1062,-2128,4271,135,1998,-661,-1700,-1394,192,2464,-2328,-2464,1434,1788,-1434,-108,-1327,2231,-3198,-635,-222,1689,-2608,-365,-1143,-2567,396,-1344,2072,69,-1102,-4314,75,335,819,-744,0,1023,68,-416,1099,689,204,-2532,2123,3009,919,-2735,-435,-1109,1766,-673,-1151,1069,108,179,-796,-1098,-1029,-2655,858,-171,1343,-818,-552,-1379,1099,785,-1338,-4126,1772,1424,-1366,-2260,-1061,1350,671,4071,-451,1028,-487,-1651,205,1340,-1177,1733,-108,-1831,-776,2327,553,1648,-986,-704,-617,1363,-347,50,-1148,-2155,-465,-2331,1297,-552,-689,1510,55,395,-798,-2499,544,594,-961,-1037,-374,-1957,1620,-7710,2238,1738,661,-2129,-391,-6173,4476,-3221,472,1609,636,-1814,-494,-12265,4041,3769,1581,-1410,1859,1479,1033,1680,-1289,153,-2885,635,452,-540,2123,3830,-205,-3416,651,-2819,1732,-3281,-2321,-4737,-1182,-11313,1809,1867,735,-1104,1866,-999,-311,847,-891,-2806,-609,-11250,1513,-14511,-801,2470,74,-2500,1149,562,510,-3747,-150,-3705,1160,1508,1583,-962,205,1264,1874,1378,442,-6467,-3599,-6693,990,3098,2230,-6098,-444,1954,1663,-4389,-1140,-2134,578,6026,962,-5352,-137,-1071,966,1496,208,-1140,322,1293,538,-774,431,3699,489,-3314,81,-3673,-1850,-3112,612,306,-691,-1073,-466,-853,112,273,1099,-1195,-991,581,1605,-771,821,-1042,-1413,663,-1455,-1287,785,-679,-1202,-2548,1227,3483,2631,-284,667,-3189,-2533,-965,913,-2636,-578,-8,-737,2615,737,-1843,-887,259,-1187,-886,89,629,-422,-3708,-267,2539,74,-2177,-1256,2928,1051,-552,-1509,1992,1441,341,-1441,-4933,-1715,2197,890,2327,-887,1539,1474,1477,-1437,-4550,-1838,-521,-937,3427,372,-885,-861,-1443,353,-1023,-2108,-1106,730,-996,-1091,-4613,458,681,838,-643,53,-1828,-1834,-1228,2490,198,-1262,-2390,-1692,1012,-1107,-1092,273,-888,2192,-412,-1244,-1022,83,1116,-1859,-2752,1372,1152,-817,-962,-894,-1066,721,315,-1056,-2602,-1247,1236,2454,-2551,-2480,-738,683,608,652,-1645,-484,477,-1138,-3084,-1121,-409,-1229,-2849,1147,1332,-995,-2993,412,-3319,-930,-2452,1257,1715,611,-788,589,5118,320,-593,874,2674,679,1813,1789,-4382,-1128,205,-585,-4613,1418,1468,2754,4190,3620,232,1502,-1141,2009,10099,3093,1617,-1101,4724,366,7271,-1191,-10415,3010,3839,2437,4223,872,-3876,16,-3351,-2419,-5158,154,-407,1076,-6368,-3154,-3897,-594,-2409,-1466,963,-1222,-3400,-525,-2782,-1807,837,-965,-3504,-1675,-5092,571,1489,83,3780,-2127,-1403,-1656,-5245,-531,2433,-493,-2365,-1653,-1886,15,1030,682,-1304,751,-381,-1426,-2157,-181,1200,-646,-2907,-211,1256,-1060,-3938,-591,1919,-199,-3079,-2129,962,-1228,4536,451,4473,-2133,-8463,-3799,1062,-962,-3601,-962,2431,-54,-1810,-834,555,-699,-902,357,-158,-799,-1413,1209,243,-1133,-1410,308,277,-956,-4400,6,-1022,-689,566,-593,-2683,-642,267,-928,-2948,518,143,-1167,-1806,-308,298,-926,-2789,247,-842,-452,440,-1014,-1539,461,-3300,-1536,2046,-374,-1074,-554,715,-866,-2695,-847,956,-757,-2350,662,-246,-1424,-1519,699,204,-621,-2501,-648,16,-734,-2303,911,134,-1037,-1993,-415,1229,-1019,-2902,641,-3547,-1349,2586,195,-81,-908,-5539,-401,-2154,-1674,1092,-209,642,930,2648,-589,-2062,-818,2949,341,-2402,-1093,-500,539,21,-1024,-956,232,756,-951,-1771,458,1255,1392,-1604,106,750,-342,-1377,-205,194,-1890,-1765,545,-689,-921,-4276,-413,-658,-890,-1233,991,413,-1227,-1228,-1886,-1304,204,1399,365,-927,324,845,1451,-2206,385,-1923,-539,-273,-962,-900,354,-87,-794,-2780,-105,757,-411,-1288,-1193,-1183,1193,-1546,-601,847,-807,-2412,544,-3546,-1642,-2275,89,275,1211,1117,934,2226,-433,-4759,780,-2816,-3952,-1436,178,447,-1424,-1267,98,267,649,-1296,-552,288,-728,-2472,4,-681,744,1567,-94,-2846,1947,-730,-821,1042,-516,542,-2051,-896,918,-2281,-1140,-3055,2001,-224,-1201,1556,-772,-2915,-1307,-484,478,1099,546,-677,273,1016,292,-885,1495,3098,1261,-518,-650,1145,-116,3202,2113,1447,-63,-1076,559,8047,4598,6447,1273,-2122,-614,4934,376,-1493,-1024,2244,-1754,1371,174,-1226,1549,5410,-1109,-3364,2129,3912,3972,9798,3086,3197,1941,-1215,-1008,3711,-251,-425,2583,3697,2929,5546,2494,3440,-744,217,764,-2033,-731,-68,1308,-1077,285,1044,4527,2213,1019,2447,-387,-3432,620,-794,1333,1260,1579,4952,2159,-1371,199,2948,3978,-3013,-2685,-11189,-2737,-3543,1935,1366,1706,-764,169,3247,190,1774,-1047,-5487,2675,820,-1230,-2674,-1792,-169,1212,-789,-177,373,-2073,-1266,56,2059,-2831,-1210,-875,-2216,199,-3337,3311,-2759,836,434,919,-2886,-1659,-910,1087,-3318,673,738,489,-971,804,-4815,-2582,-549,716,-4175,-715,-701,-1258,749,-50,-4635,-1224,-3,857,-4110,-2,2850,88,2355,1528,-1191,-360,-811,2633,2866,813,-3273,-397,-1550,1948,3376,2312,-4959,5241,-416,1759,1024,438,-1412,-27,615,-969,-885,-325,-1414,1820,2345,2927,3426,1161,-3017,272,598,-722,-1529,-460,-1397,-2305,-2873,-1167,2530,-746,-755,-1936,-10891,-1967,-5136,419,-838,1123,976,500,-2980,868,-2365,2421,-1043,-468,-3479,1196,-419,439,1577,962,-4456,62,4320,1584,-322,756,1565,618,-625,877,6666,-1486,524,-977,-2020,-1359,4341,2220,1701,-212,363,-1747,3709,1719,-5214,1024,3677,354,-1937,552,523,544,-3030,-1375,-11219,613,-695,547,4320,1304,-2922,-457,-1323,736,1303,820,-826,409,609,-409,-744,-628,-2059,571,1500,524,-472,693,1011,841,4681,1828,-5140,-1912,-894,-757,683,-614,-1644,-485,272,-1471,-1498,95,-1089,565,117,1438,-3113,1121,1443,1164,-3292,-173,-891,871,509,1399,280,-894,3500,547,-3364,1303,5146,410,-1622,1223,448,1322,5726,3991,2651,223,2591,-1006,-1248,-587,1517,475,-2761,1374,3789,1823,-3341,-1257,-768,1667,1235,143,-1167,403,1925,1856,3767,-130,-2812,1160,2294,991,6366,-124,657,-1003,1217,123,-2651,-1426,2783,1305,1781,-859,2565,266,4975,2193,3165,2124,-294,575,2913,-608,-1508,-546,7284,290,3840,1142,2895,2497,-2065,4264,-2153,1676,-3501,-205,1250,1399,3789,-297,-509,448,2519,647,424,1086,-3637,1993,1352,220,-5257,-1963,-2606,718,900,-278,-1791,-832,-6157,-1530,-2701,-2150,-462,1569,-3215,1577,-2408,-614,3501,-758,-1262,-1105,-5126,1757,-12593,-516,137,-750,1576,205,-2690,-319,-11542,1369,-2938,1444,933,1689,-5672,2796,772,1039,-519,-1131,2195,-560,3413,1596,3401,-294,-13674,1580,-7363,2687,2528,856,-1578,-1195,5087,902,-298,828,2151,897,2860,-210,7490,2978,8108,-231,-3739,733,1076,980,4607,1134,2723,-377,3153,1570,4437,460,6457,-323,-3014,158,1677,-600,-1332,-1265,409,-1098,-3364,-962,2736,174,1584,-1205,10006,211,816,-1048,4975,694,3587,-956,3148,2986,4002,-285,-769,-1261,893,0,963,1167,-2633,1282,-4843,363,-1598,-403,-75,-863,235,2455,-3214,1828,-2948,426,-1341,1498,1539,608,1782,-75,2898,-1719,-492,-1279,4322,-1951,4296,806,5870,-1672,3681,309,299,1297,-1062,728,504,498,-2767,-635,-3293,813,-6144,-1357,-4066,1984,1713,2185,2055,378,-7631,795,-1686,-763,968,1728,-2203,-1524,-11446,963,-990,2433,-3275,2650,-21451,6800,-5324,518,5139,546,-553,348,1394,1391,84,3059,18762,436,7239,1898,4967,2708,610,1660,-842,498,2106,1054,-803,346,11130,5748,2023,-569,-4183,-1098,11718,1365,7777,3145,2251,-77,33,-752,-2581,-454,2799,131,-2117,-1646,1852,453,1773,-1749,-1161,1917,615,1099,5344,410,-4245,-410,-2320,1393,-1795,-102,4592,1788,5072,819,-2123,-410,2327,-205,-3084,-409,2265,-956,-565,758,2186,519,11955,498,13934,5461,998,-322,-2327,-266,1611,-853,8699,-1180,-1713,-1459,-4426,-828,2060,-273,32,-1347,4010,862,2685,1829,1169,-337,-975,910,1918,0,77,688,-77,-1376,1257,1028,3636,-991,-2019,-1403,5797,-1023,3368,1200,6378,344,5408,-1118,24,694,3850,-335,1083,-445,-2899,-1485,4338,-849,-5548,-205,8697,82,-2193,-1180,7574,-730,4288,1276,4141,-63,-373,-825,9282,1085,8061,-1029,1706,-1018,6690,-108,1632,-953,17994,-372,6648,-1310,-595,-509,11454,746,581,-783,74,962,5133,410,2532,-832,618,748,18228,-4678,14949,-291,7742,-1076,5412,-2710,2456,620,2615,-1646,8718,-1892,11561,-656,9186,-2248,-3313,1509,1394,272,-6641,1093,819,142,-311,863,4352,-186,-4004,637,-484,1287,5519,-1235,-4220,2104,1557,212,1148,-1012,-19,1156,4026,-817,-1176,1515,1289,652,6791,-359,599,537,-1781,154,1890,1240,-754,906,2567,-460,750,-484,-932,-559,1215,-329,3696,69,-5617,-3972,6811,2452,5864,353,1582,2266,5022,-144,-2421,274,788,689,2710,313,-2064,-381,3449,-483,7306,2736,1677,-284,521,-1082,2949,2811,3783,712,-45,-724,1347,609,1982,-1131,2552,235,2578,1938,409,-1024,2129,-335,-959,-1129,-10111,-2372,-4141,-2180,-1068,778,-9356,-1068,-3413,-2877,-1099,549,-627,-1440,-472,1304,-2265,-342,-1367,-1255,753,-178,-594,-1303,-369,989,-1718,-96,-1360,-1582,-2546,-713,5693,-1485,-4662,1514,9050,-400,893,605,-1563,542,-2343,-691,747,348,-1011,515,1353,-99,-1742,584,-124,875,3784,738,685,908,-543,-1249,1426,1207,1244,-149,-137,-648,5009,2463,-1958,278,4353,291,-390,-1213,1979,1579,733,-860,-84,961,409,-1055,-2032,-1005,2533,956,-956,1889,1416,-656,71,-1256,392,1232,-1259,777,882,274,763,-1577,-893,-1365,1746,2066,-1064,-1930,1504,467,-1253,-1796,984,-664,-173,1371,5654,4178,12568,1616,1975,1215,670,-223,-745,-1099,-2408,-131,201,-1288,2121,-211,6311,2803,-268,1671,8220,923,-5172,716,-787,731,2049,273,-2720,-142,148,1156,1719,974,8550,-3400,3617,-2772,730,-2083,4566,-2421,7964,-2061,787,333,-894,615,2983,-279,722,682,-5350,-335,1400,929,3671,-240,-3215,1229,683,819,3021,565,1311,-1010,1149,650,-4594,962,2168,-118,1495,1357,2849,512,-5793,-508,33,676,1924,825,77,-656,4605,-11,977,607,-3025,524,3423,234,378,-1137,-1706,-721,1372,-1099,-1030,-1235,4723,-547,-4867,-2737,983,-412,10401,474,-605,629,2776,235,83,2698,1776,646,9437,-161,12286,-1952,7216,-2599,14194,-1381,6255,-2009,8755,-1307,1918,524,10024,-1370,-3524,1455,5537,-144,-1465,698,9286,-1428,8049,-3034,968,-1631,1807,-11,-1301,-1586,-9060,501,1864,-970,-1051,-377,-3815,303,622,-451,-696,-989,1371,-267,-4314,-928,4252,-1195,12594,-1077,18311,525,1422,-635,57,789,3342,-427,3782,1247,-448,-837,1932,57,6764,2003,1844,-500,-196,804,1182,63,927,-1713,2685,-237,758,-682,-941,-227,6497,10,1376,-1884,-837,-705,1890,-1041,934,2586,908,137,1686,-2780,1010,961,3778,-1651,1071,-2343,-3296,-208,-4071,1254,1038,-1156,3988,-978,-1122,-883,2365,-189,1063,-1625,565,786,5909,-3998,-5582,4201,1099,0,-761,2277,1580,-222,-351,1030,1586,-1577,-2129,342,1343,-1141,1538,-224,-752,688,888,63,-54,821,3133,-1436,-3157,2105,2002,837,-3238,874,-1894,1923,1306,966,-4199,2085,641,1446,2823,924,-2502,484,300,979,1822,-154,-1167,-204,399,-686,6275,1432,3884,-268,-552,1030,1685,-347,134,763,1880,-968,969,341,-1375,418,384,1226,7186,753,-516,1241,1304,880,-9050,-1228,1309,0,-2128,-472,1473,-613,-402,-1063,-2586,1138,-3684,-1448,-6719,745,-620,-751,2743,-1024,-7745,-561,-448,452,1061,484,-1297,-177,410,1173,-3985,-300,5343,3474,9882,798,10951,2430,7279,-2224,-696,-719,2151,-1676,-2198,-686,2108,-4,2939,-1544,-468,513,1918,410,520,-595,-930,-560,3332,-6,-737,-956,1918,-1058,6913,-76,3777,1431,514,-1579,11446,-3197,2383,998,5647,-1013,7085,1608,17710,-1543,2538,1159,3192,-181,-3636,1632,-69,1131,1493,255,5018,-3409,5249,-1601,4968,850,-1651,341,1054,785,-1288,1316,-1139,-477,-3297,1457,-3083,-631,-935,-1229,-4949,3162,1338,310,447,-1013,959,846,-4026,2005,2033,-361,-112,939,3129,-1212,4655,645,-2629,1304,1542,447,3269,-1231,-916,414,586,408,3020,-342,2669,-1310,-871,-720,3906,207,690,-1007,2172,1322,-3912,-2459,305,-548,3197,332,-1037,347,572,497,5946,1619,-1850,-1508,573,-302,-1924,-3055,349,-1673,-1620,465,-1213,-2114,3693,-105,-1571,-2198,1423,-258,5293,1629,273,-606,-2812,-1584,3979,348,1071,-1902,-5834,-626,-421,1267,-1713,-1175,-1532,1133,-1754,-105,6037,-3017,310,-1670,1660,1399,-994,-479,-3376,2439,7757,-268,980,739,-1298,1786,1753,1259,-2410,1780,757,956,-3696,1811,1622,750,-365,912,1603,1205,-567,434,6802,-253,5873,2314,885,1528,7475,2164,-3774,-266,1816,2320,-642,1180,-2744,336,822,735,-2535,-2169,2544,270,-2680,-1164,-5419,-69,856,1347,-515,776,1590,-241,4375,2159,-3185,-43,424,1663,7559,1193,-3562,-1919,688,205,-272,-1013,4784,2043,-2259,-68,1372,1235,-8716,-367,-3077,2347,-2452,-1161,-7940,2168,-3068,-22,-2299,796,1241,137,-284,770,-3762,1405,-874,1374,3407,3368,4393,-331,-2602,689,2391,1086,-3755,-909,-4121,1666,1024,2539,1240,489,-1855,330,1856,335,-1310,1173,3734,1363,5971,-1181,-518,644,1508,198,-1088,474,1702,830,-4314,0,-1371,415,341,547,6332,1174,611,1052,6080,381,-5706,-204,-465,1023,6765,526,1460,-799,-2465,-1024,541,-763,2402,552,-606,-1332,2047,1268,4496,-130,544,-638,-1137,-602,8299,-2982,1319,-1985,46,-2990,-1867,28,3479,-878,163,-931,4612,-652,222,-1062,-924,-205,3092,-1228,-1099,-621,1277,-469,801,1069,1553,-89,267,-1535,1855,-410,-4845,-383,-3720,1134,962,-410,-2129,-142,956,-342,-1986,-682,6443,-547,-9255,-3153,3296,0,-3842,-347,5556,346,5691,-2190,3010,1714,3297,-54,-3895,-1439,3680,524,8773,-1099,-3910,0,1173,-335,-2123,-546,-74,-1099,-2811,137,1303,894,-2331,-689,-2604,689,7789,-2712,495,-1719,1858,-373,-1645,-751,1577,273,-1229,-2055,878,-913,-1298,-905,2884,-646,-1571,-416,3557,-751,-441,526,3431,2293,-1173,435,374,725,1065,546,785,-689,106,3740,5066,2579,11761,-4694,2304,-4775,-1516,-1303,-2358,444,-198,1381,-1990,-926,1151,-1648,-903,-1502,2331,-3051,7776,-4035,-1533,-1485,1440,614,829,-825,612,1305,1140,-492,1534,763,-1170,1025,5758,217,489,2265,-763,813,3987,3289,2289,383,144,1383,979,290,-547,1023,1788,1304,-775,1704,747,1022,8799,86,-210,785,-3694,331,1780,386,-1445,621,6169,757,-6101,1031,1260,538,-2580,-426,637,502,-2669,887,1365,416,-1713,894,1639,336,-1896,219,1486,1009,-1587,893,1041,584,-745,583,1813,212,-2300,667,5074,-810,1929,845,5231,-19,6086,-1507,14778,-684,-5003,-627,2376,-842,-7777,462,10122,-1205,-1084,-191,2465,-1024,-1261,-597,5166,297,4083,-730,714,-962,-7883,-2197,6828,-114,1458,-937,-335,-1352,-6872,-2081,-3201,1064,520,-789,-3898,721,1147,-663,-1537,-300,2809,-776,-1369,-384,648,-339,1691,76,-421,-1450,3212,684,-1840,-2056,760,-990,8637,-4499,-2650,-4595,-4520,-242,-2017,-2628,-2166,136,-2177,-1567,-4077,-157,-3708,-2049,-2197,68,-496,784,1100,-386,-1494,1284,-3027,671,-237,1046,1479,-103,-1024,614,409,1378,-2198,-1737,-2740,951,1718,302,-3427,1440,2123,-74,-5396,878,2727,-804,-5754,-621,850,-819,1871,361,-338,555,3712,108,-1440,-403,2389,-764,-1843,218,5481,-1583,-664,-921,3170,-1624,1825,-2413,-1451,-324,652,552,-4124,1105,-1449,-464,-1888,1274,-992,-613,2320,-1779,-7131,1644,-1238,-603,-2239,3043,-3174,-743,-9996,221,1508,-819,-1762,60,1873,-1319,7639,-1516,-1177,-1272,-4519,-1372,-1235,-2259,-8310,-3428,-6831,298,-7675,2857,4177,-137,-6957,970,-5786,2183,-3159,0,2368,-542,-35,-699,-6647,621,1983,421,-12603,199,4657,-1385,-957,969,568,233,11124,-1342,9182,-4661,19930,-902,1087,-960,-354,-844,-3266,-2932,-2104,-314,-670,-1635,-2275,-495,-2366,-2627,600,-658,-1310,-506,-6219,-1685,-2682,211,-2527,1664,2062,-2135,-4963,1334,631,-1272,-2244,791,-1189,779,894,382,-500,1024,-1008,-444,549,-644,-2951,-113,1953,-126,1188,-1715,-4644,612,3118,-1939,-1541,-321,615,-272,-888,-1236,-1121,-225,-3888,976,-546,-410,1316,62,134,-724,-3523,-291,-7905,2110,-2471,-245,594,534,-4855,-300,-10744,2440,-3313,1684,2239,-1579,-2103,-401,1186,-1120,4301,-388,-2334,894,500,453,13006,-2781,-3674,-1709,6890,1860,3875,-2267,6062,-901,-1918,268,2874,-677,-410,-1719,1036,-1235,-7678,-2745,-7405,901,359,-730,-3538,210,1750,-1461,3896,-584,-954,-888,-6350,909,865,-1776,-1729,239,221,-921,-1446,-212,2076,-326,1493,-1728,-2738,1440,-5077,757,4873,-1514,-3505,-587,1854,-431,-2404,-1310,-2463,484,1993,-757,-1713,-68,1092,-547,-3377,555,1254,-629,-1220,-284,3490,-1165,-2072,220,1584,-341,-6716,-2744,1627,-1081,-2924,-216,1161,-1037,-1025,-614,1149,-625,-3654,-2426,-1684,-3113,-2806,-484,1850,-1061,-2058,-4442,283,-4223,546,-1781,784,111,-1121,-608,-209,-2042,-2061,-410,1952,103,1207,-1127,-627,-1173,1379,484,1712,-1577,2328,827,-1576,-5835,1297,1781,546,3780,10216,-347,324,-2315,3156,-4371,220,-2364,3622,-4850,-1736,-3061,-2626,-1408,18287,3571,4456,-347,6225,-2259,10838,-1441,8996,-4170,3904,-3631,-294,-770,1178,421,1355,-967,4115,-199,12574,-3245,5786,-2754,-2995,-3292,3634,2949,4408,-489,6840,813,3176,-943,504,-990,-1284,1517,7138,-458,781,-650,-540,-614,6993,52,509,-2840,-2431,-4685,615,-2402,1404,-602,1166,-2528,-932,-2078,1048,-3154,-1362,-760,-506,-2454,2593,-1248,5632,-5393,-4041,-1099,3708,457,1568,-1351,3527,-894,3974,-2913,1648,-2462,105,-1201,-5828,-3218,6026,3041,2739,-382,3916,-1778,4102,-3966,-4128,4686,503,2030,1776,689,-410,881,2370,1115,787,-361,-311,-993,2641,-642,583,-2482,1062,-547,-728,685,932,1171,-556,532,1922,840,-3488,2812,1982,738,-520,1045,3013,1593,446,1405,1385,16,-1446,199,368,2087,-2491,936,751,273,-1602,1597,1602,1277,-1653,-12,-464,427,1161,553,-1986,465,888,2402,-2192,2403,1915,578,-2330,1414,1073,176,-37,1121,1508,-205,-2334,1441,1555,578,-3130,719,2463,894,-3358,136,962,615,-1781,546,137,1098,-1509,1372,757,342,-2401,682,19840,6139,6687,4019,4314,3675,1457,2756,31,7968,-2760,5602,-6619,5365,-11004,4267,1024,673,-971,2518,2493,-323,2098,2844,4314,1924,-2402,168,1851,1296,-479,1615,4655,-1434,-2328,1781,2539,546,-1334,1198,2358,1409,-4450,63,2259,688,-3349,2689,3281,1426,-4142,965,3187,1977,-3843,-887,-751,404,506,426,-2771,-426,5038,4146,-926,2474,2398,306,-958,749,1647,-202,-5131,1748,-1473,2987,-179,2838,6831,2965,18132,-2973,-2352,-1327,5661,1536,7696,-2083,-1654,1373,3066,61,7462,2296,7233,-3594,3183,-58,213,-1447,-1882,-1368,1298,478,643,-706,-33,1311,4020,-779,714,-652,-919,-504,2285,-731,-3079,-1092,3236,359,227,1074,3758,-974,-2764,-800,1092,-547,-1434,-484,3085,-205,-2396,-552,1571,-205,-615,-472,1303,-279,239,-1037,752,752,1261,-1019,8362,-1167,3801,753,656,-1264,-615,-792,2353,-720,1389,1095,1147,-343,113,1791,1144,154,1669,-1629,-116,-1169,-3385,-1159,531,-1168,-1623,-415,1092,-1501,-457,-585,1631,-924,-256,-1480,-1983,-51,47,-824,-12135,773,13000,-962,-325,-547,2061,-509,-507,-808,644,-191,-1099,-615,1415,-540,-2323,-1332,1164,-1310,-1230,-674,3325,438,1901,-1202,-3101,-718,2002,-757,-1611,-205,519,-1781,-2136,-1030,-67,1352,-1912,1323,614,-2334,-1099,478,-3426,-1024,3330,74,29,-927,1209,144,-794,-561,633,-482,5572,3027,4829,225,4118,-1382,129,-1832,1577,-539,-1543,-4145,-10244,-3614,9521,2681,2437,4525,1677,884,1164,-808,271,-1894,-2668,-2263,2668,1542,1242,2320,631,-458,-569,-1383,843,-489,-655,-3091,1456,3033,4810,1324,1403,1356,944,-734,2371,730,197,1792,2130,1764,4382,-2328,-1092,-2880,2259,2471,-2811,1992,3090,745,-1826,636,1206,258,-239,652,2081,-796,-1159,765,1098,477,1764,-647,-352,762,2226,-183,-3228,273,-751,850,-217,1123,1452,-812,-88,677,1112,12,-673,1184,2014,-945,-896,846,654,355,-1781,887,5759,-1098,-4279,1367,-1344,2134,484,614,1744,553,3395,-832,-2457,1276,1495,375,-484,1167,2545,1576,-832,547,968,1024,3963,-702,654,-509,-3599,-19,3638,-211,-683,-1297,-3591,-1020,4451,1442,-160,-1152,-1463,-36,1376,-694,-1165,-390,2942,950,-1018,627,1434,-279,-1161,-888,1723,-360,-1382,-1427,3426,-1093,-1986,-1371,1133,1056,1432,-127,-1166,-1049,1066,666,1464,-530,-673,-978,-2657,-349,3511,-191,-1162,-1236,1741,1236,1276,-451,-1049,-1061,2483,618,-615,-1582,-5977,-1027,1453,418,123,-977,702,840,6805,163,-2082,-300,1782,-1098,-1645,-615,3116,364,999,-1462,-1303,-410,2003,-250,-3232,-1804,-2744,198,-819,-471,1843,-143,-2532,-1577,3290,1645,1782,-136,-758,-888,983,840,5050,259,-956,-627,305,-1055,-2842,-950,2400,572,843,-363,-519,-484,-4439,-315,-2607,-1713,8777,1980,-552,-1235,1406,544,717,-817,-3700,-956,2539,280,3,-929,816,1133,151,-750,1832,693,752,-794,-530,-1014,2320,-1599,-4622,-1798,-1848,382,6333,-805,956,-484,-1228,0,471,-894,-1311,-347,2273,-882,1645,751,-766,-720,3307,-510,209,-1514,-1570,234,-1624,-1700,-2405,-151,180,-915,1918,273,-1250,-206,1318,-887,-8150,1646,4144,564,-4969,-435,6715,-1713,-3289,-62,5310,-449,444,-721,-4798,-480,5419,-1714,-4617,16,7224,-630,-646,-902,708,-213,-1167,-529,2203,-143,-2681,-336,3641,-380,605,-793,-1148,-133,948,-313,3517,19,-1971,-1204,3419,898,-793,-2550,1734,2394,1732,-220,-1907,-1652,1259,-38,-552,-1099,1507,274,-1781,-1782,1544,1425,-377,-599,1114,701,599,-776,-3085,-1570,-1098,-1025,2524,817,-3276,-2542,5336,2948,-401,-956,1649,668,-2679,-2380,5207,3085,410,-1304,-2286,-844,4334,970,1006,-721,-4920,-3988,7622,4955,172,-840,-2400,-1767,3552,1840,731,-309,-905,-1323,1523,-444,-1230,-614,1098,295,-81,-743,10490,-1033,5144,-1555,-612,-981,-2954,-160,2880,-143,-2149,-776,-5522,-248,-752,-484,1639,217,-1389,-757,-4911,-1105,-8523,-953,2769,-320,9316,2098,-2551,-1839,-4164,-141,1229,-142,-547,-445,-5000,-1434,-6582,-450,1161,-750,-775,-77,-420,-1710,-7432,3016,-410,-1167,8705,-2165,-3561,-1318,2246,-296,-2393,-678,3173,145,-393,506,3588,1478,-957,567,8027,1488,688,621,-627,472,2300,1508,7126,1508,3323,-267,-5260,216,-872,702,2101,772,7327,-399,3082,-2492,-633,-552,1455,-717,-483,-826,-4253,-1508,2316,-56,-596,-1515,3939,2938,3875,-132,1161,757,683,-620,-2975,-523,7295,-1259,-2839,39,2976,-1410,-752,-411,2246,-312,-949,-308,1659,-540,-976,-409,962,-690,-1986,-272,683,-417,-542,-510,-2338,26,2610,-449,1021,-1428,-3604,-227,4088,-1930,-3435,372,1108,-1055,-2318,-164,-2822,574,7598,-1048,958,-1138,-1262,-394,-4277,1071,5822,-2265,-1561,-60,878,-1026,-2811,-900,495,-867,-7661,-2869,-2840,-2229,-2233,-64,-602,895,-4359,-279,-3543,-1667,-5825,-364,-29,-1258,-3824,-1365,677,-1304,-677,-1235,-798,1266,-1150,-1558,-2167,-670,-45,-1249,-3791,-943,-825,-688,583,-488,-3076,-1151,-186,754,-6406,-837,-85,624,-9153,-1671,1254,925,-1843,-584,-864,961,-8459,852,-7115,-964,-3884,964,-21552,-222,-1233,-1007,-3807,760,-814,-702,1147,-408,-2007,275,-4959,-3537,-1136,-3725,-1312,-1196,-6783,-448,-2463,-962,1198,-737,-2112,-606,-520,1343,372,-752,-2080,-835,-284,-1218,-4122,-1442,-6203,-6236,-6932,2242,-7006,705,2639,-371,-597,-833,3881,322,7415,-2339,-1960,-3494,-3049,-2775,-2500,-508,-2281,-3272,-5875,-3587,-5780,-682,-7220,-3894,-3920,-905,-4258,-4457,-3351,-887,-2238,-1780,-4003,632,3634,-1112,546,-962,-7515,-3549,9783,4193,2068,29,791,2830,2927,3452,4251,1269,8639,4901,1529,-345,11793,3784,10894,9813,6207,3739,7645,3280,14382,4288,10563,1439,10132,-1691,3314,-2030,524,-1326,-3906,1211,3844,-2384,-1071,-755,933,-424,-10968,-5140,-4982,1030,-1119,1099,-1713,-1235,-4063,181,-3746,-1211,4620,761,5680,-1677,1822,-2851,4264,1974,4093,-104,-605,-567,1919,-205,-2236,-1706,-166,-2062,-4587,-2675,5679,-62,-1062,-1947,1137,-1622,-621,-484,1406,109,25,-2067,977,-612,-906,-918,1455,416,-9,-1453,7463,-835,-2708,-1179,4142,-1990,1778,592,833,-281,-1073,-436,2861,-48,-1509,-341,859,-463,2294,332,-353,524,4257,-393,-819,-131,1235,-415,-1163,-1045,1368,778,1425,-762,5589,2745,352,-1963,2565,-784,1273,764,2553,-1849,-2243,-1510,4928,-832,-7184,-962,475,-881,-1857,117,-6231,-2655,-273,676,-3547,-1833,-2282,604,0,-1030,-608,1155,-211,-1018,-2764,-60,-221,-866,-2229,1205,1386,-1987,-1095,-774,-2966,706,410,1851,-1776,-621,547,-1230,-645,-347,-864,1031,-1433,-137,-342,-1509,1291,-478,-1366,0,782,-1002,-1601,729,689,-682,-1377,-1310,-1083,178,297,-894,-1405,-104,500,-609,-1804,-688,84,-994,-1278,439,-172,-1157,-552,744,142,-1161,-620,417,-416,-832,-1093,1309,-125,-1322,-1171,702,267,-1987,-1161,546,552,-955,-484,565,-247,-896,-912,1031,-1636,-605,-1320,2921,-1097,-255,-254,740,171,-1481,-1421,376,-689,4218,956,2088,2545,1992,-3398,-1390,3944,2620,936,-757,2634,1575,-2946,-508,3259,1675,9564,3609,459,458,-825,395,1481,-315,-378,-2018,1440,6,682,-1247,546,757,-986,893,842,674,7549,1450,-12160,545,-1825,-1160,-1706,267,273,1037,5214,3624,1160,-273,-826,1236,-1986,-1571,143,1706,-2172,1877,1763,-2292,-1992,-2464,-1332,139,-8475,-3838,-1770,-314,-2067,996,1262,1517,-1870,-1305,1366,-758,-3940,-1809,-368,785,-3979,-949,410,676,-956,615,-966,-1142,-1502,1576,1502,-2600,-1633,-683,547,-894,894,819,820,-819,-2192,-1713,-1992,546,-137,-1030,-1450,483,-146,-1054,-1451,-379,-764,991,-1117,-2027,0,894,-348,-780,-307,922,-611,-323,566,-647,-883,-755,-1415,1968,-2073,-1205,-689,888,134,-1036,-1096,210,330,-1735,-2794,773,1215,951,-1169,-76,736,1352,-590,230,-55,-874,-1795,-517,491,-892,-2539,-3798,-1781,204,52,879,-1833,-2256,136,1861,-584,-2133,-777,659,405,1537,-1284,-2678,-245,2979,-1003,-808,922,-2435,-785,1365,-1158,-1433,542,1228,-782,-1079,578,1079,-1577,-424,-1781,-1562,820,-894,-1388,-216,221,-870,-2489,-1540,-896,-2044,-733,263,-1304,-2942,1067,-1690,1601,-227,-2810,-970,-1688,-2160,3050,-858,1510,-2184,-1240,-146,3796,-2835,3351,971,-998,2211,-1469,241,1656,-31,1565,-2203,-142,-1639,-4792,-342,-2406,-1187,351,2081,-868,186,-1348,-1555,-602,475,-422,-1036,-2383,-677,-210,1775,962,1509,-1497,-1460,-1309,1677,-1064,-4525,-7903,-834,-1038,834,409,-763,-1570,-336,-4021,487,-1985,-1564,-4954,-1259,-2899,-2189,185,3494,-1006,1389,578,-3607,-3646,-4342,3035,-480,-1138,-6730,427,2787,-718,-577,-455,-2979,-1609,-1232,311,-676,-1098,484,-62,-1999,-2287,-504,915,-240,-4041,-3563,484,2532,-2402,75,-3851,2909,-266,1355,5346,4028,-5686,-3671,1984,-5936,3095,-2596,195,-1634,-744,555,-687,-1186,1478,430,154,-1875,-341,-883,161,1206,-1168,-489,751,-922,-7143,-8620,-1304,-3292,-679,1328,823,3186,3016,3836,-2419,-89,1320,1597,-1975,246,1218,983,-879,373,633,1334,-1194,-1564,-278,1140,-474,-1295,-2811,2414,1470,923,-1054,585,3072,-181,-3178,1689,-533,-1023,366,1495,1316,-661,670,1214,-1411,732,-1275,-1096,594,1878,1177,-501,1325,1668,-1775,-1128,-300,1347,976,1482,3358,553,-1951,214,1951,679,75,1236,-1690,-1316,660,1514,-1483,-464,155,-1000,-1422,-931,-228,1098,-517,-1639,-1173,819,689,-415,-982,-329,293,-621,-820,546,866,-726,-523,-430,-1740,647,2290,-2351,-1770,140,1188,-947,-1162,86,755,-535,-572,-1439,1684,-3705,-717,-605,-1829,1501,-450,2052,79,-1933,3002,-1872,495,-2551,-1322,1632,-611,-752,-2870,1218,-765,1453,415,-1417,-830,344,-1094,1898,-2237,-879,278,1634,2150,1405,-558,2045,205,-1862,-1821,-590,-1132,-3080,3023,472,866,-1857,3396,-598,3667,-2469,-22,-807,-748,259,202,-2108,-2003,190,-4300,4368,-1989,723,2080,-1072,3739,-4320,2678,-572,-1092,-365,1233,-157,125,-1819,-1576,1072,433,-1547,-1241,-389,-3022,2553,5283,-4351,-1455,-967,-4448,3505,-713,-778,-721,778,-2707,-67,6043,-1314,103,-1417,1650,-893,-297,-908,2327,-136,-183,1100,3054,-272,4808,-11380,-1957,2156,-2274,7085,458,-2225,-1435,935,74,-887,885,-1256,301,541,1331,-3477,-1762,2254,536,-1420,-2907,1577,1353,-1607,-2285,507,719,-1132,-2429,1065,1515,-1099,-2658,-837,-1097,437,-428,2666,0,-3774,6815,384,-80,-1903,-679,12,870,-958,-1037,0,1037,-478,472,2359,1286,-62,85,993,1311,-1508,-621,-2533,-1024,615,-2641,-2902,-2049,663,-183,-703,-447,1213,-801,-732,-768,1062,1122,437,-1843,-205,475,-1256,-4522,1393,5816,-2638,-2048,-1000,1147,-462,-2040,-1352,-3148,1678,1390,-1772,4004,-477,861,1413,-80,-1328,1087,866,832,-546,-764,-894,-1665,-1488,-1032,817,-170,-1069,-522,915,-856,-472,688,-279,-3913,-486,-384,854,-2048,-2013,-991,1924,567,-2263,-3516,-2113,-2115,-3854,-206,2606,-552,-2948,-3569,546,-3886,-1723,-3698,-3612,-504,-1995,-885,994,824,1197,-875,-779,936,-1753,-1569,-280,478,-471,-944,-914,-1978,-35,-39,-997,-2400,-1513,-1151,887,565,-1634,-2898,-1211,-888,544,614,-608,-1187,-722,-3466,327,1916,-430,-1093,-212,1291,-337,-887,-761,1173,627,-1235,-1310,-835,-120,-205,1959,-102,-1573,-918,554,-957,1787,1772,-3248,-1430,-1066,328,1277,-1702,-3565,-1600,284,783,-807,-656,-843,-1678,228,770,-479,-1348,-1652,54,-2035,-1667,188,2247,-1090,-1183,-1169,-688,642,-378,-923,872,-189,-187,-697,-894,682,627,-1297,-826,-1099,1048,-1720,-92,-1576,-418,938,-207,-666,2065,-6572,3717,-8258,3939,-5957,-640,-2647,1413,-3415,-1690,3406,195,3933,-1655,120,136,1296,-958,487,199,-1292,6304,-14654,-1165,466,1655,-1043,1106,-3271,-906,-10359,-118,1255,-1663,-2826,-956,-4320,-1630,598,-1454,-1008,-3911,-205,-751,1031,471,1167,1242,-1303,886,316,-2241,1390,-2072,4320,-3835,1037,676,609,-1365,1172,-550,3503,-1528,356,2283,2305,-2587,-1871,-579,3815,1186,868,-1768,-686,-1186,884,1235,-2128,-1635,462,-2598,5457,-1556,1196,1400,-115,1992,3079,-317,1061,-1054,-924,-140,1180,-1499,949,466,-690,-745,-409,1570,-416,-921,-1911,-1611,1371,962,-1725,-1235,1688,2088,10591,-1673,2872,-2398,53,-3641,3516,-41,1356,-6151,4393,-4295,-1014,1105,-584,-343,-594,-1311,347,-3670,-1889,21,714,-4728,-1262,-104,2103,-3231,2456,2846,-787,-3255,1402,1435,1254,-2669,-430,996,-1387,-7666,2681,3935,-283,-897,1256,-9870,-1446,3017,894,-1372,1576,-633,-1584,-877,1358,238,-1102,-1497,-1459,-2227,-509,1836,1500,-812,554,-469,-1239,-1381,11,216,-849,-4399,-516,2659,557,-2659,4582,-1076,-4179,-7899,1224,515,-470,-3641,-745,-917,564,-1106,-1873,-1534,-339,-6265,2317,-2061,-1986,485,-1086,2348,-566,4641,1447,-368,-1352,-1225,-219,1759,-1359,1783,2009,1202,-277,-887,-723,1094,-1847,-1372,416,-1190,-985,1190,-1007,-2198,757,826,-825,-1372,68,2334,-1645,-164,-718,3428,-443,1869,-1787,-868,-152,738,-122,-1105,-1512,-1140,1097,-1659,-1775,1374,2317,-1075,-723,-715,1627,-3629,657,743,536,-725,1046,-3657,1051,-283,-644,1865,-865,-901,-2844,-1301,-527,-168,1780,-1329,-264,-505,1146,-3138,-2418,-5271,1450,-546,784,1167,409,1099,-1092,-1495,1981,342,1390,-703,-1243,-2606,547,-786,2036,-2206,-230,110,1121,-3549,-668,1775,-1371,-2894,-929,-8853,2384,-6314,-727,-627,907,1337,1698,-941,260,-840,-1807,623,-1309,-2262,-44,-6608,-3041,2768,1996,-2930,-362,449,2523,-1855,-1269,-1327,944,284,-2075,2028,-1682,-3494,-1651,116,-1632,-2088,-1585,-5843,-1985,118,-630,2210,898,-1179,-690,-3818,-1570,2311,1553,-2387,-577,896,396,-512,642,-1577,-556,-990,1286,751,-1372,-1235,-478,461,567,-2038,941,1577,-2191,-544,-413,1438,-344,-2499,-1154,-1396,1602,110,-2381,-979,-910,-649,-241,348,1371,-627,-1297,-410,751,-1592,-500,241,-1535,1280,948,-1630,-2637,-3370,366,2615,-1781,-1516,-3601,-1304,-446,547,1098,-1433,-1000,-1441,1683,1067,-1576,-930,-318,3345,-154,-546,-2417,-821,-283,815,-1161,-807,-397,2515,-7146,985,-321,-436,-923,1038,761,143,-1005,-5139,-14586,-738,-7103,-969,-172,615,-1365,384,874,-201,-7672,-1509,-3618,618,494,708,-5638,4444,-5350,-1024,-2875,-536,1644,1020,997,-4068,5356,1194,-4366,1682,-1557,3389,-8338,6944,-7782,1657,-5362,5376,-5326,-1849,682,1303,-1161,-656,-142,2880,-682,-1478,1303,5427,-949,4032,-1932,3200,-3677,6858,1286,2008,1435,-2593,-978,2872,1109,3966,137,273,-1025,-91,883,2819,371,1388,1262,478,-1628,-268,1862,2908,555,4570,201,815,-928,-1862,-517,1645,-409,-820,881,683,-131,877,-1921,160,1027,3118,-550,-176,755,3221,1447,-1167,-280,332,1071,-1492,779,1775,1440,-2681,-1410,7629,5264,396,3681,2389,2668,-260,5562,1508,4383,-1030,-1781,924,2224,2720,1570,19482,4423,8726,-1754,1186,1225,-2749,-290,3017,893,2835,-1901,864,-2692,-1337,-3091,-5552,-6340,-493,-4367,-52,1780,303,-730,-2126,-2555,-739,379,674,-1660,2324,480,-878,339,888,484,276,-584,-2631,-2664,268,-906,1882,933,-3837,-11172,-906,2464,-1426,555,415,3764,-2115,-1787,971,23,-2403,-3280,735,42,-405,-711,2665,680,-33,-2689,-1929,-4986,1204,-922,-1287,-2739,786,-2826,-1316,-4402,114,1339,-1990,-3779,-2035,-411,-1739,-3363,3048,-1918,1204,1446,-1167,1229,4602,-2851,1943,1827,2288,557,1309,126,1119,-1495,1343,643,9704,-794,4414,1658,-746,944,5193,-1615,4887,1183,3233,-1117,165,-1017,2073,211,-1890,673,3472,-519,5646,-4094,-4829,1496,2909,-3033,1001,228,-1725,1508,2346,-2194,1364,940,957,-117,-937,-1082,1396,394,-2212,1864,3467,-1723,720,-1614,1539,-713,-1636,-1927,-282,1096,-1024,-1100,1254,-327,1126,-4236,-2447,-3909,-1279,-5409,774,-9991,-1557,-310,735,4270,-819,-258,568,-1548,-1855,-986,982,-2536,594,681,-540,-3601,-1067,1893,645,-515,-1229,-2545,1362,-213,482,-2305,-2162,-3457,4734,-8977,6067,-7032,4450,-2403,-509,-1704,2229,-623,-899,-358,5,-1430,1583,-894,3264,87,-1579,1889,506,503,3525,-3708,4504,-39,9502,4014,1508,1572,1859,-140,1627,2591,6597,-352,-875,-1154,6055,-491,5925,-2984,3154,-3958,1930,-453,770,-1735,3127,-2293,195,-1376,1102,76,-1014,-1719,1541,-514,48,5035,-1724,1288,6317,4022,1474,2993,2243,1937,3232,122,442,1682,-1287,796,1744,5400,-1729,-1063,1879,1846,-628,793,1167,2327,2123,758,-179,885,4230,3144,5466,-1182,-1938,-120,98,-1287,-1152,170,-15,-859,988,-172,-99,799,1145,-951,2417,5942,8610,-497,5511,4140,4782,1780,1244,2186,-233,1383,1924,122,-455,-611,775,-276,665,896,-894,267,2669,826,180,1030,4138,-1264,1543,-2670,-2707,-3165,-5931,-2036,1144,-3378,2304,-2020,-1422,3,1924,-2942,-532,-2671,-4949,-6279,1776,-2849,-484,626,0,-1446,763,410,745,-608,-609,-547,1708,0,-820,-1514,1706,-1837,3724,855,2007,1784,377,4269,-4343,6614,-1137,4074,1372,-130,334,1229,-886,409,12700,3916,766,1184,1180,-291,-1251,1276,3667,-1318,-211,2570,-3958,-846,-902,2490,962,2539,1881,869,1824,-1837,2117,-5474,3532,682,4072,-831,4599,-2526,1249,-2748,-982,-64,1378,-341,-931,-554,448,-1717,1576,-1702,18536,1645,2294,-757,-757,-695,1992,-2248,8390,-2347,3074,429,596,1372,2486,210,917,522,-867,320,2749,1448,5335,169,-3768,956,-2021,-751,-368,1577,3556,-417,1030,826,2588,-845,3917,1056,13158,63,-4069,-1086,-823,-1022,-5883,6,-875,-772,1538,780,259,-1248,-1641,11,-88,-1325,724,102,-109,1196,1780,-99,1379,-2645,-1961,-887,-1949,614,816,-953,138,745,1211,-867,1617,780,372,1569,2835,-5247,967,2322,63,-3005,205,2949,1679,-584,-1941,774,249,679,3650,-2278,-143,-1409,657,1082,368,-1628,-849,2308,2357,-452,-442,1168,4307,-3214,2454,-387,1752,-2252,-3000,-2111,1303,626,-2544,-5560,-4425,-232,3680,-1886,2354,1046,-233,-985,963,1727,4967,-436,1070,1030,1741,-116,7641,-4935,-3221,2806,5906,-3522,6936,-7133,-2148,-9629,962,347,232,2195,1686,2467,3927,-916,4768,-5261,833,647,2589,-2092,494,-2391,-1104,-3972,1454,4015,1458,1252,10205,-2069,383,-1280,-535,2048,1068,945,5084,-133,1882,-545,179,-875,2669,348,-2626,631,403,720,8326,-958,2663,-1491,-1846,-3973,2266,3962,9498,-2870,6056,-5617,1099,353,-614,-2066,1086,1508,2074,-1819,737,-2395,-955,-1204,1098,583,273,2638,1077,-430,1114,-2276,69,-3457,1116,1960,1348,-3059,-797,5116,2921,-2761,483,-5167,962,2340,631,-8467,3375,-8639,-1133,-99,129,-908,1601,342,1531,-2898,5159,-941,676,-4136,-2667,-865,2621,-463,-5658,-5109,-3372,-4945,-1892,-491,-1016,-1529,-2456,-470,758,-479,-2024,-3593,-1266,-385,-1353,-5023,-2139,-1508,-52,-1612,-1312,-655,-1723,586,-4700,-2536,4290,818,751,-1720,9206,4588,2861,3089,1577,97,130,-1325,-1298,-832,1365,-1032,7,-2046,1645,-3017,-826,0,-503,-1594,-922,454,356,-1033,2336,1411,1676,-1218,272,-1372,1033,1644,3356,827,1076,-627,-183,-1987,751,-205,-341,2062,1705,-68,833,-1031,-620,1166,2328,1161,523,-1612,-1761,-5763,-1432,-1525,691,-12,6543,10705,1083,332,-1760,-2801,3764,4632,2286,-2789,-546,1509,1576,409,-1713,91,138,1801,469,626,962,-973,895,1266,-458,1338,1085,370,759,2941,737,628,758,-1201,1597,915,-67,1251,804,-1913,1442,1783,1914,-2344,-688,2197,546,-887,1133,887,1542,-2060,623,1332,203,-2014,881,1712,217,-2054,1161,1917,819,-2334,1356,1298,25,-1108,-1381,-946,3218,1500,-474,-1767,2266,-484,481,1861,-618,-2756,1604,1099,513,-1371,709,1553,314,-1963,806,1879,-321,-1941,614,547,273,-1235,1099,1917,255,-2316,1316,960,142,-1455,1212,1190,-1342,-1942,819,-552,1346,2333,-748,-2473,774,-1846,1604,2620,1002,539,956,-1651,1062,1671,-726,-2285,1109,795,10,-1833,1140,417,-1025,-957,2124,684,-615,-950,1293,60,-604,-680,1025,-857,-1292,-515,1229,-68,-1992,-2198,-1304,-136,1584,83,-553,-1312,569,454,113,-728,211,1578,1699,1271,992,-1657,-329,-918,-1560,111,298,-1091,-1344,-931,1156,549,-1457,-3784,639,-1343,-1738,-2492,3630,3499,1404,4692,2582,659,-1028,-2550,-2113,-1400,1620,512,-137,-1099,2770,3221,452,-881,1539,1577,30,-831,765,831,1024,-479,49,891,844,-1169,266,2151,7263,-2258,4606,-2706,2955,-35,-665,1105,1718,-23,1525,-1464,3430,-444,986,-949,-708,1122,584,278,1744,-415,5829,1304,5139,-621,10005,-5475,3255,-2805,1823,-210,4478,-5400,4224,-3707,3146,-1099,1097,-1929,2841,-273,3544,-1894,5472,801,4484,-809,1588,-1162,2835,-7414,-444,-2300,1097,-142,589,-1612,1222,-5232,-546,-2159,751,1576,460,-2033,-112,-3379,-1241,-417,1236,-669,-1019,-1111,956,-1988,-396,-1360,-777,337,-97,-3122,-3665,-8459,-3911,-4799,-819,-272,-218,1154,-582,-1499,-1049,1238,1524,-1340,-5975,-7573,-4950,-2708,-2352,-3530,-1368,1032,1259,-1647,-1809,-2333,-724,210,1031,2049,-1160,-2116,-547,477,745,-787,-963,-789,1311,615,-2939,-5949,-5585,-7703,-2965,-2014,8,2985,-1821,1514,-1156,-2636,-551,1810,-620,-825,1992,-1366,-3910,-7262,1084,946,271,-3311,-1688,990,1543,-1266,-800,-307,949,-1669,-914,-152,312,-991,1099,2778,-1372,-7774,2054,-11793,-3469,-13079,715,-5174,-5223,-5940,-855,-4081,435,-6945,-848,-2258,-2406,-1624,-2060,-5024,-1365,341,33,-905,1065,17,-892,-1786,-2347,-3019,-1751,-622,-2987,-6196,846,-5029,-6939,-2951,-2998,-2536,-267,-1645,1232,-522,-1198,-742,-239,-1554,-10179,74,-994,547,1057,1841,-505,698,-1946,-813,994,-2228,-3896,-977,-4433,-236,4000,834,-2465,1154,-3362,-1567,-2250,1116,-2891,-1703,491,-1771,949,573,553,-690,-4181,-523,-1511,-1666,-3426,-1025,-137,-2128,-4377,743,-2817,-880,-893,-683,1235,478,-546,-1167,-1212,-396,-977,1477,-685,-529,779,-981,-5606,-2489,-788,-1495,-10362,-6139,1645,-205,-349,-1013,-2871,-2990,-131,1185,949,591,-2055,-783,75,1297,-421,-762,-883,563,-170,-2272,-2703,1236,322,-1443,3496,-746,-1798,-2745,-2284,-219,2059,16,-290,-3181,-1413,-408,-627,1562,-17,-2364,1903,-1318,-754,-2257,1053,-1141,-292,-3279,1311,-496,-1439,-927,681,-1406,-955,-923,819,-3807,-704,-3699,-1253,-2572,-1128,1411,1179,-1821,-5867,-3951,-4679,-5196,-5050,-10184,-4057,-5830,-4304,-4370,-7117,-4502,-2051,-2307,564,2118,-751,1228,2510,-271,3887,2422,251,1276,1775,211,831,3863,1860,-533,-25,2377,2858,1668,-331,3634,1607,-870,-498,2639,-572,-1028,-2410,-277,-234,-1149,-977,559,110,1119,-2099,739,-505,1825,-435,-2171,2364,-1275,-1599,-1103,-192,-3195,-1074,1395,-659,-4387,-1806,-543,-139,-1212,-3260,-758,-444,-3139,-754,875,200,-1068,-1553,-752,-298,-1213,1145,-688,-1247,-1228,1772,216,-875,-687,816,334,-39,-988,-1622,-1164,-3683,-8195,-8292,-6995,-3140,-5889,-3810,-2772,-1138,-184,211,962,-900,280,221,-1459,-6521,-2657,-7348,2087,-4627,-1765,-2468,864,268,721,-4978,1125,-2781,2193,-7034,-201,-5334,5289,-458,1572,677,6312,2291,586,893,1834,-1519,4671,536,-6054,-2834,-526,-1190,-6027,1706,-4829,-1918,-1000,2554,-3690,7930,-3560,2732,-2356,1207,-1925,-2245,-2862,-138,-2604,4272,-3970,1986,683,723,-4198],[442547,-203761,2192,3898,-1030,2123,1088,2900,-2453,3952,229,2849,-2155,4070,-61,6274,-1117,2230,5067,8461,140,5047,4236,-252,3981,2970,315,-1881,1084,571,-269,811,1907,308,346,-1089,562,2481,2877,296,1175,-877,-503,697,1284,885,913,-138,-281,-1020,1237,-1577,545,751,832,-546,-1698,1410,337,1856,6168,4317,1252,-1256,-1164,-2256,2738,1163,-1762,2397,3159,3030,-881,437,1611,1753,723,-1480,-894,-2880,3694,5413,1236,-1434,479,875,317,-1401,127,1322,-2091,845,-510,-549,-514,1541,894,2232,1526,-93,-234,1465,936,-546,-309,-1848,511,630,143,1783,-1071,800,760,513,-1413,1685,285,1811,1641,859,1240,-2496,1063,-314,346,2520,2009,255,-519,1604,1227,-851,1751,616,1752,5722,-683,2471,-1570,1296,2158,-449,2557,3332,-1085,481,1304,-75,547,1584,950,-2505,-1093,580,-341,-819,1197,-764,320,757,1580,-1554,1154,-4267,894,615,1979,-2905,2008,-7492,668,-9676,2803,-4688,-66,-2240,-3153,-5411,-1979,2666,-691,2957,-2627,-1223,953,-3611,-439,-1811,1601,-1540,41,-2988,-1291,-2144,1154,-736,-2319,-690,-1771,-3873,783,-4438,-688,-4265,-15402,-43269,-3319,-13715,-2440,-4170,-1985,-6647,-3564,-2192,-5322,-447,-6764,-3618,-3986,-386,-3279,2546,-4652,872,-731,1033,1086,-347,-3762,1892,-1105,3799,-2454,2842,-481,5730,1364,2981,-1302,1190,-478,2689,-2220,2327,-1383,5884,789,360,-550,1837,894,2663,1365,967,348,3626,3053,852,887,3414,3532,5068],[1341956,-324959,-3312,-509,856,1574,-3008,2877,-3784,-1171,-4946,2679,-5425,-821,-4507,3052,-6055,2502,-3875,-1305,-15896,-483,-19117,-6170,-13113,-109,-11434,-5834,-6328,-1703,-2487,-5293,-4259,-3714,-1433,478,-2287,-1186,-1315,1489,-9284,-1585,-890,1984,-2120,-764,-4599,819,-9395,-1586,-3921,478,-4302,-2160,-1025,-1714,898,-703,-1508,137,-445,-1250,-626,491,-714,-863,-3901,796,478,-478,-1628,-1354,-2823,-1042,-442,-1610,-2376,-445,386,-713,-3639,-146,1660,-567,-686,-323,-2486,741,-647,-916,-4279,1304,-5538,-427,-2429,1007,1087,103,-1162,817,-113,-599,-3977,818,-3662,3897,-3215,1440,-1720,-615,-1084,1184,-219,7239,2062,-1235,1725,133,3429,3606,-1092,6090,1000,1487,-612,-1439,744,-1235,-552,1519,1104,262,-956,3289,831,878,-353,4130,-6607,12502,-1182,4914,362,5511,-1363,3713,-2387,2700,-727,3162,-3651,4157,-1535,7913,-8555,11635,1190,-830,302,2382,781,-3861,-216,3700,1166,-4605,643,1862,219,-2780,596,1251,445,-2129,2007,1308,145,1794,-3076,2534,-1564,3611,944,2189,2418,-3759,-290,-3118,1201,753,64,1774,1670,-4466,823,-570,1306,1313,-479,3377,821,-106,-100,1476,-5665,7367,-878,3769,-2129,3146,683,5034,3091,4526,386,5271,-1553,3679,3837,7249,1402,156,-985,-3533,939,-1420,-490,-1867,2345,182,1387,4815,547,-374,964,1985,8318,3422,4582,4422,2148,890,448,1231,2552,322,3394,2798,646,-1772,2986,1157,1997,-1313,3825,692,4146,3024,6548,751,2898,3143,4944,-992,1445,1032,6341,956,7598,3464,3911,4511,939,3571,1558,551,419,1948,5360,3414,-29,1382,-1743,47,22,7171,3009,3410,1221,-508,-689,1093,563,821,2386,-1,-622,1753,1574,1885,1041,333,-605,-1977,1724,-1060,111,-2275,4275,-6813,242,6100,3183,-2305,-1187,2155,684,-255,903,1971,-1608,-622,-2826,2368,993,1076,-1850,552,2191,-349,-1372,1180,2056,-218,-801,651,801,311,-1720,684,305,883,2367,-142,-742,-679,1299,-683,4,-1025,289,910,1009,-391,-819,1604,3118,-1781,6813,-68,-5025,731,328,2715,861,-1186,758,614,135,2163,1230,921,-1230,0,-1234,-1917,-1098,4730,2531,203,105,891,425,-580,-189,2235,5215,-2674,-1127,989,718,1058,-2590,163,1701,1345,-1855,-881,-279,1092,1793,409,-211,1299,721,19,930,-1938,0,1509,1230,-1292,1438,26,-656,866,630,424,-2427,635,1220,605,-1728,1491,2117,2372,-49,-1087,478,682,489,-996,542,1481,955,-546,290,3216,1150,-472,-955,-3638,952,2362,1852,-2393,70,1192,1162,99,-611,1279,1646,1856,-103,1003,-1617,735,1236,-37,-791,1030,691,327,242,-1284,1099,616,-546,-1292,1229,-1447,403,1708,1984,1303,-742,-1486,1502,-1525,1037,2465,1501,342,-1099,1576,956,-267,205,752,1565,-345,1097,-1899,355,872,2533,-615,5288,-6312,2840,-1450,-1134,-1356,-936,-6427,1009,3144,1641,-2197,-935,3450,1177,1518,366,-1323,1001,-54,-618,2393,1440,505,5699,-1525,816,-765,-313,-2418,1104,1161,-342,2710,2478,-972,1086,-2359,1419,-239,-779,3609,3332,268,109,809,-2306,-946,342,552,-853,-204,-1235,1713,2013,818,-2541,-136,-1624,2160,1093,2774,1030,-410,205,957,1299,54,1557,5541,776,-927,3634,1840,-2096,1818,72,2241,1887,345,357,2339,1525,757,1861,-1042,-1325,722,180,2276,2055,-342,61,-1501,1099,-547,687,131,-948,1131,948,-238,-1439,1366,2266,273,-252,2264,2312,-892,389,1924,1516,-2459,4492,739,1609,-908,1934,1504,1286,-597,76,-1643,521,2254,3180,215,-1231,662,-415,2828,1026,1309,-2002,1773,-3889,-469,-1304,1718,-2085,405,1149,1388,1007,-543,24,971,1289,-796,602,-1976,609,669,-875,2022,1371,-1312,578,1465,349,-1611,970,490,1993,-2743,2207,895,161,871,2558,-3726,3653,-447,0,-1167,3837,1435,-720,-1329,2942,-243,478,-1969,992,1082,3092,-962,1744,1167,925,-1789,3565,-1742,-475,726,1680,-175,-1154,544,1436,1037,2216,-110,1241,801,-1309,-391,114,925,1827,457,1252,1602,-1835,-2438,1994,348,-2642,-2351,798,-1082,3216,2471,-1181,-1492,1248,-186,-751,-1308,488,-1029,2506,501,785,1929,-1860,521,3952,2744,-1019,-900,1933,-2772,973,991,2228,-1810,-2125,-1959,343,849,-653,-193,-1295,-3545,-1390,564,1858,-2218,-1607,205,704,-830,-949,-1842,-1503,-656,662,822,-553,1789,-1743,-2160,-110,1407,-941,-1897,-452,964,-1249,-1103,860,-999,-1147,-303,320,-2576,1912,509,-1685,-5325,-5412,-5276,1014,-2252,7550,-4606,486,-1509,3215,-1514,1209,-2251,2763,718,3693,-2580,3849,-1299,4382,-4451,8240,-1982,2659,-4529,7253,-3579,5237,759,3220,1891,1018,4229,2525,3152,2317,6413,85,4129,2260,6375,-1440,5276,768,3693,-1307,2490,2258,6149,-1098,2648,2259,3181,1290,-2408,-334,1514,1030,422,-1850,608,1508,690,-1765,51,-1040,768,512,484,-1542,-860,1265,3080,926,-35,215,2303,821,515,63,-1516,1134,649,-854,1450,1842,5581,193,3875,3951,2629,697,-647,-1142,-1954,891,829,755,-1382,757,281,1302,-4075,-99,-4543,3867,-1314,-1627,-1808,-91,-1798,1757,-601,1810,-2242,-750,-2674,1849,477,541,-6914,-678,-2260,2526,-6521,1585,-1089,2600,2608,1024,-622,1827,1507,1913,-3939,2231,-584,1298,-1917,3152,-1367,-1099,-2233,1137,-845,-1056,-1780,2185,-6321,-620,-3828,3221,-3569,518,-1882,1808,1153,-733,-1866,2659,-5729,-1376,-6039,1991,-2769,1302,-136,-686,-3247,625,-1074,5718,-3455,1190,1272,1099,-2334,2874,-20,-190,1089,2819,-5242,1007,-73,-342,1439,731,-228,1051,-1833,3496,-682,-137,-1173,1371,-1154,422,1366,1159,92,507,-1609,1712,-272,1550,-2941,-2360,957,-408,-1330,1833,-2053,-163,-1131,2291,-79,-297,-778,2046,-1135,-347,-1303,1446,-2043,-489,-863,1950,-252,-518,-2538,1522,-4925,1098,-621,-341,-1495,1495,1157,2339,-2672,-1232,3470,1301,1568,1404,-2372,4151,-2318,-654,2435,1201,-524,137,614,823,-1125,-823,-922,544,-654,415,979,530,-1677,-899,-2350,1458,-5560,-683,-203,1973,-573,5392,-5249,1412,-69,-503,1200,1390,-443,3427,-5691,3466,-2139,1673,-3547,-693,-183,3461,-1091,-434,-1880,958,-215,-822,-1770,1373,-1509,0,-1439,402,1514,1441,-1174,-1315,-3816,1361,-7606,-1719,-1163,791,-35,-524,-1135,3808,-4809,-459,-1628,1707,-2396,600,-4678,-246,-2058,-2554,-4136,-557,-5456,-2518,-6672,-553,-2408,1001,-1921,-1534,-5561,-3881,-5609,-65,-3984,-2451,-1175,-756,-1376,-1583,-7,1242,-689,-3859,-1269,-2302,-3985,-1152,-120,-296,-2236,-1935,-71,-51,-742,1152,-84,-594,-3348,-1862,-621,1360,-261,-4302,-5078,1160,-551,-1899,-2707,1176,-2031,-1491,511,639,-1528,-2055,-347,-2623,-5092,-1008,-40,477,-1063,-1570,-2507,607,-2362,-2661,-7759,1774,-1728,-1026,-156,344,-2116,-2670,-199,479,-683,-878,-1069,-1873,-923,-11848,-401,-5488,-1617,-9099,-6999,-6236,-295,623,-1953,1903,993,67,-2541,-892,-804,-2125,2767,-899,485,-1706,-869,-1119,2565,-2097,-299,-2265,1433,1838,1516,-925,1506,-2085,-69,-269,-1718,-2844,-970,-2678,1771,3061,-82,1364,1820,-1845,2915,-5617,-2505,3317,-277,-520,-1397,-2509,-154,-8649,-5571,-10345,4839,-3270,-243,-4135,1369,-2041,-1779,-1783,467,115,869,-2568,1785,-5405,942,-8523,8526,468,546,-1163,1728,1701,1075,150,2110,-2897,5596,-6496,4985,5297,-3505,2245,-3005,-1966,3314,-4340,2923,1139,1007,742,-1860,1086,20,176,940,-1368,861,1421,178,20,1126,-1850,615,-2168,-984,697,-1037,-2371,335,1996,-635,-2475,87,-2146,-1071,-4239,252,3308,2780,1124,5608,-4503,6378,-1694,-2707,-1814,-7162,-9101,-1251,1804,3546,4263,-159,666,2996,-984,1454,381,3167,1497,2791,3288,2601,-1205,3565,2298,1784,-2663,5618,44,-4630,-1462,213,-1799,-1786,-2273,-5132,-2793,-290,-625,-725,815,17,-3572,-1498,-4926,-4808,-134,-1511,-1646,2,-1373,-2707,2169,612,-518,-2634,-1819,1499,-1501,-953,-3447,3604,-1798,-35,1017,1644,1611,-1966,1327,163,-1144,426,-1297,5713,-4187,3667,202,1519,-1548,3065,-1246,270,467,-1008,-1507,894,-1441,-477,-1849,1775,421,810,-1220,172,641,937,-587,1216,1427,-118,-28,-804,836,1277,-1020,1826],[404651,-114504,-375,-1997,1093,-3559,-857,-2576,1098,-1235,-828,-1140,1686,-2542,-2359,-1868,725,-798,168,739,950,-277,-682,-5348,1236,-5214,-1120,-1326,529,-988,1048,807,498,-883,-1099,-690,-68,-2264,711,1342,1420,-324,-825,-616,738,-127,63,-2595,-1970,-555,1308,-1439,-1030,210,410,-962,-1992,-1092,1690,-509,-999,-2591,-5168,-4971,698,27,-1424,-2359,-2090,-795,726,-1279,-7268,-4381,-387,-1159,-4276,-418,-4900,-2619,-921,968,471,-956,-9384,-4524,-2054,-2737,-1513,1348,1444,-1690,-5043,-5098,-654,-2284,-1694,907,288,-1968,-1202,-96,-229,998,-2685,-1506,-7285,-7537,-2467,-1584,-2534,2675,-963,-204,2472,-1987,-684,-689,657,-2682,-1196,6,880,-750,-1030,-1496,280,-1650,3250,-1891,1268,-2362,-1037,-1447,559,-2109,547,1434,-69,-1986,1509,-2669,405,-7689,891,-641,408,3575,594,135,165,-2041,341,1311,-620,-5109,485,-2570,682,323,-2068,-8245,-590,630,-79,-2883,477,1201,1473,414,-339,-3075,-3870,-4874,-18919,-6994,-3699,-2754,-2177,-3713,-1418,-214,3573,-3233,1126,1831,-899,-9117,-4731,-15180,-3800,-3312,-2430,-558,-4041,-4103,-3067,-5633,-9955,-13428,-6512,-4388,-5412,-6095,-9733,-7530,-7962,-4853,-5858,-2300,-8040,-189,-962,-1608,826,-999,-6860,639,-1842,-2347,-11918,2260,-2486,-515,215,-788,-8247,1159,-4145,-891,-215,-951,-3590,-2030,-8274,252,-1561,-419,359,-670,-3167,107,-5251,-3677,-7024,2042,633,1174,-2409,998,206,1062,-3223,-825,-175,2874,-3217,-174,-83,-2405,-1563,2028,583,2195,1167,621,-570,1663,-4769,5947,1726,-954,-1043,1831,-1213,-226,-589,2136,1245,1198,1513,-695,1920,2002,386,3125,-1357,5297,-9317,13828,-4579,12468,-3370,5281,-1402,168,-6680,6133,-3836,6204,-1784,5262,-334,1441,852,599,-2024,2570,127,2764,-1387,3071,130,6875,-3941,9659,328,7891,-818,3384,249,910,241,-1155,701,951,-207,3522,-10909,16641,-2400,6947,-7277,12846,-4181,3992,-2350,5493,-793,4098,1055,8673,-713,8799,2402,1818,644,3842,889,645,1835,10764,1737,2370,196,4446,4227,4282,-53,1657,2391,2150,2143,313,2469,3217,1524,4578,563,8088,-835,3201,-4476,6857,-3211,8825,901,2015,-734,-1915,2111,3099,1560,188,-12,4080,-5289,10812,-165,3536,-2131,1775,-3453,6200,5423,830,3669,1756,-3256,367,-1867,-1806,-2754,-59,-2348,3248,704,2016,-2091,4336,1094,401,-1382,1,-1741,2210,-138,2077,-20813,20957,1150,247,1372,-1720,1602,1013,-1534,-329,-1096,1509,-1225,-610,-342,956,-980,-70,-540,1892,-2945,3160,1960,-459,759,-1484,-254,1445,-2624,912,-353,2554,-2365,3489,2811,-3044,156,-1398,2793,675,-1030,1371,-1700,-956,489,2827,-1498,-1272,-1557,1115,-3344,7125,1488,-2136,846,1129,825,-1873,2950,5423,389,6881,148,-1747,1278,-828,162,897,3080,-1645,-536,1021,2670,624,-5275,1030,-1924,2533,102,819,2232,553,-751,-826,1093,0,346,-1297,-415,5139,1787,766,471,-909,553,1037,-1297,608,-1335,-903,-2376,1387,2475,3905,1503,278,-1372,444,2024,2906,-428,3755,1911,7717,-285,1894,-2874,2674,1775,889,-1934,-279,-803,2196,784,-694,-32,1246,1234,-552,-682,894,881,485,-1455,29,1357,1753,-1752,-1227,-1009,984,540,-1220,-1033,372,348,-1166,-1503,209,125,1010,-1155,-676,-2395,1365,-696,4866,-620,552,282,-980,-992,85,-1135,1852,676,-2252,-1971,-14,669,3085,-1235,-1085,-471,1358,-635,-502,-1767,1941,1718,-3425,-649,-1003,-7302,-233,-136,1857,-428,-1383,-2210,284,0,-962,-2092,2532,1064,-2566,-1342,-649,-813,2943,266,-1230,-867,590,1195,-2784,-1420,-3,-1645,4463,1552,-4737,-1552,-61,205,2532,-410,-1850,-410,888,336,-1751,-751,1,-318,1712,-112,-1730,-2991,-423,620,1440,-695,-409,-205,1023,-254,-2074,-1204,-125,-413,1418,64,-1247,-732,1209,-423,-809,-3794,3400,-1809,4504,1099,167,-1303,212,-199,1937,2322,248,-440,944,1060,638,-2639,-1414,-1848,1551,3109,634,-1761,-119,54,1192,-1517,-1420,-911,1261,2018,2014,-2457,-1426,-2969,3714,-3423,2200,-9843,551,4367,1882,-842,202,-2454,-946,-471,744,-967,-2045,-10775,-662,-10360,-1978,-2230,-1410,-932,-2016,-7115,-349,-10429,-5414,-8189,-1924,-3629,-2700,-12950,3657,4327,310,-2955,-68,-659,764,707,1481,-1277,-259,-501,-2210,-6748,1241,2581,225,-760,1095,609,-1020,-1623,744,-828,-793,-5745,309,-1236,-683,137,819,-1099,-1433,5996,1099,1880,-485,-8968,-1031,-4289,1016,-379,-1016,-545,417,560,-468,1295,809,2260,-758,-8489,-986,-10518,-3680,-5537,-3179,-2559,174,-13923,6701,-12286,11045,-4547,1569,289,1112,-5938,2970,-2143,2914,-9391,3972,1371,0,-1197,553,609,885,2445,691,-2799,-407,-802,916,919,1205,-2492,-660,-2579,2031,1378,62,-1508,3365,-1918,-826,-1229,3289,2532,-1235,-825,963,2464,962,-614,136,552,1024,-1859,-1020,351,679,-1310,199,-108,-1458,-717,3006,2545,313,-3027,1124,-338,1136,1645,1024,-1018,109,267,710,-825,-853,142,1747,-1067,-698,-789,2821,-2395,-580,1651,2771,-901,546,-777,-987,436,2024,-1424,-911,-2306,1699,584,1744,-1304,-1508,-75,1303,-846,-731,-2402,1191,-724,2830,-1297,34,1645,3795,-1859,-2429,347,1618,-1414,-650,523,1269,-682,-484,-81,1037,1316,1365,-1583,-962,-751,615,-953,-2464,-672,956,663,818,-1024,243,1163,2325,-2292,-2220,235,2390,-269,-1113,-1247,217,-679,1423,1580,1465,-750,-546,-103,849,-1493,-1266,292,1578,1836,483,88,820,1652,-71,-74,-722,1160,663,-1646,478,411,484,-972,-494,15,965,-2122,-1980,-792,2356,792,927,3717,547,-24,-1365,1335,-506,-1343,1077,762,1030,-4104,35,-4260,-2188,962,1097,-614,273,-1634,-1506,937,2374,1516,436,-4109,-1304,-2305,2019,2920,2637,-3945,-1791,-3454,2719,2233,1890,464,-675,5035,677,3964,-935,1236,963,-251,1472,1409,272,-1555,-159,-915,-2348,-2723,417,-1088,1278,-3489,-1645,-1303,1434,-69,-825,-1265,440,378,1279,-1577,-2251,556,1642,-972,-211,484,3250,-819,2982,1509,1577,2594,-2880,-205,682,1819,485,1067,-485,-758,573,659,950,8665,675,-2614,321,-9657,-1693,-540,2813,669,999,-1311,-437,636,1423,894,-342,0,1980,-2131,-2336,-467,1824,3821,2164,-1040,260,-1855,-1910,-669,135,688,832,-756,-348,-472,-2259,-1814,5513,-2676,3003,-1933,473,-224,-839,-962,1036,3973,1703,5998,8467,797,8695,4102,10233,-204,8168,-1352,4987,-3309,3981,2506,1485,-1836,-736,2347,3379,-795,961,1110,3436,-2649,4163,585,254,-1206,640,-130,-1781,-1304,1167,-2449,4816,-1293,-3814,-533,598,1792,10937,2142,3442,2402,1019,1770,5224,1264,934,-499,1012,4405,6934,-25,1241,-2347,-2565,1386,2138,9756,8365,764,6245,3531,8640,9050,5549,3898,9359,2189,2436,8910,1604,5758,2366,4225,4268,4893,2380,3254,3090,5933,8275,435,2775,-2769,2439,756,1788,-346,5753,5698,7942,178,3803,7307,6918,10001,3639,7070,4070,5300,8412,3841,9165,6249,1144,-357,-2100,2525,-2842,6903,-2657,4567,1150,1318,-576,879,816,3804,-890,2421,861,1085,1585,1125,-3151,1080,-153,-1303,1303,2117,-1381,7102,-332,5925,2433,3311,3643,2312,913,1752,-509,2780,1840,2654,-1126,4254,4116,7025,2809,15560,1094,3323,2123,5474,-314,3934,1400,9132,-218,5173,-2524,4293,1893,4633,700,2188,1907,4936,-1999,2476,216,972,800,-315,951,5759,-962,-252,-1036,931,-356,3667,1037,2644,-539,3268,753,3863,2543,5339,1114,1143,-164,-430,-1770,984,265,-947,493,629,360,3896,-851,-1440,-198,2191,-2784,-1587,-827,1668,-664,6574,3536,1235,-2143,-3363,-4186,-2490,-746,-716,-1603,1293,-3611,4324,-2182,12,-3033,1186,-962,-2894,-4408,-8662,-6268,661,-2244,2590,-2434,3863,41,215,-2289,1981,1583,1066,-184,593,-2538,1916,-773,-1601,246,459,-1003,2373,-273,-649,751,9520,-4158,4259,-445,6219,1056,8336,-1897,2842,-1955,7125,-1235,1825,-2208,1259,-5098,2711,-2768,20871,-4644,11194,-6460,2718,-37,3766,1474,4201,3977,1102,3977,-2295,5424,1543,4172,4912,3814,11536,3926,4333,-25,9565,-3081,-255,-3057,2316,-1714,-131,615,5412,-751,2504,-1433,8910,-379,2092,-4364,7759,851,9987,-1669,3620,-705,1188,-1560,4066,171,740,-1413,4974,-156,6038,-2563,4752,1296,5663,3768,956,-1167,1235,211,-1092,404,1333,723,311,1474,547,-547,-364,654,1736,-448,4381,1228,-4160,-1645,1765,-341,3848,1050,-1412,912,1194,236,4594,-1646,3880,776,2548,-2258,-3101,2369,-1226,-2473,2702,-679,694,-1634,1770,831,-765,1586,3946,-2341,3257,944,-2266,-1167,2264,731,828,-555,544,786,-1099,-280,1721,895,68,-1508,2731,1098,4479,81,3684,1631,4892,6250,2437,8828,1115,324,4034,10353,1704,973,243,3119,3236,2414,-1219,3715,955,2737,-434,2198,-1956,1582,1169,1716,-417,1022,1768,1688,-1867,3018,4004,2837,-1,1977,-2040,1139,-3783,-1752,1025,-205,-857,-1174,-2775,-614,-6531,2728,-4167,-2269,-3172,-3734,-879,1013,-1829,-1779,-5313,0,-3532,-1098,-4382,1508,-3467,3685,-6780,2621,-6543,826,-1167,-1099,0,-2533,-1424,-3016,-2689,723,-4861,-1753,-5760,2675,185,1618,-1005,-48,820,1173,-1574,861,-1101,-1488,-3769,2811,-560,-941,-1388,567,379,-1263,-2592,-1551,-767,377,1304,416,-1235,447,1503,300,-97,842,-7024,-1378,-485,472,2896,941,3821,-252,143,1576,1235,-273,1641,1252,-10662,-734,-103,1606,3122,16,509,1491,-1524,-227,-564,1607,-2164,-554,177,2396,-1970,688,2380,786,-104,2436,-3660,472,-1128,1816,-1653,-1128,-3604,1699,2784,1591,-1251,213,151,2231,2274,-1581,-423,-1005,850,-1115,293,1230,927,-716,3691,948,-2288,-185,-2163,2178,3436,2342,-2562,632,688,1408,-2661,1843,3285,2996,-8635,-1003,1144,5273,5470,4018,5514,646,1653,-1462,3375,-15,938,658,-1993,1099,757,409,2744,-627,-897,-1084,11069,13,599,988,-3373,567,1959,1167,9692,956,-6847,757,-2470,2197,1621,2026,20615,-1411,1616,964,108,1281,8598,4037,10611,2988,13697,-730,3297,1465,1924,-689,-1242,-956,2061,-2128,2785,-855,4682,718,896,-2396,2605,-2055,3631,1099,3774,-2197,3893,-1094,2591,854,1119,-1405,4351,-642,10993,1946,7126,-1897,12476,4565,3494,3706,205,2427,-3360,7473,-2741,557,-2942,2675,-5209,778,-1160,1781,-2857,877,-11751,8669,-5410,1136,-4388,3426,216,-946,-3014,332,-3068,3226,-6138,1961,3836,958,-1729,93,-307,620,894,131,-659,203,-1135,-612,1652,1166,3061,-1075,-610,-965,2408,327,-1603,544,3604,432,2167,-632,-363,2567,-766,386,-368,-1690,88,2029,1078,-135,1265,1314,1107,2671,1574,375,-579,-2417,1279,3044,2783,-863,1302,531,-4883,3091,-1167,-346,-2403,3083,2516,-526,2894,1149,3199,-732,-2134,490,365,1251,6605,1994,2048,-199,1087,1024,-1238,-186,-9,1642,-1759,256,-5433,-1716,-668,277,819,757,2505,696,-7023,-2614,-366,734,-4908,-94,-2455,-2079,-1081,545,-3734,-1365,-844,-1631,332,874,-1064,552,-2959,-561,-1219,-1165,-3767,453,-9016,-5791,3421,2622,-1538,1766,212,-1160,-1011,-986,-2971,-1316,1469,-3767,3740,-4183,1856,-757,3155,1754,1527,-1082,2980,1139,3544,-1253,-2011,-793,28,-2046,-5921,-750,-3418,1211,-4254,-3197,-5808,-512,-1687,-1971,-3935,-1645,-5655,1955,1992,441,-552,1645,1033,1464,-822,1859,-10558,2915,6876,3755,5225,763,853,689,-1571,212,-64,1944,-1897,-919,-2092,749,205,956,-1122,-879,-6195,-598,-7175,2163,2677,1136,-3051,939,-620,-700,-1782,1577,8093,-1233,3279,1853,-3097,-874,-3130,669,-825,1298,366,2504,-1117,171,-1235,2327,1326,-1653,-369,-853,1309,-715,-1035,-1304,273,-1630,-3991,-149,1252,1848,-1099,-683,-676,553,652,-801,-897,-913,-6255,-762,-182,-1565,-2783,-3159,-3558,-2607,-109,715,-2012,-775,61,-896,-1300,133,577,-686,-1264,-546,-1001,2071,-439,-2623,1173,142,-1013,-951,1417,-148,88,-1422,-1323,-1047,757,-547,-884,-3125,-6105,-1604,1380,1151,-946,615,665,1045,-2412,-267,767,-1781,-1621,-1160,2036,261,-2298,-485,7,-1615,1600,1357,-2834,-2846,-566,-8356,-1053,-1140,-3160,410,-2532,-2055,-117,-4918,-1596,40,-825,-1564,-1973,-780,3275,-1412,-245,-804,2511,-2206,396,-1408,-746,-748,2057,-2641,9315,-3229,-1227,-2327,-3612,-342,-734,1121,-105,-909,-3761,956,-2240,-1141,-4171,181,-2363,-2856,-6045,-2481,-5058,-4048,944,1797,-529,1010,5692,2315,21,977,-6991,-552,-373,2256,-5162,394,-3994,1397,-3364,-1566,-2969,1081,-3950,-2337,-3994,97,2042,-1987,-919,-319,452,-935,1432,357,3824,-2967,-938,-244,-3635,2371,-2060,-62,-142,-1037,2749,-1366,0,-1651,-1645,553,-1512,2090,-2370,613,-749,-1287,3843,-2200,-3873,306,-615,2743,-4109,1509,-666,1158,1616,506,-727,919,-3314,-1764,820,-992,-898,-3147,7725,-8747,-2918,-819,1651,819,-2812,1810,-1097,-1393,1719,-1515,-342,-608,1092,273,-2811,-1583,-2669,-199,5169,-1114,625,-1083,2014,143,291,-1491,2080,81,1299,-1553,2781,-655,1221,-944,-841,-739,984,-3374,-547,-1337,-830,259,-3967,3031,283,658,-5662,-1211,-26,-776,1699,-385,-138,-1949,1681,-787,-245,819,865,205,-34,-1229,1303,-553,-3570,-1602,-955,557,589,934,-4056,1178,3877,-7851,-784,-1322,1604,-2166,-2237,877,-1855,2732,-1013,161,-2015,-2029,69,-2157,-1365,1210,335,1943,-2501,2109,153,1041,-2101,-279,271,-1983,-876,-685,-1752,915,-1377,2982,1051,2798,-1248,1655,-2377,764,-274,1472,-1719,582,206,1031,1923,750,484,1992,2480,-658,2272,1865,10177,-4018,1082,395,-999,703,2974,302,505,797,-4177,678,-1592,1630,-840,-965,-1609,1599,-193,-1107,-4244,690,-4401,-1159,-1953,2005,-722,-1596,-1651,69,108,1883,-655,-205,-1571,2839,-1441,145,405,1492,3154,-947,922,117,-175,1217,-3150,392,-225,776,-792,-850,886,-658,-967,-136,-2527,3326,-2464,1167,279,1092,-1303,211,482,948,-1928,622,208,1790,-1463,1797,-3873,1683,-1866,2067,1853,-720,-885,1949,682,106,-1502,992,768,2552,1422,123,-828,1001,728,2560,-1202,1368,1234,999,-757,720,1721,199,-214,2135,-4213,1192,-2843,3464,-3154,1086,1298,0,-131,899,-1770,-776,-6175,3855,-8653,2128,2127,192,5013,-1835,-8609,5667,-4468,1438,-4743,-458,-91,1845,-2441,749,-5618,4321,-39,870,1547,-318,-341,819,2675,-608,-6273,4184,-589,4153,-5127,2485,-1784,-3765,-825,-280,-286,895,-403,-2259,-1099,204,131,-611,-2800,3007,1030,614,-1256,28,-991,3613,3066,1157,-2339,1753,-1725,-1142,-2824,966,-343,-1301,-6613,-2038,1580,1148,-1850,-136,-2422,-2258,1528,-828,615,-2197,1651,-410,-1177,-1667,-1498,233,1236,-6039,3016,-2321,9240,-4301,4598,-9617,6653,-5142,4247,-1568,9751,-79,524,-1290,-2928,-1762,335,-1353,20734,-8287,5091,-5115,-1696,-3412,-2750,1135,-2084,3741,-4637,454,-1992,894,1231,781,-4112,-533,-3074,-3607,269,-1183,-1418,-1910,561,-1143,6128,-2547,-342,-3153,819,-614,-1024,-1304,-1689,396,-3495,-1409,-160,-3683,-4002,-2863,-1062,-2105,-3017,-75,-1264,839,-23,2112,1800,803,920,1733,-682,1751,3160,819,691,1257,-5974,12212,-3631,-484,-3501,2122,872,1560,-2163,2723,-4394,-993,1315,1591,-1799,1091,-2465,-492,-3258,4628,-6773,-249,-1510,1718,-2583,482,-3963,2888,-2186,2568,-1929,411,-1693,2452,-2816,1275,-2700,-156,519,1727,-4272,2404,322,1139,-2640,222,287,3063,-2110,2458,-1365,4627,-9501,3984,-4682,784,-2963,-1278,-3984,-4076,-9161,-2419,-127,-1008,-1633,-71,-3784,-2629,962,-110,-136,-714,-4866,-928,-131,-729,-8331,1800,-528,1396,-2602,-200,-79,738,2002,710,-1972,783,220,-1293,-1829,-78,-124,-797,-1612,2373,1257,-2327,-8294,2044,-7466,-3314,-2053,-2766,128,-3879,1355,-2054,1304,-265,-1989,-1047,761,-3300,-8982,-4230,-1662,-1616,-11131,-2519,-3032,-2366,1439,-1289,-2946,-963,-8869,-10738,1654,-5141,3925,-2598,-7443,-4039,58,-1312,-1197,-448,-2324,-4199,1508,-1230,-6184,-575,-3472,-1987,-2294,-4221,-2264,-2048,-2350,1004,-1991,-180,-1575,-1368,-2150,697,-14699,-278,-2560,-2163,-5274,-964,-1554,-3007,-834,693,-132,-1170,-1732,-563,-4250,1830,-2732,3446,1306,-206,-2153,1234,-386,1143,2385,1809,-1932,-1239,-5049,3584,402,1286,-1099,-614,341,-615,-5616,62,-3295,-1798,-7605,1253,-4178,-1025,2457,7093,-1426,2217,1204,2344,-207,1723,-1475,1222,3358,-627,-1294,331,-371,1135,-151,-839,-4422,-627,-221,2468,3101,1101,-689,1378,2464,1843,-1708,-570,-1766,-3265,-3592,-117,-258,1073,1466,3875,-584,1779,1917,310,1272,1731,2222,5455,832,-61,-1234,820,1554,4401,1803,1148,-957,-81,131,974,-955,-1918,1025,4997,-1822,5188,1343,504,-1841,149,1295,2321,-1305,-757,-173,2085,2769,2390,-2458,-844,2122,1850,-2873,279,1161,-74,956,2265,-2955,-1453,-37,1646,1424,1234,-2126,-736,-342,1600,-1386,-242,-64,1617,1718,861,-1099,142,3876,1859,1369,-478,3624,1123,1205,-925,348,1031,-1298,348,1366,409,-1645,-205,204,956,6272,2263,-61,-662,3245,-471,960,-1190,2268,-17,-3,-802,1006,868,8748,37,2170,933,4383,-1565,9322,-1229,9023,1347,1479,-514,-296,-544,4529,-916,615,1099,1781,217,4415,-1457,4084,142,2577,787,1841,1804,2197,9760,707,1094,1418,39,-1275,1089,-882,-1509,1608,9261,3334,-2274,2180,-4238,-480,1223,1024,-266,-1622,1011,-1395,3780,-4518,2328,835,968,1766,-893,-1645,1508,1030,1706,-1621,1357,1001,1282,-6847,1918,-3234,3255,1281,2154,-2504,1071,805,1287,4336,-604,-2831,1089,-2683,-733,-2636,537,1058,69,-1202,762,1646,405,-1029,675,1308,150,-4663,-26,-790,548,1678,-71,349,914,-2129,-472,-553,683,348,-1030,-1834,380,-84,-1206,-689,1614,826,925,-2403,-348,757,-62,-757,199,757,763,-1638,-827,-6858,2193,-530,-1105,-1866,-62,-628,1685,-2935,649,4427,748,-939,1170,-1782,-552,-688,1099,796,597,3592,-393,-2662,279,1638,962,-4785,-862,285,2053,7659,1821,1223,-1032,416,1036,2396,-452,552,1539,3017,279,-69,-757,1168,826,-218,-1167,1173,614,3258,-3124,3663,1896,1024,-1167,1613,682,721,-1365,-484,1297,831,553,1019,135,477,-962,4394,274,-1970,1038,-493,1023,949,1843,-856,-47,-168,1869,620,96,-2681,1582,-1187,3404,3285,-740,3436,454,-432,-1374,1834,-2127,9034,-653,6768,1873,-3787,481,1073,1877,10353,2758,2998,2357,1515,-222,-1310,854,689,928,-477,3283,179,1698,1492,751,7363,1249,10596,3468,6739,-396,1168,-992,-817,1422,-4075,-279,-3802,1549,4041,648,2537,-1651,1784,20,-2951,1426,2192,0,-943,491,639,465,-3146,1302,2153,275,-620,1441,4925,3487,2258,6225,3442,-49,5135,3488,11386,1578,4644,-2156,1719,578,-3282,458,626,2493,8505,1240,2166,-1687,-818,-971,1191,-454,1098,642,-839,503,395,877,2814,-693,-477,-1855,614,1886,-797,1537,1658,1921,6228,-274,2924,-2655,2649,-560,-2483,689,-1885,2185,-4792,1064,-827,990,1850,615,-2055,826,1503,1371,-3604,-55,929,465,-472,478,3632,999,-3229,2290,-68,3979,-2231,-297,301,937,2006,-556,-718,2963,-3045,1448,-742,-248,743,-886,-2181,798,865,1800,-539,2585,658,-1758,1997,974,-1109,1667,-1327,353,-149,-1172,-314,1029,190,4548,915,1601,844,-1535,2675,205,997,-1029,970,875,-806,631,3813,1861,1128,-1040,-1154,-1429,948,956,1708,-1310,-205,1652,-1366,-68,734,584,-423,1918,7156,1197,-8013,0,-4350,-1061,-1881,-1582,356,-990,-1188,-66,1781,0,-470,-959,-3031,1784,3501,3352,8258,590,5549,4260,6819,1456,-2185,-1665,1162,-1352,-75,-1986,-1919,-2265,-4203,484,3868,-757,269,-2655,-5347,-772,5283,636,-1508,-2342,1469,1336,6338,-1610,-2255,-2877,-1100,830,-1100,-1348,-1639,994,1365,142,-486,824,-1841,-1084,-764,-3566,-3147,183,1783,-380,-405,-1129,-4507,77,2993,-821,-3557,-1373,1621,-114,-734,-506,1235,-1787,-2240,-925,733,-708,-1253,-479,2832,-363,457,-1007,-320,-690,-1444,962,-1505,-1172,1436,558,3906,-1037,477,-614,-887,-273,1096,-71,-122,-1068,-1868,-847,3033,165,605,-308,-621,-1366,1766,1189,4129,-1331,4042,757,-689,-2020,-3140,-1400,6937,-1377,2434,2490,3984,389,269,-962,-61,851,4045,2992,4078,-487,-4827,-460,-759,-773,742,-625,1040,1246,4934,614,807,-1537,3502,-1815,2468,752,962,-690,-620,-683,1615,-1029,-905,-806,7735,-2545,-457,1056,857,1475,-7905,-12,916,490,-272,961,1439,-545,29,642,-2772,177,35,1512,6291,-2522,17725,3412,3221,2694,8361,2166,8150,893,6616,-1951,-3990,1099,1591,-3027,1432,-684,6599,-44,4547,2205,1448,3665,4303,-130,4153,2294,2601,3166,28,2252,210,-3016,-5753,-4565,6993,-258,-489,2544,1099,1038,-1078,491,650,961,-1878,3470,-920,5805,378,1502,734,-1169,-876,1458,605,2800,3298,1800,389,2798,2778,2666,9011,2027,558,-1722,4741,-2150,1307,-2719,3711,-1280,3209,424,4477,2448,-1146,5745,2650,5011,-1892,636,-2501,-1563,-3707,1021,-620,1811,-1775,383,-38,1341,3767,751,-4449,-69,966,550,-1041,1089,2057,505,-2193,464,1098,477,-473,1388,6097,592,-458,1174,1871,-335,-588,471,1707,683,4388,-205,309,1204,6059,-795,1343,441,-588,1347,1919,-1037,179,1048,1315,-956,1623,590,9492,-1842,9356,-425,1820,1203,-619,1754,935,961,2884,-1331,1008,1855,3564,-653,3289,2161,10549,-954,183,842,-2863,383,-993,1372,-7970,174,-2525,1845,-1825,132,-1780,1779,2638,-987,-124,2773,-5530,-2053,-3753,469,-437,-916,-2117,-310,-2921,1274,-5273,-1667,-2124,690,1501,1224,1282,-354,-940,776,-3171,-2762,-4249,1098,1910,-1495,-2661,663,881,-1570,-1764,755,951,-550,-1134,-184,-669,1174,-6393,-2168,-305,649,-3285,-1116,-1163,548,405,-958,-1489,-679,-1329,52,70,783,-8902,-1192,1167,1173,-2949,-2328,-3462,-299,4213,1981,-2157,-860,1469,1164,-3829,1099,2059,2054,-5555,-1508,1230,745,-1889,-137,1651,1341,-3328,-165,-3883,1463,-1179,-509,552,1507,-2284,-1399,-2036,916,615,279,-1167,819,1167,409,-1411,964,995,750,-1297,1576,1836,0,-397,1099,1155,342,-1092,1986,1235,136,-1503,689,1700,0,-1098,826,2340,-410,-1787,1229,483,479,-1718,2092,-1775,781,1377,2818,-620,-348,-416,1788,-546,-758,-825,690,599,1969,-1283,-51,956,1235,-473,619,2773,991,533,1606,2444,-138,-1919,1819,3979,515,-136,-826,1030,-347,409,962,3053,444,-1345,1474,2060,-130,-1202,1080,1260,-693,1816,2464,1844,-758,1291,1674,5133,1297,-193,1315,2080,-284,-309,795,7705,4235,1943,2746,5563,1131,2601,-888,47,815,-1686,557,2526,0,-2321,1570,1161,1031,-614,1507,857,1065,-2911,1332,-3849,181,-1253,1281,1601,1486,-3058,-1429,-12088,578,416,-583,-1346,-640,-4500,2037,107,-1509,-2582,1064,-795,-1284,-1168,257,1788,-887,-1988,-484,1194,453,1204,-1204,-6648,1787,4388,-1787,-3495,-137,1781,-683,-1039,-629,-4386,-107,2126,-1075,-789,-451,-3584,959,2732,-1058,483,-1617,-5485,-2365,2684,-644,-766,-206,757,-820,-1822,174,3629,-997,400,-605,-1783,91,2592,-798,-6399,-3028,-2919,-3601,-1713,327,-1091,-1409,-689,729,-174,-996,-236,785,-416,-820,-2083,59,-3472,-2255,-2410,1296,703,-1462,-2234,518,-339,-1375,-2019,-685,-47,-816,-3015,806,1432,-617,-1940,280,552,-683,-1911,204,901,-642,-1764,-935,-2365,-204,3350,-414,-1734,64,1092,-607,-3055,-346,757,-280,-876,-641,-2598,396,-1045,1828,-1372,-62,3018,-2659,-20,-678,-1216,109,1924,-750,-1272,198,-939,-1259,-1719,-3,362,-520,-2806,1037,-960,-534,498,-1550,2721,-1007,-1441,-136,-481,-2151,-1159,-666,1517,-3016,-3583,904,1306,-347,-1714,-547,1507,-273,-1916,-266,1302,-212,-1064,-105,1403,-1025,-1164,-486,1721,-854,-1789,69,1155,-856,-540,-2155,892,-74,-897,-640,1775,-1815,-1490,-745,3883,-445,956,-1438,3043,837,2600,-2607,1931,217,1768,-1105,-2879,827,2612,-2471,733,744,1452,-1433,203,1126,862,-1704,1685,-509,-369,-613,-1487,949,381,-776,-1902,-835,3513,34,-8161,-2948,382,-806,-2983,117,2116,-887,2495,173,145,971,1619,-1039,-3552,-76,1329,-1788,-4105,-990,-1209,-1839,-1192,997,8,-745,-56,2344,-583,-678,-516,1161,-322,-2511,-907,-158,547,-410,-1434,342,410,-956,-1305,-484,-3296,0,1175,-546,-2215,-712,-7450,91,6101,-273,1509,-1161,-5276,-136,3866,-1539,-924,-453,1145,-712,-441,-766,-1598,726,1372,-1781,-1174,-105,1316,-1267,-2535,1110,572,-1049,-1122,82,2465,-1515,-2874,1441,2955,-1919,-1944,-757,1685,-1554,-2199,-1963,1142,-2305,-1435,68,-318,-2526,637,-217,-2254,-1350,-3946,-5560,-2653,1225,-8615,-413,429,-1369,-2704,98,-2627,-1778,-389,-1370,1717,-1803,-1863,-1546,-13484,-82,1529,653,-682,993,1374,1468,-6035,6104,3631,-682,-1929,1831,2685,360,443,918,-5779,3767,-2552,3129,-420,2221,-803,-1122,-757,478,135,2265,-818,410,887,409,-2183,-44,1050,830,-1541,580,1030,627,1304,3147,-808,854,739,306,-3769,-897,1640,1791,-1167,410,-1570,-1986,279,1235,-782,-421,782,967,-2032,-964,654,2336,-1713,4283,2060,913,1168,-1013,-673,1025,-1881,153,-60,808,-1439,-688,-2944,887,410,962,-1875,1177,987,501,-1301,2455,953,1305,623,-1186,-291,1737,-2133,-618,1392,-2423,-719,-722,-1060,-171,-391,1697,-1732,357,1548,-654,18,-1231,-1437,247,2403,-1304,366,-1267,-1534,-316,-539,-2116,-825,546,-174,-979,-3608,-608,-3071,1650,1877,-1054,-370,-585,-3910,-752,1099,-893,-3377,-510,1437,-196,-1554,-387,1309,-180,-2769,-580,148,-934,-7262,-3905,-1494,-98,-484,1098,-883,-1411,-9092,-887,1409,1069,-2469,-478,-964,478,1851,410,-2578,-212,-91,695,415,-1309,-2334,621,3155,1508,-4454,8,-7543,2765,-1683,2060,591,2014,891,-305,-757,1130,1651,-615,0,-1098,1379,977,3754,-1250,-1641,454,617,767,4997,907,-5923,-1476,-588,582,757,348,-1753,680,2510,822,-1177,10,1626,1120,2903,584,-3076,-520,-691,389,1416,234,-2311,40,460,496,5027,1763,-3079,-342,502,1234,-1335,-1898,-2288,-1036,-380,912,2670,304,-3458,620,-1612,-1309,2134,-577,-2476,-578,-254,1235,-812,-1388,-723,1274,-337,-1084,-510,1193,-512,-713,-955,2016,1425,1013,691,-529,758,1434,-723,-2334,1473,1720,1903,-669,1250,457,-1333,200,681,536,4776,1112,-2895,-817,-334,1024,-1372,-888,-1855,820,6448,2674,-1857,-142,-303,910,2768,1697,2886,484,-1166,-3357,1303,3016,4519,1234,-2054,0,874,837,-3319,-1565,-640,108,1030,751,-3979,-1303,-1197,824,619,-920,-1204,-109,696,-131,-487,-1007,-1435,107,-1448,-1154,44,-1259,-1167,-292,-507,664,1089,335,-892,819,824,348,-2470,-484,1646,695,-1368,61,1651,1537,-3268,-2607,-2688,2201,1569,446,-608,778,687,545,3478,-975,962,2874,-5270,-1440,-1378,887,1433,-416,-1025,1031,-1990,757,5070,-1714,-1980,1475,3011,996,-4059,-637,-1491,1388,1189,-731,395,1141,-1276,-100,34,646,4323,-511,787,800,5714,468,2575,-1113,2446,1643,3552,-871,540,-792,-1360,-717,1776,273,546,-1029,553,893,-1610,1420,4353,82,-759,511,3353,799,-3066,-339,-764,891,2600,1980,-3083,-894,415,-2327,-3521,-516,505,721,-4457,409,1440,1782,-2676,-2881,-3972,895,-8432,-989,-1346,827,1909,-43,-2702,916,2215,674,1191,-904,-642,958,3767,137,-5747,-383,-596,534,1129,538,-1638,-143,8566,416,-6263,518,1800,512,-2117,342,2805,-63,-4587,472,198,1108,1796,-214,-888,482,3159,1374,2810,-242,671,-384,-1235,-336,3215,301,-416,-1064,927,968,1892,-689,-1236,689,7610,410,-16628,197,-155,752,2599,487,-3221,1642,1037,285,2799,-2060,1299,615,-2006,550,633,679,2955,-1025,-826,820,2383,203,-601,-1712,1092,1203,4121,-787,-4407,1642,1385,-208,-861,750,3324,924,2197,-2630,504,512,-1807,2269,1645,-317,1441,962,1704,-338,1101,-1449,-335,-1707,2320,0,-2085,106,488,1531,3454,70,-4165,523,-1663,1531,-5478,-273,4317,416,-4116,348,31,655,3465,-320,1435,936,1617,-799,-303,688,2048,74,-545,-279,893,-893,304,955,3850,-1256,2357,711,-3155,0,-445,583,1020,-483,30,897,6243,176,-745,881,-6880,-925,2963,1068,-7109,-688,394,892,2060,0,-3056,1146,3274,853,2636,-1039,4727,662,5714,-3198,-3612,1905,-366,1037,-2703,590,2095,993,2434,-1363,-8,-927,3737,-584,-2873,1365,2531,205,-2948,-62,962,471,-2317,53,-730,898,4755,-56,-622,648,3643,376,-3194,-106,-1473,925,2880,553,-920,719,3459,453,1303,-906,-552,-819,3835,1099,-2589,-319,-350,625,3014,482,-3224,244,4113,339,-827,484,2085,551,2615,-2168,-1273,-989,4257,-615,-141,768,-1885,288,376,658,8141,175,-1493,613,1638,850,-2662,-540,783,648,7230,1767,-3612,681,3903,1486,-2326,312,1079,792,-7884,-3080,3612,890,1391,-622,-1640,-1049,-8297,-2235,-1621,72,-1260,1498,3092,1031,-5573,-1020,2340,1020,-2322,68,6511,1639,-2539,-199,1850,683,-1918,-273,615,1502,1943,-81,-844,156,620,819,2048,-136,-1157,602,3901,1110,-1516,725,3577,-513,-1986,744,3003,348,0,1160,3849,-1713,-1167,-1092,4314,1577,-1956,310,3191,857,-2630,-240,-1206,1338,4456,882,-1986,278,1441,131,-1379,74,961,410,4794,552,-3133,100,-6506,-2150,1687,815,-1770,219,4444,744,-4298,-424,7112,1990,2155,-739,7370,3175,-4282,-1675,-1476,820,3569,272,-4668,-205,2539,1372,1924,-410,-2129,1167,2334,-757,-827,615,1509,273,-4251,1446,1402,1291,2917,-949,-2293,1153,1597,354,-1058,456,706,920,1662,400,3275,-1109,-2517,1382,1161,894,-3700,-205,8568,1772,87,-1296,2857,365,-1805,736,5028,1132,-11035,-1542,4940,1297,-2235,652,-2736,-545,1265,1470,-1918,552,3901,-667,-1026,667,4116,-68,-2123,484,2674,410,-4872,-564,1645,768,-2123,414,3562,-283,-3220,757,4677,-227,1970,438,-3147,-211,1775,478,-2111,414,4512,-135,-4494,1322,3949,727,205,-677,1009,1340,916,-893,1206,884,2961,-419,-3008,658,956,758,3803,-414,-2294,618,899,241,3755,101,-887,-615,1033,-537,-622,537,1629,606,4069,-1431,-1248,1303,3637,-273,-6779,744,1025,628,-8367,-689,2948,1790,4259,264,-3222,417,3320,886,1001,-415,-3296,-608,5997,80,2295,-2073,-1298,1918,3693,894,-6587,-277,2268,481,-2875,411,1225,1018,5355,-262,-2061,684,621,341,-2812,0,214,642,-5967,-2182,-1093,169,1502,409,-840,285,3242,131,-3442,741,3299,351,-2533,-62,1491,506,2004,-643,5532,1209,1078,-525,2031,1098,-1649,574,-6166,-301,3620,1322,938,-661,-1091,-498,2161,433,1352,1538,1243,-899,-620,-1303,4427,-2321,-2777,2048,2596,-1030,-1331,1028,2087,-414,-1530,983,2998,117,-3999,203,1843,615,-608,341,1775,-198,-4181,366,1836,353,-2522,441,1783,243,5213,-1751,-5829,2191,9072,215,2033,-1171,34,-887,859,688,-1969,1037,249,664,6239,-130,-4042,546,790,825,-5000,-960,454,467,-1040,289,-4770,-684,-376,820,4873,1812,1880,-722,-481,583,1496,333,4292,-634,-4450,955,2265,594,3221,-668,-3154,826,3837,415,-4252,268,622,962,1706,1212,4935,371,-1493,1317,2603,2024,2395,-1180,-4,-1348,623,1294,1269,-1012,3213,236,-5584,1672,3981,980,1617,-1553,3650,-752,-2019,-683,3318,-244,-1592,1500,-3488,852,2614,590,-3184,920,3047,1618,5352,273,-1340,-3448,-1199,-593,1582,444,547,1679,3694,-272,-2548,419,-333,846,3432,2303,347,-832,680,1088,1468,-774,-986,-2089,579,-923,-4285,-3261,5344,3148,3706,-820,-3606,1314,-100,1361,6101,1850,-1986,-955,2853,-334,300,880,1167,0,-1167,273,807,863,7964,-2815,-1708,990,1026,68,-1045,999,1387,-69,613,919,-3152,69,3010,831,-3799,-597,-5103,1479,2301,610,505,-610,441,1083,3401,-1698,-683,1102,1811,662,1304,-899,1886,538,-311,-1518,2846,-89,-2334,409,747,908,5665,-508,-6822,-1635,7337,1030,14,-1089,1084,-43,-340,-785,2354,-69,2095,757,-3638,683,2266,478,-1582,757,2880,279,-2191,132,3016,477,-1508,136,496,472,4048,1439,4323,-532,-2476,852,2497,1496,3711,-700,-1911,1294,-2665,195,35,685,3660,-586,-221,796,1116,138,-1372,894,4458,87,-1175,-981,2376,463,1039,-1287,1348,936,-273,917,1710,-532,-943,-814,4834,144,-8515,-3526,1723,246,-1860,-382,2272,-336,-2060,-968,1202,-522,-2215,-777,-364,-1270,937,-380,-96,784,2252,-415,2877,1965,-993,444,11725,6069,1118,-212,-342,-1919,-3496,-881,3154,-74,-1440,-2089,409,-785,2584,1268,2898,-101,-1292,956,2937,199,-1857,1173,2485,407,-185,749,3187,-132,-5070,1167,2264,204,-1273,768,3325,-636,-296,1191,1256,527,2265,-894,3330,463,-46,-1009,3410,-32,-629,-904,-2593,-1037,-4639,55,3705,-553,-4803,-1296,6511,962,-4519,-2197,3358,204,-1334,-438,753,-177,2082,758,-1746,-1348,65,-2473,-1534,-641,1701,441,488,2836,1577,943,1169,-447,477,620,-1533,483,3930,3142,6101,-887,-1099,-409,1229,-76,-1114,-831,3932,908,819,-548,-1023,-689,4255,908,1021,-293,-1099,-336,2504,-518,-3466,-580,5009,204,5617,-1917,137,-826,-5282,-355,-3899,-1773,-15424,1055,1372,-94,-1243,-604,2205,-85,-1172,-130,9532,-1160,-3221,-1099,3774,478,342,-689,-2881,-1775,5431,1148,-911,-882,2470,0,-757,683,962,142,-416,1093,1240,70,1134,-553,-424,-1637,833,109,72,1319,3903,-44,5543,-822,-696,-1088,4849,728,-1097,489,528,1175,3452,-622,-1856,1443,1412,276,10788,-2351,-2615,-1462,-7021,724,-580,980,-1434,-987,876,-177,-398,-723,4859,-472,-3084,-825,8914,416,-2615,-1749,1658,923,5344,348,-2886,-1583,3091,-614,-4836,-1253,-372,-1286,409,1031,3623,469,1496,945,-47,1049,1525,327,12487,-1435,2915,221,-816,645,6909,-850,18070,-4815,6493,-2712,589,-990,3767,-526,-2553,749,1291,195,9692,-3216,2511,-168,-1497,1222,834,-41,6175,-2896,-892,-302,1453,-837,1878,534,3620,-1167,-173,-2304,1508,-440,-412,-1697,2308,-300,507,-989,-2123,-3153,-10931,-5208,-15306,-2338,-29966,3320,-7542,2265,-3234,-759,-1242,922,1657,274,-4294,152,491,1014,-1941,-889,-3552,1458,-726,-285,1067,-541,-1091,-239,-4165,1339,-2957,1522,1250,897,-10790,528,4111,-278,2878,-1249,-1577,-465,1038,-205,-757,-472,8884,-2307,-4072,-804,3582,436,2772,-825,-5959,-74,6822,-373,1123,-652,-2191,-205,1583,-484,-3638,-403,7920,-699,7496,-3466,1162,-1726,-2799,820,879,-2131,-947,-1432,-3849,-683,1659,-207,3108,-2642,424,-568,-1137,-630,2397,-1228,-1851,-832,2520,-312,-1767,-453,1453,-860,-2343,-560,6055,-2598,2403,262,-66,890,2283,-693,4164,-2058,650,-1265,12422,-2088,5393,2165,-1717,2225,1182,686,-2712,1332,-4096,-1013,-2179,543,-3774,2863,-1843,364,-556,1184,683,-62,-1325,875,3674,420,126,1880,3974,-69,8290,-2865,3386,-91,180,-702,-3364,68,591,-852,-776,-501,4244,976,-245,744,11185,-2726,3571,577,-1372,-61,640,791,6667,-1346,-1062,1954,1064,373,-7764,5824,84,1956,9608,4202,9335,2005,5123,3536,4889,-739,-962,-674,7535,409,3905,-1888,-3908,-1353,510,-604,1621,-673,-1035,1234,4250,882,2093,-1048,1340,-2167,-833,3976,2984,3599,1684,444,-1992,1161,1577,1371,-2192,1366,752,484,-5624,731,-486,1002,2751,4027,1027,-10,-750,350,179,1707,1810,417,-1439,75,894,547,-759,61,2738,683,-2310,-273,468,2607,-9104,3698,6673,-1153,15976,-371,3618,-680,854,-1222,5056,-1914,-735,-208,2369,-2953,-13479,-861,-358,-1383,-2864,-602,-1161,-1599,6818,-2138,2306,-2591,2007,-657,5533,395,-1718,-1267,10031,1831,1716,-594,1606,1608,-525,1657,809,1414,1775,1065,-1022,1566,8543,1150,4067,-764,-3289,879,158,1038,-2077,1031,5474,-717,8679,1955,7776,3212,2800,-279,11183,2310,-1177,-971,3016,-104,-2254,-956,2664,-416,3293,1365,-2399,1173,1431,670,-3060,-251,15501,3407,6783,188,-9620,-860,4313,-615,-3057,-1885,2238,-2509,-6169,-546,-1167,-820,1167,-273,6651,-207,1924,991,549,-1092,2646,1009,3275,-1389,1048,2251,4562,1659,6042,962,13327,-957,2742,1776,3255,86,272,945,2145,438,2529,-1466,-1387,578,-34,1027,5968,999,3451,-34,-3320,-655,5311,-1772,-3666,-1375,307,-2026,5877,-807,2891,1298,-2012,1727,485,492,6554,344,5022,1846,-661,2154,-3114,105,-488,1828,-4037,2623,938,869,4210,80,520,1509,2210,438,32010,-3174,8768,-2460,-1733,-97,-452,-1473,2823,1210,20219,-4124,-504,-586,1566,-898,9386,-2839,1237,-895,-743,-918,1363,-447,3303,1205,-899,546,5481,5065,-1577,242,2675,589,-7609,225,-4318,3348,804,2293,-2822,-380,-8071,1924,-1621,-662,1025,-1000,-1620,493,-269,1754,1160,2513,2585,-298,1843,1229,-2334,1149,1721,1936,-512,1094,1194,2339,-1961,840,-4497,-720,-805,1109,2813,1980,-1992,-773,-698,564,2916,2369,14367,3805,2949,3580,2735,4508,-478,484,1851,1297,-787,339,3780,2566,4201,207,-1857,-948,19750,375,4200,-679,-967,-515,9504,-867,-1155,-69,882,-478,-781,-580,1135,-768,293,-2393,-3521,-3588,-1714,-581,-58,-1560,-5416,-2279,8331,-3486,-44,-1206,2048,-1515,-1536,-2430,880,-1914,-3357,-1393,1860,-1242,-1296,-1205,1997,-2043,-1900,-1902,1367,-2053,-1504,-274,1597,-1218,-1698,-1153,995,-2365,9617,-3594,1003,-1372,-1057,377,-4429,-2672,-180,-1239,1316,-1332,-89,-1077,-1240,-339,428,-1252,-5330,-702,-1894,-1527,107,-1394,-3542,-252,1775,-1434,-3126,-272,813,-763,-2470,-1399,-4457,375,2130,-751,620,-2197,-4115,0,683,-336,-2534,-893,-2917,-205,-3934,1229,4282,1235,-4077,-819,-4179,1917,-2998,-826,-6330,206,1388,-383,88,-1525,930,-494,6972,-1539,4598,-811,10663,215,6468,-1201,2716,706,651,2021,-1236,-74,1850,1099,4686,457,9268,3447,304,2948,8307,3901,947,2542,-996,2119,-3938,2332,1262,1207,-34,1877,1735,806,19545,2006,1082,-1019,-280,-1107,6631,-2393,-1638,-2297,1947,-607,-1640,-2477,1126,-751,-2254,-1197,5957,-1732,175,-719,13595,252,-1845,826,-3033,-490,-1013,285,1470,299,-1719,400,-383,-651,-5259,479,746,429,-1732,502,-2815,-271,-154,1560,1076,406,-1167,472,673,1335,6356,1458,-2141,1240,-306,1206,-1410,-44,-1399,3965,-16050,3280,-5334,223,-7358,-1802,-4591,652,-3524,-626,-2025,856,1408,2514,-3836,3256,2488,3326,-571,823,6085,3590,17,1475,-3904,1876,-3713,3997,-5337,1737,4760,2361,274,1573,14690,3156,1162,2086,-523,2486,-3076,2250,2854,617,2823,-625,2119,-780,-1926,-580,3700,-1173,-1517,-684,1859,-2320,-2246,-1123,-788,-1679,-1853,-431,-262,-1648,2642,-1113,-993,-482,1405,-756,-2914,-887,215,-881,8454,-1610,7805,-141,253,-1179,909,1120,5530,-108,2796,-491,1112,-1483,4625,-808,7031,1087,-6721,-899,1173,1309,-3221,645,414,1492,-3505,-14,598,1172,-4961,-734,-12199,2716,-2755,3350,8814,1421,7064,-2189,5249,493,1163,1022,-2402,1269,-6084,7,967,1122,1943,-296,4563,1918,12669,10,14432,-3023,-1874,-492,10895,-3342,11307,865,3843,-607,535,-673,-2932,-1294,359,-1139,-7753,-1363,802,-1825,-1445,-1095,2089,-2098,-3352,-2116,2669,-3631,-1917,3693,3074,416,-337,819,1233,664,-755,435,999,1061,2980,59,250,840,2322,-1186,34,-1184,-1440,-1924,173,-1450,-3667,-2454,4673,-1117,719,694,-2313,1862,5827,69,2403,1446,-3929,5561,-2657,808,1409,30,-1094,1283,4713,3864,-2584,2094,-6824,389,-4930,2140,1223,893,-1093,988,-9899,733,-5041,1905,1304,751,-2024,1133,1409,723,413,1682,-3771,1266,1314,406,-3375,345,3324,455,-3086,1082,4225,1752,-1719,-68,303,827,42574,1839,6338,-528,1773,1100,11789,803,2969,-307,-535,-879,-12421,-3278,487,-1240,8301,-2097,1192,-1212,-1598,1655,-7289,1733,-115,1565,12825,1152,4993,2795,-3677,-495,-3562,1917,4221,147,-4665,224,-2325,1657,-7146,567,-120,755,3683,-502,-2355,1056,4058,347,4786,-693,-2549,-818,2499,355,719,-696,-48,943,2464,-126,-7269,1577,2470,483,-10421,752,3607,999,-728,782,623,68,8669,-2120,-36,749,-1918,204,3016,212,-24,1144,3245,1046,-2129,410,4012,-556,2158,966,-8705,498,1052,881,9280,-642,6734,1665,-757,478,614,299,4735,588,-3280,137,4886,900,4578,-632,-678,613,4221,149,-1038,579,16262,602,1199,986,23528,1790,-5069,380,-1271,-805,-1416,1092,-3892,-856,-614,689,1257,1014,2783,-127,-1099,416,3094,112,-965,-391,932,-558,5717,421,-3129,782,7737,-806,2790,639,-1657,444,13001,-219,3197,-583,-6174,-1908,9434,1268,1460,-504,-2032,-935,3738,171,4158,1544,1458,39,-2115,-1167,6386,575,-1981,938,5356,89,-1900,532,8450,1230,-1037,-620,5223,186,-1448,-596,4840,-89,-871,-600,2678,-461,-757,-1730,-2552,-826,1466,-137,3318,1475,-772,972,526,713,-2871,1767,-5705,900,-1713,1549,14556,-554,5466,782,1645,-813,12339,-757,-13712,1719,2265,614,1298,1509,-3705,707,552,1379,2870,101,7,1125,19896,5604,10937,786,-14,-645,4627,332,5826,-1652,5395,276,1036,-1434,3147,-552,-5339,-5,-3023,-1290,-13139,-1516,17866,552,-4780,-1605,13793,711,6700,-1302,-7757,-2056,657,-579,-1775,-1014,-2156,447,203,-951,14285,256,1391,879,-825,484,440,662,21153,-457,10289,707,291,-802,4360,20,-666,-737,7103,-1385,-3700,-1304,4277,1129,4910,-1191,-894,-130,342,-907,-1919,75,3570,-956,-2880,-962,3925,178,971,987,2434,-482,-3706,1440,3272,68,2898,-2457,-1093,-764,1230,-478,-820,-410,3001,838,1092,-853,-3342,-3138,-1298,0,1913,1160,-12805,1919,5337,-1366,-1228,-130,1303,-518,-645,-894,4538,938,231,-1006,3472,-264,828,-1142,-1714,-35,1216,-375,-655,-839,-7256,-2921,-7328,-1145,-3745,-2099,-3695,226,-4426,-1426,-6286,-523,310,-779,-1505,-459,-6509,-587,4071,-89,-782,-1078,-8940,-1814,-9295,-3803,-9198,-176,229,-643,-3843,-2129,-7226,-675,-2290,-2707,-7608,-2372,4096,30,5538,1844,6207,-1205,4462,244,-8795,1210,-423,1311,1515,811,19837,320,795,363,-1550,428,9800,864,-120,817,2080,-532,-2236,1361,5203,-991,11847,2333,194,797,-2543,217,-9900,-1091,-1380,1430,4858,1933,9375,-1059,1672,1219,4103,207,-3380,-733,967,-1088,10766,-1638,5735,852,-984,2040,5810,-3605,-2965,-1843,3669,-1138,-112,-3722,-3694,-1030,596,-1277,9130,-1323,-6993,799,-2328,1421,3840,1547,201,2760,4735,939,-2607,88,-3085,1488,6425,947,13040,1108,30371,-1216,5474,-974,-5305,-133,-1207,-756,820,-278,-342,-1367,13283,-2791,8112,-847,-7503,1438,12713,-862,7367,451,9408,-1503,-4109,1235,6321,-586,-4887,1275,7262,-969,2770,1575,-670,947,2629,-45,-3261,1712,756,499,-1952,179,1992,347,-1712,1024,1781,348,-546,820,2217,543,542,-1140,3283,240,-971,1455,1829,-877,3235,1216,6035,-1785,1509,763,600,-1533,4544,-254,-1309,-683,415,-484,7256,1485,1030,-933,-2204,-47,839,-568,-961,-210,2612,280,1455,-1760,935,691,-957,789,2658,71,1036,413,-1023,887,2204,304,9371,-781,-882,-348,1775,-304,-1167,-584,4047,69,-1303,-888,7262,-758,-1834,-1188,2888,569,3773,-988,-839,-889,-10688,-314,-1616,-1225,11787,-686,-1095,-623,-7192,694,-5738,-575,7059,-1844,6470,-188,2424,-1314,-1431,-696,2065,-322,-3221,-962,2470,-69,-5549,-546,-4398,1298,345,565,-8630,1708,1986,-976,-843,-262,6616,-2060,4849,-3615,2573,705,-1427,2095,5025,-2958,-7232,-649,4282,-1082,1434,-2031,3197,-1296,509,-696,-1365,-615,4542,-27,869,-1146,4526,-1024,1490,1111,1195,-2147,1536,-240,5042,1483,3047,3211,3374,77,-2464,515,1497,2307,6262,4481,6236,-599,-3101,688,-3162,-1444,4365,-2315,7571,-1798,7007,37,1355,-419,-763,-969,1014,1026,-735,544,1137,605,8114,1413,8223,-472,1030,-994,2277,469,7176,-1766,-887,-621,1290,-390,1724,390,-1788,-644,2869,-1007,2517,309,-3254,790,6237,894,-5344,683,2700,1942,4017,317,-621,-745,3178,1044,2891,-740,1471,-1539,2512,800,5898,-230,-2987,2001,-426,1196,1174,690,-4731,887,2983,50,2397,2237,3229,356,-6364,182,-1283,-492,1006,-185,-2763,147,932,-445,-2559,1137,4478,2494,10347,-13,5343,907,-1782,137,589,1087,-4083,1581,1426,311,15059,-1970,31778,-1457,14445,-2017,-15011,-75,-4097,915,-4224,-2132,-4153,529,3721,-1075,24516,1422,-9567,-4563,205,1734,3539,979,-2680,428,-1109,-999,-879,1486,-2668,252,1370,-347,-1292,-1293,1702,-520,144,-993,-4763,-580,-3584,1093,2450,-1370,-3296,-719,68,-962,11431,1112,11593,5435,12064,-190,12093,-1625,4451,-2818,-3868,-954,-3006,1326,-2203,-1324,-3147,409,2054,-545,-2122,-826,11261,-53,1488,-752,-1504,-31,-837,-1294,7670,528,-1199,-1686,-4684,-1367,6103,1806,819,37,-1440,-1161,4382,1161,5581,-838,5455,-2929,-4552,-414,8593,-1846,29390,2703,500,-854,747,895,3319,337,20527,-519,12487,-2182,6053,-2478,2511,-2716,-1560,-1814,-2496,55,2260,-354,-2225,-1877,770,-1489,12373,-1847,-852,-1155,1174,-2669,-757,-894,4525,-1235,-3085,-3768,-2858,-778,3130,340,2129,1400,-279,888,2550,1309,-1587,4103,2872,1645,6246,2061,12576,-179,4422,897,8073,-2064,20595,-715,9082,2793,2813,-664,-1569,-546,3277,-1099,-620,-1644,962,-1372,10830,-1661,826,-2312,1716,-682,7256,509,2741,-795,-1760,1149,1839,547,949,-962,-476,1184,4790,1037,-2593,1271,130,1329,-3070,2857,-4454,236,4311,1513,-350,3277,-1501,205,749,291,22438,-1611,4726,-1975,2813,524,-3066,454,1059,606,6499,-964,17870,361,-1858,-252,4675,-869,1486,702,-3642,457,3460,85,1144,-1194,4925,-996,20381,-2596,2951,-899,-4015,580,73,-855,5880,-256,6970,-2765,-3816,1152,1152,-948,3079,-351,0,-39148,-5213,-2435,-9172,-2312,1887,1002,-11252,285,-2356,1156,1025,143,-589,789,-4961,1538,-6306,-273,6522,-89,3392,-2082,-939,-435,-5776,730,-1904,-570,-3901,1519,-3311,-1692,-12729,-1012,12700,823,3707,1442,3413,-2093,-2784,-820,-310,-857,3432,1505,2854,-1212,2429,1399,5061,564,-1304,-2191,921,-1278,7302,-2148,-1092,484,2080,998,-826,862,3886,-4051,-1045,358,-1015,-699,1098,-143,-1098,-137,2606,280,1161,-3780,-1507,535,967,-809,-4365,-302,4425,46,89,-935,-1247,-652,1035,-256,1394,492,-614,1603,2285,-2738,-1962,291,5772,-1893,313,-931,-1758,-616,2987,-1576,223,-2242,-4142,-1287,-752,-2088,-10126,2539,-7542,410,130,1638,1380,689,-2688,-1051,-1968,1598,500,-1008,-1143,-958,3114,-1031,-5774,-352,-3826,-2175,-9729,-2422,888,478,-1371,461,-836,-1469,-4094,-1052,-1652,683,902,-1237,-6171,-197,-523,-447,859,-167,-3017,-1304,-2603,993,-635,-1939,-3527,-1582,-4128,337,2395,-1167,-2873,205,990,-720,-1201,-714,-3085,199,962,-683,-1714,-280,2266,-335,-1170,-683,-3633,882,1916,-1253,-1538,-1151,-893,924,-84,-1048,-4125,-413,957,-622,-2192,-546,545,409,-716,518,-239,-1398,-1929,-842,-6636,-1083,1462,-1186,-1598,-595,-1017,-3069,-1355,-452,-3291,1554,-922,1350,1308,214,-2194,434,-618,1409,-4790,2122,-14463,-757,-1758,-1075,-2562,256,379,-651,-1819,-510,-1672,727,232,-993,-8030,-4978,-1356,-31,-67,819,1826,2879,-528,1987,1407,1035,-3599,-591,-728,-748,2715,919,-5412,-2055,-2259,69,-2157,-1617,-376,729,-1924,-348,2128,-1439,-3735,-2040,-3501,3236,-3706,-1696,725,-872,-1487,533,1631,900,-5761,491,1651,-552,-4320,-1639,283,-1960,-2099,-732,1413,-1473,-90,-1235,-2456,-534,1950,-1533,-3792,520,1858,-1647,-1903,-616,117,722,-2133,-1046,1111,-422,-3824,-1775,-4121,-5670,888,-2049,3735,-981,-1010,-959,1673,657,80,1823,1602,332,6395,-2608,-2547,-2479,-2746,-1146,597,-2950,-764,-2884,4555,-300,1271,-5523,-3149,-1753,-4944,2231,5283,2325,-650,766,-1102,-1119,-2270,582,-2689,-1000,1785,-1154,-5357,-1994,-2927,-5143,489,-3756,3387,-3166,-241,-1022,-4038,-2510,-4119,-193,-1610,1072,-4097,-621,-6882,-3595,-2348,-5160,1125,-146,298,-1483,-1695,195,2676,-4189,-2871,1062,535,793,-6612,-1480,-4551,-2431,-1171,1704,-1538,-369,-22,-1056,2115,-203,-1473,-1204,996,-652,-347,-664,-1435,117,1092,-1712,-1092,-758,1223,86,144,-1076,-1678,-869,-1032,-2587,-3736,-3362,-3764,-1452,-612,-1246,-8057,-4976,915,2141,-2379,2335,-844,9045,-1570,3134,901,-826,743,646,-1809,868,-1545,3372,-5600,23488,1350,7549,2603,5828,1788,2101,-616,-1160,3976,2324,908,1606,1317,-607,2927,3427,-387,2562,-1888,824,520,438,1805,837,4884,-532,1698,2211,5849,5,1136,-725,-914,990,9057,4559,845,-401,-433,742,5341,3410,757,2134,5328,2647,1610,1914,3496,655,6198,4142,4305,1708,414,2138,9781,3432,4081,447,-100,-830,1214,1098,3148,516,-2637,1186,5415,3449,-2773,967,1146,2032,1787,369,824,5790,4111,1887,7586,-1285,-1731,1280,5271,86,-5409,261,-5121,1878,-13308,-1511,-994,-899,2012,-1044,-2774,-1011,135,-1466,881,-134,-2164,-2670,3498,-1417,-3092,-1413,-1785,1910,-2161,-485,1521,-652,-3576,819,-4308,-3032,-980,581,18,-952,-829,367,-8922,-4726,-1235,-1819,-3606,315,-2451,-1708,-389,836,1047,1104,-816,525,2741,2113,-6467,-1051,2026,1750,-568,1377,-1677,-16,2208,421,-862,296,1967,1161,-719,290,2501,951,-260,1363,1549,744,-683,1799,-7685,-2919,-655,476,539,1162,-880,-530,-1177,1294,-3420,224,-9377,-1814,-6157,481,-999,-967,-6851,-1614,-245,-3272,-7119,-2742,-295,-2190,-10926,-4034,-3334,-3539,761,1474,-1559,-308,657,-1836,-2527,-97,1475,-2949,-1482,893,-1451,-1548,634,-522,2639,780,-224,-650,1360,-596,-871,1366,5341,-509,2468,-1522,-156,-1681,-4034,-445,-3527,842,-1053,-237,250,-812,-3090,-578,-3567,1323,766,615,-3994,-53,-857,-923,538,-591,-3306,-293,-1068,-1570,-5366,1561,-3430,-1847,-6666,-424,-2516,2817,12097,1123,-5775,807,-688,1521,-2694,1448,-4894,-448,351,-982,-1619,-289,-2762,564,2706,732,-13990,2103,-3346,-1293,1714,-1738,-3198,-23,-463,859,-1026,-811,-77,-1032,2542,70,-554,-1421,-4970,290,-438,1170,-1743,296,-3739,-323,-200,-1070,-2344,345,-451,-666,-10421,2256,-1848,-614,39,-2217,-2727,-411,-2253,1024,1320,1754,-20531,60,-4103,-1042,-3288,625,-9024,-2564,-6787,-5069,-6794,-2349,-2375,-1917,-1711,-3463,-4609,-1317,-2451,-2304,-8567,-3477,-479,-1159,-2795,-739,-239,-1607,-1273,548,-3248,-2537,939,-1614,-3094,-647,-5233,-4139,-9606,-3804,-2686,-2469,-9420,-4242,246,-1929,4099,-352,961,-950,10733,765,173,-2152,-1022,-185,759,-2545,-1553,-2243,1051,-1597,4214,758,1052,1846,-2295,1100,3334,1626,3410,127,-2519,-2363,-1760,337,2826,-1623,2723,115,-3748,-2970,-2704,-700,1175,-712,8150,1434,4285,3265,13,-1710,-3633,-3279,2226,133,2166,2181,1160,2838,-47,891,-1024,-272,819,1650,-1030,547,6587,-1066,4653,1133,4730,-2469,902,-867,-735,-1017,3239,-2293,8263,-3355,-497,-829,752,-720,-2442,-1614,-4821,1235,5539,-2588,-596,-748,1153,-1183,-1881,-2362,4276,-2606,-2008,-564,-524,-842,1229,-962,-5102,-3017,-139,-1297,-1013,-399,737,-824,-1875,-590,204,-2811,-1769,-1693,-877,-3323,1033,-1860,-224,-1930,1679,-708,-2757,-2057,1198,-972,258,-2020,-1252,-2810,-997,-69,77,-2404,-1244,-332,1788,-212,-1850,-2253,-360,-3056,-9153,-6739,-2922,-4704,-4067,-2876,-2182,-4812,-3106,-3927,-16794,-13672,-1893,-2923,-3274,-1338,-3743,-4130,552,-689,-930,-1176,-2436,-526,-423,-2022,-12131,-6257,-7691,-1943,-1333,110,545,504,-891,772,-1739,-706,-525,1517,-1855,-677,-1735,1019,-929,-969,343,4525,-4159,-2283,-800,309,2021,2143,-2363,219,-2507,-3404,-1711,-513,778,-718,-1986,-959,-536,-2226,-992,1125,-2306,-676,-742,346,1342,189,-2562,324,1794,-1578,-1693,-2325,-2962,294,-6326,-5652,-1260,-2100,1574,-1734,-896,-5414,-4831,-1289,-1559,-2331,-4411,-1594,281,-1120,-3368,-1730,-3210,170,-1322,-1524,-3538,-1458,413,-4308,-670,1172,-1167,-545,950,-313,-815,-57,15,-1402,3659,-847,2554,-2589,3330,-1614,2839,-5517,4326,-4661,3699,-6178,-532,-10196,724,-482,1015,892,324,-656,-2268,-6633,-3600,-3076,-424,909,-2576,-408,-983,1178,500,-1526,-1740,378,-1067,-855,1167,376,-528,-2080,-1002,1041,-2794,-157,136,1509,-1781,-1358,-1720,434,-1439,-765,812,-1017,1191,372,-1349,-2311,-1194,2718,-1560,-658,1383,-2327,-1542,-55,898,-451,-956,-957,-2191,957,2334,1575,-1098,683,-3501,-3488,-1202,1688,-509,-1535,-2056,-1388,-554,1782,737,906,-2443,261,-50,1611,1743,-1655,-860,1265,2450,-812,-2596,1192,3013,589,-977,933,-543,-1191,-1398,84,629,1907,-1212,-435,589,789,-1199,1066,888,336,821,-1372,273,805,-1435,1330,1496,1121,342,1799,1998,91,-2249,1052,1946,1534,1198,-328,-786,883,1341,448,-3161,772,3493,915,-1782,-621,-1991,1309,1099,410,-1045,2483,1186,534,-1197,-251,-181,2987,-554,-1405,-812,1338,-477,-1577,-211,1372,-965,-467,-495,881,1807,2056,-262,-1632,740,-149,625,1335,-662,777,924,34,385,-1619,352,1064,635,-499,-819,1570,1304,-1434,504,831,1147,-389,546,-2018,94,1156,1818,1240,-1293,-640,-883,730,866,115,-205,818,-1393,-258,1195,1054,-2022,-137,36,999,1986,62,-2747,1718,482,647,-1132,2503,1175,103,1067,-1271,-627,1992,-992,-627,-2146,1152,-2683,-1487,-546,1297,-1342,-257,-1223,1480,-2024,393,1429,-1070,-1092,0,-105,-1599,-2726,-897,1626,2187,-2017,-852,-484,1236,-834,-651,-1971,576,2854,1527,-5977,478,3258,1013,-1207,306,74,876,1367,1528,-325,939,1441,-116,-46,860,3393,410,1951,-763,-2100,1462,-1701,-739,-1405,1002,1979,2799,-477,689,1235,615,483,1713,-1167,484,1024,1509,-3279,-185,-3709,2170,-22,-1385,-1064,-539,-734,2238,-2426,984,1781,1098,-1296,758,-2518,-2651,-3452,-149,-1163,1012,-653,-1352,-1637,-577,-106,979,-1724,-105,-215,-1342,-2141,7,-7191,-3295,-2477,-2913,-2154,-234,330,-917,-1352,856,-1373,-901,1089,-772,-5432,-1353,-352,2158,5562,1446,-842,1761,3531,1353,-4171,-347,-899,1439,-2126,200,3099,937,-626,1879,4031,1812,4280,5109,-1514,1016,90,977,-3083,1307,168,1635,-1283,-1467,-5393,816,-5962,-4655,-1321,-2509,-9364,-3235,-3270,-3212,728,54,-20,-1910,-3534,-2534,440,627,-962,205,-5477,-1829,-2981,1889,-3126,-1084,599,-1303,-734,142,-1584,-3740,1726,-2428,3491,-2354,8848,-458,3096,-3815,-1901,248,-995,-1471,-88,-2979,1843,-1167,6251,-271,1267,976,-384,1108,4387,2377,-819,862,5223,1499,4000,-1328,336,-1241,2220,454,1767,-1938,4177,-31,1338,1371,614,-1445,5050,-84,-1385,-900,792,-1270,-1750,-385,-515,-1328,1376,62,-326,-1297,-1016,242,-860,-993,-1345,270,806,481,-998,1161,-1330,-1161,161,819,-1229,137,-2888,-1622,-122,-910,-1289,341,1108,705,-1477,-163,-578,-1163,-3782,-1285,-2729,329,-3,-760,1001,638,1132,-567,-136,-887,-826,-820,-605,867,-928,-352,81,-981,-786,-81,612,-1663,-770,-397,-2743,-757,-471,2334,-219,-982,-1873,504,781,-2328,1235,-205,-2016,-723,-943,-1730,-947,171,-36,-1203,-2566,-407,-2900,-4868,-1651,-967,-7,-2822,2500,278,2055,-2122,6094,-2220,2266,-6618,4121,-6364,-655,-3159,5591,-3128,540,-2706,3785,-1618,1085,-2258,-2548,-31,-3892,1670,-3086,-762,-1670,2082,-1764,544,-5030,-1338,-1394,727,-1499,2832,-2292,555,725,-622,-794,-955,1826,17,2178,-2483,7440,280,744,-1496,-933,-148,4129,-1292,5808,-4031,2522,-3667,-9572,-3438,-2095,-2745,-3316,1069,-3320,-2046,4745,1737,1128,-1404,-1026,-1098,1604,-563,-1459,608,1051,987,1414,-558,2926,1678,1920,-125,3445,-3646,4072,-567,-7013,-4359,771,159,-200,-933,2260,1481,675,-692,664,668,-964,264,1674,783,552,-1918,-705,-1504,910,-414,-2062,-892,13,2064,-623,-1925,-1500,1231,-1658,-1440,2129,-478,-893,-928,1577,-34,-56,-1024,-1864,350,1721,-1244,-643,-1006,-2544,-128,-2089,1340,1570,-1230,-409,-478,2517,-180,715,-1524,-700,-152,961,-123,486,-1379,-484,-688,-1990,344,-788,-1574,-1049,914,395,1271,-957,188,-1440,-802,998,-691,-1596,-2484,-4056,1257,3088,-2302,-1458,-1667,-873,474,-387,-1930,854,-887,-1771,-1366,129,-1434,-3220,962,-134,-809,1649,257,744,-956,-1780,-143,115,-1356,-1065,-152,704,-665,-1871,-155,1024,-2538,-2872,-1225,2325,2733,-1546,-47,-682,-1387,-651,342,545,1645,-901,-1145,-704,743,391,-1142,-1494,902,-213,-1728,1880,-66,767,-1554,-2458,-154,1088,-1207,1439,1098,1242,-620,-2957,-925,-1958,-2899,-3650,1633,2363,-2015,1893,1002,1763,-419,-1290,-1305,235,-1849,-1408,0,2055,-3291,-752,-136,-34,1229,-928,-962,241,1032,-603,-356,-1418,1658,-2026,-1843,987,-1606,765,705,664,-878,-2281,-286,-170,-1026,-1298,1152,580,518,-1517,-344,990,-612,-1255,-1088,1551,-236,135,-899,-1061,-69,404,-826,-2359,-272,-484,1098,35,-787,-992,105,1910,-1225,-1425,-2172,-665,-274,-1228,1816,-2122,-1583,-585,1520,-1856,-1407,832,-368,-364,-702,-2304,218,2517,-608,-271,-799,1106,-648,-2192,-757,-137,-1583,-1455,-1205,500,1143,-1310,409,-754,-3256,-206,1662,-1545,435,735,-1142,-2127,-504,-203,-1666,-276,772,-1453,-1422,-158,1007,-1519,114,-1433,-3133,-2500,691,2816,-1824,-1376,452,-204,-1183,-1379,711,956,-245,-1098,-2702,-2811,434,679,-249,-1366,-1101,-1028,851,341,-650,-2662,-1218,-1257,1317,460,564,-1697,-849,-1546,757,2061,-614,-851,-966,482,-987,-3418,1199,704,1148,-3185,-2137,-1228,739,1041,-867,-706,-1290,-1522,619,732,1910,-1215,-78,-1734,-866,682,-621,-949,-819,1223,-479,-1019,-615,-1071,1590,-1987,-771,1251,-281,-1676,-583,418,-494,1905,374,-422,-1037,-992,297,383,-1038,-3823,1178,1680,1533,-1921,-767,-1322,3007,-1045,53,-154,2762,-415,-1167,205,1167,-410,-962,-398,1244,2937,544,-4126,-205,665,-1727,-2710,-198,2812,-1297,-1167,-74,2217,-1922,-115,-3373,-1040,-828,-3184,4205,2367,-3960,-2445,-1549,-724,1829,-595,-2582,-1140,-931,-856,1098,-2751,-1932,-1249,723,677,1209,-1031,-106,69,1130,46,-2671,-1159,-926,-936,1344,-1644,-459,131,869,-721,-602,-788,1011,1099,-1508,-1324,-976,-328,901,-1570,144,1098,-1652,-1574,-861,-1544,-163,-439,894,-1649,-1636,340,599,-2737,416,-347,-1160,-2247,-274,-1173,-1371,-144,1099,1235,744,-1244,-637,9,-1508,-2053,-387,551,1440,-1278,1002,409,-2591,-2038,-1053,-389,-2224,2123,0,404,-979,-676,705,-410,-1644,2334,-1788,-2539,-2253,-3631,-137,-544,1670,1196,-548,274,827,-1877,823,-705,1572,1088,418,-735,-244,-1257,2365,1045,4283,1584,69,203,1303,-1302,-347,-410,1235,0,-962,-1235,348,-820,2395,-1030,-955,1081,-828,-420,-901,-3921,-900,-989,487,960,1527,-2078,121,-728,699,689,818,-1227,515,600,-1744,-1160,-409,-684,2123,-1076,-209,661,959,-825,615,-899,-888,147,820,-143,-2048,1019,-617,-944,-1165,-813,131,813,962,-1297,545,-1303,-2252,273,1433,-2471,-955,894,-627,-1099,-541,-740,1000,-1445,-180,342,-552,-1958,-1645,-1753,348,-410,-3011,-1773,-900,-1309,211,831,819,-1236,-68,-246,-827,-1472,412,893,-820,-752,-276,-698,1421,-1560,-46,1130,-817,-551,-557,1059,-2052,-2191,-143,380,-687,-1062,-536,613,62,-613,-1099,756,109,-16,-1728,-945,329,715,-763,-1889,-200,-2047,-2197,-2204,-668,-1647,-3220,179,-3233,-1955,-2947,1374,-3227,328,845,3099,-4886,1774,-546,759,-1446,881,640,900,-1739,-888,-676,621,-1714,-2129,615,2192,-893,2595,-3473,3479,-2472,921,-1690,-621,-516,747,402,4188,-3207,-1919,608,2197,-962,1492,-2386,2307,332,110,-1104,1504,-193,-69,-2130,479,1583,860,-67,-523,-1596,4043,-4779,-545,-621,682,347,759,-1651,545,1037,1242,-1788,-892,-977,2236,-4372,-251,-1516,2464,-6873,-34,-1171,-525,1316,-308,-848,735,-2758,-841,1005,1296,-1653,-323,-587,-623,784,-129,-921,2328,-4798,-962,-887,1036,-1682,-321,-918,-368,1228,-614,-273,168,1372,-1540,-1509,1411,-2501,-1963,441,1445,-5692,-1309,2408,-317,-2820,733,381,380,-1324,-1069,-1655,-1157,626,-22,-2769,-4868,-2026,-2312,-2405,-1936,54,-1082,-2188,-1744,-70,-5519,-3139,-960,989,-1845,35,-74,2185,-205,-2328,-205,1341,-1955,730,-142,-1513,-1515,-696,1592,152,497,-1831,-3684,321,3752,-1598,-1487,-1828,-3569,2873,3767,-4189,-819,-199,-4735,4114,4617,-4952,-313,-1541,-1587,-367,-5660,4597,3780,-4668,-36,-1719,-6547,-2400,-4372,-4950,-2687,-651,-1126,446,2429,1056,-1098,-68,683,967,-1470,86,820,9201,1983,1954,584,-763,-706,1980,-2707,1715,-1590,-821,-881,2749,-713,-396,-2038,1905,-3042,178,-792,1113,-458,-1554,-1967,-431,-1219,1162,1867,1239,337,1538,-1605,2574,-934,-4,-664,-2675,-2754,-30,-691,3395,945,973,-876,1292,1098,-211,-1372,1787,-825,-478,887,677,-570,781,987,250,-1026,-137,-893,1161,615,-2601,-3489,6511,-233,-1720,-2920,1447,-272,955,967,576,-682,-290,123,1093,-1030,61,273,-1098,-1160,2136,-1030,272,477,-962,-2909,2376,-3480,-1103,-5602,571,1379,8435,-3159,130,-821,1030,-219,-926,-3008,-29,-3124,-2068,1416,-2526,-1438,-3894,595,-4752,-3781,-6694,-557,-3282,-899,-622,153,-2665,-2712,-3445,446,-1574,-1334,-71,1030,-1230,-1030,-1309,-36,-3361,1756,-3759,-895,-1132,1441,-854,4753,1018,1136,-6890,1771,-2169,-131,1258,894,-659,3541,-12395,-1491,584,-360,2986,-1169,-351,544,1241,-765,1368,-959,-1762,2698,-4446,1315,-265,295,797,1797,-2413,2325,-1264,3537,192,-596,787,2657,-1128,2510,-3773,3437,-2613,1860,-262,1827,-3053,5068,-3862,1948,-2644,2256,-4146,462,-4699,-1555,-5784,1435,-2464,-410,-5897,1972,-2500,1267,-232,1839,-3090,3062,-7021,395,-1913,-755,-1003,-1542,1024,826,968,-942,-391,-874,1416,438,-1993,-3122,20,-1812,-1801,-1490,2679,-6680,3210,-1725,2115,-6617,3236,-908,1921,-4880,2631,864,1526,-752,2723,-4853,5120,331,647,-1359,317,-32,1006,1651,353,-2388,1366,-672,1637,1008,3507,-3017,4144,688,2057,-842,7227,-2456,5205,-4177,3441,623,2487,-1902,715,456,1787,-539,-744,-415,832,-374,-1050,-925,410,-855,2997,-1622,1465,-973,-444,364,2021,-1516,1264,-1477,-276,-672,2748,-791,-173,314,984,-2272,-626,-32,-1686,-1436,775,-834,3302,493,-415,-273,2116,1713,3091,-690,1741,2088,3567,-677,383,1196,2384,-703,-59,2336,4921,-2110,-3316,-760,7180,692,-223,531,1889,1308,424,-542,2076,1011,1369,-237,3731,1560,517,-1086,614,259,962,-1347,-1661,-707,1184,1031,750,-1576,0,1724,1192,-918,1342,737,1058,-1642,40,1675,1061,-1014,810,1045,835,-866,458,698,1671,-751,410,-393,4205,-3337,5273,-527,3506,-478,-5276,-342,6307,-2246,4882,576,642,845,-727,-777,1514,-995,-753,-556,1567,-677,9629,-1582,2192,683,4150,1030,819,-3699,-758,-1870,4380,-261,1654,1038,204,-1304,-279,-2475,3780,-616,-627,892,-776,-613,-1041,615,-1882,-2314,-4499,-2432,-971,-1703,1190,211,2163,-1159,-415,1501,-3563,-2023,-935,-1124,656,610,-772,-2699,-1653,-728,779,-602,-2736,-2489,-2262,-1279,171,737,4083,-1489,-3618,-870,310,-280,2075,1282,948,-901,285,-1019,-3427,-1870,-151,772,2479,-610,893,1293,1230,-1377,-906,147,-1192,-1482,-1843,-1199,645,1924,2408,-2271,-2265,1657,5891,-1044,-2644,18,840,-1085,-487,-931,-2213,-1886,-979,288,5512,1964,4222,-103,2304,1401,1122,-342,2898,547,-365,-1571,6101,-1303,1030,894,553,-2681,4170,1304,75,-2412,1206,288,5299,-335,-1845,-1230,-135,337,-3228,-2652,1514,-1880,3880,3060,-1724,1904,1515,-2561,2459,756,1132,-457,-709,-95,908,-1502,-471,1386,2065,-1593,-438,-1984,2072,-205,-621,-211,758,-2123,-75,1099,-2737,-1068,1856,30,-1725,-1643,2954,1507,825,-1304,-571,828,3997,-1749,-4189,-1263,658,1708,1197,-1160,1739,-576,-400,-1343,2429,962,-4388,-3501,4409,-1160,3610,604,-3224,-2801,4323,-957,2874,796,2465,-454,-548,61,1447,-907,-53,504,947,-1367,2961,951,2445,-1210,-1869,-1111,2967,-2136,2273,281,1426,-1731,-2073,-1355,293,826,-857,-618,-976,-1135,12,-709,1387,196,-945,-962,-27,-3123,4785,-291,3855,1155,852,-1080,-440,193,1124,-1508,-205,1005,-435,-249,-1545,-3016,819,3563,-2197,-346,-1655,-1231,-260,911,-1591,-1674,-1352,1203,-515,-508,-2163,1176,687,596,-2064,-1807,-2799,-443,2122,-1767,-4747,-1247,168,333,1017,-1018,-695,2117,3364,-1837,-2099,260,1750,-1106,-1894,-503,753,-407,2248,1333,2155,-1372,-716,-16,-3267,-741,-159,832,-1918,-1712,-541,-622,950,537,-1402,-1138,-841,-595,1120,991,5232,-936,-3513,-571,3104,460,-3328,-1154,-2449,-542,2549,-547,-2942,-870,-240,-1668,4833,172,-1989,-1559,309,1777,-3521,-1911,362,-329,1133,0,-1303,-478,552,-830,-1318,351,5707,-1321,-1851,293,2595,-879,-6471,-843,-14,76,3953,-393,-3278,-1251,951,-215,-1089,-481,1885,-72,-2440,-1077,4045,513,2086,-1890,726,-1024,1844,587,-1800,1990,-1550,-3303,-3605,-6331,-1773,-2832,-2246,-737,-2452,1217,-2762,-869,-254,1644,-826,-2917,-2088,-310,-1207,893,466,-1161,-1212,609,205,-2595,-1303,-688,-1849,-2738,1439,2199,-1781,-1038,-547,-7881,-2440,-535,378,1495,417,-62,1298,-3022,-956,-1441,-3017,1236,1782,1438,341,-608,-1142,2459,1142,-8377,-5430,23,-1195,-6280,-7298,-6612,-3754,-1106,-2055,-944,-11,-80,-1233,-8685,-4829,-1177,-1809,615,-826,523,620,-591,-3288,-5444,-2572,-5034,101,-2471,-5549,-1025,749,-135,1784,-894,-3147,-310,1679,-1059,234,-3906,-2070,-2266,-6081,1440,-5276,-220,-2204,-1284,-1380,890,226,1781,-7883,-1718,2880,-63,-1098,-416,757,-410,-757,2740,-1887,58,-2323,-1531,-6655,-2358,-3148,-1580,-4486,334,-3877,-1430,-850,1567,455,237,-10487,-2698,504,-3008,-909,-70,-2170,-3658,-5615,1614,-1744,2664,160,1125,-1569,-4647,1193,-5768,-1785,-2293,-2227,-1269,-5134,-5450,-2877,-5150,2921,-4519,5444,1245,949,-1404,-604,-1651,3782,-1267,6275,1026,-2533,203,1167,-18,-2954,1459,143,-963,341,-129,2737,-2117,2629,578,1333,-870,-188,-4177,11513,-4109,5276,688,757,-1997,475,-3661,8024,1133,539,-1233,-168,-1281,5198,-228,2512,689,210,-2402,3768,-664,2098,800,99,-1551,2548,738,-288,-3313,3171,1388,831,-1234,-303,-1987,2327,-218,2643,-1084,647,1849,-341,-2310,1979,1013,894,-1198,-340,-2713,4418,410,1205,-410,-758,-1440,4194,757,-147,-74,919,-2453,9463,747,300,-2738,6374,131,621,1175,-1004,140,874,-1589,882,-54,1624,1078,-536,-1597,2111,716,1455,682,-956,-134,1405,-849,230,1600,1208,-685,-167,-210,1645,-1460,-2598,-509,449,150,3657,2643,-962,-2863,1625,-90,1016,1248,506,-1567,39,103,2434,-549,-331,-287,1054,2976,9075,-464,1086,-635,-323,515,1468,-1164,413,779,241,-403,820,-1946,-241,1195,930,-1699,1869,1825,671,-1634,-355,2394,2265,3089,1139,-5817,-911,166,1827,1676,1446,-1918,-832,-410,652,737,2185,1728,-305,1693,1074,-4513,-388,-690,1342,-689,-1061,-1795,172,1577,-483,11,-1506,-2106,-720,-683,-682,1278,-130,129,-844,-1114,573,465,-629,-1084,-363,1699,-56,1328,-1676,-2438,-4579,-10726,-4582,-4409,976,-4871,3454,-11104,11651,1296,1636,-18,-824,1304,154,99,-1410,2676,683,363,1059,1001,-922,1173,1241,615,-614,3836,1434,3262,4176,-18,1248,-1041,-354,-64,-1281,-2618,531,-4148,-2471,-8496,2731,-3139,2397,507,731,-1793,1130,576,793,-752,-164,28,1126,4127,2571,-5040,-2923,-1742,266,1370,733,-1123,615,-106,1576,-84,-2106,-863,286,-493,2162,0,-1708,-1583,1434,-235,-1024,-1160,-178,-841,118,188,1296,-359,-830,-1360,414,546,1788,-1918,161,-622,1948,834,627,-908,252,-881,2212,690,0,-1005,254,1034,1323,-6014,912,831,3419,-3002,4166,-2331,-45,-1095,-1184,2420,786,1620,-1549,-2466,744,-5997,-1284,-9077,-205,-894,-1583,-896,1045,-4709,657,608,1110,-1099,34,-688,-375,831,-682,-4872,204,-1030,-757,310,-956,-10233,654,-1341,-1036,380,-679,-2359,1308,-480,-1113,-3423,-936,247,1776,-2251,630,-1428,-1947,-7782,2156,-838,1719,-1544,-690,719,-876,-10133,1713,-4099,-620,-2303,1640,-3947,484,-2486,-679,-2451,1572,-1536,-657,-161,1071,-4441,414,-3382,12189,-1078,89,-567,1277,-6851,210,-1844,-1339,-2734,-313,-1442,-2108,-2509,79,-4798,-2967,-4016,1093,-813,1099,-5920,-64,-2720,2671,-8428,3772,688,957,-2105,1840,-4484,2001,-6113,990,-3411,8042,-2539,1977,1250,1210,-2861,889,115,3056,-5104,4890,-861,2665,-5266,-1817,-524,1332,-2347,4,-239,1081,-3000,1162,2817,-342,83,1597,-1768,130,-888,-396,917,-472,-1750,-869,349,-3162,-2539,260,81,-804,-1309,-461,-4013,1161,-1502,-409,-342,1030,2420,-5652,-2113,344,-2608,-2127,3956,-136,582,-3327,3400,-5244,-297,-1058,667,205,1166,-3615,1399,-391,-483,-457,1390,-1346,-1039,-1071,1013,-320,-483,-751,4080,-674,730,-965,-1930,-75,1440,-272,-404,-826,894,137,620,-1959,1973,451,1274,-2360,4590,-2933,-1748,433,469,-2136,1860,-1707,-752,-2879,-1090,1651,-424,-1993,1113,-123,1562,-3576,-1088,680,3228,-2627,907,-3824,1984,-3184,990,592,-1086,6991,962,-273,-508,1499,745,220,178,-1098,889,1166,-901,348,967,3005,2670,1787,1528,-2060,1663,-557,198,-1865,-1182,-1905,1391,-4990,-2704,-4525,-15,763,-1265,-125,938,-229,-40,-936,929,1141,1030,-477,-2161,-2806,2871,-468,245,1287,407,-1580,1450,351,299,-2613,1193,-360,4124,428,2592,2020,9893,-1624,5330,976,3047,1474,583,1549,888,0,-1571,881,1645,-267,615,2403,4390,2681,2001,2439,465,-592,-252,815,2473,2956,753,-423,3260,2358,2295,4739,2223,-313,-957,68,554,1645,1372,-273,-1024,-900,812,-1229,-1510,270,1442,-742,-2064,-4260,1034,-1469,354,-6284,2058,-4010,5731,-5620,15778,-3922,7537,-9806,2874,-268,217,-2533,-4807,-8367,-2898,-1676,-3741,-4487,477,-615,-2094,-3501,-3157,-121,28,2086,-3496,-3527,-1669,-5324,1509,-7129,-10323,-2697,-1667,-1863,-798,-4101,-2050,-2092,-9111,-990,-2170,-3022,321,-3045,-2334,-2232,-9419,0,-4696,-2532,-10828,-3106,-2399,-1835,-1327,-2617,684,-3860,-8606,-3864,-19954,-5799,-2796,-1302,-3970,-4760,-5071,-745,-1718,882,-6187,-4024,-6975,-2246,-10349,-883,-2628,-2719,-2848,-1084,-596,-1997,-793,203,358,764,-1337,-1288,-2708,897,-1951,-1494,-4692,-722,-3457,1583,-1326,-724,52,1627,-2243,3661,320,5094,-3216,7914,622,-714,72,959,-1451,3457,620,-723,-83,1371,-733,1879,-2539,1072,1023,1227,967,-985,-1172,4343,1429,2133,-399,5374,-2507,5515,-1875,1781,63,-1576,-551,4195,-5203,3893,-2943,3903,-575,2461,-2256,2279,-337,3695,-1079,580,-1239,3803,-1843,1030,-155,1683,-883,-175,-1221,2023,-4507,3174,-3237,716,-5858,7581,-936,2061,904,891,-620,3437,-1778,2583,744,-41,1371,4012,-725,-374,-573,4010,-2134,2319,-3470,7853,-5173,3550,127,680,-824,-571,-4362,2174,273,739,-3081,4098,1080,202,-144,3041,-3059,4708,-2340,1339,-62,2423,-1834,887,-4807,7958,-8684,11025,527,451,-5071,857,-962,-1099,-386,639,2294,4330,1930,10068,-2602,-2226,-1121,-5753,-2176,-4280,280,-3324,-2208,-1841,357,-629,-4864,2954,-5347,5454,-508,4202,-4629,4664,-1435,5554,-2338,-4189,2538,-2430,340,-3768,2434,-3938,6855,-6824,377,-1053,-1186,320,1186,-1766,-958,0,3421,-4040,1577,-3460,-547,-2431,6052,-9285,5980,-12248,6479,-5979,-2786,748,-300,-593,55,-4208,1857,-5304,1724,-2036,3786,-1276,2137,-2790,4556,-2903,-75,-4160,4251,-5924,-791,-375,-1125,2041,-350,-1837,1416,-4756,158,-9888,1905,-7145,1055,-1458,1349,251,2508,-1560,1964,-1717,298,-1640,1545,572,-889,-888,1741,65,1931,-1471,4714,-10430,2382,-11053,1429,-1168,205,-2874,1538,-246,1043,-4059,957,-152,434,946,-813,2170,1019,1136,2046,-1634,-533,-1035,1328,-2550,1274,-687,2259,1040,1818,-1213,719,-2009,4011,-584,5090,-6966,2932,-947,1369,-2021,1818,-689,910,-3520,1545,100,2474,-3807,1467,-622,1015,892,2999,-3901,694,-4593,-6216,-2973,-1092,-1637,-1411,140,118,-795,6132,1088,3375,-2309,-13,-1420,3415,-4359,5180,-3885,2385,-309,3759,322,8073,4623,6785,-1850,9581,4915,3046,-833,4199,354,3916,1826,4548,-679,6000,2086,4957,487,6995,4771,5207,-1527,-2114,-4916,46,-1535,1036,-497,-744,-1449,456,-3949,-1506,-1645,2103,80,-443,1208,2191,-838,23,-832,-4701,-680,-971,-9082,-3906,-5314,-3486,-7272,-2669,-2271,-800,-3448,-4969,-7785,-2112,-6664,-10876,-16871,-19009,-20020,-14975,-8960,-10825,-9385,-14512,-15886,-636,735,-674,-3151,-563,407,-1770,-3962,-3486,-3911,-2906,-862,-68,1406,-608,-1714,-843,1097,1085,-3155,-1065,476,-2124,-3079,-4185,-1297,-1092,-5983,-1568,-539,-1001,-2953,-851,499,861,-1283,-806,-2223,-1026,0,245,-1203,-1026,678,-451,-701,1091,-482,-1297,-3424,-1438,-1986,-2056,-485,230,-1789,-1308,-2051,600,-344,-3637,-9590,1359,-3818,6387,-5640,-2614,-4856,-397,-3370,752,970,1297,-2534,-1775,-3296,231,-1962,512,-2085,1994,-2083,-1650,234,1032,-395,66,-1858,1453,-649,-764,-2584,833,27,463,-3001,1103,-1073,-1165,-1912,1361,531,1582,-2307,347,881,1129,-368,-121,-1015,1115,-254,0,961,1167,-1576,782,580,99,-1747,2181,-2121,-1696,-752,1349,-788,-1242,-1148,700,-582,-596,-1735,-1577,-1297,1163,-1333],[547468,409957,-307,1195,-6421,3728,-1671,5749,-2251,810,-5180,-402,-2268,-1483,-1678,-2798,1473,-14,-1030,-2949,620,-3289,-1145,3272,-3233,3712,533,1532,-890,1905,2743,4460,-1125,2038,1467,-1569,258,1160,-5671,1856,-2568,-446,-2613,3490,-3754,-369,390,3080,-4539,5629,-136,1639,-6170,2016,810,2714,5617,-334,2704,-1441,2229,754,1941,-488,-5979,3523,-31,1151,3137,458,-286,1372,1713,2282,1280,-551,2146,1224,1818,-900,13211,-245,-5293,2113,3499,4510,749,2672,-750,2401,-833,-278,2062,1712,-1527,2426,-5960,1028,-2671,-1174,561,-738,-1323,27,-937,1243,-2750,-102,-637,1302,-879,-697,-3797,1336,-3661,-841,-1059,-1306,115,685,-1360,-391,-470,-1066,-1389,677,-6128,-3563,-1948,424,-437,-840,-1098,956,237,-948,-1875,880,616,-1986,-1166,804,415,-730,-1236,130,1303,-1576,-1483,840,-913,-840,556,-1005,-4875,-640,1644,-2464,-2365,1266,-2662,-1302,-459,-1274,-3837,143,-409,-1161,-2581,1635,936,-2125,-2689,1911,1873,-1832,-778,182,25,-1552,-1154,-190,787,-202,-900,-2052,-2713,-2292,-205,-1713,-751,1365,-416,-1564,-2396,-1099,-107,-2235,5346,-2198,2434,-3964,-1236,-1949,386,-1093,1401,3538,1571,93,-2106,-4117,25,-1665,923,32,-1329,-2187,2489,-2190,256,-1990,3687,-3130,2907,-4126,6409,-5060,2156,-4340,2956,-2091,1,-1341,5131,-697,3085,-2191,274,-1441,-1353,1152,-3592,327,-3898,-2041,-800,-4554,-1387,-1873,1222,-2327,-1598,212,-1285,-3354,-673,57,962,1024,-888,894,-1241,-484,-1030,-2532,430,-6285,1189,-4659,2119,-1951,9900,-1923,1267,-2361,6824,-3857,9043,-1849,20975,3699,-3974,-757,4052,-558,-2072,12109,290,5741,1467,3099,-2813,1625,231,1632,-408,-1583,-1162,1099,-56,1600,-4121,-92,116,-1645,-763,2209,1907,2644,-589,-1398,5192,-72,-2027,1626,-1167,-305,-348,1193,1925,1986,-6609,538,1264,-2797,-3015,3116,-365,2588,1611,3457,534,4271,2024,-3154,2511,654,1131,-982,1416,1500,963,-2613,4501,1040,2325,-560,-1536,2169,3407,-639,1561,1690],[1099060,-78377,-5372,1242,-3544,-191,-1412,1220,-3336,-817,-859,-1262,-5892,734,-4531,2492,-10136,1174,1130,4147,-1778,-369,-3543,1830,-7040,-317,-579,773,1470,1071,1263,-1440,1538,3267,1383,-298,850,4020,1855,2291,1065,-1285,1396,645,4944,-1591,2119,317,393,1581,3097,-617,3241,-2620,2072,511,2083,-1399,929,956,1737,-152,2452,-5153,3393,-877,760,607,3311,-870,1410,742,4478,-1219,2368,672,2035,-1195,1905,1395,996,3363,3397,789,1336,-2708,2220,-202,1270,885,2470,-1582,2358,-31,1078,-1212,4988,355,1010,-3044,-800,-177,2195,-700,-618,-2686,3712,-1966,1904,-578,7225,1736,3433,-1461,784,-729,-906,-6885,289,725,397,-1558,1795,-1379,-2578,-8,-644,1296,-3226,-83,-7393,3393,-5680,-1661,-8807,1905,-962,-1148,-5928,1645,-857,-479,-11113,4170],[-511860,-6139,-896,-4113,-4652,-3948,-1895,-508,460,2145,2004,1594,81,2501,1418,2121,1866,1027,-342,-1229,733,1362,1223,-952],[1391922,-69729,-5088,2584,-9,694,1466,-609,-3630,3039,-2036,4874,1415,790,-2464,620,2054,949,-2919,-498,-97,3249,-621,-752,-745,1502,-1108,-295,-59,1052,-4303,1705,-990,1459,-598,-768,-1173,1241,-2796,-390,-8717,4220,-7648,574,-5374,3302,403,1713,2793,106,-2920,284,-1506,-1181,-1917,1577,-182,-1515,-1742,1173,-136,1577,-1399,-1099,-1495,2648,-88,-1315,-1262,493,-200,4401,1633,1454,831,-276,-690,1918,-1923,-1993,-405,-2941,-1137,379,778,-1669,-1829,-1771,445,-1430,-2024,-2014,-3433,-213,-1767,4058,2008,1282,-1201,2724,-1405,-468,-1181,2215,-2274,1605,-3496,167,683,1264,-864,152,3538,1118,4165,-1368,3052,3338,2061,626,1507,-1098,-96,-1498,649,1817,48,-1476,231,1206,452,-679,1153,503,484,-1782,307,2055,1038,-1370,-697,2111,1612,-393,-419,658,1386,230,-1377,472,826,1377,-1580,-567,1484,1526,-2946,-1284,-9571,-712,-1283,1216,-2547,-800,-3638,3705,820,2191,-1372,240,955,1132,-1773,-688,-137,1099,-680,-743,-4461,1977,598,-788,-1312,-705,-2548,899,3033,3534,-112,2609,6335,1298,2744,2539,2458,823,5784,-914,4165,-2784,5856,0,1949,-1407,-1360,-939,2459,-3924,-1949,-3326,1063,-6963,2705,-4830,688,279,-483,2949,620,763,920,-482,629,-4475,1500,589,-328,-2365,804,-1265,4419,-1269,1646,416,4045,3623,547,2100,3018,2155,1145,3262,3684,-179,4292,1459,552,451,-1102,2635,7596,3270,18977,-8842,3772,338,1743,-1348,2753,163,1370,-597,-208,-1349,4696,190,8170,-3454,524,-998,14602,-3758,4985,-3670,4919,-146,444,-1618,3100,-1198,2100,-2574,2679,-336,4557,-4523,-418,-6345,7013,-1223,6556,-3697,3326,74,3776,-3738,273,-3556,-8767,-494,-277,-1909,1229,-831,1160,-4482,2988,-1537,2395,-3158,4195,-1136,832,-5089,2158,-1201,1403,-3894,7237,471,249,-1283,-1513,-2228,437,-1186,8222,-1978,-3178,-1248,1235,-2056,7727,-2630,2441,412,-2559,-1078,-2155,443,-384,-995,3314,-1570,-4816,-1446,-3568,1508,2271,894,-1582,-274,-1750,1502,-10006,1037,-585,1297,-506,-830,-2367,-126,-2470,1298,-1776,-956,-1099,1229,-1507,-547,-4067,5593,-2401,654,-1751,2052,805,2347,-1026,-730,-2710,1005,47,2040,-2435,2410,-2631,4777,-3018,763,-68,951,-3494,-322,-2578,1385,-3045,239,-273,2123,-273,-1132,-1714,1213,-496,-956,-817,1607,-84,-1758,-1067,1579,1006,-2839,-1968,1877,-961,-1857,-3635,1442,-2051,2134,3105,-5339,-1528,397,1098,-750,-1465,-326,-4033,1438,1958,-1485,527,-1943,-11180,-941,-1345,1662,-2138,-503,2078,287,982,-1846,2761,566,4033,-1693,2637,-2827,-340,-2387,-7488,-3272,-4018,1757,-5894,-752,-2754,926,-1933,-907,-2957,1831,-8688,8566,1636,3078,-1781,-2122,-5784,-1040,-1406,548,-357,1664,690,63,-708,221,74,-1231,-3101,-2177,-716,1747,2502,5574,-4255,3622,4896,-453,829,920,-1794,-614,-2181,669,-2810,2270,3700,761,2607,-1304],[-484625,-5761,-341,-1676,-757,621,446,-1911,-1151,-2109,-1759,-1193,-1024,614,1248,-1270,-367,-1473,-1571,1234,1509,-1576,-2266,-819,-1319,1435,-251,-2328,-1645,1371,290,-1535,-847,22,-883,1377,-274,-2265,-1296,-451,-559,1890,-322,-2269,-2259,617,-259,901,-1268,-1236,-1032,2949,-68,-2607,-415,894,217,-997,-819,-170,697,-314,-1082,-275,-1987,589,-1993,3371,106,3488,2329,-970,-570,633,1401,807,-1872,-557,-1288,763,553,4667,1888,-1259,-1342,540,-137,2638,1130,1678,2152,866,7147,-1355,2662,-165,5,729,1808,444,7788,-1196,574,-1007,-927,-2155],[1198465,-8746,-887,4047,422,3461,-1655,1343,1982,-949,555,1557,-1030,1682,1266,2342,1204,426,135,2181,1814,805,514,1793,679,-1386,2217,-735,2337,2705,317,2731,4314,-961,1865,680,953,-2251,9074,-518,3948,-2027,1191,1446,2187,110,7425,-1421,3612,1858,990,1688,2044,98,-454,1639,2873,1093,1482,2625,1914,-534,739,-1935,-3505,-5117,-2349,-1674,-1496,-3023,-1924,-1044,-6958,-1323,-3872,579,-1646,1918,-12737,-898,-1986,1252,-4940,-1446,-6052,1218,-3694,-3377,-1377,-4004,775,-4047,1825,-2854,2447,-760,1757,-4194,4295,-112,1011,2146,4135,3909,941,-1351,3911,93,1024,1615,7213,58,-1944,1105,3413,920,3276,-863,509,-1155,-1432,-2932,-2150,2163,-2575,-641,-4699,-5936,-5075,-1769,-1692,-2384,-3960,914,445,-1746,614,819,1726,-2531,2483,-1248,1927,-4062,4573,-4576,-1772,-1618,827,-1258,-1267,626,388,-953,-926,-1003,4654,-3254,-1120,-737,1369,-1676,1539,96,-669,805,976,-449,-307,-3449,-1719,1236,879,-1703,-1590,881,-3659,-713,-1848,-1579,426,-2108,-3866,15,-2267,2122,1500,5359,-3721,1841,-3811,4040,1922,3052,150,3215,-973,484,638,1249,-2721,841,-5726,-3428,608,-1843,1615,-1141,207,-4726,-946,-3716,981,-5463,-1857,-5034,1940,-4761,-1350,1166,-4084,-594,-1427,-1324,-3389,1135,-805,2322,1670,4389,1272,9387,-536,-485,-1367,3120,373,2261,-1964,605,-3588,-1461,-1746,4831,842,231,393,1853,-1160,204,206,2121,3435,1957,803,4444,1309,505,-186,7449,3962,5752,1219,-2353],[1009473,18254,-1473,3835,2503,826,2668,-2669,1099,-3153,3222,-478,3690,-2750,903,-3624,2166,-2198,5287,-1285,1209,-2335,-4928,-2612,-1515,652,1153,-772,8165,3672,3812,-2590,584,-2846,-2248,-67,-11,-904,-3054,-1532,2188,461,-1437,-1554,2528,-699,-1804,-810,-451,684,-273,-2465,4833,-3775,1269,964,2566,-963,1648,416,1604,-7290,-405,-1753,674,783,725,-639,-481,-979,2257,111,682,-1173,-2766,-2764,1034,312,35,-1869,-1820,-2148,3522,4877,457,-899,6948,-270,-54,-1931,1597,-952,315,-2089,2189,-838,445,-2727,-1728,-1517,-806,-2653,1329,-1613,-1397,-4049,935,-2306,34,-4738,-1800,-9536,-4501,4524,-1163,-3418,-6119,2776,1647,-4126,-1548,-72,-6599,7098,-103,1143,-4765,2349,-11021,8778,-903,3487,-6109,4183,-2843,4853,-4039,4058,-891,1743,236,2672,-2884,5611,-1632,664,-1046,4481,-4774,5029,-768,2836,-4061,2686,-2031,243,-377,3387,-3907,9623,1130,663,-487,1182,-8180,5231,-2115,94,-1417,5851,-1977,771,-5214,7391,-4041,963,-10532,10486,-2273,4656,-17,2535,2346,1083,3303,-779,2927,-2632,3073,-881,6112,479,2532,-1272,2996,961,3830,-3527,876,-3431,2788,-1211,-966,-3172,840,691,4136,-2628,1200,-1891,9541,-5449,2288,-2320,285,-3459,-340,1005,809,242,709,-1972,-47,1335,895,426,2237,-4329,3785,-2336,1345,-2143],[1192781,53446,-1222,-2384,-4744,-1619,-1821,-128,-1422,1073,-2207,-1565,3601,-3740,1030,109,462,-824,-889,-733,-5742,-1324,-3267,1931,-289,-2477,-2540,-68,3162,-2482,-1659,80,2538,-1304,-750,-204,1271,-571,-682,-779,-2145,203,-778,1283,410,-1849,-4793,-130,1687,219,436,-1256,2037,-559,-870,-1905,-895,-100,3472,-1484,-522,-1024,1201,-204,-1413,-410,1925,-205,-1167,-761,1644,-673,2982,-4207,-244,-1175,-2316,-1135,742,-565,-1504,-186,12617,-10551,-2135,-1714,-4142,0,-2873,1037,-2028,2049,1391,-3133,-1305,373,-1593,-970,-2732,-6317,603,-1411,-889,-4929,1887,1065,-1472,-2809,1442,-713,-2881,-1304,-575,921,-3238,-4307,-1379,-215,-766,2366,192,-3405,-1948,-812,-274,-1762,-3178,-1669,2024,232,418,-1411,-87,-1349,-1747,-1270,3201,-548,-854,-3297,-2137,283,-73,-826,962,342,-1055,-4131,-1499,1637,-320,-1746,1592,-1389,-1544,-1093,-1426,-3626,-13036,-5754,-1140,8361,-735,-1526,-2133,1031,1013,1861,-1783,-1708,-783,350,95,1569,-757,-1652,-4095,-1012,-210,2826,-2458,-787,-630,904,484,-1099,-3159,3495,-941,-1835,804,-561,-3835,-2543,-4351,873,-2976,-2425,-965,390,-547,7945,-506,-2051,-1337,-721,-2456,897,-3818,-1655,-1882,654,2019,1471,-2937,-2017,-1129,2131,-2863,-1353,-1062,3816,1235,1031,-1206,817,-674,4869,-1887,1235,1301,1799,275,2998,-3209,3789,230,966,-862,-1129,-1517,1214,-2524,88,-107,1862,2440,-490,-3671,1878,-932,2827,1786,87,-683,2573,1440,-96,-3796,3298,-654,4919,1253,1238,-565,2080,3421,2306,-2806,-1788,872,3181,1992,1599,688,2417,3043,1477,477,-2101,2347,-1808,3631,-183,386,1286,607,-1036,1179,419,-424,-1203,2611,-732,-488,-988,1154,1238,3486,-2009,2417,-178,-3186,1090,-594,1218,899,1035,1719,-607,-1714,1472,1099,2945,1720,928,-1932,-167,363,2710,2724,-700,-888,1379,1167,67,-984,489,241,1550,2226,1485,13382,3186,9390,11121,290,3209,3509,122,7311,4472,-761,-1650,664,-873,1625,1579,1597,-488,2349,3012,-2400,953,274,1059,2122,2225,0,-1161,2438,403,2022,2823,552,2842,3972,3687,2627,5299,928,-2072,-748,-2263,1899,1165,567,2230,1197,720,1063,-651,394,-3017,1626,-887,752,734,1934,-1698,-41,-1966,-1226,-568,686,-2252,-2002,-1040,3055,394,2426,1530,1083,-1971,-2040,-549,391,-1218,4049,1266,2288,-1317,-286,-1562,857,1105,2815,-2423,2567,567,888,-1062],[1265692,73011,-1030,-2980,-1566,-542,300,-1624,-1675,1174,851,-1591,-570,-4616,-1211,5593,-2259,4935,-1849,-790,-2907,-5828,2123,-1750,1093,-4587,-3279,-4676,-1901,2254,695,2948,-928,157,-692,-2241,-1251,-261,-7619,3631,-2365,6106,643,2828,2173,2890,-5429,4053,-2592,-81,410,-1377,-1322,-915,775,-2034,-1507,1515,-1397,-71,-227,2283,-1113,-2690,-894,751,-952,-881,-73,2840,-1960,307,-2707,-3216,-1935,-5244,-1166,-107,-1390,1398,2471,5316,-410,1820,1467,2093,4275,1841,2661,-23,967,3282,2762,434,1182,1160,-393,737,1842,-1404,354,879,1421,-632,859,-1553,383,-2877,-2066,-2011,2925,2044,2634,451,1735,3950,2517,-933,-210,-826,1167,682,562,5093,2966,-1797,1028,2567,1030,-922,2048,216,-1179,6652,608,1418,1841,-2116,3292,-1310,-618,-754,1470,-1589,1619,596,-409,-2126,1665,-2397,-2350,-2462,2948,-1145,-667,-2780,1207,256,69,-1447,-831,-2098,1998,-1663,-137,-4183],[1222972,184039,-1614,-6666,1154,-3771,1634,-411,22,-1733,1123,-553,-3248,-6557,-4,-1983,-2060,-2054,1099,2327,-5404,-3481,618,-2546,-2381,-3948,3338,-5355,-1167,-1006,1234,-4420,2047,-1930,2956,-888,-485,826,1303,273,-1508,1515,1008,796,364,-1554,1162,2328,2280,-401,356,658,3623,-2525,660,-3759,1936,674,337,1927,-1174,105,1137,1068,855,-1931,2944,280,2261,-1504,277,-693,-3950,83,-439,-1170,3290,-3773,-880,-44,-218,-1601,1372,819,1986,-1366,1030,478,-1297,-5200,-1763,1079,-850,1862,2316,1239,-1318,195,-1680,-1297,-2841,1918,-1312,-245,-1413,4368,-3097,1569,35,887,-3257,2663,-1238,-130,2596,-5688,180,-1506,-1026,-547,-2186,3758,-6446,4193,-2403,-1173,-205,-1570,-1853,-998,-2399,378,-351,1481,-1163,-874,-108,2188,-1719,151,-551,-1432,-762,3903,3969,3274,-273,1516,-3218,2194,-274,-546,-82,845,27,-4358,-1863,-112,-1597,2738,498,961,-829,543,-338,-1226,-956,465,-748,4655,-1169,1596,757,854,-689,3596,-1391,706,460,4133,1145,229,-145,-1300,2369,-2047,1603,-287,1030,1481,-1260,4464,1602,3961,74,3805,-1099,1679,2364,9454,2428,1427,1139,-783,1799,765,5429,-3287,3371,-236,1660,2284,1444,-1149],[1316598,324768,-3216,-11042,-2664,770,-582,-865,1185,-836,-4744,-2763,1376,3412,-2044,2416,1677,-222,178,1465,-1316,44,-1157,-2014,1312,-2419,-739,-1160,-3642,909,-1032,1623,1093,-273,1062,1811,-1631,2277,637,294,-552,2740,1397,247,1929,2200,1558,3105,-2203,-273,1780,826,-147,815,-1700,1382,-206,1639,-1793,1006,-1138,-673,947,-1457,-1170,-993,2341,-193,214,-1686,-1948,-950,416,1592,-1138,427,-3534,-2265,1187,1561,-2207,2020,432,1676,1417,-1146,-289,-1046,2087,-295,-575,1704,-3935,2100,283,1452,2712,-910,-643,1745,840,-116,-181,1096,1637,-1067,1911,2193,823,-909,1006,307,-1016,766,1553,367,443,1372,5182,1107,-454,-1499,1413,-1919,2646,-495,2998,924,699,-1826,-2313,-1215,44,-897,3922,-74,-930,-1384,1865,-359,-929,-1086,1780,-399,-4214,-4664],[1334222,344450,-1405,-1235,-344,1050,-617,-1460,-1092,-209,921,954,-752,348,-4370,-1905,-1018,-69,-369,1606,-1716,-42,-1235,-1098,-609,-3973,-1202,-654,581,960,-3580,1839,-3003,-773,-513,608,-1319,-1149,-2224,1232,-1198,-1340,-442,3652,1620,1026,-858,371,4665,51,1826,2356,2615,549,7803,5801,-33,1464,4559,1605,2175,-243,-441,-810,1355,-419,8376,924,2992,1255,3900,-310,2998,1311,794,-1008,-1179,-1262,599,464,708,-1447,1442,1563,664,-1106,3047,417,-226,1090,1689,-129,391,1348,494,-1034,304,1138,-1363,2242,1610,2533,2581,1379,3074,3397,759,1587,-953,2605,788,2079,5919,1592,-852,-2018,-2416,-1304,-631,496,-902,-1577,1862,220,-416,-2629,3278,-732,1143,1708,7973,2503,3057,1941,3071,4499,5504,3041,6405,13728,-210,3198,-1062,740,-1613,-404,-591,1026,1659,236,1443,2512,-1508,3733,4104,2036,511,2150,859,-17,-1597,977,942,1423,2904,-714,704,-3410,1490,305,366,1270,2376,-1379,1516,2824,-720,1094,-4401,-1197,1413,3935,3690,-1853,1845,770,-743,-3998,511,-3603,3930,-4189,1745,-4785,-444,-1611,756,274,342,-888,-1173,-894,1054,55,-1531,-1358,784,-34,-1399,-1748,695,-546,-1856,-614,25,-851,-918,342,352,-1334,-850,302,-222,-1786,-1033,-422,721,-294,-681,-625,805,-509,-771,-891,786,-443,-237,-1174,-2209,1401,-2251,-470,-1126,-1904,410,-10366,-475,-1677,-2184,-1977,-1778,-4854,819,-2698,2334,-2928,-3959,-1545,-1059,-3896,-2430,-538,-2082,-2152,-1694,489,1130,430,-37,2469,-853,719,3210,2490,-1184,1015,-2183,-151,228,-1402,-1458,-590,61,-1564,971,-489,-604,-1086,-1409,1675,-3607,-446,-1068,-1882,642,-2045,-1472,-2208,-1584,-539,-887,956,153,2884,1457,508,-1043,912,-2492,-258,-3381,-3838,173,-1177,-6863,827,-5309,-985,3247,1477,-608,816,-2618,-248,-393,1409,-74,-2278,-1155,434,-259,3390,-1709,-948,-1397,-3031,3965,-2469,-203,-1671,-1889,674,-3701,-1503,-1182,-1089,547,-1037,-1685,-800,-1448,-2983,-1999,-1598,-3152,1175,-1171,1204,639,424,-3327,1664,1311,2696,-1290,1177,3116,2172,403,2076,-3671,-671,-5546,1621,-2824,-591,700,-298,-1308,-1012,-2113,-98,1095,-57,-1099,-1303,-2129,764,-3012,-826],[1457674,433873,-2368,-2185,-3922,-406,-1241,-1387,-2156,572,-567,-1225,-4190,784,-4366,-1584,-5374,-5250,-1075,-3912,-14244,6716,-3894,-352,-4504,-2648,-2436,2646,-2330,150,-1753,-1464,-336,-1732,2570,-1541,1648,280,4864,-3340,-1936,-874,-2984,335,-476,815,-4514,-4260,-1707,415,-585,1391,1652,4010,-3774,3283,1094,3524,3234,1509,811,-570,2397,2390,-1831,2142,220,1147,1271,472,3090,-1769,2150,335,1579,-881,2543,1770,-860,3949,3032,2251,1555,7039,-2123,6094,642,1860,1753,-146,961,933,10621,-9294,7951,-3972,-962,-69,479,-689,3910,156,335,-1093,901,994,1365,-1627,3611,-419,6010,4309,303,-967,-3003,-4742,3221,-4692,-1353,217,2588,-981,2503,1583],[-526288,475267,-3088,-4389,831,-614,-2124,-3608,-1260,-380,-731,1114,-1235,-552,342,552,-1994,-1206,-818,930,1508,1915,-1592,-1017,1238,1434,-1223,408,1447,1502,-615,689,-3876,-3464,-2407,-297,1781,4055,786,5,-644,828,1883,1065,-1156,304,309,1447,-1889,2767,-1850,280,683,-702,-2602,-3339,547,-485,-2123,-819,1987,2402,-2471,-2334,-1735,435,-1891,-2467,-1091,-29,614,-887,-799,-684,-416,570,-547,-1508,-1669,-522,-1100,772,-2116,-894,-2406,1160,1101,1047,3827,652,3032,3201,4854,2102,-3899,-689,1504,1856,-1705,-2019,-213,784,-2974,558,202,-2181,-1914,-1022,-399,1460,-2792,-1081,1707,1509,-4225,-844,5399,1738,-2849,-183,1340,2989,-796,-1669,-1993,-917,-917,1425,-298,-2113,-1209,-16,-69,1235,-272,-1366,-4185,205,484,-689,-856,-375,-3805,1064,-5958,-205,-1167,813,-4562,-546,794,1099,-1645,-1161,-7206,-755,-1621,615,256,1369,-1229,1372,8354,5437,2982,806,-9902,-483,4934,3079,-1899,-1643,2452,-480,3153,5685,5139,-1645,-1617,242,-892,1305,2850,576,-2296,-377,1539,998,-2673,-35,-353,1279,2275,1909,1038,-1227,260,675,1711,-439,-1774,695,-704,1472,5928,9271,2005,191,-2422,829,4715,2096,-1639,1029,1887,-29,-794,371,1849,825,750,1815,8274,3085,702,-40,-503,-1282,2632,-152,-1282,746,1057,551,2280,-471,-1304,-546,765,-451,-1380,-1542,-4934,615,751,-955,-614,-417,1101,-744,2012,585,314,-1344,-3475,-3625,-231,1844,-577,-268,613,-2096,-3115,-2917,-888,142,562,-867,-2281,-1740,-961,-3001,-1367,-766,1235,-243,-751,-1812,7399,6102,546,-757,-1297,-1577,2328,1161,2127,-1091,2813,306,-5368,-2101,-1635,-1778,3298,1169,-2951,-2625,3087,929,1645,-1383,1366,1099,-484,-1309,1992,1440,-614,-819,1167,273,-1304,-962,1566,449,-262,-859,785,751,-785,1446,1787,62,-2470,-4935,1986,757,-932,-170,-107,886,2342,998,-279,683,689,-137,-208,-1188,2003,1794,167,-1340,3477,2705,-142,-2785,1106,1547,1406,-596,1876,1191,5522,-1943,-974,-2354,-2483,-184,1130,-198,-1712,-334,855,-492,-3867,-1571,3531,649,-334,-911,-1422,-17,887,-1167,1378,484,-1231,-52,815,776,2311,-737,-3545,-1296,2097,-273,-4152,-1291,3087,845,-6,-1068,1992,1782,-684,-1150,1433,950,-335,-1167,1782,2060,1937,-895,1667,1772,920,-1491,-2026,-1992,-1675,314,-141,-929,-2705,-1245,-2858,677,201,-1519,2420,-240,-2452,-400,2998,332,-887,-1577,-900,69,621,-137,-664,-1152,-1373,778,1657,-2267,970,583,-38,-1573,1161,126,2774,4771,3532,1546,866,-655,-3707,-3696,513,-522,-1060,-695,917,-50,-894,-507,1304,-1417,2530,1715,1039,2127,1437,-2743],[-1288038,527007,-1235,-279,-1939,1718,1044,147,-539,332,1934,1795,-1382,737,1509,-1098,-2354,-1329,-837,465,1056,3533,4434,-1396,960,-1435,-559,-4053,-1608,-105,909,3670,-1393,-2702],[-1302528,538925,4218,-1571,3072,-2359,-1154,-180,3027,-1209,78,-972,-1009,722,-1554,-1119,-3118,2544,-162,1332,-1366,-235,1777,514,-2198,69,-1992,1917,381,547],[1425291,542972,1060,-311,881,1595,2898,-3065,-1612,-2471,2190,-2738,-823,-353,1326,-448,-270,-1362,1165,-187,1499,-4918,-636,-4177,-1032,-1167,614,2582,-1364,-2574,68,-3708,1924,-2606,-938,-1842,1138,-138,272,1366,827,-1366,271,-1652,-955,69,1037,-1365,386,715,2686,-9759,2124,-2964,3823,-9401,2997,-1995,719,-2299,-2529,3054,-4458,3047,-7993,1400,727,-795,3355,10,-4926,-689,-1654,-1230,-203,-2063,-4511,-9066,79,-2434,1687,-3295,3024,-1836,1565,-5458,2168,3,-1926,1327,2811,-124,1475,-4537,-1952,-3495,-618,5303,-5721,389,-720,1464,-1062,-222,-2119,-1649,-3212,-6529,-1527,1350,-1184,5026,2425,5153,-909,5588,2253,3542,-580,3670,-2757,4405,1099,882,1577,5999,488,6241,-1324,4646,2278,5614,-1903,3590,-3921,2759,1362,-31,-1840,1403,29,4337,2019,2726,846,4299,-1596,3509,4723,1578,228,-1493,1914,2,2320,1491,-1733,162,-163,1127,3068,487,-654,1387,-1349,-1481,1041,2506,-4257,3490,2465,0],[-61055,534952,-893,-341,1328,-937,-1562,-202,1212,-617,1035,-3281,-3726,-6130,-1304,199,1235,-416,31,-1427,-3941,813,-1681,-1366,-653,1645,-198,-1508,-5828,-374,101,-1098,-2599,-111,-1708,-1562,-4088,606,1320,-1185,-2610,-596,267,-956,-2259,342,614,-684,-6530,-1026,217,685,-1158,170,-3769,-1138,2743,1651,-3016,-614,3889,1346,-1016,776,-6026,-1713,5821,2874,-5549,-1365,-586,979,-1947,71,1348,625,-121,798,5080,1635,-6784,-546,-131,915,3899,1207,3221,-614,-1317,249,349,1021,-1154,369,3153,615,-137,968,8971,1026,-2096,207,182,815,-3432,-1844,-2949,752,-3556,-1093,4377,1958,1445,1810,-1236,68,2055,2064,1993,-282,-553,409,1918,-137,416,752,-7175,153,595,1492,-2539,-838,-956,223,1031,956,-3773,-68,1644,688,-1682,740,4835,427,-2116,479,0,1160,3420,342,62,688,-3836,143,279,744,1284,-377,-1114,1092,650,868,-1368,-335,623,398,-1025,999,-1065,-1224,23,1392,1173,688,1167,-409,-962,-205,674,-381,1449,512,-810,658,605,167,5171,-342,1272,-1582,899,1438,5401,-817,-1098,478,1507,210,-489,501,-1447,326,4537,1426,-608,218,1502,1229,-3358,-820,379,767,-3791,507,3896,706,-1502,553,677,341,1650,-205,-1309,1714,1366,314,415,1262,3017,614,1204,-829,577,1171,962,-1570,74,1084,-931,111,1442,542,1182,-1566,-1357,-1582,2053,981,-681,2342,2676,-63,-1277,1024,4448,-1473,-3171,-1884,2030,-20,911,1459,4645,525,4509,-686,610,-1967,2964,-1887,-2176,-1875,3327,745,1439,-1949,-850,-1471,-422,1738,-1440,658,764,-1366,-833,-893,1292,319,2,-1080,-2825,-452,-318,-1258,-1467,-683,-2232,683,1202,-1263,-2164,376,-131,-1167,1298,-342,68,-1943,1519,-1028,-210,-728],[-1309619,555851,-98,-1999,-2203,-1995,-1194,499,1014,1707,-883,-1297,-1649,168,1925,1539,-801,1983,254,-1988,-1367,-1149,408,1986,-852,-311,-200,-2000,-2937,1644,2004,1315,-671,886,1695,452,-1918,106,2265,433,-2050,490,2173,0,-1084,752,2985,580,3116,-2641,68,-1160],[-33235,563659,4385,921,3082,-1741,-715,-552,-3160,-231,-3784,-1784,-4948,792,7593,-1596,4431,1113,4971,-1435,3215,-2817,1857,-478,1129,-4280,3457,-4559,-315,-755,6407,-1483,1925,-2297,2950,-1356,-1440,-893,3507,-4494,-3916,1620,-4661,-348,4471,65,4989,-2876,1371,-2738,-3463,-2592,3742,-1181,1358,1869,4458,191,7309,-2434,742,-2451,-1889,-4044,-2500,-1414,-1744,884,1131,-721,-2019,-30,2129,-68,-824,-689,768,-329,-2110,-695,-856,683,-2812,-1236,2314,236,-55,-1553,-5400,-1352,3103,239,-1183,-834,4007,-444,4466,429,-393,-2404,-3176,-873,-871,-1462,-2173,127,-4915,-1835,-5407,839,-5202,-1013,-1493,1132,-1436,-622,-819,627,136,-623,-3153,1368,1491,-1180,-2439,-812,-4778,209,738,-1377,-4331,434,-551,-1179,-4114,2061,-5034,-1167,-962,614,-919,-2464,688,-273,-1731,-1838,-3938,794,-1462,1590,-893,-620,961,-751,-5005,212,-3081,-1994,-506,517,-730,-995,695,-357,-1347,-1015,-2836,1713,-2303,-781,205,1092,3698,921,2992,2844,1708,-239,-757,751,3432,1855,509,2403,3184,614,-205,1160,12067,0,471,1918,5939,3777,-9086,-3777,-2680,209,-2975,2187,-4350,-682,2194,1204,-2448,15,-498,1115,-5759,-1925,-1787,819,2749,354,205,819,-1639,-888,-2613,268,1361,951,-1755,881,9731,2994,3685,3330,-1782,546,1372,1304,-1607,778,714,1146,-6852,-1372,5848,4281,3467,715,-471,485,5481,142,2425,-1171,-986,1581,1281,420,1768,-1464,1817,634,-2252,-18,-1769,2081,2029,1773,-1502,341,-74,1367,1986,614,-602,667,1222,909,0,1235,-1432,-936,-1100,670,-962,-1583,-956,483,336,1509,-994,-711,-3274,3210,2463,3705,3416,987,-5242,133,-112,-1118,-2353,26,-1947,-1180,-3912,1391,205,-2272,-4767,1862,-957,-615,957,-1718,-850,198,-2267,3559,1752,-884,-122,2209,3900,3544,-3027,2130,340,2111,4048,86,-3426,1502,454,-864,-727,-41,961,2185,-962,-939,-688,553,-485,-2880,-1546,1300,371,-1086,-942,680,-204,-1378,-956,212,-416,1439,2887,2404,-3948,-2094,1266,-2446,-1723,-1384,-945,-2172,595,-688,-2472,-573,914,3732,2259,1713,-2054,-485,894,1372,-1254,-185,1254,1215,-1365,-949,1759,1437,220,1021,-962,-484,1130,1204,-994,-106,196,783,5080,2370,-1365,-1030,-2539,75,2129,955,-1718,-204,961,1166,3222,547,-2427,6,1186,1018,-5544,-3215,-3341,1454,4645,532,-6908,331,4778,563,-945,440,1908,441,-2607,211,894,1030,3084,69,-2529,718,3758,306,-2805,515,1027,1089,1710,-369,-947,478,612,416,-2886,-211,2812,1235,-3597,-668,-314,2244,3265,-378,-2932,1011,1318,671,-1297,341,-74,894,1126,359,928,-986,-68,1583,3910,-819,-1446,962,2954,-1099,-3762,2512,2049,635,-1500,1135,4585,-384,-2396,1309,1570,342,-894,1175,1174,1227,1701,-1037,416,826,1165,-513,-1010,-1079,2855,1176,-199,-1161,4664,1457,9761,529,-769,-2788,-9546,-4051,751,-963,-3831,404,6130,-526,-2089,-1597,-3065,-158,-1337,-1027,4192,1110,-2533,-1364,678,-605,7856,2317,14115,-205,2384,-2292,-2210,-1543,-2061,-4048,-3282,-3230,-2131,-1219,-5958,-1037],[-145636,663845,-4270,-987,385,-925,-2273,-820,5625,-1136,-2272,-2625,5146,472,-656,-609,1208,-490,-2881,-1713,3148,1638,6380,-1508,-614,-1366,-1645,-136,1057,-369,-2769,-451,4387,-210,-4661,-609,4075,0,-1201,-552,1201,-410,1064,683,-651,-1645,-6481,274,5152,-955,-3364,-70,2669,-552,-1787,-416,1272,-372,-4314,-993,-2433,1030,2396,-1509,-2192,69,843,-480,-1224,-547,1854,500,-1947,-1972,-1722,233,-2163,-1669,-2971,31,-2470,1297,1099,-608,-342,-627,-5943,-1296,-8041,-3428,-1338,647,-369,-789,-21,1328,-372,-1225,-7148,-923,962,410,-900,347,-2526,-1047,1707,-51,-1719,-484,1104,-131,-1068,-874,-2304,-497,765,614,-1979,143,1331,-846,-5483,-672,-14537,1477,-3650,1679,2396,206,-1000,1033,-1664,-1220,-1929,602,1645,-68,-1099,136,302,822,-1326,-822,-3501,944,-266,565,1501,136,-1916,77,-623,-350,894,-347,-1576,-341,-13243,-374,-394,789,956,581,-950,255,279,1112,1836,-1065,4778,717,1257,728,-1303,341,3426,336,-2259,422,1741,1114,3125,189,-6580,-491,2403,758,-1856,143,702,986,2724,1068,2060,-410,-1855,471,1713,348,-5279,-848,-1260,-1069,-2777,2060,2538,745,-2134,-639,824,776,-1167,136,280,552,-11468,-29,-2784,-939,-2264,1652,7969,352,945,938,818,-55,-758,-615,553,-347,3898,1576,1378,-956,343,718,7192,-171,601,1729,-2677,-931,-5187,710,8572,2675,-2811,-136,-1378,887,-1396,-948,-1334,580,2804,1050,-3718,-887,-673,1260,-1103,-1059,-1032,1017,279,-1280,-2219,1086,-2296,-340,-484,-889,-6661,-829,-6424,1034,2365,1304,4966,-1031,-2800,1161,2800,-410,-2738,956,-122,988,4647,-988,663,-923,2763,656,-2537,434,3494,597,-5394,-80,-1374,1012,6568,-324,-6033,1682,617,652,3765,-888,-2948,1297,2744,-199,-2055,472,1394,594,4337,-955,508,-750,-820,-670,1297,826,888,-274,-1025,-751,1198,578,38,-925,1366,1438,1053,-828,-708,-1394,1309,1421,857,-1299,709,737,-1235,1098,1030,682,-5964,1366,6101,410,-3426,204,1024,758,-5316,-436,1145,640,-1105,410,1850,342,5193,-23,2287,-1275,-144,-688,4668,-826,819,-1639,1192,757,140,-719,2042,-167,-2759,-485,3048,-245,-261,-1270,-1490,-403,1447,-279,-2471,-478,-1986,757,1679,-1272,1956,-43,-687,-746,1621,393,-1559,-1554,2647,-83,1222,-2720,-90,2793,1838,-1020,-722,1633,692,946,2427,925,289,-1383,1708,-607,479,541,-1031,279,1434,-484,1174,1365,-1376,4258,3157,404,2122,-2260,4236,-1763,570,1077,-1117,1236,730,1064,3800,38,-108,942,2417,388,2825,-1206,45,-1086,3218,-1065,1546,-2225,-40,1854,-2294,1845,0,1645,3842,-273,3631,-2402,546,757,-1161,62,1980,-335,2676,2607,2228,-1102,3259,-134,-894,684,1549,332,-929,-332,1980,-212,-1170,3622,5204,296,1317,-417,-465,-711,2310,-279,-684,-1064,756,-553,3191,-842,491,1115,4059,1238,3618,-8],[-1800000,689824,4772,-179,2033,-1525,4747,-596,3599,-1609,-2397,842,247,-1325,6785,-1272,709,-783,-1232,-784,3690,853,-6704,2128,8828,-2657,-2733,-291,1309,-673,2966,493,1646,-459,-856,124,404,-715,6542,-1293,-2248,-317,2499,-835,3306,67,-3245,1012,6126,-1520,-1952,-445,462,-792,-2570,-177,1209,-644,4808,-756,531,491,-3401,1086,1880,857,5585,-1544,1387,-1587,-997,327,541,-975,-1945,-773,3436,164,544,505,-1109,564,3234,-1779,-1039,-277,-473,-2381,2076,-1209,-629,-171,751,-1670,-2835,-670,5356,-1339,463,-1940,-741,-578,2975,1197,-396,732,1897,-4,867,-1314,-897,-354,196,-862,3082,2199,-5729,1268,3334,1017,-956,2935,-5858,1003,9655,542,1829,-861,3923,147,-2009,78,1288,-524,-1516,-183,-75,-1592,2159,246,-1399,642,1525,822,2917,-991,4198,392,-6238,1060,12678,-884,885,-1207,2766,-582,-100,-971,9782,-3583,-2405,-817,3514,556,1681,-974,-2322,-72,3863,-20,3107,-1155,-9649,-2070,904,-312,-553,-689,824,-904,-994,-662,-8751,2280,1994,-1770,2821,-635,-569,-1251,-9955,74,2906,253,-5165,455,541,356,-845,854,-5691,337,4699,-1181,700,-1165,-689,-331,2952,514,-951,-2412,-5135,52,5005,-307,-253,-1171,1467,-239,-10840,-3113,3584,388,504,-699,-2876,-738,1983,-108,-1226,-878,5021,-27,2449,-1511,-3699,-369,-2932,1243,-1298,-331,2248,-237,-339,-1175,-2841,-794,-2620,445,1046,1605,-1508,1706,293,-2216,-2502,-628,-3539,801,-3166,2539,-3464,591,603,921,-612,805,-699,-907,-2288,543,-359,-952,-4237,50,431,752,-4963,1527,1297,1476,-1738,2562,-1353,491,-9325,1560,-4393,-1674,-10452,320,-712,503,1081,1899,-2040,166,-3502,3198,2941,-367,19,893,1867,382,186,2427,-3080,-2156,-3326,755,-466,1717,-72,-1249,-2525,546,1720,-1989,-3226,-339,-1184,726,-1357,-2371,620,-1270,4897,-1895,165,-981,-2385,-1365,-252,-1603,-1389,-941,-3369,-751,0,39162],[-1008722,698078,-921,-1433,-3305,60,-1626,2357,-2161,-2595,-5515,2738,-1109,-1535,-3367,24,1854,-787,-224,-1265,-2742,-273,-7058,1576,-205,-750,2893,-640,952,-1156,404,834,685,-411,-68,-2019,-1849,-792,249,-852,3406,2688,5603,1189,3435,-830,-2341,-681,1354,-645,-1837,-589,4499,-353,-505,-1978,-9270,-965,351,-598,-2519,-410,-11338,598,-1645,894,-3294,-834,-5294,319,-1548,583,3368,1314,-14711,1020,1379,1000,-433,1132,-2664,1023,-3795,-1409,260,-1471,-3974,-1900,-12047,-786,-4891,-2202,-13475,-1504,-9863,110,1114,-677,-19930,-653,1924,552,-6165,3058,962,1498,-659,646,881,143,-1434,1508,1520,-42,-7137,930,-17200,165,-6579,1616,366,1022,-3095,286,464,616,-3768,1018,-2060,2334,4769,1397,13280,1189,14524,677,16338,-1153,4133,769,-1233,320,7359,-378,794,189,-1440,218,740,402,-24728,3638,-15723,-1372,-20247,274,-6894,2720,-1117,1438,5885,1482,20334,1973,-4257,768,11335,805,-7668,232,-15666,-1610,-1747,1167,-576,-510,1395,-316,-683,-471,-6107,48,-1463,909,6362,888,-2972,630,2740,467,-7336,-889,-324,736,-3717,98,-556,-799,-1623,438,-867,1476,616,1445,3978,2234,5504,849,-467,1112,-4189,903,4036,2067,8205,2824,27850,4668,3192,-489,3067,-1956,-984,-2515,757,-795,-3556,-535,887,-662,-3100,-1184,10492,1320,-1508,-899,2198,721,-1642,923,2131,1341,5320,931,16393,-2806,-697,-1581,-5982,-1983,2287,-82,-945,-1524,3350,1396,-1713,348,2944,892,898,-73,-1713,-1092,3488,-689,-584,1230,3822,1705,2186,-205,-1082,-640,2594,-670,-2001,771,1539,551,6002,-1233,-4791,1228,4717,-546,-5066,1713,5209,410,-4811,223,838,398,-596,455,-2987,250,-2067,1521,11131,-854,-1297,-348,3481,-1292,4582,-782,-1012,-1005,4138,-77,-297,-2046,1229,-2123,1378,0,615,-2128,1494,271,-1028,-815,1240,-1274,-757,-311,5050,-1048,-601,1162,5495,717,-2209,642,2209,314,-5276,2396,-857,1545,1471,69,-1541,1321,859,286,-1992,547,1098,552,-1378,472,-1229,3643,-986,581,781,96,-1417,813,4304,558,-2508,792,1055,444,-744,410,10144,-1762,618,191,-763,887,2143,298,6394,-2284,3839,-272,4829,-2676,178,-626,-1612,490,2209,-1244,-291,-954,1229,-750,-1092,-274,3388,-2631,-583,-1205,6593,-4958,-423,-665,1263,-1605,-2057,-26,465,-985,-2073,-1294,566,-465,10194,-4677,6440,-1064,-1974,770,-360,849,743,165,2272,-809,86,-803,6589,-1829,5972,-561,-525,-729,1181,-915,5071,733,1501,-3784],[514095,718061,2005,2856,2557,670,5027,-834,0,871,1217,18,-736,1251,1711,-251,967,584,-1036,515,2875,-274,-1782,205,-59,797,1362,35,-1317,390,4135,1113,-3781,-417,878,549,-569,245,4632,100,-8428,820,2414,1328,7653,254,-2401,739,2401,490,-2601,894,2006,1200,16123,2045,15004,-1953,1468,-1005,-7736,-635,5787,24,791,-160,-890,-458,-7607,-430,6353,87,-319,-1458,-7392,-208,4654,-1369,-3296,279,1070,-585,-1053,-961,-3511,448,2690,-1145,-4205,-221,3501,-142,-887,-1335,1980,-1030,-2322,-1341,1098,-68,-621,-1161,-1651,-137,2810,-310,1657,-2870,4336,-3520,9330,-3892,6000,-1399,-2061,137,1067,-388,-868,-984,-7120,962,5552,-1379,-7104,776,-918,528,586,589,-3280,-124,982,-390,-1231,68,1026,-279,-638,-284,4166,-631,-1406,-451,-7056,1502,2395,-1098,-3287,261,-1164,365,1887,-142,-535,739,-3332,428,-552,-478,1229,-485,-2225,244,456,-721,-1330,-533,-6492,2723,547,-484,-893,-410,2886,-881,-4804,1291,-7473,280,-2396,614,4047,-205,198,1229,-2229,1256,7423,285,-2518,377,1719,491,-996,273,-2686,-817,-3450,1090,5003,1979,-5379,-1504,-1616,1442,1924,895,-3311,-1231,-834,772,-1473,-1056,-2724,747,-627,1661,-1788,-999,479,-584,-1475,1115,-1269,-425,1372,-690,-4388,-205,-3079,1099,-1229,2402],[-729490,667346,-568,831,2023,2253,4526,765,1576,1562,-1765,551,-1382,1715,819,410,-559,743,-1810,672,548,1015,-3358,1460,-506,3036,-5003,410,2158,1228,-3400,-1501,-688,273,1036,273,-2601,454,-1030,639,2088,1057,-784,519,955,447,-1030,37,689,677,-4320,422,3024,-1745,-3348,-391,-5008,2197,1463,1064,-4082,-306,2979,685,-3593,271,4040,1167,-1690,597,-2425,-740,-644,-1163,-3704,1290,-1201,-1362,-10185,-2034,-482,834,1394,1156,-1108,355,65,990,10171,721,191,1477,-7894,1696,-2383,1407,1600,1116,2877,103,-4402,208,1051,-208,-1860,-1029,-4999,817,4081,758,-1064,546,1245,590,-5361,59,3364,1002,-6579,-1173,1918,-341,-1719,-478,-895,4582,-7044,147,-1310,963,1509,266,-1933,-244,-1630,1417,-3290,205,1919,1242,1644,-491,-1225,840,-3156,-39,1523,-132,-2102,-1978,-1334,279,1161,1098,-3606,-1472,6659,-1092,2603,-2883,-1348,-1343,-8810,-309,-2252,1345,-18259,1509,9538,-3408,-1730,-782,-6164,2546,-14803,3426,13093,-3604,-3,-723,-2864,-53,-1131,-882,-9132,2245,-6212,-641,-10220,602,-1390,294,221,827,-9887,-189,5658,-1036,-5483,-10,-7670,2413,-409,1303,2938,1106,-739,492,-2683,-2015,-2443,105,1419,516,-2330,855,-2741,-786,2389,-196,354,-841,-8053,416,1678,-478,-2406,-462,-4104,940,3589,-32,-10032,2161,-5419,3631,2607,546,-3693,1304,16647,-1577,8907,615,-7467,1440,-1151,1340,-2170,-651,-17720,1296,-1918,2574,2470,1679,-3207,1643,1261,1427,4143,908,-3228,274,-497,1439,1176,693,-799,230,1255,-17,-1002,248,1526,1721,2668,477,-1099,1235,3016,-342,-1370,727,1156,898,-627,595,1458,331,-970,392,1644,1337,2608,308,-1645,347,4320,341,-2402,479,1719,893,9230,2937,6304,860,20284,93,2280,-1016,-11526,-4080,-7072,-5715,4955,-3084,-1905,-1457,243,-2710,9113,-4914,5493,-911,1100,-1367,-3556,127,-2599,-555,469,-468,-5391,-161,-8783,-1904,18510,2057,1158,-365,-209,-872,-2675,136,1855,-74,-83,-1547,1688,39,21,2570,1323,384,-1339,644,374,1200,2330,654,-941,1927,-6355,26,-3255,1234,1456,230,-1177,869,-4951,1129,5528,653,-447,477,1440,69,-1099,409,-341,615,1236,-199,-575,493,6144,-466,6554,-2812,421,861,-7747,2675,5071,894,-4326,-143,846,945,-3518,-1078,-3826,1095,-1037,820,1446,341,-2328,590,243,2551,3642,695,13650,-2049,-11651,2749,-4176,-73,720,861,18260,-1271,-15205,2243,447,1127,3162,691,4546,-1596,-3154,1638,4758,826,4012,-416,1758,-1346,-600,1546,-3423,488,3663,902,8101,1416,13027,-205,2993,-1765,415,-2751,5679,-1045,698,-653,-904,-1669,3948,-1901,-11371,-4935,8764,2533,-62,-1161,-4594,-1781,4049,-1211,-4594,112,2259,-757,-1849,-1297,5886,1620,-862,1306,2448,289,-689,478,618,425,5688,-1723,-4934,1987,3510,1801,2250,-1659,-1742,-1181,2224,527,952,-791,-956,961,2144,1102,3744,-1192,-817,-2101,-1918,-967,7262,-1018,-4099,1396,840,1586,3259,-724,2955,-2765,3004,-524,-3902,1458,1452,552,4060,-2207,512,606,-11787,4184,1242,546,-635,464,2777,142,1091,-1665,-433,1394,621,102,7174,-1124,304,-1163,714,830,5922,-488,-12297,2031,-3050,880,-270,850,9581,2452,7119,-123,7196,-1524,665,-1114,1631,1125,7415,-946,2567,-2402,-3043,-1289,-8224,-526,-3166,-2244,3799,2079,3474,649,4354,-550,-3631,-652,-2191,-2463,-2954,-615,2948,301,2545,2571,3546,407,1328,1040,8893,-968,559,-642,-1344,-1447,-11254,-1307,4380,-301,-4549,-1425,7546,1492,-4936,-1760,2900,309,-844,-673,2234,-611,-3721,-2112,4458,2065,-1115,1239,2198,1485,4144,753,-1412,-1291,1035,-702,-708,823,2208,1333,2745,240,1133,-447,-3880,-2717,-3217,-467,2879,273,-2123,-2396,2394,1235,1367,2090,3024,232,-751,-1980,1774,814,826,-547,-5019,-3339,1866,328,2533,2607,1259,-64,2651,-699,-2265,-472,-137,-1235,-1645,-682,757,-485,2099,2442,1736,269,8,1535,2395,279,-825,751,1986,348,896,1196,10051,-1600,4272,-2346,-3534,-2048,-5746,191,-3112,-2061,-4198,-607,6107,217,-4053,-2265,9801,2600,4162,-160,-1146,508,1380,1297,5131,410,1167,-1644,-2843,-1899,-4067,-1425,-3642,313,-1716,-1643,-2194,-275,2376,41,-939,-1318,3088,2853,3460,-439,-1542,-2168,485,-484,-2676,-2458,2942,1980,2627,4116,10703,2462,1078,-651,-6415,-1796,476,-1077,-733,-498,1649,256,-841,1114,3527,-181,5674,1947,11112,-2070,818,-667,-1781,-1446,-1327,940,-1287,-1447,-10883,-1556,-3716,-1462,2290,387,1187,-761,-6406,-1377,7143,1275,-433,954,1186,713,10049,627,347,-553,-1470,-1058,-6176,-2120,-3800,31,-1938,-2145,2351,1866,3563,-205,2877,1366,4537,224,843,1105,3738,732,-1576,621,2941,1364,6434,-2534,1859,-1233,1098,-2197,-8976,474,-3361,-1430,-16680,-1070,14297,649,5824,-1290,7775,23,4396,-1243,1340,-1402,-1279,-667,-7276,277,-15040,1986,-2216,-945,2826,740,8700,-1192,-8816,38,4571,-224,-5629,-874,1451,-82,-935,-1371,1542,1232,4907,880,6689,-1560,-8467,-395,5109,-362,-484,-410,897,-510,-4938,436,7194,-1155,-15287,988,1514,-516,-2328,-137,13358,-1303,-8566,-820,9709,-452,-250,-1602,994,1504,1949,145,1718,-346,-1377,-370,237,-1090,577,1082,3069,-14,512,-632,-1509,-142,2167,-2,-44,691,4655,-416,-7395,-438,-4657,-1293,8363,589,-2065,-298,-1461,-1426,-2170,129,2224,-383,3144,1673,2771,-467,-1832,-2127,2782,1088,-455,-1565,1573,1594,2679,-193,-1645,-515,2948,-614,-2304,-1471,-3320,100,3569,-976,1093,1795,3236,814,276,1224,734,-838,-1775,-1200,881,-614,-676,-2630,525,1807,1887,804,-390,772,3577,237,-1626,-2091,2533,-1916,-192,1208,-1691,743,1301,1208,3944,1434,2753,-565,-3169,-664,1235,-205,-1657,-472,-403,-701,1371,-35,-1828,-1493,2816,1506,971,-114,-103,-887,677,1302,2552,-179,1089,-904,-2468,-494,3290,684,1051,-809,-778,-290,2088,-74,343,-813,-4014,-554,4463,-273,555,-928,-630,-300,962,-242,-8913,447,5692,-553,-5422,-979,8097,774,-6461,-1354,-913,-1314,2039,1297,9290,1055,1116,-674,-3153,-2163,6076,3772,1867,-1157,-3039,-1111,440,-1367,-5829,-1570,2917,11,855,926,140,-2030,794,1829,4838,784,426,-1676,-789,-1632,1514,1497,31,1551,1919,-46,2438,-2108,-1136,2005,3350,1316,859,-230,-1018,-1174,3523,318,-2460,-791,3940,-5,-1241,-409,4533,-1765,-1618,-1077,-5611,1524,-1891,-668,3669,-35,2395,-1507,-4078,-656,4252,69,1024,-478,-1024,-273,-3700,-546,-6921,1508,-653,-393,3732,-979,-3455,-835,-2299,1176,1952,-1391,5931,-533,-484,-409,1440,-280,-1031,-198,1592,-363,-3646,-389,-7467,1434,6366,-1456,1374,-1560,-3531,-119,-2262,973,2990,-1455,-2746,61,2484,-938,-592,-861,-1625,216,-1124,1502,-276,-1706,-2365,437,-3139,3028,1634,-2640,-3747,68,3548,-458,0,-952,-2538,107,3290,-1167,-3637,347,2675,-689,-1366,-130,1844,-825,-1161,-614,1426,-314,-2046,-171,1781,-478,-1952,-2464,-1201,199,424,845,-2131,-163,1707,553,-2159,26,619,1414,-3006,-1336,-1686,516,1993,962,-2953,-208,361,1162,-704,-72,1712,1440,-2087,-1128,-1110,-2263,-598,992,-1139,-332,819,949,-2600,547,2265,347,-2327,0,5065,1372,-6016,-1113,-1594,1181,4593,1713,-2810,-1108,-3496,352,5487,1445,-3918,-710,-2698,226,688,1084,-1204,-326,1696,1662,5982,529,-1167,614,1371,1890,3632,1257,-3563,-677,-2533,-2067,-9358,-1222,-610,990,3212,1201,1617,2190,-2044,-2004,-3300,-739,-2454,1061,1077,659,-3712,-708,490,1316,-1024,211,1310,429,-3228,-292,888,751,-1081,-182,-763,1007,1366,484,-3353,546,1776,-757,-2467,-828,-3984,1373,-2183,-545,4599,-438,1306,-1577,-2547,643,2643,-1300,-2529,-63,-2305,1500,-3631,620,2291,-1430,105,-1108,5896,-2123,-1509,-409,1271,-853,-5588,503,414,-681,-2183,48,-1106,983,608,819,-3011,1440,-1255,-406,-1143,1163,169,-902,-3531,-196,8224,-1174,-552,-950,-1291,267,956,-409,-2319,731,1568,-868,-1213,-402,1756,138,-543,-623,1088,-315,-1231,-368,3911,199,-1441,-751,894,-956,-1917,-758,1098,-68,-825,-751,2979,1509,4624,68,-683,-683,819,-416,-1992,-341,3988,-771,-3572,-731,2948,-348,104,-1128,1746,378,-242,-1311,-1471,-478,3836,1236,-1918,-1366,1576,199,158,-1010,-909,-226,1093,-272,198,-1496,695,124,-465,2630,5326,-1736,-407,-896,-1512,-66,1310,-131,-75,-689,1993,1652,-227,-1382,841,481,1499,-1301,-1447,2471,2629,-545,-211,-1376,637,810,866,-605,-1924,-1229,455,-999,5925,249,-614,-348,965,-509,-1859,-453,868,-365,-486,-470,-4309,87,3956,-903,-1332,-677,1440,273,1371,-689,-819,-335,1434,-74,-1605,-408,5782,-449,-3562,-1546,4691,-1593,-645,-666,792,-1804,-1276,-39,1129,-415,109,-623,-1164,70,910,-662,-1803,258,-2256,3517,-3597,1800,3182,-2190,-1649,-1625,1024,75,-745,-348,1747,-441,444,-1204,-2470,484,1713,-599,-820,-500,3085,-757,-1166,-62,1029,-409,-825,-820,2197,-620,-2593,-417,-3849,1373,3325,-3757,-2715,-522,-542,1194,-894,-137,1099,956,-1304,68,1236,485,-758,825,-713,-887,-2052,-41,-1486,997,282,1303,-640,-1819,-1753,643,1292,959,-1951,-472,-2280,1453,1535,-1799,-3145,559,-2700,2739,447,932,-950,-806,1378,-819,410,-1304,-1242,205,1403,-981,-1313,246,-1319,2461,-273,-1241,-1856,887,459,1565,-384,-1081,-1887,7,-7231,4791,2265,-3979,-5328,2269,-584,1025,19,-624,-2418,1094,-4642,146,1296,-1508,4190,-1650,2146,-2456,3124,-561,-683,-677,3744,216,-1621,-1383,2365,862,-1198,-1271,2329,615,1786,-894,-1235,-342,1707,211,-472,-621,1229,144,689,-1372,1434,62,-962,-410,2465,267,2794,-1788,-319,-813,1540,279,211,-711,-1368,-439,1301,-660,-195,613,1387,175,693,-1014,-1098,187,3351,-621,-1100,-1294,-1643,413,2539,-2197,-3241,-388,-10633,2819,-12159,1097,-4735,1301,-2611,1138,72,1301,-962,-900,-2095,1240,1966,1093,-3086,-211,-1365,833,744,-963,-1781,683,-3013,-471,-8016,2047,957,740,-1959,-480,3193,1453,-1037,425,-3106,-1654,-4764,1707,-485,547,1133,313,-1200,-34,74,1422,-3810,456,5278,-214,3876,1756,-3350,-210,743,489,-956,240,478,579,-1201,-546,-2673,1619,-856,-656,1639,67,-853,-1057,-2708,1254,-132,-1028,-1038,13,-470,818,2743,1503,-1515,484,-1364,-1769,-2880,739,750,1713,-720,562,-710,-1140,-1996,851,282,1106,-1726,177,-263,982,-2818,0,1207,888,-2163,348,3147,1849,-1359,757,-109,-1275,-1502,-302,370,950,-2192,627,-1055,-1241,-1698,677,1388,-1291,-1788,0,-341,-1509,-819,0,-962,410,949,503,-949,453,1303,-199,-826,956,1714,-266,-2123,545,1645,131,-472,1433,-1652,-471,-273,-962,-580,1005,-1201,-174,259,-889,-3139,1634,2218,965,-1597,680,-851,-1325,-2575,301,5202,-2402,-1776,-274,1406,-730,-1753,-839,-11390,2444,46,-908,1822,-717,-2886,273,1858,-1145,-9749,-671,219,-1138,-4442,1095,-2176,-600,-541,865,-6061,1006,-1712,1515,266,1196,-1434,74,2259,1092,-475,1583,8078,2259,-2014,1260,2225,553,-999,917,15937,-2408,3572,-1666,154,-932,-2426,-269,2892,-2240,847,292,-518,1744,-2259,-410,3091,728,639,1487,-1644,-981,-5860,3149,7559,-662,1092,464,-211,934,3899,437,1640,-1064,4328,2037,6440,-775,-2434,3150,-7544,3740,11275,5102,3957,758],[-1153236,735087,-38403,-8789,-1763,-2831,-4655,-1235,-4491,376,967,-1324,-2759,-1641,516,-2726,-2528,-2003,-7880,-1111,-2774,878,-10972,-3803,-4575,426,-6842,5229,-12928,2880,2734,253,-9187,-26,1360,608,-105,1229,1827,277,-1099,553,1888,472,521,1378,4860,1539,-1502,651,1571,683,-1679,1645,6374,656,-3839,1572,2160,795,2096,2587,3664,1112,-59,1131,3000,1128,-4394,1136,-2526,1950,-798,1909,-2101,835,31749,2073,20625,-3248,-2997,-1268,528,-690,2853,1908,3355,-170,752,-1186,-1201,-983,2374,254,1468,838,-781,773,1578,421,13089,117,20929,-7238],[569870,746905,-11543,1095,8458,1487,-3214,-78,-622,239,1257,725,-5506,-403,761,770,-2198,75,821,751,5479,341,895,-1234,4505,1627,-1631,666,3130,1015,6949,-702,-2403,1713,6639,792,-2392,506,540,429,14192,2655,9236,608,-2796,559,2254,560,5703,129,-3700,-1099,2663,-77,4111,1107,-2460,411,1771,1228,13056,-88,1212,-935,2758,930,1773,-638,7624,1428,3716,-369,13941,2621,5139,-415,-2454,1494,1355,566,16992,2740,8748,-467,5710,-2546,-2463,-1235,1507,-205,-7570,-2453,1066,-415,-45262,-6397,-2097,699,-2476,-1229,-16102,-2129,-2125,-1522,-2051,1044,-4638,-1818,-880,-1184,-1333,65,-204,837,-1551,-1070,-4887,-51,7602,-820,-4934,-688,1782,-615,-959,-438,-7676,501,3494,-1092,-1030,-1031,-6647,1508,1993,-957,-2061,63,1377,-335,-1302,-1205,546,-509,-9590,1372,4519,-1576,-682,-347,1575,-1503,-4358,-170,2298,-724,-2140,-616,-1459,628,-647,-905,1160,-515,-901,-217,-7112,1973,1236,-900,-2749,-137,6511,-1645,-1025,-204,1366,-888,-1973,-806,-3533,1195,-8397,431,7942,-610,2676,-1587,-2674,-1155,-6150,1268,1153,-654,-1036,-74,5071,-1502,-3454,-1425,-1592,468,-195,-1170,-6089,455,-2034,1584,690,-632,-625,-732,-10239,1364,-6501,-1201,-2169,464,3842,1030,-2137,272,11460,2123,-8196,-130,-2492,-1037,-6482,1696,11689,2003,-2129,485,4303,1541,8455,-671,-7885,1600,6591,141,-4742,807,1276,844,8916,397,-6231,350,-1571,472,298,879,14574,356],[-405244,825732,2968,-57,2220,-787,-492,-767,2507,-503,415,485,-1133,580,1168,341,-2504,611,1405,556,-531,635,-10545,918,-40864,1389,1980,-409,-1013,-274,-11285,38,-7979,1130,9111,-410,-7193,820,2709,593,29429,-1488,-20289,2232,26658,-369,-11508,1024,13352,792,9251,-866,-1908,-1025,2620,479,9792,-1535,12527,-247,8225,-2158,1377,854,-2659,28,-3564,1695,18276,59,-15112,582,19023,858,-18024,548,-1783,483,1646,551,-1420,1245,10260,-768,-2466,753,4743,732,11356,-1462,-2463,525,1606,369,-3660,450,1629,418,23757,649,5324,-1409,877,274,-2687,982,33644,142,49975,-3042,-3700,-820,-61421,-1546,-12781,986,9493,-1214,-30789,-1180,2712,-273,-2286,-1423,5758,1543,9267,147,2086,-500,-689,-751,2819,1509,17761,492,1610,-629,15687,1945,19541,-783,29214,1200,3805,-553,-1389,-346,2261,-797,-3956,-1454,-7234,-785,19396,1420,927,-235,-1849,-205,1440,-745,-1440,-348,6411,891,20447,-2259,-10978,-2863,-14494,-611,-59656,-1396,-17298,808,16389,-1347,-28465,-2483,-188,-764,1414,-837,5192,43,4677,1535,18918,1134,2387,-582,5111,1099,12766,625,31421,-749,-863,-2063,-19976,-2400,3166,-1135,26209,3183,3624,-272,962,737,-44,1725,1167,573,18678,543,2369,-1188,661,-1913,-2322,-2490,-20100,-6212,404,-732,-6383,-2395,7714,1444,1792,964,-578,560,2244,511,17962,3042,11001,3072,-1994,444,3424,1082,7243,-852,-2954,-689,-1813,-1667,9368,1310,13770,-923,-734,676,4075,557,-2072,480,5586,454,-787,545,548,649,11952,893,27199,-1426,11933,-2202,-19778,-4561,-11981,-293,4205,-1044,-686,-666,-12196,-1712,-18195,739,-10824,-1642,-11494,1073,-13737,-1080,4656,-223,271,-745,8647,1742,14329,-1430,11589,919,11410,-1643,-6201,-935,478,-644,-1198,-422,-4434,-277,-25837,686,-6968,-1559,2047,-211,-2618,-592,1513,-343,-3408,-1412,3164,-275,1345,-1416,4812,943,2779,-652,-3581,-3226,998,-711,-1375,-1349,2826,1108,443,1010,358,-1187,3621,-479,-1224,-186,460,-575,-9233,-1170,1128,-1344,-1156,-607,-10895,-580,1288,-636,-3658,-824,3596,-403,-4468,-2926,550,-1156,-1264,-401,441,-675,-3077,-787,726,-996,-2574,-481,-1525,-1712,5205,-166,-1156,-1094,2697,1213,-1162,381,350,642,4365,1969,18106,-2900,1321,-838,-3633,-735,-7342,1750,-7293,-479,5432,-1345,-6410,-99,7395,-935,-3225,-535,7746,-210,4531,-1518,2119,-26,-198,1317,5464,-374,2773,-1808,-71,-1796,-2453,-1797,-20022,2048,-2783,-756,-9384,207,9528,-484,-5084,-344,908,-277,-4287,-1339,-5726,2103,-2737,-211,1639,-825,-4382,-547,2569,-444,1644,-1390,-166,736,1945,572,3398,-572,-2811,-336,4115,-279,-3637,-615,3156,341,-692,-620,-7119,137,9186,-83,-667,-2054,5316,469,4654,-1605,2341,120,-6034,1812,5353,-937,5514,344,2671,-1219,-446,-745,-5542,-693,-17145,4,20489,-587,5897,-2014,-2670,-484,2161,-1242,543,-1487,-604,-1588,-1863,-1102,-4140,435,-484,397,1030,540,-1922,566,-5735,-366,-9554,2932,-5940,768,8552,-2112,-10535,512,10322,-777,9120,-2895,-6648,-204,-5787,-1366,-6496,1693,6412,-1944,6531,1307,4394,-165,-876,-2337,1545,-1059,-4861,-805,8935,252,4839,-920,3156,1019,1332,-405,-1167,-882,4115,-763,-3910,-2150,-2607,-308,-5742,412,-1722,1686,-12560,-16,-4853,1474,3454,-1789,-7022,-1016,4325,-620,-3010,-888,1635,-503,-3010,-419,4883,-720,1760,-1511,-144,-1959,1244,450,-2123,2812,1303,751,14887,-1669,-17,-955,-2228,-617,-1,-1724,1381,-386,-1608,-689,-9999,414,-770,-332,478,-621,-7417,-1447,-11358,1857,-5186,1525,-643,1081,5160,140,8546,-1620,4872,792,-6245,-603,-12605,2527,-2806,-416,-1310,-1230,962,-961,-815,-182,-4846,711,-571,1047,-6921,2403,1398,-1463,8493,-3137,-5906,-240,-4127,-2013,-4457,-313,-11818,2572,-1267,-546,10621,-2055,-3164,-1033,-10125,-3,3223,-237,398,-1072,-1193,-778,1555,426,675,1589,6084,-240,2072,935,13919,-1128,683,-581,-1513,-860,-9470,-1574,-13050,640,9906,-751,-3836,-546,4736,137,-1620,-1534,2914,1489,9214,853,5394,-1248,-74,-994,1229,-348,-5310,-1160,-7774,-137,6208,-319,-2373,-2630,3452,2378,6346,580,7852,-1789,499,-625,-962,-713,1872,457,10952,-2410,-5981,-2835,7074,1646,-2391,-1281,594,-943,3811,1824,3199,-130,-3222,-1087,684,-446,-3591,-380,307,-2879,1213,55,494,1453,1736,758,3678,171,-1094,-594,2060,-472,-1882,-528,2497,-228,-3569,-553,2249,-160,774,-660,-517,-506,-1339,575,1310,-757,-6177,-602,6366,194,190,-615,-3123,-486,4177,-130,-1719,-1555,-1843,121,2894,-118,-1529,-646,2464,-266,-2185,0,1850,-348,-1919,-845,2943,-452,-4633,-1546,-828,1092,-3583,-508,-980,4067,-1694,-1324,825,-1514,-665,-1261,-7128,-49,-7209,2491,-1412,1716,119,1510,-4738,2597,314,898,-4581,-570,-5256,2338,-7798,1039,-3836,-960,-11463,4640,-7014,1205,-732,-449,3456,-790,-965,-677,5951,-314,-1691,-335,6995,-1557,-766,-763,-10856,-766,8428,472,5283,-409,-2061,-547,1090,-361,14146,93,3949,-1370,-1024,-1378,-2675,416,1781,-879,-8237,-1950,-10806,-325,-3002,2145,-1059,-411,2766,-1715,-7619,373,4767,-1000,-1207,-1689,-2944,-862,962,-267,-705,-356,-8883,-952,-76,-746,9248,1166,-674,-767,1159,-620,14896,1121,4220,-1043,-22128,-3316,9808,115,471,-901,1663,15,1546,1964,3017,894,5574,-586,10209,2149,1018,-149,-1923,-390,1229,0,-520,-810,3240,873,11375,-2319,17863,-34,-3029,-1590,-8613,-937,3235,-583,-810,-537,-3355,959,825,-1096,-6780,41,2490,-493,1011,-736,-1514,-273,842,-415,-1673,-520,-5407,873,2561,-661,-99,-1163,-2592,309,-804,-860,-2867,716,1200,-1153,-1509,-205,1388,-107,-484,-426,-5155,391,-788,-521,2855,-305,-932,-913,-2500,230,1161,-682,-746,-410,-3705,683,1083,-586,-1083,-240,2067,-414,-2517,-58,1132,-612,-3562,-1107,-3179,-28,-632,-1083,-4182,261,-3034,-1246,-2769,291,862,-701,-3443,390,-1741,-563,1539,-269,-1787,-267,-1992,1024,-302,-1133,-3460,451,618,-767,-5572,-976,-3202,712,751,-894,-2327,-8,-1441,-600,962,-484,-3948,1071,-803,1073,-2167,-946,760,-700,-3096,48,1803,-311,667,-1129,-2816,-124,-644,1223,-4149,341,3222,-710,447,-1231,-5672,-206,-3865,1216,-991,-285,900,-429,-1684,-148,-1673,1378,2030,320,-4458,137,-1671,1376,330,773,-1894,-314,-1724,1804,875,-801,-1713,-341,698,-807,2923,-810,1382,-1537,-3836,137,4028,-525,559,-1051,-1508,0,1099,-1236,-11658,-2328,1453,-614,-3087,-812,920,-1506,-3245,-288,2327,-1243,-3026,-245,1518,-226,-211,-1229,-4383,-831,1168,-410,-1402,9,645,-1859,-1508,410,351,-645,-2201,-1683,108,965,-1128,-763,-451,1529,-1130,-1116,1229,-956,-3078,-1986,-2579,-546,-1605,546,196,774,-1226,-979,1986,-614,-1782,-212,-3729,485,-2433,1540,1544,-1123,-651,-628,1918,-199,-1508,-416,1160,-956,-1587,879,344,-762,-2319,-191,2259,-137,-1918,0,142,-751,-1955,-825,-2569,552,204,-757,-323,1793,-1951,-76,766,-345,-446,-584,-4922,-1513,-659,2233,-883,-539,451,-1041,-1144,3,1229,-883,-1577,132,875,-560,-4939,1716,-1757,-541,1234,893,-671,678,6282,2749,-4467,52,-2360,1159,-2881,-755,4507,-1008,-3085,-274,1441,-416,-2525,-849,1471,-386,-393,-1375,-2707,-332,-2153,1099,525,-1129,3263,-915,-703,-1245,-825,189,383,-587,-2679,-523,582,852,-3220,140,1439,-1239,-4661,-142,-2669,1930,1440,-1549,-1261,-478,-209,823,-790,-863,-2327,1447,205,-621,-1993,-409,1191,-276,-912,-476,-2402,752,-682,-342,745,-541,-1776,131,4298,-958,-1623,-516,1919,-1133,-3638,-811,1856,-697,-3441,-953,-3214,1440,-1044,-1156,-4074,929,1315,-1457,-1633,-233,5419,-2700,434,-1685,-740,-479,2768,-1081,-9949,-93,-2143,-835,5835,-1859,660,846,3571,-580,-411,-1277,-2397,-266,2200,-280,953,-2282,-4715,65,-4902,1574,-1063,-1033,7149,-993,1367,-1193,-4011,-110,994,-819,-2362,1228,2814,-1570,-1302,-222,-2844,1768,1738,-1620,-3427,893,4668,-1849,-5999,2447,-1850,-831,4682,-3446,-5882,1278,4866,-2197,-4405,409,-1692,1316,-619,-962,5818,-1146,-1531,-608,271,-904,-5693,-269,140,1285,-2918,-740,1814,-427,-1639,-29,926,-1277,-1156,683,405,-540,-888,-280,-448,944,-124,-860,-4430,667,7675,-1881,367,-974,-2083,670,750,-627,-735,-8,3894,-873,-8096,1345,3660,-1883,3469,-219,-511,-2114,-2363,-1517,4313,552,-2986,-861,2236,-510,-1509,-1099,-5182,242,5777,-556,-1141,-543,726,-495,-1279,116,757,-273,-894,69,312,-547,-6474,342,5554,-614,1094,-1310,-2124,-1093,-6176,478,5897,-819,826,-621,-6034,137,5487,-1099,-9807,280,9050,-690,-621,-198,1099,-410,-1488,116,805,-805,-3008,-488,-4543,600,6807,-1368,-7269,362,7426,-947,-1473,-955,-3086,54,4941,340,-791,-789,-3181,-30,3153,-279,-3153,-336,999,-389,-2566,496,1567,-795,-830,-71,-3169,738,-1449,1790,303,-1707,-5338,901,3425,-1037,454,-966,795,827,3975,-713,-2633,-1477,4158,936,-1820,-245,2539,-621,-758,-348,800,-350,-2308,-265,2054,-204,-887,-615,751,-545,-4861,1098,-5416,-174,1712,1334,-1061,808,25,-1044,-1763,509,130,-1433,-1962,-450,-1324,-1565,-755,1183,-1362,-908,-426,1330,-819,-453,819,-850,-3283,683,4177,1166,-773,209,3660,3422,-4122,-3426,-2952,-911,307,1176,2167,759,819,1509,-1087,-74,3278,2669,-5888,-2985,-459,659,1971,1580,-4326,-1706,3737,2327,-2290,0,-2328,-2539,-907,594,785,579,-1355,-6,1067,614,-2564,-1308,-1005,620,4041,1235,-2805,-62,6030,2102,-1404,1027,-3180,-2406,-1615,-140,1186,714,-1139,200,-1458,-1148,-1891,140,3539,1491,-3120,-608,9044,2700,451,1061,-1509,-1167,-1482,1533,247,-1465,-5447,-1872,-598,688,4738,1623,-2535,777,1583,1056,-3979,-757,2755,-1006,-1964,-981,-2484,313,1236,-867,-2554,896,0,-757,-1650,-68,339,-534,-1090,335,751,-757,-3085,272,1762,-505,-1520,-866,-1158,200,1325,619,-1980,-410,1297,894,-1160,444,-2191,-791,-514,654,-4524,-456,-1063,-471,962,-205,4027,377,-781,-582,-8044,-25,5542,1807,-7137,-191,5638,558,-965,458,1645,1030,-3153,-1030,341,956,-1648,25,3027,1421,-2333,-68,-1441,-1441,757,-347,-1918,-87,1082,932,-3416,118,3005,1368,-7257,270,8079,1285,-2182,25,1303,750,-6439,-1508,-1238,380,688,440,-2539,210,7064,751,-4661,-136,-75,752,1918,955,-2743,-677,391,1031,3250,1637,-3827,-1357,-532,-1325,-1331,424,1776,1365,-2526,-819,1017,1093,-819,74,5692,1434,-2403,0,484,1309,-1380,-1908,-2334,-361,152,830,-2512,-790,1755,994,-2328,280,3632,-354,-956,354,1365,614,-3910,-205,3910,1093,-5959,-211,923,600,-2185,147,-3058,1854,4463,3842,-3233,-820,-752,-1024,280,1468,5412,2089,-4798,-1025,-2073,-1666,2414,2280,-3207,-690,-1448,281,1229,348,-1166,819,5481,1336,-8529,-864,1341,1099,-2224,-884,-482,440,932,420,-1455,779,8225,753,-7708,-323,446,1012,-1303,-969,-882,690,4792,1099,-3490,-234,-514,817,882,378,5518,205,-5717,-71,-1090,-354,230,-1214,-2603,335,1160,894,-2327,614,1918,342,-2123,-99,6368,2222,-5355,-1207,973,1554,-2593,616,14104,1712,1561,-987,87,919,-1174,459,-3898,-664,1886,1806,-4505,-1810,-6256,-958,-2091,478,2942,143,-1038,449,-3065,-39,8118,340,1061,410,-1986,211,1463,1252,3193,-227,-1162,682,4488,-409,510,689,-4279,-135,1815,892,-2281,-291,437,632,-2880,130,790,426,4986,388,1887,-1977,5632,-1437,-4770,1867,-575,1081,1232,634,-2200,247,2034,1466,-2818,-1248,-2802,378,-2651,3458,1514,751,-2945,18,965,-2247,1639,106,-484,-1235,1298,-1114,-5029,-1426,-720,76,498,870,1284,700,-2137,-210,-4570,-3907,469,-607,-4799,-866,321,1689,-841,811,1506,234,-1112,417,1336,594,-1198,-184,963,470,-873,875,8874,3086,-4587,-1303,1509,1030,-1399,318,-1482,-1137,832,-485,-3299,-688,1437,825,-1134,463,-1262,-1214,-342,1096,2055,685,-2607,1235,1713,199,-1024,546,1992,1378,-2712,-1161,809,1239,-1324,195,-2072,-1512,905,829,-1228,473,10756,4183,9596,-478,-9092,795,-5507,-1000,605,-1161,-5601,-1645,-552,404,1023,856,-1700,-281,1433,1827,-2265,-1713,-1035,507,2544,1274,-2260,-409,1303,750,-512,939,-1306,-1348,-4152,137,3614,1226,-3848,-571,5686,1877,3948,-1023,3218,1665,2375,-730,-1214,913,1303,540,-5723,-1707,-2309,47,-422,981,-6046,-1482,-850,598,3911,1023,-4839,-893,-1132,483,3643,410,-3569,137,11036,4047,3831,478,-472,475,1504,1064,4293,658,-796,341,2416,1030,9194,-156,-6000,1064,9666,458,-6369,335,3150,636,-8554,-1507,-18311,-7279,-4451,-961,-1993,204,1645,280,-1775,-137,813,752,4600,757,-5041,-379,-693,1072,1966,1156,-1445,-565,202,911,12068,411,-8102,21,-2314,861,8771,689,-5549,137,4866,801,-4433,-347,902,888,7702,-101,-2321,335,1713,211,-2061,198,485,621,-3495,-893,-8472,194,-1707,830,6002,0,-6119,693,4316,486,-5671,-81,5530,920,-1096,450,13308,1305,6379,-409,3767,-2061,8293,621,-8355,-416,-3364,2197,4040,614,-19990,-1464,-1181,161,433,470,-5784,-1366,-1160,555,1787,1992,11501,3079,6900,-1333,5161,436,6549,-1854,6206,218,-8019,820,5928,1406,3130,-533,-1370,553,-9060,-1153,845,427,-3930,466,10323,999,-4965,969,-1032,-528,1775,-341,-4777,-598,-1802,1213,3758,-69,-468,1025,-5345,-472,2478,-1099,-1698,-964,-8468,937,7356,1553,-13972,-2193,-6636,-2547,-852,1000,1924,501,-1371,-74,1559,740,-1463,921,4097,-60,-1831,873,2771,-550,1303,478,-2054,68,683,416,-752,267,3768,205,-3699,75,825,571,5874,-1030,5299,322,-6952,113,-3814,1225,243,693,-3462,-256,3051,484,7065,-1322,-3483,968,698,354,7932,-1544,7144,241,6125,-1614,4261,109,-12583,2808,4809,-119,-4257,665,2260,390,-222,1133,3298,990,-8010,-936,4257,-1167,-12218,-1153,-673,1091,-2829,-133,1668,-352,-860,-266,-2231,471,3500,888,-7519,-795,-500,596,9411,1306,594,476,-2274,162,14676,380,1131,203,-380,1172,2116,-816,566,612,-1856,546,3364,956,-6374,-826,3282,1856,-2259,-484,1025,655,74,1815,3305,-119,-2417,-836,3568,347,2999,-1642,-1545,1052,1900,520,772,-1051,-17,1121,-4661,547,3901,-37,1621,982,-3144,-249,-187,1078,1037,348,-632,83,-1634,-1318,-5218,-32,2474,715,-1198,461,1540,153,-342,1167,6648,615,-6777,-154,1053,1424,3670,-445,-3878,1141,6069,435,-1437,1266,-2604,379,3836,889,-10500,-538,3989,611,-1700,417,-4079,-993,-8820,850,-2893,1656,-14087,1961,-6115,2409,6506,1756,11890,-729,12412,-3252,8900,-1058,1276,335,-1509,416,1890,1124,-5649,-743,951,458,-3839,868,1524,569,3091,-1177,-233,608,1719,-267,-2324,941,3354,15,-4661,205,205,1030,-1282,-715,-2301,545,1875,669,6191,-748,-2831,770,675,571,-2764,-293,-8333,1802,9592,-589,823,589,-5694,463,2615,772,-10194,-208,6956,1363,-951,1042,-9082,-2029,2915,1082,12,929,8967,1282,-10653,-1214,-5660,490,2914,1046,9193,768,1354,1148,-5202,-1044,-10996,968,5828,3010,-6811,-2331,-354,2642,-2986,839,-1505,1867,2949,478,-4047,-341,5597,-4804,-5188,-1087,1488,-175,30,-794,-3361,696,0,-751,2532,-893,-1030,-1077,-8355,-841,-4570,1426,1268,-1087,-1701,-62,-2662,1000,-1224,1487,1069,110,-3352,409,6198,866,-457,1145,4771,299,2981,1208,1720,1894,-2584,-2047,-6262,-912,-3419,632,580,477,6682,2130,-683,1092,2669,68,-9664,832,1922,755,11652,-419,-7167,377,3745,1006,-2474,534,2948,211,-1651,410,2272,410,-3978,68,3215,484,-2117,1024,335,621,-9143,710,2576,519,1025,614,-948,134,2885,-58,-3179,750,2098,1266,1600,-241,-9780,2851,2246,301,-1980,75,1297,335,-511,415,3498,-445,-3328,1401,3007,143,-4652,949,1395,567,-4411,402,2129,540,-1173,0,1917,1583,-11898,-1769,9922,1850,-3913,601,5500,597,-6320,434,6269,266,-919,349,683,409,-9664,1850,3631,757,-2627,1079,-10837,1299,2189,1116,-5025,1357,1776,1039,-4525,-545,4934,955,168,904,-2362,317,1158,772,-2738,204,1782,552,-6357,-175,-2413,647,1434,758,-1327,382,-5007,-787,1815,1155,-1209,462,-2538,-383,-1581,1071,-3766,355,-2447,-664,-1786,1647,-13427,1242,-5249,-918,-575,1054,-6293,735,-3322,-2179,-2860,-134,-1275,1139,551,627,-2600,267,479,-887,-3086,-69,957,-1173,-7485,397,-119,-1490,-5344,757,3364,1366,-888,289,-5360,181,-2364,-2000,-6334,1809,-2607,-1030,8194,-2541,-19441,1695,-1371,381,990,453,-3219,40,-8311,2504,8908,1690,7017,-21,-643,733,1098,267,-19324,663,-1854,511,5455,1932,-1710,217,-6786,-2186,-2526,42,-3271,950,3084,416,-4184,-68,-2753,1265,6732,926,-2040,405,11698,476,33716,-1228,-734,366,2652,459,-29328,757,16670,1092,12098,-1311,-4374,1653,5383,155,718,602,-1098,751,-5003,1508,-9282,-1950,-7647,-245,-3734,1692,-850,-111,2039,-1403,-6117,-648,-10652,1225,7696,1120,107,730,-11681,-802,6054,1776,-12426,-880,-1268,302,1887,869,-9908,516,-1097,765,545,409,-7603,1024,5964,1303,-3898,267,2470,889,-694,347,828,823,10356,1223,7526,-447,562,966,15975,1852,3675,-439,-3277,1275,13498,741,2529,1000,17199,0,-1235,130,1992,894,8788,2865,-44,852,-1761,461,1031,484,-1235,477,893,281,-1856,676,1788,1099,-938,637,12650,1280,-3804,109,-638,929,-2505,-1500,-4527,-330,-21241,-115,-305,839,-4252,621,504,1353,6679,1212,898,587,-607,300,12332,1110,-1664,527,6164,773,578,1013,2799,244,-523,713,11348,1587,8751,-3903,-5436,3032,-498,972,2234,525,9535,-126,6509,-1329,4694,543,1831,457,-4184,1992,5382,1262,-6811,2534,1732,701,12138,1323,12288,-852,1719,-928,-888,-295,740,-559,10365,-927,4541,-1663,7383,-869,-16853,3289,-3482,2123,-9819,1235,27315,2224,4749,-593,3026,1069,6873,-232,-533,-458,2124,-466,-1429,1181,-3475,74,11622,900,8837,-2566,-659,-900,1129,-1159,-3115,-2097,175,-1343,1210,-399,2110,-176,-1782,274,1856,273,-762,1088,6106,1929,-936,1429,982,313,15394,-1344,14647,-2931,3077,341,-14223,3105,12070,-852,3934,565,-11456,2263,-5259,3559,20959,-554,14473,-2865,15558,-1318,601,-607,-813,-288,13666,-1923,4899,833,-5543,1024,2135,426,-4127,126,5276,1099,-3951,868,2310,1014,22608,-783,-15333,1269,714,769,-19824,3581,36982,-207,-1236,-477,3107,-476,598,-493,-717,-567,1639,-730,1536,515,-1184,519,424,679,-2666,757,796,239,12941,-1797],[-683562,186566,-995,-2987,-1498,138,-529,-1608,-1018,-5,-1208,1851,-3553,550,-6474,205,-2881,-2396,-3118,-273,-853,63,-886,2234,-2750,-1723,-1358,489,72,-1683,-3561,-5373,-1144,1503,-1477,102,-45,2249,-3880,2473,-8141,-961,-7604,1173,-2270,-2325,-6159,4032,707,1881,1626,528,4526,-1310,2169,399,-1282,-325,624,-453,7480,-673,1877,36,1200,1232,2427,-308,234,1532,-4831,3696,1063,657,-962,1133,1043,2140,-3031,1576,-4556,687,375,1488,2532,1167,3911,62,4421,-2253,1152,683,3973,-1302,-153,607,1164,-199,-508,876,1097,1085,4892,-595,1713,1036,7201,-2859,3335,269,1796,-3789,6034,72,-894,-1235,-3636,417,88,-1317,7087,-726,5436,-3643],[-719189,410649,-8051,-2945,-9718,-1489,1140,-370,-3577,-425,1681,813,-2686,-35,1314,1689,1511,-176,373,951,2404,110,-59,684,8574,380,3528,1790,-3491,-2548,7057,1571],[-963213,724669,-1386,-979,-4169,-427,3426,-820,342,-1508,-3693,-484,3761,-171,-2737,-1057,2656,92,-875,-1108,-10965,-2023,-5675,516,-1065,644,1462,1469,-819,204,-2055,-1787,4587,-1918,-6882,-2595,-2376,1115,-2675,-336,-1501,2362,-12513,6007,-3313,-111,-2484,1593,-2324,-926,-3334,667,-1112,864,1167,0,-1433,130,-142,783,-6802,1748,-1418,1510,1990,1900,2741,849,3351,63,2086,-1658,4437,-1363,-1179,-394,3574,-611,7080,857,-444,1735,-1099,136,820,758,1099,-68,-1062,-544,1478,-183,-478,-826,2448,112,221,751,-1304,273,689,417,-2123,682,956,335,-3016,-409,-820,546,1441,552,-889,280,2049,614,5828,-819,-5943,1888,258,-734,-5208,-634,-7677,2286,7070,1116,4786,-1949,-1643,907,549,1017,-5692,1236,2328,1080,4709,116,3916,-1059,1772,1505,-4326,13,4760,474,6115,-2467,14173,2286,-299,-595,6101,-119,2555,-1607,-2818,-1308,-4239,-163,282,-819,4325,146,-709,-363,814,-771,-6556,-807,-6865,-2736,686,-1322,4610,1716,7292,-820,-178,-834,-1448,-180,3930,-1312,-1683,-1144,6563,1369,-512,-552,2675,-2299],[-974249,755197,1199,-1245,-4192,1770,-1321,-245,825,-875,-2680,247,2675,-608,-2610,-86,1553,-412,-2430,-57,63,-706,1862,415,-703,-600,4320,-1297,-2441,-367,-2904,1124,-477,-553,1777,-582,-25,-975,-7744,-261,-1500,787,-4741,-779,685,1421,-1952,-988,751,-410,-2195,-155,-7234,471,-297,1403,-1509,416,5624,336,-7615,1061,3220,378,-2948,552,6801,195,-2692,215,3569,205,-3290,280,4525,205,-2123,130,3386,345,-1195,610,9165,535,-37267,-2116,-2483,1197,2487,-19,-547,621,1258,475,5526,-208,-2265,410,1168,538,-2267,-122,834,825,4293,360,5572,-1601,3626,688,-4456,-348,-1918,901,-389,547,2860,962,-4065,-310,-1929,1162,5174,1475,-7173,-326,-648,183,1099,409,-1371,143,2401,752,-804,433,7135,17,2645,-861,-750,-832,4149,-712,921,-510,-1161,-273,3209,273,-2048,-415,2712,-159,4068,-1904,5068,970,-4238,-348,-3570,1987,8026,279,-10602,698,6350,531,-2948,962,-5368,-21,-3129,1256,6556,1381,6917,-73,4772,-1239,-773,-653,1707,-440,-524,607,2721,-272,-2054,1030,273,615,5734,799,3043,-935,-2169,-181,7028,-843,-1235,-1639,2819,-1316,-1478,-2086,843,-1169,-3692,-1195,5619,-659,-474,-1601],[-1053951,756743,-3557,-1819,1577,-273,-3463,-2504,999,-314,-2343,-787,649,-480,-12221,-1365,-4553,621,-854,1192,-22,-670,-2175,-218,472,-757,-4724,-198,-3904,682,2948,-68,-3120,930,-7081,-2045,-7756,-148,-6931,-2358,-14364,-2029,-12556,310,-7294,2586,12048,1428,-1124,370,5322,1022,12120,213,6350,2452,-13953,-1301,-1274,283,1366,757,-2526,-422,-894,962,-205,-1372,-1577,-325,-10295,-516,-424,861,2837,464,-2942,-74,1265,1406,4898,1002,-5507,-503,-1968,1011,242,-1085,-1493,-1412,-4193,581,3118,-1015,-1375,-1139,-6169,-1012,-1383,357,-668,1809,-1430,-804,-2608,456,1294,-1086,-1782,-695,-5405,900,2122,683,-2648,-261,520,1086,-5107,-890,-9213,1375,4863,2211,11603,40,10398,2137,-11135,-1207,-11334,313,3636,1799,20580,904,-19089,580,2750,410,-2403,621,713,799,4676,834,14957,-398,-12600,1229,4147,1693,6399,640,7132,-614,683,-689,-889,-341,2168,-1652,9688,827,5686,-1025,-1001,-498,1069,-703,6920,-1338,-5002,-1024,7679,274,-1373,-274,2265,-819,-409,-1167,1600,-940,7372,514,16036,-946,-1236,752,1781,68,-819,1173,1093,131,-12265,2054,7572,1426,-925,287,668,476,-10605,1851,552,410,-688,552,6252,1035,-772,332,689,626,4552,1929,5495,753,3248,-1316,-2811,-894,1932,-814,-902,-416,1440,-614,-1310,-353,5350,-1366,-4183,-2464,8489,-347,-3759,-2185,3056,985,6446,136,-316,-575,1508,-478,-763,-205,1522,-1244,-14,1169,2675,348,-2711,373,110,1272,5351,962,7330,-1242,2117,-2631],[-795602,749915,2039,-1059,-5527,-716,-2577,493,-299,801,-2028,-291,2986,-867,-1446,-689,1166,-409,-887,-1303,-8978,-86,-6734,-1205,-6328,1143,-4985,-212,-1973,1179,388,1464,-4132,937,-322,-651,2017,-822,-1713,-1844,-7648,-713,-6566,59,-931,1917,-273,-1651,-1496,-459,-1725,125,-1763,1845,514,-1447,-1216,-474,-5207,-136,444,655,-991,723,-2007,-1347,-4230,1347,1993,-1508,-6556,-32,-1135,578,763,205,-3471,-882,-8742,429,-466,722,1302,1922,1372,143,-1918,136,-507,1103,-3081,-2388,-2513,1757,887,-546,-501,-639,-2100,365,1714,-716,-485,-792,-2870,-546,-4841,-260,-6453,813,-1663,546,68,751,-3017,-342,2682,1303,-300,552,-4436,-1513,1310,-1092,-1862,68,-448,850,-1831,-762,-5492,1587,509,1062,-2185,1644,2185,274,-441,518,-4481,648,1775,1577,-1365,0,822,804,3764,1455,-1713,1509,489,1213,-4929,1408,-464,1205,-3941,2139,-6171,-219,-886,-402,622,-354,-10454,633,-6411,-757,324,660,5572,233,-11732,1075,-1081,817,4937,920,-4388,-546,-9386,1844,981,743,5593,-539,-5114,1122,-315,576,1934,227,-1607,311,10477,933,15367,-1861,5638,240,4912,-1947,-1201,-1649,-3570,-1099,954,-499,4814,2324,21582,157,3884,-928,400,-822,-9084,-95,22067,-2106,-12620,-705,3627,-527,-15197,1420,3397,-553,-1348,-620,7178,-263,-1760,-556,6785,0,-9733,-471,2185,-144,-1291,-136,1249,-498,-2006,-396,190,-672,3310,1627,3693,-266,-900,-734,5547,1172,2758,-1127,-893,-1092,2625,652,3523,-941,-947,-1294,-5059,-546,5546,48,2911,-1556,1536,73,-1365,1714,1779,770,4998,-1411,-812,-458,757,-279,4773,1096,2839,-1249,-406,1053,2418,617,9009,-1926,-2532,-615,10961,341,-6169,1099,9117,478,-689,409,2511,542,4688,-315,-886,668,6641,1377,8811,-887,7885,1035,12179,-645,-1390,-1251,7487,76,5534,-1214,-4258,-751,8020,-136,-1093,-138,1918,-552,-1236,-788,1714,-167,-734,-578,-9265,-1893,1943,-864,6889,380],[-966231,800443,-1499,284,250,674,3841,14,19817,-1535,-4252,1093,7006,898,-4789,393,-8158,-997,-2966,532,4345,711,-7055,-496,-7159,1423,12476,0,-6648,1509,1986,483,-1234,410,22412,-546,-8702,1227,5272,762,-13709,798,3497,776,-3352,205,5822,1576,4559,-962,5105,553,-3658,999,11466,-249,558,586,-1172,581,-11787,472,2074,1049,6219,-633,811,315,-623,502,2901,-116,14594,-2142,130,-682,-1297,-136,8261,-3288,4960,-958,-1382,-861,16731,-989,-1992,-688,1787,0,-1568,-1252,6969,-1747,3923,44,-5625,1862,644,1070,9436,159,1329,-2293,-4959,-581,8242,-548,2309,-1171,-4798,-1161,5263,716,-1738,-2593,-3251,-1139,11518,1125,2670,-790,-962,-472,1099,-410,-1378,-210,987,-237,3688,1818,7861,-3473,-15913,-2020,-2428,-1096,-2216,1051,281,-1456,-7090,-2756,-3483,1682,128,1531,2563,1188,-4453,-875,-552,-1911,927,-1176,-2223,-290,3365,-33,1123,-1022,-3188,-888,-3292,1466,-2471,0,2648,-1933,-2713,-2515,-2387,163,-9562,4321,-796,-206,271,-840,5630,-3531,-8363,1803,-4186,-137,4252,-483,494,-879,-767,-419,-16718,661,-3020,779,1067,437,-3941,41,-3552,1532,13199,754,-16325,297,-1901,571,981,365,-4394,795,7747,0,-8362,662,-4189,1529,9630,1841,29641,765,-22609,-21,15068,1462,-13749,-262,2079,921,-5597,-448,-2395,744,817,-955,-3835,-484,1541,750,-866,339,-6088,-1929,-2811,157,3699,1241,-6391,277,917,-557,-1414,-285,-6812,-615,-1104,560,1577,130,-1167,552,-4750,10,852,406,-1098,341,409,615,10114,681,3871,757,403,890,-15534,-1228,-6395,1848,1030,273,-1986,-74,4519,546,-4210,369,-1197,668,2874,335,-2329,-46],[-610855,823312,-2269,-1340,-7189,-578,1582,-267,-3845,-892,-16626,-2248,-4059,322,2055,-614,-2520,-445,-10024,377,-6716,-683,7058,0,-5173,-671,-23551,-641,-10951,1585,9189,-1551,-4665,-162,2753,-343,19723,1,-35565,-3225,5275,-138,-3830,-740,42846,3874,11896,571,1102,-689,-2562,-907,-28709,-4448,-428,-748,-13668,-2537,-3592,-2086,-3342,-537,-6435,28,400,955,-5382,1174,4373,-1582,-825,-690,4934,-819,-1996,-693,-15755,-746,-6449,1099,4810,-1099,-4435,-553,18277,409,-1911,-1119,-7434,-755,5372,-235,-2308,-1031,-10893,-1269,-6885,470,-1433,923,1325,217,-12968,721,-6171,-454,14616,-747,2562,-2013,-1898,-652,-6489,545,-264,-1049,-2898,-188,-7144,735,-682,-193,1760,-785,-1394,-423,-21058,1754,9402,-784,2795,-1233,-9592,30,-2512,1189,-2770,-158,2396,-1229,-8975,267,5623,-1093,30284,-204,-3563,-479,3327,-1426,-12649,475,-3316,1205,-21686,-328,20887,-946,-27268,-79,11633,-447,-4946,-2525,5088,1975,9852,670,9520,-547,-6784,-1326,16854,-146,-1325,-465,1843,-757,-1508,-683,2402,-546,-20290,-614,16318,-1919,-5964,-1366,-12621,235,12707,-923,-3164,-1724,-2984,625,-6483,-1161,-13359,976,-2134,-913,4493,-946,386,-562,-1378,-820,3637,-689,-9735,-2905,-1511,-37,698,696,-3622,-937,-14182,185,-7455,1267,-6406,2489,2645,-1617,-642,-889,5663,-1023,-9810,-166,2942,-1454,7547,1170,9879,-819,-2574,-1309,9401,1639,4259,-1339,-3691,-1791,4725,86,-613,-918,2440,-148,3360,1765,2936,187,3746,-2008,-546,-1577,-5965,-1986,-4069,1116,-5190,-2749,-17793,-1733,1145,691,-1372,204,3227,2014,-4456,798,112,638,-3312,-906,-5176,435,693,678,-752,322,2784,720,-4931,-536,-4535,1861,2179,-1587,4298,-942,-1434,-479,873,-815,-1438,-382,-8205,652,-136,1229,-2750,894,-103,835,-1182,-694,2680,-1148,279,-1659,-4891,236,-5802,2288,957,-457,-377,-1713,-4817,74,-2708,1318,-683,-658,1138,-979,5539,-1072,-8153,-308,-11440,1042,-702,832,2104,555,-3708,1145,2751,-1140,-3398,-505,-793,-1288,-7111,1173,-1299,1545,-323,-827,1682,-1881,-9765,443,451,440,-826,280,868,534,-1653,1023,126,2023,-2016,-1116,2123,-1645,-1024,-1371,-971,48,829,709,-976,1146,-974,-1534,-3623,-232,-2914,1513,-2196,-6,2948,1578,-1508,1241,12436,2795,16898,419,-6108,342,3017,546,-3358,410,3983,559,-8706,62,-621,682,1365,485,-540,540,-5109,1095,582,921,-817,317,1297,409,-1167,479,17698,-265,4778,-1231,2559,-2388,-772,-492,2876,538,10420,-1774,-1072,1050,11071,-578,-3700,1099,8501,2197,4453,2464,-552,963,2749,614,-4438,-549,289,-994,-6865,-3210,-4957,-1138,-9272,497,3728,1486,-262,629,-4442,-1520,-3642,684,-434,689,4046,887,-3789,-248,-768,278,815,404,10049,255,-13643,376,6168,1275,7742,199,-5634,-249,-2454,454,621,757,10073,0,-9403,353,3923,1394,-2949,165,2239,2294,-3253,-1772,-563,-1335,-4629,-1826,-7979,-227,3502,1540,789,1482,-3762,-1805,-5333,-847,-7469,131,4256,733,-4319,266,117,2020,6530,1134,-2601,447,5085,2158,15788,1126,12855,-830,14028,-2697,968,348,-3500,1024,3335,449,-5110,-176,-4867,1030,15065,63,968,477,-1031,279,614,599,2198,705,-10558,-1639,-22175,1538,2992,1094,10897,-931,-5980,724,-668,313,655,615,-3671,-280,-1570,2203,-3927,747,-1417,1301,-14537,1435,962,626,-962,690,784,704,11425,-370,-12809,1049,-1191,1060,1499,1722,27160,-582,16170,-3820,1850,-1415,3153,-341,546,-689,-1713,-130,11998,-422,8355,1378,-11290,-531,-6424,641,-1383,1896,2580,321,-7650,786,-10369,3049,51533,2459,-19120,484,17750,1885,16740,501,-24211,227,744,466,-471,763,4649,1688,17000,2700,-14475,-1353,-5451,-1916,-7682,867,4388,-1092,-2659,-724,1371,-593,-16806,-2964,-22448,-1152,334,994,13270,1695,-17390,-1155,-274,568,4028,730,-1501,155,-5891,-844,1433,-1303,-1265,-877,-12754,-400,-7431,389,3016,819,-4873,-871,-6989,667,9506,3418,34137,2391,-33962,-1514,-14950,-4022,-4305,137,-17279,2829,27352,770,19505,2906,-26398,-2266,-24377,-564,-3559,570,-1160,1235,13642,552,-9906,935,10356,1583,15754,174,-10292,726,-20787,-2220,-4122,958,12480,1680,-7131,718,-11713,-1742,615,205,-732,458,-4749,640,17137,2396,5211,235,3864,-1143,1879,766,-2416,518,3098,-233,902,136,-183,791,9369,1005,6977,-299,1992,-615,-1160,-514,5617,-715,-4035,826,5025,831,6501,-422,5795,-1596,-2844,1509,8880,-1222,-2738,1030,2036,49,2626,-1005,-1491,982,-21263,2171,14777,687,-999,1231,-4003,446,11928,383,-2376,-556,15192,-1244,4751,-1772,-1787,-546,12538,-274,-7504,599,-3817,1268,388,679,37393,-4805,-6331,2090,-28479,3546,2143,1279,10185,-69,-8922,1436,17904,-1027,-9956,2478,1023,391,11585,-439,4684,-1426,-1378,505,840,236,13529,-419,-18533,2036,10607,959,3315,-1008,4030,689,873,-975,4121,-146,-1371,348,3915,597,7135,-591,5818,-1914,6631,-768,-3245,-1466,8179,1671,-8114,892,-998,480,3359,341,-14115,1992,2532,473,29340,-349,3716,-1364,12373,-1645,-10620,2259,6809,1459,13446,303,-1685,-832,2129,-719,7461,-621,-6641,1235,3768,900,14369,169,-869,-653,3227,-142,-1653,-471,5777,559,8675,-467,399,-659,18321,13,-23179,-3041,19501,815,8160,1305,6963,-724,-1992,336,2538,484,-2054,204,6094,374,-2401,-374,4939,-1119,10349,577,-4451,-966,9248,-1508,-4450,-1298,11986,889,-1776,-479,7734,69,4934,-1577],[245877,381592,-210,-1713,-1949,-160,-1679,1184,-1617,3112,-3930,42,-351,1522,-4118,2720,-3685,155,4653,1971,2949,-2723,5616,-1175,969,-4247,3352,-688],[266123,390493,-729,-299,-501,943,319,-1348,-3555,435,-778,610,1921,1130,-2160,-1055,-2219,1371,5201,1509,2501,-3296],[228435,602418,1060,287,-2197,-2655,-2599,-75,-478,1173,1782,274,-1851,74,329,718,3954,204],[-529029,693451,-9417,-801,-3728,981,-286,850,8430,-89,-1789,369,2328,1093,-4675,-1268,519,662,-2349,-220,1185,583,-490,428,-8073,-148,-2553,1129,3078,540,2955,-745,-5225,1391,1178,589,-709,639,6401,-229,-5692,1310,-478,1235,1011,795,4111,695,8394,-815,4588,-1235,3034,-1903,7299,-1236,896,-623,-1173,-687,1884,-305,-3041,-1663,-7613,-1322],[-445292,824138,902,-608,-6314,-1304,3358,-1242,-3004,-391,-3884,1252,-14526,1755,-8739,2653,14257,532,17950,-2647],[1479985,-432304,-1157,989,-903,-1126,-1653,2014,654,1065,1945,-982,-468,1324,-3068,654,256,-1406,-1229,-689,411,1372,-1936,1304,765,-1467,-270,-1175,-788,154,32,-2270,-2847,1232,1269,-1683,-1371,-409,926,-159,-1337,-734,962,-485,-1161,-539,253,-797,-2163,-173,-1560,1596,-5305,-831,-810,1877,2182,-511,681,961,-2041,-51,-1082,1290,86,-933,-940,-34,-5663,6883,-768,4086,2461,-1836,372,-1335,861,1712,-2124,1944,-1167,-485,-224,2291,-4568,5524,-1440,4177,980,1251,-52,2111,4202,-1611,1504,1014,632,-1181,1915,-77,2859,-1812,7758,-1531,1586,1146,2054,-956,-1303,857,1983,987,4272,-317,2058,1799,1989,-603,1347,1523,2251,-1043,1221,-1614,-704,-7982,1033,-4040,-1063,-398,621,1248,-1577,602,793,518,-607,600,-496,-1145,857,-315,-1242,-68,-1290,-2396,670,75,-249,-1818,-1173,-310,644,-1749,-1085,-1461,1601,-428,-62,-3215],[907906,224953,456,-3171,-1887,-1842,405,3836,-1292,2253,198,1541,720,304,1400,-2921],[-1630738,546876,-2957,770,-2530,-1528,-5102,114,-2729,-1872,-2470,-440,-1927,315,-1129,1617,2575,931,2232,2406,2524,-242,4686,1657,2308,-166,1713,-2669,2806,-893],[1453662,755402,-6369,-1086,-516,-1038,2634,-545,-5648,-2203,-3778,-280,-11140,1218,-3902,2289,402,1008,4790,1259,-123,1056,-6633,177,728,-601,-4024,-429,1314,-275,-591,-605,1064,-634,-241,-922,2766,-1760,2292,-1151,9458,-769,813,-737,-11818,-1200,-5399,1164,3904,-32,-1658,736,-3549,-52,-17751,-1711,-4167,1529,-1935,-502,581,-747,1282,332,-1485,-1215,-3691,-1153,-12319,1939,-1015,1292,-6597,1661,-2719,2205,5602,78,-2791,404,1577,611,-1203,794,1129,509,-2260,1242,6751,233,-3097,2041,9436,2040,555,-938,1006,1227,5161,530,-1515,-204,978,-742,8303,-1745,862,-326,-947,-596,6926,-873,-337,-1502,5865,98,-1979,887,1366,3086,6237,-343,-3146,1714,12368,-3215,14002,-282,14191,-2946],[202088,786381,-12470,-1856,1046,-746,-1120,-961,1308,-519,-1646,-514,1777,-755,-6920,-819,962,-409,-1721,-752,1242,-1309,-1548,-2539,-6750,-745,-2874,-3984,-2402,74,2265,-758,-4046,-1850,2730,-971,-3825,-1300,-4658,56,-598,1355,-7825,1686,10271,1236,-4996,851,-6833,-767,-3055,1263,-5924,466,-4740,2285,807,426,-1438,820,5293,516,2711,-916,3312,722,11791,-1258,494,466,-4249,913,-11054,854,23656,1110,-3168,1019,2185,614,-30508,-2186,-2197,300,845,515,-1707,484,196,1440,-816,621,3686,398,3724,-1313,-973,1291,14607,1213,-1033,738,2049,543,15013,897,-9665,199,4973,1955,-2730,713,-5522,-2366,-5625,-243,-2466,1312,2722,650,215,1542,-1051,426,-1824,-1109,621,-751,-2785,-680,-1814,468,137,894,-3694,-552,1440,-1229,-2060,-546,3501,-1098,-4477,-37,360,-789,-2461,-656,-3298,246,1099,-546,-8464,-91,-1231,1439,-5239,1395,8354,553,-12944,956,-2604,1092,2585,970,-5557,1099,11606,-424,-823,848,-7407,728,4524,1440,-757,273,547,615,-2800,-62,818,-553,-639,-147,-2582,836,1057,-1416,-4721,-673,-873,1359,-2998,1344,589,996,-2233,718,5070,205,-3288,341,1587,530,4440,-182,-2438,763,134,799,5950,570,2243,-1517,2504,-283,526,525,-1452,371,0,826,3322,-909,12604,1356,1532,-446,-531,-996,-14457,-1686,10003,233,-1922,-1189,3575,74,4247,-2151,1165,774,-2751,1992,3974,751,-1366,143,4047,1797,7467,-2077,2020,-2738,2754,-878,-906,-1300,1995,488,5536,-2496,-2845,3226,-1912,756,-1065,2194,650,339,-2322,1377,-439,1313,4958,389,-1780,683,620,763,5198,321,2786,-1717,1446,868,3048,-171,8289,-2181,-5077,-1788,1923,-546,-1298,-1246,6937,2605,5349,-1888,-26,-1252,-2874,-547,2528,-68,1005,-974,8412,81,1201,-1509,16346,-1673,-1577,-1883,-11745,-205],[998860,790415,395,-955,-5199,-1235,-19634,-53,1608,263,-8045,1457,-11012,91,-2298,1132,-6408,-449,-4927,1820,-217,2306,-6153,-193,2942,341,-3010,484,1918,614,-6462,-1648,-1217,283,1647,525,-4246,363,4261,-36,14098,2636,-4655,826,7274,2058,2899,-829,2602,899,20900,634,4975,-1186,-5071,-1992,757,-273,-1377,-205,882,-327,-3931,-760,4902,626,2203,1390,4511,-243,2052,981,-1433,394,1179,431,6420,-85,8235,-2264,312,-561,-2366,-259,689,-483,-1788,-1242,819,-472,-1031,-484,621,-1093,-814,-520,-6318,-162,8511,-2545],[271711,800734,-690,-990,1053,-1007,-13814,-2477,1428,-1106,-1397,-732,-15410,-1323,-2350,-1210,-11275,339,-2835,950,2529,1017,-20781,-414,-872,805,-10444,953,-520,574,5750,342,9463,-764,-6790,1173,13748,205,4370,988,-35035,-826,-6719,1824,8218,1508,-11508,820,9174,689,6309,-1162,2535,609,-3605,458,-2427,1460,8702,-1229,-1366,273,1986,1371,-4450,237,2055,310,-176,651,3801,-372,687,-893,2843,450,2020,-1208,2474,69,-902,-410,1039,-547,9938,582,509,-587,-2980,-882,4656,-142,2180,-1279,1941,323,-1304,546,1162,0,-894,410,2023,1880,-2383,849,3444,430,-688,-689,1370,-280,827,826,-514,1047,5790,-842,-2397,-416,2329,-539,-2988,-892,-483,-863,1156,-445,1079,76,-1434,472,1537,222,5644,-100,-881,772,485,473,5703,-228,-1868,642,1110,253,3410,-588,-1298,-217,503,-396,3086,1002,588,-327,-1086,-751,5754,342,-858,-488,4347,-611,11027,19,3640,-1009],[977471,807416,2258,-205,-2539,-575,-5884,22,610,-205,-1708,-1194,1850,-1703,2171,-286,-2349,-934,-26580,-1026,-7802,-1342,-16840,1756,8224,0,-7808,1173,11370,199,-18223,0,12055,819,-7399,689,8816,564,559,1338,4451,1465,-7731,-214,6512,1550,-957,647,24945,2254,-4437,505,6731,175,9898,-3389,9882,-1206,1290,-598,-1365,-279],[1252739,103232,-1330,-444,102,-933,-1601,1958,407,-3610,-2513,1316,-16,6695,-1565,1806,-1078,-1283,-1185,604,83,3686,-1037,2402,3293,-2385,2158,1286,1306,-410,375,-6374,1803,-1516,798,-2798],[1257127,111487,478,-1259,-1090,1266,-4047,-572,-744,1730,-1714,246,60,1364,-1787,825,2154,2491,-1513,37,-2125,2682,-1867,681,-2097,4728,8828,75,1058,-791,427,-2026,2235,-1129,-788,-578,657,-687,-794,-1097,205,-3355,1714,-2433,-827,-1566,1577,-632],[-253172,707470,161,-897,-6986,-1222,-2382,542,-18995,-1298,1740,1718,3120,296,5018,2169,14458,2080,-217,-953,3279,-762,558,-1046,-1362,-385,1608,-242],[-219491,724287,-8110,124,4571,-1838,2577,144,-1560,-1466,-3236,97,-753,276,1024,472,-1868,-383,-3805,1387,-9984,1353,375,761,-3457,827,-1136,2225,13483,134,11879,-4113],[-219286,727378,-7254,-397,-5093,1798,-14236,725,13486,1249,12687,-1315,819,-483,-3010,-832,2601,-745],[-245243,730479,-11830,1368,4638,2264,7834,139,12503,-1937,-17757,752,20931,-1485,-16319,-1101],[-203527,742517,1912,-829,-11072,-810,-7183,1604,7399,2089,7137,-504,1807,-1550],[-525188,-802001,22551,6644,175,924,-1430,1125,-3505,464,2553,1551,314,1255,-1084,442,3470,1267,-2161,203,1632,894,-1001,327,12564,6376,18885,2803,12884,-445,14195,-2251,6958,-2061,937,-1467,-1952,-2013,-13824,-841,781,-552,-1459,-505,16315,-145,2791,-1549,74,-1553,3190,-711,-2150,-573,2788,-1165,1333,-1664,-451,-2645,-1559,-1652,-7193,-442,4187,-1135,-936,-905,-61876,-4856,232,-824,-1020,-229,-43636,-862,-2462,1371,302,1626,2811,190,6728,3654,166,853,5169,-693,5386,1240,640,-487,-2312,-984],[-575133,-643410,-2137,-526,728,921,-2010,20,27,-1172,-1150,182,51,825,-2526,-685,-830,769,2853,686,-1705,259,521,1109,-3293,165,1565,1607,5092,1336,393,-1047,-1325,-796,697,-285,-462,-624,1467,-88,2242,1492,-391,-952,3772,-637,-2450,-605,3302,-140,-4944,-1276,2691,-840,-2178,302],[-679993,-556275,-990,-846,-550,1158,-1365,-138,373,856,-3643,1167,-2485,-975,-1004,975,2055,752,-2111,-445,1702,1884,-1856,-765,-1360,1176,-114,-1001,-1059,1206,-1986,-348,1508,-62,205,-621,-2123,-68,205,-689,1787,-130,-205,-1093,1639,-136,-246,-725,-1776,394,-237,860,-742,-1024,-835,973,1045,409,-3720,472,2880,1309,-3480,-829,-766,351,820,547,-1884,205,4436,1064,55,-1133,544,1225,10864,923,1064,-1227,-2678,-37,-135,-862,-4409,915,8478,-2021,-5368,-83,5995,-1332,1472,-2231],[-678832,-552438,1446,68,-1595,683,-2370,-501,-513,2406,-1589,571,10435,-78,2484,-1648,-2172,-2132,-1806,353,-517,995,-1445,-894,-2358,177],[-702952,-550825,-2529,-1311,344,1070,-764,561,-1257,-723,-132,688,-2782,94,882,539,-938,257,6623,713,-3793,-1197,4346,-691],[-716309,-540788,187,1308,1489,64,669,-1212,584,865,1169,-2084,414,991,246,-698,426,849,963,-249,-462,-1069,574,359,149,-994,-2174,-1034,-1503,719,1446,682,-1978,-42,-56,1233,-1255,-1600,-75,882,-1019,-502,206,1532],[-720151,-542023,-888,1439,-1014,-335,-538,1620,1943,-537,1191,1308,938,-1213,593,770,1397,-293,-1393,-716,916,126,-681,-660,1167,-376,-1141,-750,-1862,1491,2078,-2162,-1266,-525,410,-479,-1578,137,826,887,-1098,268],[-704550,-536116,28,-2753,1094,-1412,-3272,778,1296,-2713,-2823,1081,-588,2712,2754,-228,-1068,1637,1773,1409,806,-511],[-725297,-540754,-4792,-171,2465,621,-882,751,2055,957,-1566,421,-2056,-562,-487,609,-423,-2251,-2106,641,635,2580,-3463,-402,1068,551,-1304,869,1798,508,4826,-1013,-1279,163,515,635,-2294,-505,-1616,1563,3432,-518,-981,1099,1375,353,357,-1078,-136,860,1024,-197,291,-2543,256,2286,1799,-2206,56,1364,2088,-382,669,-584,-560,-1089,803,546,2343,-1098,-2531,-478,477,-647,-757,-594,899,-651,-1855,520,-143,-928],[-732074,-533178,-3768,0,893,272,-1166,1030,-2689,1299,-4379,-396,-4316,3418,11210,-3911,56,868,1070,-2016,568,1285,2521,-1849],[-651556,-546406,-2034,-2861,-6072,246,-272,-703,-5471,-786,-4905,1458,-12711,1130,-2182,-600,-1798,844,1319,-1106,-3604,999,1907,-1176,-3922,-461,-5182,1197,212,1304,-2151,-1290,-1244,427,-30,1015,-237,-1582,-3161,-35,649,1495,-1208,-1461,-3935,-54,-686,632,3364,1635,-3249,-1365,-1062,378,1478,310,-1705,95,-828,-1049,760,1606,-3381,-600,970,495,-409,956,-1135,141,-654,-620,765,-272,-1519,-810,-64,947,-888,-622,-147,739,-474,-739,-1093,622,-1898,-619,545,865,-1179,628,677,-55,-335,621,3016,-1230,-763,609,1651,-342,-2676,1304,2875,-962,689,348,-1198,651,2248,-464,247,843,2744,-1378,-547,756,1725,-338,199,1302,1519,229,1901,-229,-1539,-2607,1304,-8,-629,1055,1117,1042,3358,-1848,-526,789,1713,-485,-2969,1073,-1501,1629,-2656,117,-894,1496,7958,-3142,621,579,-1242,492,1645,637,2591,-2980,-837,2745,3231,-1617,355,999,2726,-1216,-1896,-1595,403,-583,1078,1492,995,-458,124,1251,1626,-153,-10191,3549,-1642,2801,412,947,7762,2170,81,1660,-8500,-1130,-2708,1594,545,2976,1041,437,-203,-833,917,-104,1543,1506,-2117,-38,182,1165,-1334,403,2875,258,2172,-1156,3204,2060,-129,1207,1863,697,2774,-2323,3612,1355,1841,-1059,3691,-4483,-1238,863,-2012,-2223,4394,-1053,1278,-2575,6858,-4525,5312,-1960,2844,-2160,6274,-1789,6992,41],[-738374,-527009,-1173,-68,1098,1099,-1371,-552,1098,1029,-2512,-1565,-610,1198,2404,1040,-857,529,3045,252,482,-804,-1604,-2158],[-748898,-520020,-744,-1156,-1072,1355,1139,1665,1256,-219,-903,1816,569,376,1024,-1646,-1269,-2191],[-743856,-509811,-127,-1057,-772,922,-2500,-1105,445,969,-1509,-682,-61,1022,-1284,243,3409,250,674,1078,-1024,894,2607,-1167,142,-1367],[-750406,-502895,-1823,-1470,-1003,362,1283,978,-2600,-614,644,2016,2112,-935,595,1170,-2806,996,4352,-332,-1062,-1141,2717,611,-116,-884,-2293,-757],[-752154,-490146,-606,-486,-970,1106,-1263,-866,307,866,-1288,-351,-575,766,2607,821,1788,-1856],[-751983,-497712,-989,1382,613,772,-819,68,615,552,-789,-174,-1268,2046,787,262,2163,-2208,-1391,2466,2137,-1157,-950,751,1502,348,-552,608,1992,-1644,887,2601,-1502,968,1311,567,-1454,-362,-462,948,1424,491,-1852,260,3614,1368,618,-1753,910,1490,980,-5961,-1594,-4113,1751,557,64,-870,-1127,-21,1018,-417,-198,-962,-689,280,491,-876,-1379,329,757,-831,-2320,-586,-879,620,1758,629,-2332,25,1850,827,-1539,462,-94,1826,1837,-240,-1787,1038,1437,159,971,1689,-1651,-279,624,-472,-1958,-1173,-430,629,-222,-4192,-1884,1273],[-744991,-485832,-1082,-1107,-3889,902,-369,992,1872,1143,1287,-633,-964,1110,759,2168,1529,-2509,-887,-415,741,-1456,1003,-195],[-751608,-482984,-955,2298,4518,-1059,-368,-1848,-1898,-845,-1297,1454],[-751499,-486584,-746,-481,-583,760,-351,2816,-2363,-482,2084,957,-1980,-206,1099,1230,-1062,-273,-110,1705,2122,383,2555,-4902,-665,-1507],[-737319,-452148,-361,-698,-2216,388,-2605,1362,3840,1150,1515,-1196,-173,-1006],[-739268,-446288,509,-652,-3828,-1105,-1551,1185,1466,829,3404,-257],[-733825,-445878,1413,-515,-393,975,1489,-34,-1146,1080,2100,-476,-546,825,888,410,757,-758,-546,-750,1086,750,1511,-909,-921,-1083,-1676,348,1433,-1086,-4194,-2299,-1506,1176,2002,223,-1860,114,-747,1462,856,547],[-743346,-432817,-726,438,1777,2150,981,3299,-582,2611,1363,3016,-107,3244,1469,233,-786,-745,2259,-444,2049,966,626,-420,-761,-986,1996,-3328,-2874,-758,547,-1576,-2130,-27,3326,-3042,-2158,-488,2054,-2606,-2734,99,1067,-2457,-1785,-597,-4871,1418],[-741597,202734,-1077,-2051,-5456,-310,-2788,-1402,-735,-1,729,1642,-1923,-1729,-9176,1040,-15037,-1623,1196,2585,4730,2800,310,968,-1575,978,445,734,-1477,820,-7224,-68,-4224,3269,-103,2314,-2464,3665,-4643,-880,-6419,1316,-446,799,-1078,-391,-4449,3294,593,319,-956,1098,136,-1508,-6176,446,-1056,1958,-107,-2213,-344,908,-988,-621,-1856,1160,-3010,-161,-3395,2080,5124,909,83,849,-2342,1070,-8824,263,-6556,-5199,-1599,605,-3500,-751,-1040,-2516,-4790,-1531,122,1670,-3437,-1109,-1097,539,4282,1712,2328,-273,-1571,1843,2328,3781,1649,1351,6545,1587,1673,1250,568,-718,9500,2641,6382,-364,524,-1106,3796,1652,-1371,-819,1371,-956,5393,1233,1784,-2083,6385,-521,-579,-837,1992,-553,3392,-3585,5307,-97,472,-744,265,707,6430,-2999,1770,-2171,820,962,545,-1615,2960,-278,922,-1385,-2509,2459,583,443,4221,-2640,-205,-1099,-2098,572,1062,-1354,1697,1298,2765,-2087,-755,-901,817,827,1341,-342,-632,-704,1898,22,-682,-621,756,-410,814,410,-694,565,1379,22,3504,-2095,3332,442,1255,-1056,-1649,-1240,1923,-679,-2192,143,458,-1403,914,851,820,-962,5527,164,2628,-915,3426,-3228,2333,-131],[-1800000,715367,9254,633,6798,-593,9514,-3037,-4871,-1956,-15707,-1217,-4988,723,0,5447],[1727487,-432797,-10,-2875,846,-345,-1509,-376,3836,-88,279,-2061,-961,-347,-482,1377,170,-1542,-2022,1127,-3408,-619,2251,720,-2304,451,-410,-1269,-10303,-4142,-1722,-2684,293,-3585,-2770,-3329,-601,-2436,-2393,-2243,1326,-705,-2025,-1195,2198,1161,20,-960,-4448,-1053,-4848,-4860,-1896,-246,961,-75,-514,-494,-6681,-1329,-1911,1217,-2534,-542,-2258,742,124,-796,-1103,935,1173,267,-162,827,-670,-615,-1307,1417,-3326,-565,-2486,2336,-2948,-1140,-5332,536,-908,664,2813,2096,-3364,-1441,1925,1577,-1173,-98,526,793,-2691,-1351,150,1884,5310,1099,-2465,-211,1167,690,-1090,556,2729,1026,-3403,-840,530,1660,1849,-273,-1270,1197,3802,-1614,-1582,1515,2613,137,-2613,437,-354,1368,1586,-518,-1158,830,636,625,736,-967,826,415,-1232,868,1842,-296,-1367,732,1868,1216,1284,-1502,-565,2033,975,35,129,-962,-193,1475,1306,-309,-847,677,1573,945,1806,-938,-962,1917,5345,4661,4328,420,9141,4235,5210,3358,505,1310,5691,2635,3670,3927,2427,6844,3871,1008,2156,2513,689,1228,-329,4045,4891,3591,4009,36,-2546,33,-818,-1268,1961,-1960,1608,464,866,-5105,4847,2515,1002,-434,588,625,-652,215,1711,898,1813,-76,-2543,-779,-18,-963,1770,490,-1644,-2327,3427,1160,-2377,-163,526,1127,274,-684,694,545,-968,821,496,420,1846,-43,241,-975,1192,612,-1591,-1065,492,-730,-2813,-907,3905,634,-2751,-2207,2358,-3177,-5632,-6821,-1646,-544,-2713,-4628,-3723,-1489,-1663,-1769],[1769537,-396075,1652,-597,-2571,-4735,-8950,-11063,-7293,-3733,-557,2024,-3162,-16,241,1950,-1043,-249,247,-844,-2007,419,2566,1877,2753,4298,975,3781,-550,1618,-2165,2181,-3997,896,-2486,2129,-4678,1499,-919,1626,934,1669,5623,1714,1790,1445,1158,7138,2328,75,-1506,126,960,1178,-999,-184,37,1133,1853,1221,-1267,-150,-1326,3530,1201,1129,-1315,-488,-1481,2850,1090,-67,727,-1749,649,781,-883,137,2318,509,-1626,932,470,657,-3325,-894,-3180,5790,2491,-2124,346,2924,-1950,355,2539,962,-2197,-409,1452,1191,-565,391,-614,-1036,-478,1099,-1024,-273,1366,-963,-583,-267,-1854,1001,-1672,2978,-279,-893,3227,-3880,-1230,-519,-6726,8283,2537,2583,-956,384,-1953,-2420,-979,1251,463,891,-690,-684,74,894,-1639,745,1055,977,-417,1641,-4826,4651,287,681,3765,1,-412,-1104,-680,555,-626,-748,1000,-1097,283,988,873,-2574,1751,-997,-316,-983,1775,2114,147,-1849,1276,-337,18,874,1962,-800,-241,-894,1306,962,2370,-1358,-1129,-805,1361,-1527,1005,472,-966,480,1980,751,694,-1743,-899,447,2370,-2653,-929,-489,1302,-2003,-2469,1302,-72,-1287,1511,120,-69,-1576,3836,-3637,-1298,-31,281,-1328,-622,756,63,-1821,1340,-172,-1334,-204,956,-1924,-1980,274,591,-1111,1955,564,157,-1068,438,1205,279,-962,640,589,663,-959,1476,282,1262,-2649,1956,273,467,-717,-1733,3869,1009,786,-395,1548,-1405,1017,1751,219,959,-2561,2236,454,-1381,-1568,1372,342,1246,-6289,1937,-1550,-1792,1101,73,-1170,2169,-877,27,1012,9142,-4034,4258,1079,1820,2376,2532,1331,5585,-1375,-2022,-3320,-482,-5191,-2203,-1774,-1474,67,-496,-3831,1161,-443,-869,-1262,-599,1667,-4388,303,-3483,-1404,-1275,-1493,162,-2588],[-616298,568463,1099,1024,1812,-137,-2460,-1633,2003,5,-40,-1490,-2587,1133,173,1098],[-1722431,648159,1997,-647,-5898,-668,1719,1432,2182,-117],[-965549,694792,-1487,1073,5343,-160,680,-1032,-418,-1148,-4118,1267],[-786142,685063,-3564,-314,3017,1099,-1736,825,3791,-478,-2608,-962,1100,-170],[833051,708055,1643,-678,-1646,-931,48,-2015,-2443,-778,818,2846,1580,1556],[-1281383,518640,-1127,119,918,1589,2058,142,-642,-2768,-1176,-249,-31,1167],[-1272408,524264,28,-1135,-3386,-1267,-1415,-1980,-1841,-200,1512,2820,5102,1762],[-1289301,526144,-512,-1607,-2948,2737,10,973,3450,-2103],[-1304474,539818,-418,-825,-1866,617,536,-1046,-933,13,416,1315,2523,1108,1901,-1262,-1203,-1360,-1268,61,1473,1237,-1161,142],[-1336073,560785,3220,687,-258,-1493,-3916,-951,-922,408,1876,1349],[-1325484,563044,1486,460,98,-1149,-938,-409,3916,-882,-1098,-142,685,-1632,-5119,1291,-576,1644,1546,819],[-1326129,564006,-343,-1182,-1725,-462,-2355,1086,1310,1072,3113,-514],[-1320040,563392,757,-1446,-1440,-751,-2659,1383,-372,2307,3714,-1493],[-1329596,567880,1433,93,2829,-2170,-3852,-733,-410,2810],[-1356016,571716,-266,-1614,-2129,-205,1303,1787,-1446,547,117,1016,2285,-402,136,-1129],[-1461886,604022,-4116,-1570,-818,410,1917,751,-2323,249,1345,978,3995,-818],[701306,665563,-2600,-784,-3252,1131,-1208,1774,-2939,282,9191,-877,808,-1526],[140278,682626,1311,-73,-482,-482,-3366,-475,516,-528,-3690,-358,1324,886,-1098,273,1366,397,-1159,157,1367,520,3464,430,447,-747],[-1044901,685159,243,-990,-1894,-189,-4308,1527,5959,-348],[-1016940,687703,0,-1164,-1309,-9,-199,-819,-5071,1161,3273,1366,3306,-535],[-1002068,688039,-1856,-888,-788,847,-1321,-442,-280,2401,3078,74,1986,-962,-819,-1030],[-959445,694208,-669,620,2103,1503,4299,-1195,-1624,-1822,-2123,75,905,706,-664,1461,-1135,25,553,-894,-1046,-1248,-1077,155,478,614],[-1003514,704897,-3042,619,-589,1299,5207,-1025,-1986,63,1632,-1208,-1222,252],[1676637,-781274,-2582,-1218,-10904,-611,-2173,425,-1117,1582,8096,-1020,7160,2192,1520,-1350],[1638035,-746895,4989,1368,-2643,-836,691,-998,-1812,-361,1118,-341,-744,-601,-2367,839,-389,570,1157,360],[1648403,-673393,857,-918,-510,-840,-2178,-232,0,2775,1831,-785],[-608868,140101,-683,-2954,-1234,1651,1309,2225,608,-922],[-1223594,479766,-273,-717,-1525,673,-680,1816,-1369,521,875,1792,1390,-911,-2061,-602,1431,-453,451,-1826,215,849,1546,-1142],[-1266587,497878,-207,-1960,-3076,2233,2185,684,1098,-957],[-643806,625275,-2135,-1577,-3694,950,1714,279,-757,348,665,410,4207,-410],[-748380,684202,267,-962,-1849,137,-3828,1611,-214,1099,1615,1161,2190,-438,2461,-1955,-642,-653],[-783945,696467,2391,1072,2134,-1072,-1503,-684,-7884,-976,4862,1660],[-870842,699894,-2948,1166,2625,551,5190,-482,1371,-961,-6238,-274],[-970720,731381,2628,540,2409,-1396,-1418,-1108,-2629,-121,-1677,1293,687,792],[-953623,745908,1067,-720,-940,-229,-5204,853,5077,96],[-965751,754377,-2976,-803,-1822,1418,6798,1608,4647,-993,-2953,-1027,-2186,1232,-1508,-1435],[-944853,759784,1688,-2141,-4273,-28,-1667,1759,4252,410],[-788954,761230,698,-608,-3504,-1042,2795,-1154,-3827,339,-1589,-811,-3139,874,8566,2402],[-1011597,765817,-5274,69,7146,1469,7248,39,-9120,-1577],[-896750,767326,-1843,-1162,1843,-1098,-3024,-289,-6171,2732,6123,915,3072,-1098],[-1148370,767598,2054,1018,7855,373,3926,-1254,-2197,-693,-11638,556],[-1024487,777399,-819,962,821,452,7233,252,7932,-1620,-8586,-651,-6581,605],[737351,-531124,-2617,-768,-2374,2072,4991,-1304],[-226821,161136,-1240,-1277,-1579,663,484,1918,1917,-314,418,-990],[16060,390913,-2029,-2590,-1865,528,1402,1925,2492,137],[200921,394335,136,-688,-1939,656,-2853,3179,3215,422,-1030,-1377,825,-274,90,-1523,1556,-395],[254499,400362,-1009,-2485,-983,1308,-362,-1151,-1675,342,-136,1577,2518,-419,1647,828],[-10828,507133,-1964,-1308,-2903,755,2510,1142,2357,-589],[-1778003,517957,-1332,-1970,-1679,667,1460,983,-2584,1123,2615,488,1117,-881,2184,205,-1781,-615],[-1731234,521080,-3668,-863,-5692,1030,9360,-167],[-46121,540570,-1781,68,799,1568,3590,1932,394,-1266,-3002,-2302],[151514,551332,-787,-1416,-3885,1097,767,2080,3905,-1761],[-50708,555093,-2339,-472,-882,1845,1946,577,1275,-1950],[-60304,557291,-2569,-1507,441,817,-820,553,752,614,-2535,-955,583,1675,1138,412,205,-716,1708,1230,1097,-2123],[-57976,561126,1083,-8,-2728,-3070,-1003,47,-128,1065,1889,601,-970,328,1857,1037],[-27277,589709,-961,-894,-5429,1346,429,1113,1411,198,1882,-739,-1222,-751,3890,-273],[207915,700924,-4016,103,479,840,2961,500,905,-268,-329,-1175],[236560,705033,-4397,-2205,-1343,189,526,1128,-957,-735,-1849,667,3215,1399,1031,-710,290,738,2317,-55,-1483,731,1825,-48,825,-1099],[240669,706610,347,-723,-2974,-754,-1687,1787,1802,592,2512,-902],[261360,710377,-5826,-1098,-1371,552,1445,342,-2683,108,1792,745,2468,-506,-1651,888,1139,245,3625,-488,-1400,-645,666,-500,1796,357],[-538966,710825,-574,881,3422,1511,2297,-1851,-1303,-989,-3842,448],[-557394,726142,-952,252,2274,1196,6418,533,-4017,-2224,-3723,243],[-715763,773904,2328,-135,-2240,-459,-5643,-94,-4450,900,10005,-212],[1002068,-26935,-683,-1270,-1229,-137,-410,3403,2322,-1996],[1301605,325463,429,-2074,-2079,-1482,-342,614,1030,547,-846,262,232,2004,1576,129],[1350027,346084,-1069,-2357,625,-1023,-2296,-795,-454,1373,3194,2802],[1564605,508737,505,-1079,-1052,-1357,-2258,583,194,921,2611,932],[1371712,551195,-962,-1863,-4046,-259,5008,2122],[-1604974,551946,-3215,-751,-347,2124,1576,750,166,-1002,1201,864,-206,-1575,825,-410],[-1722973,603513,-3027,-215,-4576,1686,1326,1083,1132,-1287,5145,-1267],[-79626,711749,-434,-1424,-6137,-744,-3669,-1473,-1308,641,6006,1396,1911,1331,3631,273],[1379142,715585,282,-640,-2490,-751,-7015,981,9223,410],[747254,731071,2362,-471,-2590,188,-463,-2202,-5630,1692,1184,868,5137,-75],[1202786,731009,-5579,-671,-862,944,6441,-273],[759226,735237,-6184,-1149,3152,1446,4145,256,-1113,-553],[1362590,739575,-1237,-783,-7813,3799,6568,-1556,2482,-1460],[191603,745260,1231,-820,-2097,-966,-2839,1308,3705,478],[870290,749915,1098,-546,-852,-461,-3667,51,2327,-761,-7062,836,8156,881],[822396,753757,-1984,-379,-282,-1606,-1422,1387,-1823,-389,-1961,850,2594,1013,-130,-808,2008,110,-426,989,2737,273,-61,-820,-1516,63,2266,-683],[1359914,755272,-80,-1100,-5334,-415,2431,4936,1717,-1646,3195,-888,-1929,-887],[966441,762670,-485,-1098,-1488,1144,-2007,-666,1504,-273,-518,-727,-10786,1136,838,702,12942,-218],[1119588,766022,4084,559,3469,-1376,-1462,-770,-6091,1587],[1493747,767382,-1746,-1114,-7683,25,9429,1089],[965274,772055,620,-614,-3544,-1536,-10031,158,12955,1992],[896892,772806,1278,-700,-702,-462,-6122,533,1698,902,3848,-273],[1077041,781372,-2531,-840,-10560,777,13091,63],[270208,786989,-2832,-724,-3413,1487,6245,-763],[121428,782370,-10210,2019,-5732,3323,-642,1195,5154,-565,1840,-1006,-1235,-409,2123,-825,-136,-820,6132,-803,2706,-2109],[294390,789050,-15970,-615,5766,1235,10204,-620],[776136,795219,-9175,-443,-6447,1709,15622,-1266],[513469,799533,-13016,211,9557,1281,2638,-462,-636,-454,1457,-576],[500813,800681,-5500,907,6972,672,1071,-444,-2543,-1135],[330986,802277,4976,-245,-7651,-700,-13540,-293,16215,1238],[798067,809743,6305,-341,-1108,-797,-13518,-179,2361,1187,5960,130],[915472,811538,-3610,-970,-12923,1168,16533,-198],[625037,816528,-3972,273,5412,415,11582,-615,-3384,-710,-9638,637],[582954,817142,-4041,-62,2540,688,-1675,398,14622,12,-11446,-1036],[1662434,-506008,-791,-860,620,-67,-1036,-69,1174,-1506,-1789,203,-210,787,-1435,-993,1821,1757,171,1397,1919,-68,-444,-581],[1132166,-260680,-393,-576,-2234,3526,56,2905,2571,-5855],[1298412,-78779,-648,-1775,-1912,1534,473,1060,2087,-819],[1205462,-59382,-649,-5391,-330,6334,403,766,576,-1709],[-185503,760541,0,-1098,-1030,-410,174,788,-4705,4914,114,1084,3318,67,-2217,276,-878,1181,3993,-788,-345,-2724,1576,-3290],[-180065,776369,-2607,198,3391,2005,3108,-506,-1916,-1511,-1976,-186],[-189178,784435,127,-1020,-1583,-327,1697,-984,-3774,203,-181,1374,3714,754],[-194596,819532,-1986,1409,2970,187,7303,-2931,-4141,54,-4146,1281],[-321433,-796611,-4579,0,3789,1409,3088,-526,-2298,-883],[-738868,-731201,3643,-100,-5134,-2769,-1150,1278,2760,895,-119,696],[-1046871,-730965,1544,-780,-3268,-322,-2959,2014,1968,627,2715,-1539],[-944914,-725224,916,-850,-1050,-253,-7695,-191,6934,1829,895,-535],[-161861,-725905,833,-969,-2788,-26,-1347,1709,1783,585,1519,-1299],[-126595,-720595,1698,-1076,-1643,-322,-3134,1430,3079,-32],[-604353,-705968,-2812,-1138,-2657,897,1477,1085,3296,-51,696,-793],[-672882,-677301,-2223,-594,-2643,1037,5911,860,615,-427,-1660,-876],[-661902,-658237,1522,848,-360,749,1140,1107,3352,184,-407,-1252,-2475,-457,995,-1341,-3767,162],[-573146,-644365,4362,1008,-3407,-2297,-2285,310,56,822,1274,157],[-557196,-634754,-2453,-1061,-2756,1028,4341,713,868,-680],[-565460,-630993,-720,479,1412,747,4418,-809,-2385,-1209,-2725,792],[-550780,-610932,4265,-133,-5952,-1605,-2023,1520,3710,218],[-460070,-606127,719,880,4579,-209,2865,-873,497,-1032,-8660,1234],[-638884,-547299,-784,-851,-3443,374,-3133,-1261,-1343,714,2361,506,-197,661,1579,-688,205,784,4755,-239],[-751260,-504943,-894,-1026,-1302,362,550,-2211,-1712,193,547,887,-1067,247,1544,586,-1092,962,3426,0],[505516,261942,941,-484,-804,-3563,-1164,3721,326,810,1118,-40,-417,-444],[1548367,496501,683,-193,-899,-3206,-2091,-175,2307,3574],[-787576,561679,-1673,-69,1472,2539,1069,282,155,-2069,-1023,-683],[590017,799806,-2053,630,7327,773,3982,-1260,-5552,-752,-3704,609],[526229,801833,-4400,928,7230,1365,9636,-1417,-3796,-991,-8670,115],[537980,804729,1749,564,-896,814,3858,-220,-1330,-327,3290,-745,-6671,-86],[602562,810364,14455,689,-7139,-1833,-9178,576,1862,568],[585635,813244,4544,790,3675,-728,-8219,-62],[-1623398,-829238,7640,-1005,-8266,-1241,-8589,674,-5501,2341,14716,-769],[-1583468,-819015,5193,-1232,-2397,-775,-9520,3145,6724,-1138],[-1504838,-773432,-10277,724,5263,485,5014,-1209],[-1485336,-769496,524,-516,-4587,-268,-2991,316,-658,844,7712,-376],[-1461648,-769313,-8667,-740,-987,1235,581,579,9073,-1074],[-1485295,-767966,-3976,-532,-5636,829,7436,509,4206,-408,-2030,-398],[-1502326,-767775,-6429,370,6695,537,1279,-517,-1545,-390],[-1468104,-765960,-2534,-321,2241,-730,-1116,-159,-4142,996,1249,1119,4302,-905],[-1474605,-760978,5522,-92,2470,-1686,-7992,1778],[-1454404,-755800,2396,-1058,-1822,-322,-7768,1482,2890,652,4304,-754],[1699617,-735144,-2955,-1166,-2074,761,2928,2348,2101,-1943],[687787,-721165,839,-770,-535,-463,-4144,-573,2528,1878,1312,-72],[-32281,-710528,2835,-1722,-3931,320,-716,1265,1812,137],[-59398,-704226,549,-1268,-2652,-654,-3037,1704,5140,218],[32199,-703923,327,-944,-1894,-1067,-3808,-296,-1016,987,6391,1320],[722004,-706070,-4134,-8,-1637,2530,1851,889,3920,-3411],[40488,-703030,4200,584,1530,-1081,-762,-1199,-2142,-319,-2826,2015],[14110,-700402,540,-1103,-2672,-2559,-2410,2147,227,1261,4315,254],[856593,-667437,2819,-1462,-3282,-967,-3544,2204,4007,225],[969172,-660544,1137,-862,-1224,-708,-6119,279,1710,1328,4496,-37],[1032913,-653920,1093,-659,-2284,-27,-682,1560,-3518,1263,3409,47,1982,-2184],[88259,567438,-1675,-657,-1437,601,1369,1560,2647,849,-904,-2353],[-715080,710173,1645,-97,-626,-910,-5960,-1047,-2259,1098,3683,1569,3517,-613],[-958524,806528,-2581,329,6328,227,5064,-693,-8811,137],[-431717,600739,-484,-825,-3563,894,950,-415,-1087,-1163,-3290,820,1966,578,-4071,792,9579,-681],[-411470,632844,242,-723,-1173,757,203,-636,-1950,80,-4485,2406,1819,240,5344,-2124],[-374540,657925,386,-585,-820,-137,1843,-410,-1777,-689,-2205,438,830,-500,-2474,-271,-1116,1235,2941,2046,2392,-1127],[-524849,712643,-4725,-1099,-2201,1732,7684,261,816,-553,-1574,-341],[-532939,715386,-1433,199,0,1099,6777,-69,-5344,-1229],[-703566,774178,-7233,-400,-2227,747,9460,-347],[-532748,821723,-647,864,945,404,4582,184,15970,-3222,-9154,1,-11696,1769],[-478522,827836,-5606,692,9061,-244,-3455,-448],[504766,810700,-1292,210,1822,769,4472,-620,-5002,-359],[-198100,748909,750,-356,-4033,-1560,-5424,1217,1316,869,-506,911,2606,552,3774,-552,-2147,-951,3664,-130],[-193180,778833,825,-546,-730,-250,-11814,1560,4942,402,2490,-1055,4287,-111],[-191244,787107,-4863,593,5350,1611,-760,-627,1310,0,-1925,-758,1714,-136,-2396,-131,2607,-205,-1037,-347],[-175329,790322,-4321,-763,435,1068,3160,1311,1996,-705,-1270,-911],[-195229,800303,-1812,273,3542,1556,6469,-867,-8199,-962],[-177328,815956,-5487,1229,4877,277,4582,-1376,-3972,-130],[-898924,-728845,5617,-435,-3026,-1558,-4992,-106,-2038,1070,3308,107,1131,922],[-699042,-549968,-461,439,1076,107,-729,553,2021,-619,-148,843,5640,-913,-7399,-410],[-754481,-497750,-1693,-892,-94,1079,1160,381,-1027,818,2193,454,2135,-3144,-1590,458,-265,1393,-819,-547],[-753284,-485522,-2133,-1487,-649,398,1659,506,-2347,273,690,1440,2620,118,160,-1248],[-752706,-480278,1028,1342,3795,813,-466,-1956,1075,-980,-3250,1196,-2182,-415],[-747529,-458076,-279,-2039,-2935,-823,-101,670,2253,281,-2197,137,-295,1108,2248,-552,-870,665,2176,553],[-1690303,-831542,1831,-726,-9550,428,-20992,3419,28711,-3121],[-1198210,-741208,-905,498,2754,698,-2675,1762,7802,441,2526,-1048,-3523,-1584,-5979,-767],[-609514,88278,2190,644,464,-1032,-1606,-1513,-3233,-424,435,1612,1750,713],[-800599,-26628,1527,-696,-2238,-2885,-1349,24,552,2936,1508,621],[-901920,-5383,-68,-1433,-1383,-954,-2074,954,839,1678,2686,-245],[-509737,-2912,-650,909,914,1883,1813,584,1107,-702,-206,-1308,-2978,-1366],[-498323,-1031,3357,1887,1491,-953,-1159,-1183,-3689,249],[-908114,-7306,-1173,-2397,-5072,-272,-300,1896,3791,2254,-2882,3006,-483,2533,-1801,144,1061,1203,1737,332,1500,-3677,2176,-1937,-341,-1571,1787,-1514],[-500369,2997,5065,541,-2993,-3425,-1748,-641,-928,837,-2003,-189,-861,1179,169,846,3299,852],[-1131382,290649,-3579,2203,-750,2548,1759,-807,249,-1493,2018,-339,303,-2112],[-1297430,532353,-266,-759,-1698,95,-3861,2311,-884,986,758,177,-1890,364,118,777,5413,-1724,2310,-2227],[-1327030,547012,-1399,-74,-655,1445,-2395,1161,-342,2812,751,131,1508,-1844,-1303,279,3835,-3910],[-1338847,564901,372,-1919,-1276,532,832,-1216,-496,-1267,-978,95,-130,2062,-379,-1261,-999,-146,1037,-859,-622,-805,-1160,2487,1045,520,-1325,-142,106,646,1036,786,1391,-680,49,1125,-2717,724,2197,887,-2712,296,-481,1761,2982,-64,-1571,956,2519,-567,1078,-1246,-889,-1214,1314,1707,1452,-387,-187,-2041,-1867,495,379,-1265],[-1339127,570828,6494,-1575,-354,849,2463,-273,1167,-1161,18,-2252,-769,-355,-3356,2315,2673,-3073,-5421,-881,-581,4115,-857,-415,-1232,892,1506,-73,-2806,1235,1055,652],[-1343540,570927,-2606,-825,-187,2140,1763,876,-993,860,2433,-655,69,621,-2631,976,2152,526,-2129,-335,-867,871,-1529,4572,752,1235,-524,-684,-1239,907,-534,2037,2678,-2365,5162,-49,3877,-5746,-5175,5092,826,-1284,-924,269,274,-1599,4492,-3741,-2328,485,2078,-1560,-931,-514,-2178,839,911,-1312,-2692,-1637],[-1519660,583328,-1508,-1849,-1598,1163,-935,-611,962,-683,-2743,-484,-284,1203,-2283,-2152,-4247,1774,3245,-5,-2048,1030,3426,-136,68,1024,-1229,484,2328,750,1508,-204,801,-1403,703,982,2326,-200,-267,-1673,1775,990],[-1471072,602862,1849,204,-4059,-2363,-1641,-2085,-4231,-691,2123,2048,5019,2447,116,1200,1785,-146,-961,-614],[1614871,690267,279,-921,-1058,-413,464,1077,-3208,909,342,2334,-765,1395,2820,811,-554,-3032,1680,-2160],[-638468,111354,591,-1616,-1104,-888,-5105,825,1885,1240,1710,-1008,725,1276,1298,171],[-608104,144620,-2592,47,736,983,-1636,1019,-599,1796,3402,-692,-582,-1109,1271,-2044],[-613629,152018,-1061,4321,2113,-1613,10,-1873,-1062,-835],[-615517,162855,-143,-2520,-1289,-843,-1025,3630,2457,-267],[-615442,162854,817,2277,968,-1643,2021,-958,-2985,-507,-821,831],[-732587,188785,-375,580,954,322,3547,-1416,374,-1067,-4500,1581],[-736471,210616,2572,1717,2289,-634,1564,1445,-1252,-3207,-958,-412,-4260,-387,45,1478],[-825680,216365,-266,-947,-3116,-1043,-1723,317,-1133,1611,2327,-683,-1265,2383,961,1481,2858,-556,1357,-2563],[-678808,604968,338,-804,-1258,-1261,-4466,-806,1781,3759,3605,-888],[-648406,613515,-6436,2710,7672,410,-751,-410,1421,-178,-293,-1094,-1613,-1438],[-702406,626156,466,-481,-1680,-406,-3659,265,-1973,1925,1512,254,-3833,322,1222,257,-2009,572,7435,-1194,2519,-1514],[-775380,632878,-217,-1030,-3811,-977,-6035,3621,1038,702,5962,-469,3063,-1847],[-766889,634858,1440,-193,-1571,-968,-2801,376,-4640,2538,3258,239,4110,-1172,915,-461,-711,-359],[-850011,660076,1439,-409,2831,-3311,-2268,-685,-3118,1950,-666,2257,1782,198],[-844735,660902,4521,-25,3287,-1620,-937,-1129,5741,-1068,-1548,-874,-2158,874,-2560,-538,1536,1029,-4574,117,181,1399,-3489,1835],[-733583,678381,-10440,-592,-2379,778,-1350,1727,3267,462,1101,1051,1240,-453,-410,-719,8092,-705,879,-1549],[-865771,682906,1693,-828,353,-2712,-1053,-1537,-2023,-478,-2403,1263,-300,692,1133,614,-1503,923,2397,2027,1706,36],[-790798,688790,-1884,-467,-1548,951,2188,1575,5825,1782,-1006,740,4096,500,987,-842,-2427,-738,-3899,-3212,-2332,-289],[-766923,694109,171,-999,-2684,-1030,424,-1025,-3638,412,-1222,1198,1371,1686,5578,-242],[-799711,696331,-1064,38,1411,-1000,-622,-368,-2320,407,-74,855,-962,-682,-1626,1094,-3172,270,956,615,3157,-858,-1013,1056,571,246,2409,3,557,-773,4779,970,2177,-194,1066,-1065,-6230,-614],[-992474,738550,-1929,540,6878,1246,11093,386,-5002,-1938,-11040,-234],[-1036384,751995,-1243,-1089,-4668,-717,-7001,1222,5264,2915,5827,-659,1821,-1672],[-1028733,757661,-5133,0,3352,683,-859,167,924,551,10636,455,-8920,-1856],[-1025716,759927,-11200,-1037,-2846,553,15324,1456,1170,-671,-2448,-301],[-1177847,758965,-4177,-2949,-4115,-979,-7951,979,7878,3205,8225,1895,3362,-233,-3222,-1918],[-1038114,760336,-5831,479,-714,791,2634,648,14759,902,1960,-1584,-12808,-1236],[-1043980,764687,-2833,1335,6567,683,999,-304,-1335,-720,2621,550,7857,-1996,-3259,-918,-10414,-68,446,446,-1291,272,642,720],[-896613,773564,-4326,-1523,-3111,-9,-7745,1910,-298,1812,3276,823,5776,-283,5284,-1430,1144,-1300],[-1043945,771925,-3967,-826,-4334,546,-8691,5651,5907,-85,5069,-1840,-198,-1225,5946,-1067,268,-1154],[-1136863,778666,1093,-516,-1455,-458,-5782,-559,-8175,2464,7909,1211,695,-914,5715,-1228],[-1001522,799980,3728,1528,6597,-171,4137,-1667,-691,-623,1237,-1125,-1888,-1223,-7434,2288,-4866,-205,-1099,335,279,863],[557879,-211034,666,-536,-425,-1855,-2370,-254,-2254,965,-1242,2417,620,1180,2910,369,2095,-2286],[577957,-202228,-1235,-2569,-3643,354,2886,4617,1992,-2402],[434666,-118217,-289,-1099,-2199,1813,587,3707,1184,-206,717,-4215],[395435,-63212,-350,-1416,-920,1614,-129,-723,-2050,1529,-82,3066,1231,1958,1030,-4737,820,683,450,-1974],[396431,-54140,205,1268,1173,478,-1310,485,962,-143,-620,3149,1374,-1035,345,966,-599,-5096,-1530,-72],[66814,4071,751,-1570,-2299,-2260,-557,2438,2105,1392],[89227,37507,285,-1233,-2650,-4301,-2360,756,-81,1484,1375,420,876,2630,2555,244],[-124930,75680,-567,-1784,-4020,1858,3303,643,1284,-717],[-234568,150237,-750,-1151,-1833,599,-644,3432,3227,-2880],[-250470,170351,-2517,-1177,-617,1378,2578,1414,1313,-893,-757,-722],[-153916,280302,138,-1779,-2002,-1179,-2432,1874,1150,2456,2969,124,177,-1496],[-164277,281497,-2650,-1499,-2234,3552,7748,2284,-2142,-2022,-722,-2315],[-139726,287359,1482,-541,-1093,-4376,-4095,-1935,-1639,205,2827,1474,2518,5173],[-177558,288185,-813,-3631,-1597,3247,857,755,1553,-371],[-134830,292399,652,-310,-642,-2094,-3853,-1346,688,1832,3155,1918],[-167887,326867,-1881,-395,-2753,1673,3324,267,2470,-826,-1160,-719],[282398,364325,-1502,-3774,-3569,-1400,-484,2430,2154,1821,3401,923],[-251978,378644,410,-1099,-3489,-478,-3538,1472,6617,105],[207336,380624,-2238,484,-645,1654,-999,-941,545,1820,1299,-266,80,1364,2599,-3426,-641,-689],[261636,385428,-515,-3202,-1023,-659,-1200,639,992,1587,-1401,2011,3147,-376],[33545,397844,1199,-347,-205,-900,-3931,-3906,-2742,1068,-1049,1828,-1890,-885,-1419,1063,4624,2961,3663,962,-826,-553,1099,-205,-703,-1042,2180,-44],[43029,399255,-548,-1090,-4174,1196,-275,820,3019,613,1978,-1539],[-1764372,517883,-2732,-1713,-1040,-15,-127,1045,-1508,-1197,1576,1682,-845,391,2006,-193,-546,1651,2129,267,-956,-1229,2043,-689],[-1740520,522408,-1508,-280,1039,-998,-3143,8,18,-710,-9291,-280,10012,1714,1110,813,-2072,552,2452,952,1793,-598,-410,-1173],[-40981,533096,-3085,-1790,-1644,1449,0,1173,2463,267,2266,-1099],[-1678575,533928,-4301,-1498,-4785,-3291,-3452,-903,2402,1304,2477,3202,2626,-29,-458,1382,1698,1206,4298,-100,-505,-1273],[-1662943,537280,-3014,-1918,-688,620,53,-1073,-1357,794,427,-1194,-2552,17,-5008,-1927,-3418,497,8900,2266,-1844,204,106,752,1403,-137,-345,867,2263,-730,-273,763,1235,130,-4507,1087,1346,1314,3870,434,247,-1736,2395,1775,1455,-1030,-3502,-1912,2808,137],[136983,543921,249,-1137,-1062,392,739,342,-1912,-69,-1401,-694,476,-473,-2917,1099,1514,478,-1099,409,1161,553,-1297,608,2260,423,-205,-615,1582,-354,137,825,-2675,-62,-223,887,1598,349,338,-1030,2461,-190,-953,-943,1229,-798],[118452,547319,-345,-768,-3363,-290,-4752,1607,1090,447,-758,878,1993,419,3630,-1501,547,1024,1958,-1816],[106663,550643,-6004,279,901,479,-1524,572,-181,-695,-1007,2211,-1813,1132,1087,-210,-1359,546,6313,1225,2112,-848,-473,-903,1376,495,185,1210,1148,-1261,-1884,-449,1439,-23,1364,-1500,-1680,-2260],[-56883,564348,-1204,-1159,-5574,33,3453,598,-1824,-17,1865,1233,-3215,485,1869,997,4630,-2170],[171245,573193,-6960,-11013,-91,3676,5471,7190,1580,147],[-65641,573466,-2197,1098,679,578,1091,-703,-337,1634,3296,-1447,-1048,1832,1048,570,1570,-1133,0,-2839,5065,-410,-3593,-2362,1613,1599,-4729,-273,-1639,1508,1583,-4,-2067,1041,-335,-689],[190402,578679,450,-421,-2781,-914,-424,-1075,85,-1547,1531,-796,-5199,-2496,-949,-1949,-1728,-261,1515,1707,-893,-273,-1015,1936,798,1205,-510,1687,5495,3657,1258,-881,478,893,1889,-472],[-69551,577438,-1700,931,2860,987,-2737,546,1782,621,-1236,-137,-546,1434,2055,348,477,-1099,-99,825,1601,0,-1092,957,5955,2141,556,-1527,-1986,-1093,2061,-204,-4594,-1304,2670,-478,-1925,-211,894,-410,-820,-552,-1235,75,-484,751,1174,546,-963,0,-757,-546,1030,-1236,-1260,185,451,-673,-2132,-877],[202088,602247,-1509,-341,-342,1229,-74,-1298,-1017,345,1359,-1204,-1020,-501,-1855,262,-1160,1918,1496,341,176,-1092,1201,918,-1569,726,1049,506,3953,-1269,-688,-540],[-10970,604165,-752,-689,824,-751,-1296,-342,956,-887,-894,-422,-614,-2532,-1014,544,1083,3366,-1434,137,614,-478,-1057,-549,-2348,1289,4298,699,-1856,1373,-1634,-90,824,735,1426,-447,-957,273,1787,1037,-688,-2409,1527,958,658,-672,-691,-217,1238,74],[-72226,621706,272,1440,1228,-243,3707,-3463,-5207,2266],[-70551,622904,1266,446,212,-956,935,540,2497,-1576,-1037,143,758,-335,-628,-553,-4003,2291],[150005,683651,-8020,-2123,1577,893,-1030,75,502,624,1922,-59,-1120,664,7888,819,-1719,-893],[165286,687220,-310,-1680,-3916,-155,-1651,-1582,-647,-112,-54,1263,-2328,-1912,-2996,278,2729,1429,-576,363,-5669,-2417,3700,1917,-1395,957,4132,552,-1918,956,2749,-63,-2580,676,1824,559,-894,274,962,1024,2626,47,-366,-1692,-1093,-546,2281,279,-2492,-2334,1182,1041,2244,45,-498,727,1800,242,-1160,956,1868,91,-294,629,3013,-783,-273,-1029],[143972,686605,1446,751,-1036,204,503,394,1353,-598,46,943,581,-724,2206,27,455,1057,2063,-484,-1496,1458,752,479,1562,-974,-553,-280,1099,211,-546,-820,1433,274,-1091,-552,1004,-1272,-3126,-914,-2468,593,3355,1182,-4724,-483,-1583,-987,-1235,515],[155287,689138,-972,-296,-64,779,1446,1434,5802,1853,-3020,-2616,-3192,-199,0,-955],[180708,694379,202,-796,-2123,-1088,1098,-621,-5163,127,-3428,-1886,-874,53,679,679,-3368,35,3993,1129,-2738,-62,2471,614,-2397,416,2258,131,-2053,825,4729,-273,-1172,478,2136,143,-3093,745,1298,-410,758,204,-488,553,3020,-757,-1777,1378,1903,-911,10,911,2002,-129,-283,-1386,1133,752,1064,-274,-1098,-676,1301,96],[189990,698286,584,-652,-2633,-878,-248,-1039,-7739,204,4047,485,-1857,736,4184,-122,-2810,279,305,677,2709,68,1093,-1167,273,962,-1109,1022,3201,-575],[-512233,699143,5614,-791,-3002,-1048,110,-1710,-2164,-475,-2175,2000,3802,1750,-3563,-340,1378,614],[196192,700168,639,-310,-3083,-1625,-2532,-355,-3927,1600,4793,1508,1844,-1067,2266,249],[224221,705107,-2676,-384,1788,1409,-2926,-196,-542,689,4287,-363,-307,832,1565,81,1839,-1139,1013,443,-1032,1006,2461,-873,2133,748,-1161,764,2626,-331,136,867,1416,-672,-3256,-1046,-696,-1080,-6668,-755],[1166333,-82751,1099,-1167,-2428,-4109,650,-929,-1188,-245,-235,837,-200,-1178,-5638,1373,93,921,2390,-124,-597,2922,2585,2087,3469,-388],[1003986,-31835,797,-1317,-996,428,-1892,3058,378,1940,2402,-2427,-689,-1682],[1097598,-11039,-2573,-1883,-853,377,582,2775,2481,-101,363,-1168],[992744,-16349,0,-1031,-744,1099,549,-1440,-1364,-302,-2337,1229,-2910,4810,644,2349,2400,478,3762,-7192],[1031265,9279,410,-689,-812,-180,-2956,1905,-1659,-95,1770,1413,3247,-2354],[1046546,10964,-875,-2669,-1460,1271,641,771,-2142,-301,-391,897,3438,1321,789,-1290],[1024734,12420,-54,-2694,-987,-374,-1364,1643,-223,2988,2628,-1563],[1024959,13636,-171,-929,-3832,2045,-878,1402,4549,-1000,332,-1518],[964795,24150,-1445,-595,-2693,2239,-2752,752,-909,1772,919,1107,1204,-363,-288,-598,2432,-1127,-235,-791,3767,-2396],[1083962,38748,-786,-1910,-1338,-355,-893,479,925,961,930,-608,-176,608,-2001,636,-777,1561,2403,2328,1713,-3700],[939203,70243,-861,-2787,-1845,3740,1643,1222,1063,-2175],[925851,107713,-497,-2464,-1513,44,449,3215,986,447,575,-1242],[930527,132839,-159,-2217,-998,49,-607,-1504,877,-518,266,-3457,-1439,-857,683,-951,-1575,-2609,-405,-5830,-1921,3630,457,751,471,-662,641,3532,1109,-119,-710,3917,1257,7455,1951,2263,359,-1741,-1013,-517,756,-615],[1283377,267969,-1993,-2429,-2867,-1128,682,-1316,-916,66,-314,-1765,-1452,-553,708,3455,2377,1342,-819,1304,1791,-497,1977,2415,826,-894],[1297075,284621,-2601,-1712,-714,-1713,-2302,1303,5617,2122],[1218441,316079,1425,-1040,-1693,-573,-6410,3377,1463,450,5215,-2214],[1269461,334780,-1055,-1678,-2337,-696,-3369,-430,-1089,1032,3238,2200,3075,430,1537,-858],[1384592,380699,1160,44,-747,-1676,-2778,-1045,1198,1647,-1098,409,774,1603,2041,1550,-550,-2532],[1464692,444288,1029,211,-428,-765,-4128,-1190,-5278,-4068,-325,-1949,-1131,718,-322,1115,3179,2078,3905,4622,3499,-772],[1487992,454157,175,-822,-5390,-1109,-3647,-2596,-2592,319,-4278,-4139,-3642,-1357,752,1795,637,-588,-21,966,1980,511,-874,1134,1073,-281,2949,2883,3835,1366,-342,1303,793,721,1296,-1751,2423,241,4147,2499,1247,-437,-521,-658],[1503342,462108,2351,210,-3717,-3022,-5598,-3187,-2011,-239,2306,2662,6669,3576],[1561253,506375,272,-1185,-2676,-2653,-3834,-1164,-1057,-1415,-1792,713,-147,2264,4877,1102,3516,3691,841,-1353],[1733766,528305,-4323,-807,-1809,459,476,922,-3349,388,1843,819,4668,-137,2494,-1644],[1380467,550581,1655,-217,-4933,-4121,-2335,2550,-2595,-1015,3420,4168,3843,-477,-691,-1440,1636,552],[1666644,547564,0,-763,-3079,1594,-3636,3824,-2465,752,5073,348,-34,-1796,4141,-3959],[232306,585048,944,-625,-1685,352,-4333,-2521,-4281,-325,-921,-1989,-1546,-789,-850,689,2396,1639,-3592,1457,1674,603,-1788,1571,2570,-888,984,1207,3625,867,6803,-1248],[222918,588952,-2363,575,4076,182,1774,1162,2936,-1031,1064,-1432,-2629,-164,-2219,-1374,-2639,2082],[1647069,589768,-750,-1114,-4617,-411,-3242,-1338,-3560,-2460,-771,909,1976,721,3027,3868,-1639,247,8088,2207,1488,-2629],[503230,691505,-1537,-1389,540,1424,-903,-124,-4133,-2516,-4712,-1100,-6564,-491,-3727,1648,848,3811,6021,2312,3654,0,10513,-3575],[1694465,698491,-1689,-896,-429,-1674,-3602,-242,-11207,2644,5109,1918,11818,-1750],[605398,698187,-639,-962,-2218,-331,-6906,256,602,893,-1922,852,-4918,527,1924,-689,-1161,-136,-3204,1431,-1251,760,203,1024,-1787,791,4121,-444,-3296,1161,5290,1478,5304,-2802,8598,-2369,1260,-1440],[532318,712159,-1849,-1434,924,-789,-1295,-254,-2534,2085,-5446,1314,5293,977,2713,-1080,-2331,211,4525,-1030],[782791,725522,1154,-608,-6237,-1864,-9181,281,7575,3016,6689,-825],[795630,727683,-1677,-643,-8107,1379,5885,2595,3683,-1759,216,-1572],[716691,732275,611,-1931,-3557,1445,-14997,-1406,1902,1988,-1057,1617,5103,1004,7596,-345,-2489,-1993,3086,-137,1468,1013,2334,-1255],[1410978,741492,-600,-1453,-4927,-881,-2184,228,-1620,1320,572,1495,1280,341,5415,223,2064,-1273],[1134058,744440,-1857,-1992,-4452,-1567,-13157,2256,4921,571,560,1674,1028,130,12957,-1072],[936282,799334,1855,-347,-669,-426,-6947,-1408,-11302,-364,4002,779,-12496,942,2261,681,-2810,479,1643,279,-683,540,-2471,137,27617,-1292],[557949,806423,-3632,720,3507,468,7480,260,4157,-933,-11512,-515],[581301,807807,-2859,440,9017,780,2832,-786,-8990,-434],[557659,807837,-8892,-626,-8964,951,11167,866,6689,-1191],[586537,810438,-2867,-978,-5260,1017,2285,638,5842,-677],[573364,808918,-12408,1992,6073,221,15795,-1866,-9460,-347],[545641,809954,-1377,288,2445,1010,8494,-1168,4989,352,16969,-2504,-6573,-1014,-16782,2768,-8165,268],[572661,814268,-5256,267,2056,689,8379,424,7865,-1516,-13044,136],[-1763820,-438986,97,1327,-1631,103,1124,-502,-785,-586,450,-854,1565,-928,-2815,-805,-829,1039,1485,969,-503,845,-2888,177,2744,1167,4115,-280,-2129,-1672],[1480149,-401506,-1340,2556,-1232,157,1956,1676,3457,-2501,-751,-1646,1099,-483,-2095,-959,-1094,1200],[1441055,-398930,70,-1379,-2260,-756,-348,3501,929,1775,1646,-869,-37,-2272],[1381296,-358163,-819,-1023,-4189,83,-265,-1155,-1431,-569,-2313,1029,-5123,-830,-1830,1509,652,1544,7373,1746,2878,8,-421,-1447,2320,-847,1228,850,1940,-898],[1533700,-249890,-3147,-8081,-1070,2449,1202,2232,-472,1308,2212,2049,-1053,1762,1441,1236,887,-2955],[-1491835,-177312,-68,-1379,-1577,1509,-2281,-194,-567,1842,2452,354,837,-1941,1204,-191],[1397341,-164433,-264,-832,-2206,87,-424,-1468,-1426,-599,-1241,621,-331,-936,1430,2854,4462,273],[1369515,-141816,-484,-1173,-5790,693,1132,1092,-276,3019,1850,62,-224,1261,1460,385,135,-1918,1713,819,-1985,-3693,2469,-547],[-1722010,-135925,-181,-2129,-3041,0,-2594,2851,4382,573,1434,-1295],[1605037,-117360,785,-589,-990,-501,-5140,3418,5345,-2328],[1305368,-117050,982,-632,-617,-628,-5567,540,549,1058,1139,-53,-384,1875,1980,1719,1030,-3842,888,-37],[1537616,-115859,-2063,-498,-1717,1405,-955,-279,-825,2060,5560,-2688],[1315374,-114133,-634,-1869,-874,224,-4254,-3561,-4646,2844,-1292,4452,2198,-825,-210,-1078,923,633,371,-1030,2253,1250,1024,-1040,1298,1640,661,-1504,552,2101,2630,-2237],[1233901,-105915,191,-876,-2000,-1340,-3882,-801,-85,1148,2367,670,3373,2784,36,-1585],[1511770,-99547,1236,-130,-683,-2328,-2743,956,345,1111,-853,-35,-1433,2945,3258,-3251,873,732],[1508010,-96524,-3674,211,801,843,-816,1817,3663,-604,1325,-2267,-896,-616,-403,616],[1503689,-93718,-566,-1477,-1995,2201,1017,936,1544,-1660],[1529955,-91413,-281,-1152,-2232,752,-83,-791,-917,778,603,380,-2528,1793,-303,-1184,-328,925,4056,-123,2013,-1378],[1239280,-82273,-3559,-2443,109,-939,-3557,394,2584,1753,-1161,341,446,495,1534,195,-497,-1053,712,-206,525,1505,2864,-42],[1243081,-82205,-1585,-3188,-903,-122,-405,1216,-1116,-249,1161,1414,861,-715,1487,2028,500,-384],[1388973,-83372,-32,-682,-3461,583,2373,1882,1120,-1783],[1251340,-82171,-107,-1352,-6954,-1152,-944,545,2141,1823,-1552,-345,829,1326,6587,-845],[1577974,-85624,-2198,1262,-130,1127,677,-649,-826,1270,-3215,-553,2129,3370,1645,-279,341,-2333,1987,-963,685,-1537,-208,-920,-887,205],[1571047,-81249,-1577,1452,1441,1292,1098,-1502,-962,-1242],[1568071,-77201,-1474,-2191,-1555,3091,1070,607,1959,-1507],[1268368,-77263,-2775,-936,-931,-1467,-4122,819,-2798,-1229,1947,3475,3595,-356,2986,1357,2098,-1663],[1316986,-72267,-655,-3933,-3164,-3980,-332,819,-1673,-646,-14,2937,1350,4,-685,570,602,1619,3271,3567,1355,-5,-55,-952],[1140457,-69146,791,-670,-2520,-1472,-2627,-4,-967,-1186,-3479,279,-432,805,56,-917,-4015,723,-338,1003,2227,1668,11304,-229],[1480492,-56061,-581,-2501,-2198,3493,2779,-992],[1220674,-52150,-205,-2366,-786,-164,-1615,2081,471,1578,1234,316,901,-1445],[1232044,-39929,-81,-1948,-1515,-219,-941,1625,2537,542],[1283308,-35119,-943,-2104,-1391,-509,1055,1339,-2695,-1241,507,1429,3467,1086],[1082937,-28484,-831,-2874,-1366,-902,-930,-138,-1105,1881,-553,-1155,-2124,-617,82,3110,-639,12,1232,3552,4276,-467,1958,-2402],[1504651,-25325,-138,-1259,-2645,-211,-2280,2165,2491,882,2572,-1577],[1474328,-19838,-2271,-2023,-5033,717,253,-623,-1562,-514,-513,785,1377,1863,7579,-825,170,620],[1263291,-18193,-8970,-1303,-968,989,668,760,9270,-446],[1303865,-18883,504,-880,-3104,-907,-4116,1856,6280,2047,971,-1590,-535,-526],[1253148,-17790,36,-1036,-4901,-125,-2851,-1114,-1372,24,-769,1333,558,2029,1332,417,7967,-1528],[1368485,-17653,-5821,-1441,-8442,2986,14263,-1545],[1067691,-25603,642,-200,-1114,-490,-1181,-2810,1482,-1634,-2198,-319,-962,1350,-4495,1494,-2061,6704,-2146,838,-2594,-680,-1589,550,-116,1145,2665,1822,-525,1346,2159,1168,1371,-1235,-398,-843,1497,-530,-1172,2608,2181,377,2658,-3941,1394,-5430,4502,-1290],[1281452,-15940,-937,-1205,-5188,-169,-1540,991,497,2172,2059,864,5109,-2653],[1235031,-12644,255,-1686,-1202,-835,-1198,949,-453,-2108,-1326,555,417,2763,-2566,-2889,-838,1459,1018,2672,2757,311,424,-2494,1203,1655,1509,-352],[1363757,-10937,-2150,-1272,-2757,379,-1196,3437,-1046,-478,-2021,944,-883,1568,4989,-679,3270,-3628,1794,-271],[1045485,-3980,509,-658,-882,-1501,-908,389,-641,-867,-723,2606,1856,690,789,-659],[1278889,-7647,-1340,-1229,-1292,1352,-1680,-632,125,1743,-1749,1470,214,1547,1296,-757,1323,903,1094,-1556,-840,-1365,487,-901,2362,-575],[1312976,-2372,479,-510,-926,-962,-2739,244,-3537,2750,1257,-2025,1973,-794,-1923,-791,-678,1548,-1408,-1449,-237,1785,-3066,567,2070,16,-178,719,-1092,-378,410,857,4866,757,3290,-819,1439,-1515],[1049290,-2372,825,-443,-763,-506,-4996,1399,1290,2225,3644,-2675],[979285,9961,-542,-3741,-1702,-493,-903,2509,-2184,1213,-1482,3221,-1836,1482,3532,1040,5117,-5231],[1286864,24840,-1197,-3741,-2976,-1146,-720,2709,1240,1924,2453,1750,1200,-1496],[1268707,43314,514,-494,-1237,-2644,-1220,-131,1268,2185,-925,411,230,2718,1413,-416,-43,-1629],[1222967,66332,-1081,-1821,-2264,-462,-1554,2144,2599,1214,2300,-1075],[1245653,98708,309,-1335,-964,310,-2056,-1615,-3567,107,-1365,1403,4217,3941,3549,-1180,-123,-1631],[1257196,99117,-2243,1970,1424,3517,819,-5487],[1203475,120295,-3463,-183,-1062,1965,-473,-410,373,1560,3111,-2107,336,1067,1178,-1892],[1240549,117998,0,-742,-3120,2013,-2575,2912,-3257,-3003,1349,2994,-765,109,166,3647,1218,-435,-301,-1112,1077,805,3595,-3314,961,205,1606,-2366,46,-1713],[1221152,126663,-1030,-5617,-881,2347,718,2534,1193,736],[1221016,134167,-928,-2119,-1951,1474,450,2133,1392,-147,1037,-1341],[1244180,138730,-833,-3154,-2873,484,895,4724,2811,-2054],[-173170,751361,-383,-1102,-2631,-902,73,619,-2690,384,-10125,-368,544,2639,-1099,711,4085,409,2228,-751,2655,1201,2484,-1058,-4063,-919,1934,65,-43,-702,2067,-698,4964,472],[-187643,799733,10235,1179,4798,-876,-5753,-2611,-6489,-564,-9290,1620,4948,856,-829,806,2380,-410],[-661491,-796282,-5517,-399,11467,-1093,-3472,-621,4512,-1129,-7726,-1340,-1727,266,596,435,-835,559,-5896,471,1971,1214,-10280,2331,16907,-694],[-682331,-792859,6200,744,5649,-533,-4629,-1324,2689,-586,-2257,-502,-10824,630,10809,1350,-7637,221],[-339165,-793126,-28099,145,-2121,1169,3484,-944,-695,525,11562,1330,15869,-2225],[-203666,-744254,-1115,-733,-3649,359,-1382,2518,-3183,1051,-7407,3,8948,1555,2550,2711,2502,915,1243,-723,201,-1339,-1971,-3083,3263,-3234],[-748468,-728666,6282,-1242,-2898,-2616,-2496,-508,2034,-135,1937,-1437,-1585,-1457,-13552,2595,-2515,1878,2679,1112,3337,-658,4863,720,-7375,1478,3718,716,5571,-446],[-909016,-728198,1771,-930,-1932,-1885,-5886,-965,572,2460,1157,542,-3531,2876,7713,478,1572,-1352,-1436,-1224],[-749127,-710234,-12177,-1145,-2755,304,-1367,1419,4336,1279,9092,611,2453,1920,3873,-2078,973,410,65,1746,3627,-818,-568,727,1214,378,4769,-2016,-13535,-2737],[-34304,-705385,-621,574,3483,1804,3104,193,1532,-1070,-665,-1234,-6833,-267],[-754835,-701337,-3482,1173,1055,1255,4961,492,-2054,729,6485,328,3899,-2258,-2453,-301,534,-992,-1871,-799,-7074,373],[-728455,-695856,-1225,1002,3061,693,7122,-2667,-207,-689,-2349,172,-6402,1489],[-617555,-694543,-1642,-835,-403,-1706,-1351,-213,-1037,2216,-3804,3190,3872,29,4365,-2681],[-691093,-676262,-696,745,625,1213,7386,6097,5173,1950,2011,-229,-3668,-2920,1030,-566,-622,-655,3086,-853,-5742,-2213,2858,-253,-86,-738,-1569,-1040,-2830,132,-1615,-1847,-3241,-166,-2100,1343],[-629064,-645212,498,-610,-4951,-1814,-2066,314,-1238,-1210,-6190,1533,1016,1078,2966,573,-279,754,2733,417,-335,684,1161,841,4215,-264,-2065,-1446,2487,382,-1592,-1832,3640,600],[-626566,-645030,-1319,192,2029,301,-854,573,2072,1597,-1596,1062,1353,415,-840,366,2574,364,3058,-1257,-2026,-367,1625,-361,-1585,-861,400,-615,-4891,-1409],[-551594,-632039,1166,-791,-1299,-746,-6192,720,-5632,-1541,-1987,724,1843,1392,3950,812,8151,-570],[-611604,-626633,-341,696,3707,179,220,1069,3107,-1082,3616,1170,1186,-655,-687,-381,551,-633,2215,157,-4876,-1463,-76,757,-1355,-343,545,1061,-7812,-532],[-584669,-621604,-1177,-886,-2228,788,-2033,-495,5966,2864,7442,198,801,-1120,-5655,-330,321,-816,-1196,-415,-1325,647,961,343,-1970,122,-1577,-1075,1670,175],[-359088,-546873,1245,-774,-3221,0,1844,-875,-1940,-323,-3830,3740,-6544,2530,-2491,-125,833,409,-900,473,1719,341,-4525,-267,342,751,-689,68,1098,546,-4177,280,6505,273,-444,-665,3051,187,-280,-831,4941,74,-621,-683,2261,-106,-1845,-924,1837,428,-56,-1112,1434,-135,-403,1165,1338,-426,34,-845,2410,-1255,-536,-713,1825,155,-215,-1361],[-747390,-513686,-2852,-876,2259,1262,-1655,-137,1707,1325,2374,-392,-706,-117,321,-1374,-930,1162,-518,-853],[1681375,-214318,-107,-1904,-1339,-328,-1317,543,-528,2167,1794,484,199,-1173,1298,211],[1674323,-210278,-415,-1508,-2707,1267,-993,1402,1701,1017,-1321,940,2425,29,-198,-1812,1508,-1335],[1693366,-189348,-615,-645,-2878,1227,208,2266,1443,137,1842,-2985],[1685496,-176910,-655,-1297,-3330,1025,1719,1856,1304,-137,962,-1447],[1681824,-163478,-2695,1147,2587,1528,1582,-2259,-1474,-416],[-1715643,-139494,1236,-1025,-3126,4,-3104,1665,2292,776,2702,-1420],[1213816,60057,378,-577,-1269,-892,-647,833,-2937,-564,-623,753,1704,1361,3394,-914],[544707,125436,-3302,-1923,-4093,-509,-4243,2430,2120,1710,3272,-1158,2733,1025,3513,-1575],[403864,156413,75,-690,-4150,342,-416,956,1440,-410,-1509,785,1070,988,-865,555,1856,-877,273,-1618,1031,591,1195,-622],[589063,206260,437,-1171,-2978,-3384,-40,1983,2581,2572],[562124,270030,750,-479,-3404,-2588,-704,466,-5861,-1944,-58,1117,4895,1367,-162,1571,1397,-472,3147,962],[483527,297098,-1911,-801,-1155,1707,1513,1250,-765,560,2318,-2716],[-807593,529192,416,-2242,-13450,3278,2049,1624,6836,271,4149,-2931],[-795459,560438,751,772,-1133,-103,-3249,-2854,-1167,750,5003,3933,546,2585,356,-1379,-1721,-2797,1980,880,1244,4385,809,240,713,-699,-903,344,-240,-874,3652,-2365,-3215,-4662,2231,5326,-3057,-5257,1449,3605,-3284,-3474,-1645,236,-1522,-1125,2402,2533],[557121,801035,3070,783,-463,1414,1571,280,8921,128,1316,-1650,-1067,-446,710,-584,-1611,-297,-12447,372],[575288,801314,-2511,470,-349,2331,-2967,700,15063,-134,8237,-1381,-8851,-98,-3141,-584,3837,-267,-541,-695,-8777,-342],[573362,812053,7476,92,-6940,-907,-3954,424,3418,391],[556468,812003,-1811,1241,11371,-627,-2669,1235,15691,-881,-12905,-1186,-9677,218],[-1605711,-815989,-31574,1173,-2616,781,1389,846,8673,486,23082,-1925,2618,-1109,-1572,-252],[-296183,-799112,-4771,550,-1569,-300,2632,-794,-3773,-522,-1053,291,1937,129,-2512,732,-13225,500,1328,431,-3706,2,2107,548,-2830,449,5170,727,5494,-1738,8049,-425,-5570,1125,-814,564,1315,342,11791,-2611],[-1497287,-771295,-10724,1395,4063,1125,5548,-5,6156,-2401,-5043,-114],[-1309205,-744443,-2854,-1628,-6402,528,-3352,1305,4976,1033,7632,-1238],[-1271285,-744694,-874,-1187,-3358,-555,-5365,1551,-1010,1724,10607,-1533],[-1161407,-739025,-5089,-1631,1639,-159,-1137,-603,-5970,-585,-2039,678,9969,2652,2627,-352],[-27177,-708201,6370,-55,-2232,-1908,-4961,-1513,-622,1142,1949,598,-9183,2553,9675,407,1135,-338,-2131,-886],[267656,-702243,1161,-1070,-1060,-993,-7184,396,-1450,1061,4151,2183,3228,-261,1154,-1316],[162468,-697060,3904,-369,-3485,-1070,-1171,-2230,-6167,2002,1670,1088,5249,579],[1005659,-654030,5608,-89,1347,-1284,-2943,-1426,-6373,95,-261,1373,2622,1331],[1788547,712126,11453,3238,0,-5440,-1930,-793,-10137,-1081,-1711,2460,2325,1616],[1681995,-470476,-6785,-2254,2932,3618,-268,2140,1801,-26,2117,-1646,-2126,-1082,2636,10,-307,-760],[818760,70919,-1004,-4815,-4506,-4050,-7342,-2817,-4968,2124,-2310,6711,-1662,14119,818,1309,-467,-3369,1019,-100,817,9354,1901,2544,-526,1986,1440,820,-1440,1229,2339,-1437,3279,-65,-6568,2395,127,1294,1516,38,3217,-2430,-3053,2228,1081,272,5771,-5554,1344,-2526,-830,236,396,-976,636,361,2532,-3289,181,-1053,-1158,-445,2317,-191,306,-3457,1644,-1372,1500,-2682,-1152,-48,2602,-3141,203,-3203],[1110105,196838,-1340,-1440,-821,615,-2141,-4461,-1011,141,757,-820,274,628,-1508,-3286,613,-284,106,888,310,-963,-5002,-2737,61,-1296,-717,75,519,607,-2744,-546,-373,-1887,-1476,-379,0,894,-825,-660,-387,963,-2774,-12,-4777,2274,-579,7598,3815,3221,2989,1140,-342,825,-1099,-688,918,1735,3266,-426,-547,957,1920,592,1165,-797,1071,600,475,-849,1669,1614,1877,-93,730,-1347,-347,1576,2228,-1578,-396,1463,1117,941,1104,-1532,1463,-153,759,-3113],[1219058,249501,-990,-1713,750,-1810,-2744,-5210,-2073,-9313,-4518,-6187,-1080,-6222,-1259,329,-931,3576,-3361,2850,-1190,4516,-1110,120,1292,7207,8749,12858,3839,862,-69,1050,1445,416,3243,-1764,1003,-1047,-996,-518],[-1122747,287684,-3083,1070,1183,3064,2004,651,687,-2256,-791,-2529],[-1311127,521719,-623,-474,-1022,1163,-25,-1084,-2787,1978,468,783,-5744,3258,1472,388,-1472,846,-243,-1006,-1026,491,-1294,1362,2284,588,-3749,305,-770,1140,7678,1099,2024,-2137,-4084,220,819,-764,2959,106,132,-714,-3706,-485,3227,-725,-1786,-919,1099,-131,688,-1583,1918,-347,614,-1496,1592,888,-61,-916,-1052,-109,3500,-1173,-1030,-552],[-1325794,532072,-1304,546,1714,652,-2192,-99,546,614,3029,-482,-5772,2263,862,631,-2533,2772,1063,1470,-348,1229,4972,-484,-857,-1775,2546,1585,2458,-909,440,-1365,-1236,-950,-4173,-863,3050,-179,-1309,-957,3246,1228,-346,741,1153,1185,-1037,1514,2658,-38,2556,1267,-2725,-5482,-297,-3357,-3147,-682,1508,-137,-690,-416,-3835,478],[-1319767,548315,-273,-1377,-2737,210,614,889,-1434,0,949,409,-1154,1788,-559,-1068,-540,863,-1033,-347,1284,825,-948,734,-531,-598,546,1036,-826,882,204,-1027,-756,-65,-1030,1235,-1502,-621,-857,174,1252,595,-3032,-60,64,1053,3603,-322,-2795,1313,2174,1493,-4707,-31,-28,930,2421,1538,-1200,687,-48,2021,-3085,376,-416,1679,3025,-757,1301,551,1572,-1603,-1156,-525,614,-614,3427,-615,2280,-1690,736,-2009,643,409,2299,-2023,-3829,1599,-1583,-1699,2805,615,1244,-641,-2069,-458,3289,-409,596,-989,-1449,-699,2459,709,-72,-1636,-2216,-1153,2601,410,-840,-1316,703,-671],[-1346215,567438,-49,-4823,-411,-911,-980,521,-2873,3153,2054,1509,-1136,-622,-237,880,-1251,-1127,1110,1599,-1891,-850,662,1553,-2458,-31,730,633,-555,782,1846,713,-2096,510,1086,683,-1465,-31,788,925,-1951,-137,-1458,1219,1997,-43,-1337,333,2278,1660,1018,-425,-1167,-684,2158,380,1855,-829,853,-580,-750,-416,1455,-404,2175,-5140],[-1521609,576271,-2021,-1986,-6104,894,627,-280,-1310,-614,2411,423,2046,-969,-671,-744,-5117,519,2157,-943,-4320,-477,-642,-926,-866,590,437,-1015,-2629,-226,2013,-652,-4275,-2427,-1428,427,3554,2106,-1986,-341,2334,1707,-3597,-1689,1399,1553,-5352,-65,819,-634,3093,636,-2012,-2580,-2237,1358,-729,2673,-2085,877,1030,-68,923,1868,3944,1489,2017,-283,453,-747,-1372,-279,1750,-96,448,-1270,2600,-1371,-1131,480,-1060,2399,1713,-142,-2061,1037,3000,-312,-3212,941,-188,993,2591,842,1583,-2676,-205,962,882,-239,-596,615,1778,-300,-1279,1160,2704,-1372,-615,1924,1918,-689,-2357,1772,4759,-1021,-825,-341,52,-1455,676,1317,3317,503,1572,-849,-2220,-1225,1537,-148,-289,-750,2654,136],[-1358480,573944,-1644,1235,2115,-521,-2730,1415,1236,136,-1652,7,-1092,1632,-1918,410,1046,1697,2790,-1486,-3768,2330,1372,270,-832,1130,2545,-1614,-354,1645,1713,-590,1802,1121,2388,-798,229,-939,-2597,-603,1583,-289,-1685,-292,1371,-347,2669,1918,4645,-1136,91,-1806,-2880,962,2737,-1304,-838,-268,-8758,2118,5172,-1925,85,-790,4500,296,1000,-2583,-2430,-309,-7563,2977,1092,-888,-1030,-341,2022,-343,-514,-550,1099,-860,-1445,-991,-1572,274],[-610023,106994,63,-5611,-9327,-818,4666,2257,-268,3488,-1787,758,7188,1385,-535,-1459],[-656288,182792,253,-639,-3356,-2448,-12451,-354,323,2683,-1189,1584,1691,1610,7193,-314,7610,-1023,-74,-1099],[-762637,180124,757,-969,-1750,-547,-4870,1315,-921,-1587,-1996,475,-372,-1769,-2388,1575,-3130,-69,-3196,3303,-3244,805,1441,1786,3283,746,6297,-594,3777,-501,1121,-1315,4317,-1218,874,-1436],[-775250,239331,-409,-1924,-2123,61,2020,1003,-1440,-623,593,999,-1378,-280,-1433,2402,2668,2061,-688,-2675,1365,1827,825,-2478,-757,-653,757,280],[-783536,246592,422,509,-149,-1247,1298,186,-1076,1242,1464,2720,-566,1844,1691,-15,3080,-4829,185,-2004,-3088,-2269,-1069,2287,-920,-361,-2041,1363,769,574],[-1233212,484958,187,-815,-1348,303,-2166,-1303,-14401,4157,-912,710,3382,2195,386,2261,-993,-2402,-3327,-509,-930,863,-1361,-1241,-1371,442,-2651,1283,2588,1162,-1338,-583,-281,2220,-689,-1031,-1844,69,1161,1645,-1024,-1161,-407,1230,-1997,52,-333,-878,-1440,1099,-553,-889,-853,306,239,1817,4413,873,-3457,-90,-142,1180,-1057,-854,-766,1911,-1939,755,41,-853,-798,853,-168,-1069,-2058,0,-956,952,1406,1891,-1884,0,-772,-1184,-1009,1545,-4347,-729,1511,1291,-2211,990,423,1199,3346,236,1443,-1088,-1156,1442,1435,824,-4587,266,2851,-865,-4676,-910,-3570,3193,5347,950,10183,-3368,13875,-1911,2984,-4140,2962,-2001,-941,-569,1815,-1954,8398,-2434,1980,-1871,-782,-419,2552,-1786,-709,-685,1241,-751,-88,-1379,1187,1510,956,-1953],[-750335,681733,-1279,-2202,1173,-1361,-210,-2646,-5308,-2413,-13857,-678,-2690,2105,-721,2542,6338,5546,7777,820,8777,-1713],[-809034,736074,1008,633,-592,807,3016,211,11099,-1372,13365,304,9003,-1549,1736,-1520,3255,-363,1308,-1033,-507,-494,3910,-763,-893,-1230,2743,-688,-2607,-850,-18519,819,-13975,-1388,-4334,1114,-1743,1744,123,1878,-6963,856,103,1563,1525,91,-2061,1230],[-1096037,780739,-1832,-1241,-11168,-966,1837,-870,6121,100,669,-1318,-1944,-1402,-17554,-1749,-11751,1858,-754,672,1515,409,-1645,484,683,683,-1372,683,1821,1143,13170,1301,22204,213],[-969103,777952,-1930,130,-205,689,1303,478,-7808,1167,9050,956,-10502,831,1527,267,-3017,615,335,900,-3723,897,3823,644,-3042,1023,-267,1190,9049,232,12868,-1733,-1093,-887,8124,-240,6332,-1474,-5753,-1304,5139,-1240,-1714,-1367,-14355,-665,-4141,-1109],[263211,353153,-436,-2153,-1303,-977,-11281,-707,-2806,0,43,1456,-3407,1139,-8839,1030,621,2818,1381,-631,231,1742,756,-1522,3659,508,-1110,-872,1805,-193,876,-1308,3809,789,7326,-1331,3128,416,-537,-1529,826,-677,5258,2002],[345442,356784,-6206,-3998,-237,-1141,1992,-1993,-4188,11,-747,-1445,-5192,-1270,-561,-1263,-5713,1534,-1829,3259,1739,110,1040,1192,3112,-210,552,2408,7399,-385,8839,3191],[155287,383026,1196,-358,-4352,-5053,-1215,-2840,2408,-4659,-1740,-874,-645,-2693,-6066,1385,-2085,2506,-5630,1274,-5417,3156,-5147,781,-2324,2319,659,2244,2389,1714,1693,-1647,1998,1620,2172,305,733,-1174,3994,-1296,7209,708,3954,1433,1808,-595,1493,1366,546,-578,2369,956],[97922,405570,-1660,-2939,1061,-1792,-1659,-9347,-5525,1147,659,-393,-541,-2293,-3847,-1310,-2682,3578,712,5349,1218,-559,-106,1516,-1607,600,-173,1211,1128,707,-1101,3642,-884,1267,-1442,-22,457,3706,3275,-1368,7101,4356,2123,-1706,1167,341,-477,-1098,1507,-137,-1584,-757,2198,-820,-661,-450,1343,-2429],[85658,422086,1220,643,-1387,1042,1601,2021,4086,1528,1744,-572,545,3289,1173,-136,-211,-3495,852,-771,315,-4169,-1564,-1937,-16,-2465,-1784,-3339,-4314,1887,1309,1334,-2676,553,1503,1570,-1911,-61,-280,682,1587,876,-1792,1520],[120404,548930,1298,-547,-2095,-1442,-116,-1255,-2377,3722,1714,410,-2669,1104,2116,-415,-1099,750,894,212,-5460,537,-1733,1579,1265,453,-1333,1093,512,822,-2022,648,1578,0,-2122,826,4767,131,-38,825,1621,700,-2379,883,4957,-261,-1052,-633,545,-962,-1098,-280,1310,143,-816,-664,1226,-708,1549,2736,1172,-1971,-1417,-765,1501,-61,-342,2874,-1605,313,3795,1560,3768,-849,-1092,-1155,895,-2197,-4041,-2211,2669,-1972,-4503,-1228,1623,-622,-281,-1112,-2518,13,1433,-1024],[1192036,-86109,-520,-1315,-4496,-57,2061,-1024,-4939,-31,5,2707,-2570,-2850,-7688,-1858,-3792,-536,-2812,1442,1096,4552,3570,1503,2388,-1235,1242,757,342,-1093,310,763,1819,-2816,4765,785,-5695,4006,2056,1550,2319,-486,1626,-2368,1511,1219,1841,-394,198,-2585,866,2209,2186,244,798,-3437,1513,348],[1230264,-82888,-1291,-1718,-937,227,38,-1730,-6929,-1215,-3341,-1556,-3844,939,-554,-1240,-3457,-224,-1617,1235,-854,-540,-5825,1024,-2579,-1031,-1017,1310,615,3278,1234,-341,4314,2197,5541,-1102,5256,-2643,1238,1343,3936,415,2693,-2079,1890,389,1208,1998,2827,1095,595,926,-2000,-293,1222,1526,1638,-2190],[-1560017,208004,-467,-1495,-3593,-637,-566,1942,-2317,1344,981,1169,1162,-1283,1998,459,2802,-1499],[-1567490,211710,-1206,-1176,-4343,562,441,1123,5108,-509],[-1577068,213520,27,-925,-2429,432,-139,861,-1334,-952,-1846,2817,3092,1338,2629,-3571],[-1593013,221511,-1360,-2823,-3499,1505,2287,2137,2572,-819],[1434749,733206,514,-1128,-3514,-312,-23863,2334,-8235,-834,-1980,917,7262,667,6339,3967,9180,349,13620,-3738,1298,-993,-961,-347,340,-882],[1508276,751634,1304,-211,-3039,-1344,-449,-1144,-14002,-1355,-10369,455,-21003,4368,968,1559,2385,751,-656,513,947,741,3346,-900,-1365,-690,1624,-713,16110,547,1724,-386,-1356,-952,1659,-718,15190,100,3709,-1310,3273,689],[244248,778259,-11903,-5622,-8141,52,842,670,-825,956,3562,1234,-16858,-1157,-2270,170,644,454,-981,391,3843,689,447,1235,4010,1849,-7848,1806,8198,1125,12693,452,5044,-980,-3650,-702,150,-1022,5078,-1156,6766,416,1199,-860],[210243,782191,-3771,-251,1443,804,-3227,409,1923,758,-5075,843,10246,1478,9065,-282,1507,-1071,359,-2204,-12470,-484],[466873,805293,-6033,-894,-403,1337,-5284,-538,-6579,976,20633,1313,2175,935,11370,-117,4888,-1709,-7003,28,-3149,1081,-3901,-823,-545,-354,1265,-590,-7434,-645],[516893,807273,-7397,-1905,-12218,-425,884,-933,-9767,-132,-2125,-925,3156,-223,1430,-1006,-5573,367,-1559,-1173,-7447,-196,4574,1350,-1557,399,-8276,-768,-4834,1250,4702,763,10444,-451,-5135,787,5828,108,-1022,603,-6849,-100,9603,1048,8127,-497,2189,960,-1222,279,3461,-57,510,815,-4791,-273,1366,410,-3358,409,12335,1578,2058,-274,-4199,-479,8036,609,2185,-676,-5748,-416,-2192,-683,890,-255,9725,739,3766,-627],[1608263,-98373,-1815,-998,-3245,1220,-4847,212,-2338,2720,77,2121,1342,503,1960,-1734,4267,201,4599,-4245],[1244658,-91794,4880,2368,2105,3178,12473,2057,1372,-676,4183,1777,3461,-1062,-2920,-2605,-4379,-1301,-1109,-1370,-10936,-3382,-3480,-2265,-5788,-6389,-3296,-261,-3231,-2022,-3307,185,468,1431,2493,1381,-1873,406,992,4047,3149,2816,4743,1687],[1559334,-66408,-32,-1528,-144,665,-2188,-1495,-3669,1569,-1570,1918,418,2108,-4590,3693,-557,5167,3648,-1167,1484,-3221,2894,-3193,1357,108,1748,-1864,1201,-2760],[1524180,-43453,-64,-3385,-1198,-2517,-3174,-486,32,-1645,1699,-1972,-486,-1099,-2647,-1373,-3701,587,685,-1304,-3498,-2996,-3613,-496,-254,-1064,-3310,-1537,-8297,-342,-3148,2533,-2677,-1068,2,1552,-1849,136,-1038,1302,-3782,876,-573,913,1010,2390,1265,-952,4216,747,2464,-1340,2744,105,1713,1099,483,-900,1931,538,1017,4296,994,778,898,-544,-1703,-2331,1292,-2514,3128,987,1599,-1088,1756,1134,1074,-431,1659,3226,2860,2603,2436,-621,665,654,-1387,7235,4244,-1545,439,1395,1765,492,607,-926,-682,242,81,-976,2323,-368],[1308732,-35740,-553,-2948,-8162,3957,-1112,1400,-3809,306,536,-1371,-776,-239,-5248,1079,211,1037,-1044,493,-1999,-2297,-1935,-302,-3054,2682,-129,1273,-2398,-4865,-837,3802,2614,1063,-337,964,1055,1136,8774,525,1242,-1532,3639,1777,4239,-1936,4244,-202,1986,-1357,788,-2741,1499,-307,566,-1397],[1276660,-2092,496,5218,-1887,2480,976,2716,-1299,728,-26,1499,-879,-121,-55,1663,2311,6263,3051,3522,1126,162,-2010,-3523,1685,-1323,0,-4140,-3873,-3678,2241,-1256,1422,2712,1856,714,-874,1029,1125,1327,2327,1493,2822,313,-183,-4997,-4876,-2970,4672,-2194,93,-2075,2095,-1392,-4385,1870,-5506,429,-247,-4142,949,-2873,4600,-6450,-4085,2095,-3662,4901],[1235745,108310,-4178,-9634,-212,-3149,1821,-2958,-874,-1493,-1970,-723,-1883,3118,-2931,1439,-1566,3518,794,1316,3982,1260,-581,4146,1791,3917,2660,881,3147,-1638],[1240474,108341,-325,-4616,-3623,-3089,-1731,-5150,-1519,-1405,595,5657,4622,7788,1095,4233,1159,932,-752,-1918,479,-2432],[1196719,105526,535,-340,-1495,-1381,-2899,-1191,-897,-2051,-4221,-1222,36,-1999,-769,413,555,-1078,-3914,-4746,-2280,-623,-1233,-2432,-4481,-2265,-527,-1543,-3221,-1685,731,2718,3916,4478,4781,2853,6381,7876,607,-472,-166,1053,2090,1207,-228,879,2761,1107,669,2154,-1225,2181,2450,-2090,-1475,2682,150,1020,803,-467,758,3647,779,-1592,-644,-3767,981,-606,692,-2718],[1231704,114808,-390,-2981,-3421,-2066,-445,-1805,-5182,-1534,-2769,-2090,1575,12247,-2533,1115,429,1244,4804,-1606,2451,-2245,2080,966,1142,-829,-438,-845,2629,1602,68,-1173],[-592868,-802096,-3058,-44,180,-718,-1828,-499,-894,-1926,3803,374,-3927,-1041,1933,-514,-1531,-985,-8337,-2155,-18694,955,-4364,896,-1826,1828,-6512,-136,-4925,-1451,-24161,3388,-1039,839,5649,1341,727,-238,-363,-1255,2851,-513,41680,267,5658,1157,-3313,107,-2920,1843,5411,491,-2559,1155,14461,2370,-4100,-817,6875,-366,-545,-429,1972,-332,-1980,128,-84,-657,2372,-30,-2211,-373,624,-1142,-1770,-261,6745,-1257],[-954992,-723156,703,-186,-866,-678,-5813,-591,1524,-405,-1104,-821,-12042,766,-13211,-657,-929,306,1375,781,-8611,-341,-715,368,2817,860,-27809,1821,-3564,1292,2367,902,19544,1520,1882,-719,-489,-390,-4587,-655,5066,197,842,-708,3622,1190,8135,-1770,-4671,1912,2963,1510,3247,84,5492,-1028,-3085,-1146,623,-708,-1240,-1114,2835,782,3048,-643,-1278,2318,2893,226,1305,-199,-1504,-425,2577,-294,-2533,-1162,2242,-1123,4040,3611,6296,122,2952,-787,-742,-998,-3701,-2,1274,-431,-6178,-1574,2762,-498,10657,2165,649,-292,-1259,-265,2162,-483,-869,-428,-8260,-954,9166,-258],[-714601,-726292,-9482,-453,-1065,352,827,858,-3676,-407,-3645,1630,4875,1599,19670,-1251,5264,1225,670,354,-3414,983,-9095,-1477,-6880,1298,12854,1684,501,840,-1368,601,-9732,-530,-25,995,-5067,1856,-3442,-1263,-284,-1211,-1479,-601,-10195,568,3776,-1483,-6200,-1600,-2365,1281,-4582,-205,-5400,1413,-464,1226,2252,484,-2369,917,3977,1344,7269,-1314,-1471,2070,2141,690,7637,-2134,1224,585,-3237,1262,748,877,13963,-502,-8645,1914,-473,660,3147,529,10960,-961,3304,898,161,1030,9324,207,5732,-2066,513,2986,-9146,216,-5652,1517,2679,2143,8811,1360,5290,-637,-6433,1584,361,950,-5024,253,-3611,-1093,-7253,1819,-1431,880,930,1546,-770,913,1885,676,1072,1859,-4821,1421,-1009,2149,1862,1423,16106,1687,3054,-1157,1024,-1912,-1001,-425,726,-554,-1202,-454,337,-640,3693,73,4219,-3322,323,-2972,9546,-8766,-1510,-98,1820,-596,253,-5675,1127,-1698,-474,-2147,-2745,-758,1412,-1602,-942,-1837,-3267,174,-1526,-1377,-3120,-656,871,-754,-779,-408,-13056,-1247,-2195,1088,-1798,-922,-5370,218],[1670344,-222375,-1187,-1581,-754,977,-626,-941,-2321,1544,-1089,-704,-49,1357,-878,-552,-159,825,-2192,546,544,658,-1021,1334,-580,-728,-2703,2442,-4421,1430,-3053,2748,-341,-518,-1604,2894,-792,-254,-552,1439,-2811,1719,-2521,3632,431,787,-1717,678,616,367,-644,1445,3246,-2360,-101,841,1891,-652,4523,-3835,2696,-807,4056,-5036,7473,-3909,6640,-5786],[1671406,-155356,-3867,-921,-1378,2427,-599,7391,1909,-1737,661,-3408,1066,45,447,2046,1184,224,-416,-962,2059,-4731,-1066,-374],[1598594,-85113,-9113,4622,-4961,5171,2997,-614,3340,-3102,3169,-788,4395,-3432,-853,-662,1026,-1195],[-600809,457924,-5909,-2187,-1993,720,-4135,-980,-1574,1341,-1095,3400,9094,9819,2460,227,-997,-1309,1850,-411,-410,-2531,-2540,-3900,1789,727,-2053,-1660,-4864,-1686,3826,1072,-791,-1196,-2561,-415,1571,-410,-2335,-1466,2348,483,1054,-354,-310,-785,1059,421,-47,893,3377,2243,-2996,-1071,-825,634,4806,2644,-3541,-1370,3716,2458,788,-857,-856,-856,1542,956,3256,-819,-1474,-1424,1526,-920,-3220,-660,464,-771],[-620040,464641,-3557,-1031,-60,-896,-1312,9,596,-560,-1391,227,795,-555,-1099,0,1536,-759,-1187,-749,1160,-75,-2948,-744,-2799,1160,1524,888,-2386,602,1538,1042,-2327,-477,-752,-751,1290,12,-915,-529,-3687,714,-1979,1150,631,645,-3974,192,616,2266,-3441,406,4197,3845,223,-1733,-1185,-1140,2597,-1676,-1020,-1341,2267,-341,320,1239,4388,-1607,12341,567],[-643192,497912,-1914,769,2969,842,10896,-1684,12415,-4294,2218,-2035,-1508,-820,-4366,-11,-8451,1650,-4935,1571,-1774,2120,-5550,1892],[-1598422,-793486,8891,-4211,-17598,-849,-27686,3649,-8450,2023,1039,17,-828,656,1276,2166,9348,2972,8898,-463,25110,-5960],[1692734,-774545,910,-676,-4918,-1183,-14645,-36,-7308,-2160,2133,1475,-4372,24,4423,344,-7302,1409,5106,1748,-2760,935,2794,1032,2938,-189,1148,-585,-223,-756,5023,-970,17053,-412],[-1202612,-739278,-143,-754,-7517,-1527,-447,-1197,1277,-331,-1548,-394,-11445,-652,-6603,763,-1244,887,2990,325,-2172,806,2098,1350,4092,845,-10224,769,2296,1560,8478,6,17322,-712,1622,-776,-3572,-485,4740,-483],[-1274732,-735496,580,240,-802,960,3464,1523,10449,-189,8913,-3436,-6652,-650,127,-762,8729,-1013,4581,1547,5068,-1276,-1496,-1054,4227,-1119,-1739,-1893,-8559,358,-16913,3838,700,638,-1410,1081,-7047,-586,852,1263,-3072,530],[1346898,338281,-3775,-2556,-1358,-3364,-2513,2576,-1858,438,-4472,-1728,-668,-2056,-2237,-1721,5,-2753,-3745,404,815,1573,-2050,-177,-327,1490,-891,-209,1077,1130,-954,711,1537,230,-228,878,-1469,48,425,1250,-4107,-955,6661,3666,2209,4071,2295,-1894,3840,319,1303,1140,-829,1803,1430,-282,2356,1438,2066,167,2962,-1835,2071,310,-523,-2095,952,-2017],[-952149,688622,-3155,-1838,-2474,630,-643,-1219,-6784,-1719,-15988,2274,-2445,1826,-1586,-1073,-3410,841,437,933,-1503,270,-2222,-1249,-4051,1969,1360,1079,4546,45,5971,1687,-2017,1414,1927,269,-1720,441,412,649,5256,-1505,-3464,1712,864,1513,3586,1388,5829,-1871,-1509,-347,1025,-739,1067,968,10642,-3830,-58,-2596,1022,-210,-314,1308,1066,655,2200,-3538,6133,-137],[-785901,265362,-1767,-281,-2311,1932,2836,-1308,1407,1137,-680,308,478,955,2738,-1240,4046,899,-137,-1372,-6610,-1030],[-778124,269068,2588,-88,5038,-3817,350,-2006,-1501,-703,-618,-3603,-1816,1446,1850,1161,626,4184,-1690,404,-2047,2586,-2780,436],[-792825,622699,-435,-2815,-4329,-4062,-5022,2741,461,2814,2804,2403,3949,396,2572,-1477],[-821913,629862,3289,-614,-774,-2132,-11264,-5244,-2144,653,-4246,-1090,-196,1421,-2150,1382,5211,4685,3583,-503,8691,1442],[-1046809,736298,1801,-626,-719,-2350,-4431,-3183,-3439,-638,1563,-826,-816,-161,-8227,3457,621,267,-1502,620,751,69,-9186,1917,4397,2262,12182,601,7005,-1409],[-934369,749443,-962,-2737,-11911,-388,-5812,1737,-2059,-619,-36,705,-3827,118,-2393,1110,1036,137,-1098,74,785,656,-2021,-1140,-1371,273,743,672,-2866,-126,1467,2029,4833,578,-1035,163,1559,344,-2374,45,3911,751,-3755,255,4506,-50,-1372,621,506,359,8920,1437,5056,-405,7174,-2422,-1235,-546,3006,-394,-809,-630,887,-1310,-1508,-341,2055,-956],[-932520,776444,-1227,-104,-1708,-1892,-2390,-71,-22031,414,-3411,1305,932,959,7290,1052,1510,-708,17475,416,4001,-585,1068,-588,-1509,-198],[-1092595,784593,-1492,-1494,-4145,-145,-13314,951,-2794,-1159,-7415,1028,-8860,-1030,-2747,620,25952,4216,8537,-821,6278,-2166],[1207925,-99609,474,-905,-1153,-1455,-2746,-1134,-2944,893,-5211,4519,-5376,516,-1615,1641,2333,1679,6308,18,1593,932,2705,-2018,419,-1502,2071,15,3142,-3199],[-1655821,599510,-6646,-971,1650,-749,-1004,-227,-9398,2444,-3309,2165,6324,4,595,868,6035,1326,819,-1031,3911,-341,-417,-2333,1440,-1155],[-1687407,632810,-1101,-1182,-5003,134,-3151,-2310,-1513,1816,-4445,716,270,851,-2093,757,-4119,1012,-5831,-1406,-2963,561,-1173,1453,1249,2749,3208,-1520,-800,-351,5502,-373,6270,1270,2275,-835,-20,-1294,13438,-2048],[622219,808132,376,-718,-2221,-756,786,-434,-10714,-2172,-7372,904,-6710,-644,-3944,981,1303,410,-1509,825,4725,1843,6681,-471,12406,1057,6193,-825],[1623748,-108237,-5826,887,-2675,1708,-137,1993,-2261,410,152,1168,5356,-2399,2779,-95,1742,-2355,-161,-1224,1031,-93],[1613607,-96176,-4928,4655,-2666,8266,1577,88,2378,-2871,-502,-2099,2045,-1359,1338,-2366,-495,-950,1253,-3364],[1344844,-65756,-1737,-2839,-1256,-591,-1117,918,304,3519,1062,-325,-1073,3273,3543,-2651,274,-1304],[1347581,-61579,-1503,-2117,-3312,2503,911,849,-796,1105,902,1302,-1763,812,1498,-20,1565,2851,1200,-154,682,-893,-614,-547,1230,-825,-220,-2982,-1350,177,1711,-1378,-811,-985,670,302],[1272409,-34710,-352,-1886,-5091,-2042,-4936,2328,-2113,3828,992,1361,1111,-697,2194,1113,4186,-32,2535,-1271,-390,-1222,2053,-482,-189,-998],[1531372,-42695,-620,-3323,-1775,-2465,-2079,3005,-20,3840,-3992,5940,-4795,2087,-7185,5284,-3308,639,1326,713,-797,1417,4036,-3134,8362,-3775,5225,-5744,3711,-1644,1911,-2840],[1215261,127045,-1303,-4150,-2822,-382,-3157,4781,-1330,4265,-1501,746,-623,1897,-1249,-233,-61,909,6559,425,1442,-1583,755,689,3559,-3296,-698,-966,429,-3102],[-667344,-784418,-25616,-7759,-3688,-1941,1615,-33,-3187,-433,3304,-742,-2125,-125,575,-587,-6952,-931,-11024,440,-3715,1737,2161,2792,10068,3141,30152,5141,8467,503,1254,-422,-2670,-643,1381,-138],[1678125,-164195,-519,-1268,-1387,521,-1631,-738,-840,3750,-2273,1101,378,1922,1508,-182,615,-1782,4149,-3324],[1575298,-73332,-819,-990,-4332,1496,-5536,5493,-67,1025,5883,-2663,1446,-2818,3425,-1543],[627705,808856,12660,1013,1495,321,-656,746,1544,755,4300,362,5250,-686,2359,-2018,-8790,-1797,-14560,-721,-6202,1270,2600,755],[1800000,-161690,-5213,-5282,694,-688,3914,3027,-909,-1991,621,-1036,-1844,483,-4294,-891,545,754,-850,415,-2010,-1090,-385,-1242,-1169,750,-1761,-1589,-975,1999,-1508,137,483,1644,2671,-68,1160,1652,4866,626,1644,1837,4320,553],[-648883,637949,3257,1137,-446,-659,1024,0,-1086,-552,2253,-546,-696,-555,-4306,1175],[-508055,645280,-3498,-2738,-1833,-84,1767,556,-204,962,1506,1533,2262,-229],[-801833,637676,-9416,-3038,-9497,2280,-4072,-66,-691,721,1746,711,54,846,-7136,452,-538,485,1725,1303,-1185,528,-6010,-1757,807,-837,-292,-1594,-6504,-1442,-3060,-3117,-6837,-1917,-2359,58,-1254,1139,450,3702,-1235,1611,-11545,-2126,-2556,18,-1000,965,3279,2701,7030,1732,-1719,2054,-546,2881,2464,2327,-549,1743,896,1096,-132,2826,2126,3671,4524,1609,-18,-1275,3164,-75,1195,-1749,-2641,-727,3089,-1258,758,-1975,1165,29,2606,2648,3947,-1389,-703,-794,1318,-581,7008,-729,1893,-1889,8717,-1862,5654,-2495,-33,-2028,1680,-1751,-3850,-1354,5928,1028,4681,-1080,-484,752,903,539,3669,-1529,-1527,-757,4913,-1264],[-729536,715175,1366,-689,-2072,-363,453,-865,-747,-294,-2132,680,-1120,1531,2779,358,-384,-1325,1857,967],[-902910,739233,953,-211,-1832,-438,-1318,-1605,-4853,-1467,747,-531,-3364,-2259,-3762,-409,2576,-281,-7195,-4570,-12052,721,-10198,-532,5334,-244,-294,-955,3526,-1818,-7542,-4108,1918,130,-335,-820,-11514,106,1229,1061,-1126,106,4108,490,-3863,-49,-586,2845,996,239,-4570,2360,796,384,-1558,644,459,1274,-944,675,658,1215,1383,151,-1916,4259,1645,211,-1788,1099,3075,858,7893,-1207,-7085,2618,823,924,5280,915,9634,-243,274,837,4572,172,8424,-1156,1589,-702,-627,-490,7616,899,12814,-1098],[-1193175,761999,-1688,1612,-2306,-258,1523,-1635,-1386,-78,1508,-410,-2533,-74,3197,-1407,-9014,-1682,-1016,404,1005,1251,-2952,340,-488,489,833,474,-1024,0,894,410,-2028,575,-1462,-621,577,-1807,-1643,419,-1819,-893,-5474,1344,-7718,-1032,-1127,364,1713,484,-1378,-61,2151,817,-2219,132,2123,279,-1132,308,-4349,-860,6375,3159,8913,440,3246,2400,8193,1263,-614,546,12338,4485,13432,728,8132,-976,-1345,669,3606,-431,1661,738,-4864,778,7267,942,10141,-2545,-10079,-1706,6685,-1887,-6338,-168,4730,-2334,-11151,-1462,-697,-326,1433,-1638,-2020,-656,-4351,-186,-4870,1388,1508,1230,-689,688,579,911,1824,870,-1296,430,-6309,-1044,1913,-1639,-6409,-321,3773,-1777,-3307,-701,-638,-1394,-2814,-225,-726,867],[-1056068,791036,1499,2257,17353,340,8421,-1300,-142,-614,2749,-752,-1576,-1507,2048,0,-273,-684,1962,572,-181,794,7724,668,6342,-1305,-1710,-1431,8354,163,4577,-1248,-1713,-608,5055,-394,-3138,-1598,1236,-581,-546,-723,8565,-2396,-1576,-1030,748,-832,-9096,-998,-6714,811,-2207,1513,686,677,-2976,1225,-15328,390,-2097,433,1351,759,-770,169,-12024,-1378,-5192,318,-5247,1643,-273,856,3767,589,11015,-830,1393,1165,-6443,137,7187,1169,-8623,292,3559,1283,-4150,921,-7082,-1989,-764,280,3234,2049,-6941,-182,-2043,907],[705488,-491832,-251,-1244,-2122,-709,1550,-606,-3266,1003,-3176,-110,761,-933,-2065,386,1219,-1280,3232,-854,-879,975,2468,-100,-1311,-875,795,-676,-3887,64,-1171,1803,-1013,-58,778,-771,-511,-833,-1942,336,-2423,1429,45,-845,-881,587,68,-1098,-651,838,-599,-1696,-2611,349,1372,2439,-952,653,1176,775,-1598,994,1666,439,-1821,682,1543,1021,-1113,1284,2238,1917,1009,-721,-2083,-1673,2806,1210,-1890,-3174,683,-204,376,1174,1088,-1279,2235,1067,145,-744,1370,1364,546,-1718,-3616,-599,1897,325,-912,-308,1532,-647,-1229,-274,3905,-136,5341,2343,1861,-419,268,-873],[91387,635678,-8609,-1013,5105,1735,3504,-722],[-401434,644870,-3494,71,-1092,2256,-2675,1850,3699,-751,604,-887,-1090,-313,1721,-930,-1030,-340,3357,-956],[124514,654261,-3979,-2061,2750,2470,-1311,69,612,1007,1928,-1485],[-523511,686425,-7708,-714,4723,1440,5213,-74,-2228,-652],[229224,703047,-5487,273,3827,630,1660,-903],[-550480,723188,-3281,-1516,-3068,228,2483,780,-1893,346,5798,808,-39,-646],[-394376,831052,1487,-128,-588,-416,-3188,-553,-8801,1669,11090,-572],[-401033,830561,2411,-739,-8415,466,-7829,1391,13833,-1118],[-388343,831740,1917,-552,-2747,-92,-17500,1930,1799,633,16531,-1919],[1156192,-82888,817,-1303,-3783,-2047,-1881,-2270,216,1888,-2291,1945,-3225,810,-1566,2647,4097,-713,3355,1380,4261,-2337],[1163037,-37180,28,-1865,-2150,-1623,-785,4163,1064,3263,1484,1054,359,-4992],[1030487,7970,-414,-1032,-1126,962,-3783,13,-1099,819,942,801,-331,1531,5811,-3094],[1017212,20581,-61,-2799,-2244,-414,-726,3076,2312,841,719,-704],[-1548996,195670,855,-604,-606,-937,-6281,-2752,-1720,-2316,-2033,1230,-93,3305,-1728,3716,2247,2445,-450,2763,7125,-3052,2684,-3798],[1288311,726552,1434,-614,-3212,-663,-5496,1072,7274,205],[1283171,728123,6770,1202,4230,-1199,-11000,-3],[200989,791241,7329,-689,-4736,-605,-3140,468,908,192,-361,634],[1054155,785834,-6281,-2470,-17714,-799,-3557,-920,-14505,290,-13385,-2413,-5000,75,-1030,819,7814,3016,-490,745,3846,3339,7811,94,-3427,478,-388,863,1223,900,7185,18,-6376,757,2061,1403,6234,1681,1432,-1098,2855,-196,-1066,1152,1632,760,8503,-1232,-3278,-825,-4462,-4046,5420,2359,7031,1128,8310,-2045,696,-816,-1582,-280,2786,-182,-664,-637,1801,781,4161,-440,2404,-2259],[1389390,-75421,1365,-342,-1844,-3217,130,-1779,-5281,-3337,-7378,-163,4504,8661,6285,2002,2219,-1825],[1227800,-49166,-1757,-2433,-59,-2602,-869,1334,-429,-1097,-176,814,-1714,-547,1230,3079,-751,2197,552,962,3284,1304,689,-3011],[1231499,-52250,632,-767,-3369,-1567,-627,-2295,-1592,94,-872,1716,2476,2955,-620,1775,1023,4243,1864,2252,1590,-2046,193,-2277,-698,987,-978,-223,-1022,-4499,970,527,1030,-875],[1310574,-10007,-955,-3531,-2038,1156,-1083,2644,2421,839,1655,-1108],[-277191,707398,-37,1488,4829,58,-4792,-1546],[-717110,-704298,-1055,1340,4979,-30,-2159,-1374,-1765,64],[-596324,-517413,-2546,-2165,-3890,-368,-962,-1650,-1782,477,546,-750,-970,-498,-958,1276,-1293,47,956,-695,-745,18,-2401,1255,2947,377,-1030,541,3131,-451,1266,911,-2001,-181,1264,117,347,1323,1058,-757,409,1082,1137,-108,-1543,520,-2122,-806,-744,1202,5476,-239,-4130,1670,875,624,-2431,1126,4929,-1360,1645,200,-950,215,661,708,2157,-718,3134,545,-509,-632,1465,229,-267,950,1635,-496,-3764,-3539],[-578162,-516935,-4451,-620,1161,-342,-2739,-1025,-3387,9,-1825,947,1299,-1553,1781,-161,-89,-1398,-6284,1173,1928,-1077,-766,-460,1145,84,-101,-767,-4070,703,1171,-1995,-3826,2341,1512,510,-609,498,1087,458,-826,403,1167,-136,0,894,2812,1377,1508,205,663,-1169,-11,1570,-1766,729,562,720,1036,-552,-910,1444,2344,542,-894,1098,5474,-753,728,-1037,-1710,322,-172,-958,2911,-1614,137,1265,-1422,213,682,822,3848,459,1285,-1665,-3673,4,3642,-767,-1178,-536,826,-205],[-743104,-508342,-2708,2006,1609,1051,-2532,547,2904,178,1441,-2202,-1881,236,2458,-1297,-1291,-519],[-744137,-479382,-891,203,1386,871,1153,-461,-410,695,4810,-800,-1141,-762,-4907,254],[-745028,-457324,815,2781,1478,-410,317,-1807,-2610,-564],[1787114,-179920,-1228,-1440,-1987,342,-2216,-1467,-2742,-246,-5582,1675,-843,1534,2635,4471,6750,2045,964,-831,-411,-876,1029,312,2425,-1909,41,-2950,1165,-660]],"land":[[[416000,196000,0,218000,248000,0,0,-158085,-245,342,-1716,-325,-1095,-1184,1187,166,450,517,783,103,636,-447,0,-602,-1482,244,-3934,-554,-2063,-730,-1843,409,-671,-187,-53,256,-1356,-119,-1045,-843,-4109,279,-758,-689,0,-484,416,-273,-552,-137,-546,75,273,553,-623,417,-1261,-356,-786,484,-2662,529,-107,908,715,202,-1099,34,-688,-375,722,37,308,-515,-199,-204,-1156,-97,-2063,504,-1653,-203,-1030,-757,492,-684,-182,-272,-3564,672,-1163,-405,-2573,415,-2933,-28,122,-449,-756,-77,-707,-510,380,-679,-1250,110,592,316,-178,549,-1523,333,-862,-568,382,-545,-2161,-41,-338,-651,-924,-244,-348,239,595,1537,-1914,110,-337,520,39,-536,-758,-68,416,-205,-347,-546,-689,-217,-89,-375,-2266,638,-148,412,-1397,454,-3971,652,-319,1310,-519,409,-1041,-187,-503,-503,719,-876,-1480,396,-298,473,-879,-60,77,-515,-1272,463,-1782,-361,-1289,600,-2369,99,-841,618,-4099,-620,-1205,1138,-1098,502,-3832,244,-115,240,-2486,-679,-1242,308,-830,1183,-792,-16,-1123,-560,114,642,-275,429,-4294,343,-1594,3060,461,832,-798,975,-528,1517,97,2034,-651,2322,-994,1041,478,137,0,342,-1078,89,-214,283,405,379,-758,615,-515,-144,-4043,764,-2293,-410,-1844,-1339,-2734,-313,-1114,-955,279,137,-20,-545,-587,-745,-795,-247,-1714,326,-649,-661,-1026,-251,-3123,-2055,-1710,124,-587,765,-1719,204,-813,1099,-1577,-68,-1346,413,-1730,-474,-1145,26,-2368,1496,-474,1214,-4154,1284,-2965,1972,-1309,516,-222,399,874,226,36,332,-2105,1840,-2147,488,-2337,1513,-3278,-21,-1870,624,-682,681,-283,-294,-1301,2088,155,1004,-1434,1599,-612,1331,-219,2020,-801,807,-1025,154,-713,1016,184,630,760,-472,306,1052,-896,860,-1965,29,-80,642,317,496,151,-142,69,477,-280,280,-62,1303,-1992,1850,-591,206,-1532,2121,-989,713,-172,1826,-543,750,-1588,82,-3138,-1738,-686,-72,-524,1332,-2347,4,-239,1081,-598,-408,-2402,1570,1408,273,1409,-615,609,1031,-355,47,-171,519,-430,-293,-14,318,-1853,68,-359,-359,917,-472,-1025,-139,-725,-730,794,-1805,-131,-1051,-314,-306,-2539,260,81,-804,-1140,-51,219,-233,-388,-177,-1086,95,-2927,1066,-1502,-409,-342,1030,608,-2794,833,-837,979,-2021,-2113,344,-2608,-2127,1326,239,-209,-499,415,-146,1278,708,395,-389,751,-49,-49,-923,631,-2404,674,-990,536,-239,-26,-548,519,-796,648,-166,-418,-1029,349,135,186,-841,932,-770,93,-772,-390,-286,667,205,-133,-888,962,-1015,-176,-695,513,-1017,1399,-391,-483,-457,1390,-1346,-435,-981,184,749,-526,-470,75,721,-337,-1090,325,232,40,-552,239,205,189,-453,220,248,-68,-751,-415,0,688,205,137,-615,10,371,532,117,904,-821,1809,69,730,-965,-279,267,-1651,-342,872,-459,332,320,236,-133,-404,-826,894,137,98,-1393,226,-229,257,359,415,-147,-376,-549,323,-164,280,341,-32,-240,925,-101,-353,421,830,194,-20,-901,1294,-1459,1723,-957,1012,-201,1855,-1775,34,-257,-1382,603,-173,481,-227,-394,469,-2136,1610,-910,250,-797,-44,-1326,-576,-251,-132,-1302,-1090,1651,-566,-615,346,-627,-204,-751,310,27,31,315,772,-465,170,-1216,1392,-2360,-983,999,-105,-319,474,-127,1519,-2051,263,-209,71,517,901,-757,907,-3824,441,-121,1201,-1610,449,-1547,883,686,-1018,3906,-68,3085,461,352,501,-625,-143,1111,-479,261,722,462,415,-1186,105,655,404,0,280,484,-744,-60,-157,408,142,1086,713,80,-236,405,348,1434,205,-144,427,860,945,348,342,518,751,205,957,-552,415,-1379,1236,-209,655,-653,170,-1226,-499,-208,455,-255,-850,-247,444,-560,-581,-130,-195,-968,450,-812,-37,-1319,859,-334,174,-1377,-296,-1838,-866,-980,-567,-1756,-1030,-1099,-15,763,-610,168,-655,-293,938,-229,-40,-936,929,1141,1030,-477,-1714,-1475,-447,-1331,1307,205,1564,-673,245,1287,407,-1580,381,512,281,-562,581,686,207,-285,299,-2613,1193,-360,242,262,2026,-244,1856,410,2335,1446,257,574,810,-687,2658,-29,588,279,613,-439,793,-6,188,490,885,-715,1920,210,1438,-727,2893,177,2437,799,2004,1260,596,-161,447,375,583,962,0,587,547,-143,-269,416,610,-273,-31,263,-1540,618,346,214,132,-214,205,348,518,-715,444,100,546,894,-205,234,547,449,-181,919,545,459,472,-115,58,382,3223,1862,2001,2439,360,-354,-173,-316,278,78,-252,815,596,410,22,346,1070,542,785,1658,-28,-491,781,68,1332,1434,830,341,1172,1099,-74,-516,846,1430,-293,-82,839,1996,903,1395,265,171,41,-553,545,197,280,-333,1092,205,-363,294,-594,-226,75,689,479,-109,-415,301,415,764,984,-541,388,268,80,-350,-562,-54,-542,-496,887,-335,-277,-331,-276,194,478,-757,-1023,279,136,274,-623,-283,71,-612,279,342,0,-409,1092,-63,-929,-604,428,-151,-225,-326,529,-433,-697,-211,-198,-1192,-620,-440,-352,-903,125,-452,609,-228,300,-789,-80,-4684,1315,-3571,1177,-2039,1902,-1933,397,-792,3104,-2702,1748,-696,3189,-936,1505,-82,920,-613,2439,-76,1856,-924,1358,31,379,326,1136,-190,545,-751,690,-341,341,137,455,-1210,1219,-1030,1584,-2697,1444,-1054,652,-1503,2380,-2096,-197,-216,1110,183,944,-384,186,-436,227,8,-167,396,791,-293,197,-636,-328,-2079,-1236,-1547,-429,-1569,-1474,-1695,-1537,-3116,-2898,-1676,-2001,-2115,-613,-1382,-1317,-1311,252,-368,415,74,-615,-205,-747,-1025,-732,-2271,-511,-473,-1919,-10,-727,362,105,606,212,-416,205,1856,-1643,-425,-149,-868,-1201,-804,108,-694,-961,-532,-468,-759,243,-893,-344,-1348,-1244,-2488,266,-1282,-161158,0],[547468,409957,-688,689,894,-278,-513,784,-797,178,-360,593,-3965,2077,-13835,0,236,-1598,657,-1175,-274,-723,-340,273,28,856,-615,1677,-688,690,-36692,0,843,-1250,596,-2177,477,-601,1388,-1306,1568,-785,-293,-891,294,-450,2778,-886,2353,189,574,-572,1282,-309,1130,-1103,405,-1509,-1611,1078,-1023,162,-1440,-348,-903,448,-744,-769,-2597,-854,-668,-527,41,-594,-640,-316,513,-743,-602,-532,194,-621,-483,-909,288,-730,-1056,-881,-331,-992,108,-455,1132,-903,-18,-627,-402,273,402,-615,-1007,570,-333,-99,-360,-576,-338,-2449,-1240,-708,-235,442,697,206,222,553,-791,280,-274,730,-736,-6,-328,-594,178,-928,-309,-961,-538,-717,-361,74,313,-1145,117,-5140,697,-3393,700,-1642,1180,-1158,2344,-1084,4593,-614,1076,208,2618,-850,1267,-2361,1566,-1183,5258,-2674,9043,-1849,15386,2992,4383,239,1206,468,-23,-380,-566,-159,-3385,-218,919,-603,1882,-230,1251,275,192,1280,-391,301,256,485,-968,2303,-983,4869,-178,2871,594,2331,-304,3410,1467,3099,-1231,1192,-924,-42,-454,804,102,-547,-306,218,231,1632,-646,-413,238,-1170,-821,1099,69,425,-410,-425,205,1099,-273,-205,12,706,-1726,-427,138,273,-1099,-74,-547,342,-887,-206,479,-204,-363,-1441,-246,1418,-517,791,1907,2644,378,-61,-652,-509,-315,-828,2098,109,654,-552,757,-131,58,596,417,-324,1208,230,-1070,528,263,222,-224,254,-615,-19,-381,641,62,-484,-956,690,68,-690,-341,179,131,1125,-479,68,1173,962,-143,199,521,109,374,716,-1724,389,-1194,-668,-1103,575,-1975,-232,-613,474,-178,-234,344,-1024,1234,-1266,-477,136,341,-409,-1228,1163,-331,866,-1456,1087,298,1002,-663,1586,483,2052,1128,1405,51,361,-406,173,406,441,552,1855,-69,1441,447,-242,-30,-447,818,-1304,819,-136,-572,-283,542,-742,634,-13,836,485,-210,-420,859,11,392,591,287,-724,844,-258,722,365,321,1181,373,-46,323,-216,194,-1395,482,-380,-36,-622,1416,5,852,475,630,-158,773,243,-339,331,1169,144,611,-14,-147,-380,352,-137,1509,-29,-410,142,678,335,-1122,2,-682,1690,817,363,1341,-609,-280,-490,1529,97,1183,583,470,634,-92,473],[536570,241584,-288,58,151,221,2049,888,148,-404,1019,-621,-803,-314,-472,362,-627,-473,-1177,283],[533228,242627,-468,260,-895,-128,48,245,1383,357,371,-169,501,936,236,-715,-1176,-786],[505516,261942,431,-339,252,252,258,-397,-309,-346,-113,-2566,-382,-651,-975,1681,231,904,-420,1136,326,810,1118,-40,102,-409,-519,-35],[589063,206260,437,-1171,-1059,-716,-589,-1578,-1330,-1090,-40,1983,1326,982,1105,2273,270,-128,-120,-555],[562124,270030,750,-479,-939,-306,-1127,-1392,-1338,-890,-704,466,-1039,-545,-871,21,-1827,-956,-2124,-464,-58,1117,672,-128,4223,1495,68,927,-484,513,254,131,1397,-472,1433,689,1714,273],[483527,297098,-1237,-1099,-674,298,-1155,1707,672,387,-182,556,636,-155,387,462,-502,97,-263,463,678,21,1558,-1929,82,-808]],[[416000,196000,0,218000,248000,0,0,-158085,-274,124,29,218,-369,-176,-354,-35,-451,74,-183,-121,-359,-67,-367,-271,-298,-523,-278,-184,-152,-206,1187,166,284,271,173,63,-7,183,783,103,163,-179,358,-135,115,-133,0,-602,-881,264,-332,-75,-269,55,-926,-260,-902,-7,-1445,-276,-661,-11,-930,-395,-410,-68,-723,-267,-1843,409,-671,-187,-184,45,131,211,-592,-70,-439,-203,-325,154,-275,-97,-521,-670,-249,-76,-965,184,-1381,126,-310,13,-286,-118,-538,119,-629,-45,-484,-264,-274,-425,-58,-260,58,-224,406,-160,10,-113,-552,-137,-546,75,266,384,7,169,-171,232,-452,185,-470,54,-264,-299,-527,-111,-218,63,-568,421,-949,157,-212,179,-607,21,-894,172,124,495,-234,181,3,232,224,66,347,-44,100,32,44,148,-280,69,-708,-121,-111,86,-688,-375,205,68,146,-223,235,189,136,3,308,-515,-199,-204,-726,-63,-174,62,-256,-96,-1392,401,-671,103,-679,-17,-974,-186,-349,-205,-418,-531,-106,-71,-157,50,122,-291,370,-393,-70,-206,-112,-66,-894,288,-341,53,-689,-74,-1296,376,-344,29,-1163,-405,-854,74,-1719,341,-1655,41,-1278,-69,-122,-219,26,-137,218,-93,-199,-75,-252,72,-305,-74,-479,-271,-228,-239,-40,-308,129,-119,352,-112,-61,-140,-911,24,-339,86,347,261,245,55,28,116,-206,433,-433,269,-1090,64,-652,-212,-210,-356,141,-110,47,-229,194,-206,-216,-64,-1461,89,-484,-66,-338,-651,-924,-244,-253,83,-95,156,157,321,-73,136,39,85,276,238,68,303,133,168,-5,286,-301,-179,-553,273,-1060,16,-84,314,-253,206,-98,-58,-74,-279,211,-199,-542,83,-216,-151,416,-205,-347,-546,-689,-217,145,-92,-234,-283,-2266,638,4,164,-152,248,-1397,454,-3971,652,-165,82,153,129,-241,315,-66,784,-519,409,-355,4,-686,-191,-171,-86,-332,-417,67,-332,357,-108,145,-165,-111,-8,290,-135,-29,-128,-1046,403,-434,-7,-289,214,137,199,-146,60,-879,-60,-89,-151,234,-178,-68,-186,-272,2,-201,121,-452,78,-347,262,-1412,-111,-370,-250,-421,132,-418,361,-450,107,-1609,-61,-760,160,-476,437,-365,181,-2586,-387,-781,-287,-231,122,-501,-68,-497,200,-708,938,-390,161,-442,34,-151,275,-115,32,-857,0,-1816,301,-623,-90,-536,33,-187,80,72,160,-614,-74,-365,-238,-304,29,-299,-180,-125,82,-410,-246,-369,-52,-1242,308,-519,843,-311,340,-379,81,-413,-97,-966,-562,-157,2,114,642,-118,307,-157,122,-459,58,-779,-136,-446,136,-665,-49,-682,193,75,61,-1338,80,-147,71,-71,157,-57,489,-451,1103,-339,360,-211,0,-318,880,41,326,420,506,-137,320,-661,655,53,267,-74,62,-128,677,-379,511,-40,321,171,1247,-34,466,-651,2322,-597,601,13,161,-410,279,478,137,-97,163,97,179,-409,-137,-415,277,-254,-51,-20,184,-129,-26,-65,125,405,304,0,75,-293,36,-239,144,-226,435,-244,-143,-271,-1,-412,279,-1038,11,-226,64,-68,-75,-243,121,-1221,137,-835,227,-934,-104,-444,-233,-915,-73,-248,-196,-54,-154,-1062,-592,-480,-397,-968,-169,-441,0,-347,-136,-789,68,-189,-76,-573,-417,-541,-538,279,137,-20,-545,-259,-486,-328,-259,-376,-171,-419,-76,-449,23,-806,249,-459,54,-379,-161,-270,-500,-1026,-251,-1726,-1286,-1397,-769,-413,131,-859,-69,-438,62,-294,518,-293,247,-447,78,-910,-32,-362,158,-517,883,-296,216,-1577,-68,-967,234,-379,179,-864,-315,-866,-159,-911,140,-234,-114,-2368,1496,-201,353,-23,476,-250,385,-320,179,-3401,1033,-433,72,-365,429,-596,133,-179,317,-664,233,-1161,860,-1309,516,-206,194,-16,205,261,193,613,33,125,99,-89,233,-717,372,-308,549,-1080,919,-365,140,-1782,348,-377,168,-1180,972,-780,373,-475,57,-694,-75,-347,150,-1368,-208,-394,55,-983,187,-148,283,-739,154,-443,545,-239,136,-78,-279,-205,-15,-196,597,-351,613,-377,544,-377,334,-50,200,221,538,-16,266,-1434,1599,-612,1331,-82,314,-10,1274,-127,432,-479,632,-322,175,-1025,154,-713,1016,-23,522,207,108,392,-205,262,-347,106,80,-44,267,341,336,9,449,-97,144,-185,-41,-84,290,-189,194,-236,-78,-105,351,-1020,-5,-446,-167,-278,30,-221,171,-89,278,9,364,317,496,151,-142,69,477,-280,280,67,635,-129,668,-326,440,-153,64,-5,-299,-341,484,-528,380,-312,494,-327,287,-591,206,-154,303,-683,790,-695,1028,-600,363,-389,350,-109,454,193,75,-193,131,108,338,-230,567,59,261,-298,278,-245,472,-493,206,-358,36,-737,-160,-3138,-1738,-363,-133,-323,61,-281,358,-29,614,-214,360,-516,124,-442,-68,-341,136,-581,-168,-467,-20,-94,86,14,413,-211,174,52,408,-120,69,-163,-338,-315,-139,-374,326,-405,84,-662,335,-136,111,-66,322,-176,202,-583,190,106,164,168,39,622,-52,512,122,1144,-354,265,-261,543,753,66,278,-206,-37,-149,84,-171,519,-430,-293,69,205,-83,113,-328,-113,-239,205,-207,-69,-550,82,-171,-82,-358,45,-285,-154,-74,-205,588,-157,251,-137,78,-178,-200,-176,-825,37,-547,-440,-178,-290,114,-89,-141,-205,74,-215,542,-443,148,-403,57,-450,-137,-444,68,-410,-62,-197,-314,-306,-205,-49,-679,69,-174,-69,-194,79,-700,-5,-587,235,-27,-173,210,-446,-102,-185,-406,-180,-734,60,0,69,-66,-137,241,3,44,-99,-124,-119,-264,-58,-1086,95,-764,230,-1263,631,-900,205,-809,-81,-693,-328,-173,842,-169,188,137,-448,-76,-358,76,-89,-5,-236,273,-514,74,-819,129,-330,261,-480,307,-367,265,10,403,-895,421,-529,196,-394,-41,-203,-223,-28,-410,155,-276,204,-620,98,-584,-85,-549,-445,-613,-298,-423,-344,-431,-547,-455,-187,-137,-306,870,89,456,150,139,-73,-286,-168,-62,-258,245,-147,170,1,413,122,62,241,148,56,191,-55,464,344,395,-389,381,-115,370,66,-49,-923,107,-442,277,-599,247,-1363,674,-990,151,-126,385,-113,-26,-548,519,-796,648,-166,-140,-330,71,-353,-205,136,-2,-130,139,-80,-122,-110,-150,47,-9,-209,92,-49,257,184,69,-584,117,-257,511,-514,421,-256,93,-772,-88,-223,-229,74,-73,-137,361,25,190,249,116,-69,-177,-534,44,-354,962,-1015,51,-120,-218,-379,-9,-196,57,-213,483,-649,-27,-155,499,-221,451,0,449,-170,-75,-178,-377,-76,-31,-203,296,-315,414,-231,680,-800,-89,-201,7,-367,-353,-413,184,749,-47,144,-148,-139,-163,-372,-168,-103,205,546,-49,189,-81,-14,-337,-1090,126,-47,199,279,40,-552,239,205,70,-110,-7,-300,126,-43,220,248,-30,-431,-175,-41,137,-279,-243,109,-101,-2,-71,-107,390,-69,298,274,69,-143,-122,-110,-42,-196,56,-161,176,-5,73,73,-141,206,78,92,532,117,857,-520,98,-120,-193,-121,142,-60,187,83,-56,113,343,-109,380,-27,342,136,613,-127,655,-630,75,-335,-201,43,-9,224,-69,0,-210,-224,-551,52,-269,-170,-68,172,-174,2,-379,-174,416,-142,456,-317,332,320,236,-133,-341,-342,-63,-484,554,275,340,-138,-79,-195,141,-591,36,-607,169,21,-11,-182,68,-68,217,114,-51,149,91,96,155,9,145,-118,62,75,53,-113,-149,-414,-306,-20,79,-115,243,-44,80,-120,280,341,68,-62,-100,-178,338,42,587,-143,-353,421,150,131,123,5,285,-147,272,205,-135,-546,115,-355,424,-321,870,-1138,1723,-957,703,-42,309,-159,290,-254,671,-884,894,-637,34,-257,-694,499,-688,104,-97,113,-76,368,-227,-394,28,-354,199,-242,-27,-779,269,-761,277,-307,1040,-368,293,-235,176,-341,74,-456,-44,-1326,-102,-199,-196,-113,-5,154,-78,52,-195,-145,38,-637,-170,-665,-156,105,-125,568,-397,282,-79,422,-333,274,-114,-34,-261,-455,-191,-126,346,-627,-204,-164,69,-432,-69,-155,168,-53,142,80,72,150,-41,165,405,-226,23,-171,344,-68,264,-491,-199,-257,105,-468,436,-852,853,-1033,103,-475,-63,0,-245,553,-392,164,-283,282,-145,15,-33,-195,73,-139,337,-271,137,144,380,-720,1139,-1331,263,-209,-123,418,194,99,288,-488,527,-172,86,-97,194,-449,-75,-69,370,-706,47,-221,-75,-478,315,-701,-37,-562,168,-638,106,-119,76,193,259,-195,553,-627,198,-661,450,-322,109,-995,340,-552,148,2,218,194,188,21,261,213,68,256,-85,952,-545,1128,108,280,12,376,-329,227,-179,943,72,181,-72,651,80,542,-148,960,128,628,-128,123,270,323,191,29,234,-386,0,-195,267,-44,-193,577,50,534,-144,173,-335,88,114,127,405,115,96,210,107,10,190,-190,-75,-722,128,-245,172,-29,105,655,114,106,290,-106,280,484,-533,-138,-211,78,-157,408,74,472,143,170,-75,444,138,-31,174,242,127,-121,40,-232,234,222,-23,330,-68,-68,-145,143,18,213,261,571,69,650,205,-144,227,599,200,261,945,348,342,518,182,-61,569,266,795,-389,162,-163,3,-659,294,-161,118,-559,156,-129,1080,-80,474,-323,181,-330,170,-1226,-110,-164,-202,211,-187,-255,104,-168,190,143,161,-230,-133,-232,-200,-71,-39,260,-478,-204,420,-240,58,-102,-34,-218,-444,-192,-137,62,0,-689,-195,-279,450,-812,-37,-1319,181,-161,587,-84,91,-89,155,-551,19,-826,-108,-1030,53,-118,-87,-86,-154,-604,-475,-545,-106,-245,-285,-190,-275,-960,-170,-187,-122,-609,-621,-447,-53,-232,-356,-420,-117,149,180,503,-78,111,-531,-12,-16,175,-63,5,-571,-188,-84,-105,50,-160,512,68,264,-219,112,82,-1,-167,-160,-156,121,-613,313,149,274,440,268,210,79,112,-5,230,486,-116,114,-255,430,-106,0,-75,-546,-213,-484,-669,-684,-518,-205,-301,-67,-597,-211,-58,36,-375,628,-52,679,257,661,-126,471,-426,432,-121,214,282,9,442,-176,358,198,205,300,-456,107,-1124,142,-83,142,142,97,453,281,-562,229,59,165,497,187,130,207,-285,-61,-1088,123,-495,21,-551,216,-479,842,-103,351,-257,104,45,-77,188,215,29,640,-12,505,-263,781,86,100,-55,156,69,533,6,547,274,620,61,370,305,500,146,161,101,124,220,1180,674,61,473,196,101,181,-58,517,-590,112,-39,161,114,227,-7,626,-136,449,143,1195,-143,451,143,137,136,613,-439,400,160,393,-166,169,35,-137,74,-73,336,229,45,503,-288,382,-427,553,-30,1367,240,330,-261,405,32,381,-205,322,-293,396,99,278,-85,458,220,293,-78,1468,21,723,389,631,96,1083,314,311,206,333,383,658,175,622,371,80,125,596,-161,447,375,583,962,-24,368,161,76,-137,68,0,75,547,-143,-269,416,610,-273,-31,263,-720,146,-586,360,-234,51,0,61,346,214,132,-214,7,192,198,156,79,-276,194,-270,245,-169,239,32,-210,143,415,-75,546,894,-166,65,-76,89,37,80,275,94,87,278,185,77,-204,478,53,72,-150,115,120,254,392,242,153,217,324,-143,148,28,194,224,-136,158,1088,581,993,699,819,348,-54,205,377,29,1767,1985,44,296,190,158,160,-22,200,-332,-173,-316,278,78,53,177,-305,638,357,384,239,26,-39,246,61,100,115,64,101,-79,519,557,163,-129,104,197,68,-68,136,371,205,249,-124,60,415,816,153,162,171,61,-259,-422,60,-130,155,-58,626,126,306,614,426,370,344,121,256,329,830,341,356,263,816,836,-225,-470,151,-46,137,621,484,447,225,362,41,184,-68,0,-95,-171,-171,-95,477,819,362,1177,903,1395,265,171,0,-191,116,-163,-75,-199,545,197,249,-156,31,-177,70,111,272,-42,379,204,371,-68,28,84,-124,161,-267,49,-209,-55,-273,-207,-112,36,75,689,425,-254,54,145,-160,179,-255,122,340,280,75,484,198,-273,205,136,75,-74,-51,-101,51,-98,95,71,179,-145,232,-57,251,-5,-75,205,212,68,80,-350,-562,-54,-465,-334,-77,-162,337,-293,135,-42,304,140,111,-140,-277,-331,-63,194,-213,0,0,-273,409,-302,69,-182,-408,143,-144,-63,-122,46,-83,284,-266,-131,14,188,122,86,-227,34,-248,-131,-148,-186,71,-127,-61,-230,61,-255,171,310,108,32,73,-180,-73,-229,195,-74,897,11,-238,-250,-691,-354,35,-159,253,121,140,-113,5,-185,-230,-141,217,-339,312,-94,-143,-211,-311,113,-243,-113,158,-238,-356,-643,0,-311,-475,-573,-145,-78,0,211,-280,-538,-72,-365,125,-452,609,-228,300,-789,-62,-924,45,-370,-91,-199,244,-629,-176,-1043,-40,-1519,434,-1600,749,-1322,132,-649,1177,-2039,809,-711,1093,-1222,217,-319,180,-473,984,-1079,2120,-1623,328,-193,1420,-503,1833,-449,1356,-487,1505,-82,393,-421,527,-192,1554,37,885,-113,958,-342,550,-477,348,-105,948,-47,410,78,307,141,72,185,705,-55,431,-135,288,-523,257,-228,213,0,266,-274,75,0,62,137,74,-204,130,137,85,-57,126,57,309,-464,-36,-151,182,-595,716,-698,360,-152,143,-180,267,-587,455,-470,84,-591,636,-601,142,-448,1196,-780,248,-274,652,-1503,543,-315,589,-904,418,-367,830,-510,-51,-130,-148,55,2,-141,340,-64,770,247,671,-384,273,0,68,-338,118,-98,227,8,-210,261,43,135,306,32,268,-67,217,-258,197,-636,-197,-1639,-131,-440,-200,-393,-571,-750,-465,-404,-429,-1569,-397,-156,-286,-539,-791,-1000,-493,-1314,-936,-1392,-108,-410,-1779,-819,-1119,-857,-1352,-1334,-411,-599,-238,-182,-464,-748,-149,-634,-581,-444,41,-208,-587,-338,-190,-321,64,-240,188,-128,428,273,-13,-199,-281,-261,-181,-49,-153,105,-211,-553,-409,-278,-127,-194,-213,-796,-392,-829,-127,-646,-445,-204,-66,-269,-217,-109,-281,10,-586,220,-327,11,-508,-142,89,135,-49,28,-767,199,-24,197,129,409,39,-237,173,-179,39,201,-102,450,333,693,26,295,-91,217,-494,40,-1149,-465,-236,-557,87,-311,-815,-377,-386,-427,8,-227,173,-246,-73,-221,-961,-532,-468,-759,-7,-244,250,-649,-317,-911,-27,-437,-515,-1340,-632,-886,-97,-262,42,-307,266,-444,-42,-531,-161158,0],[547468,409957,-688,689,0,63,225,-26,669,-315,-473,437,-2,115,127,61,-165,171,-797,178,-14,297,-346,296,-2000,1167,-886,293,-537,377,-542,240,-13835,0,-69,-207,237,-764,68,-627,657,-1175,-266,-502,-8,-221,-340,273,28,856,-173,379,-203,205,0,409,-239,684,-125,85,-161,381,-402,224,-36692,0,843,-1250,184,-1086,242,-375,170,-716,477,-601,1199,-1030,189,-276,667,-353,223,45,678,-477,-293,-891,13,-111,281,-339,507,-288,630,-60,712,-384,929,-154,420,12,795,209,1138,-32,574,-572,1282,-309,383,-596,415,-154,332,-353,99,-207,103,-826,203,-476,-32,-139,-648,755,-494,307,-437,155,-1023,162,-725,-75,-514,-273,-201,0,-279,273,-624,175,-531,-312,69,-236,-282,-221,-407,-163,-664,-114,-1526,-577,-668,-527,41,-594,-540,-162,-100,-154,25,-202,136,-203,352,-338,-485,-310,-117,-222,194,-621,-266,-297,49,-335,-205,-136,-61,-141,61,-132,-46,-131,285,-381,-12,-86,-396,-194,-660,-687,10,-172,-219,-386,-122,-434,9,-270,99,-185,931,-659,201,-244,-116,-412,98,-215,-402,273,122,-312,280,-229,0,-74,-226,42,-268,264,-513,264,-333,-99,-258,-259,-102,-317,7,-1095,-270,-787,-75,-567,-94,-178,-751,-410,-395,-120,-278,177,43,265,697,206,213,353,9,200,-113,189,-200,80,-478,11,-97,614,-177,116,-736,-6,-180,-325,-26,-238,-122,-31,16,-713,162,-215,-309,-961,-230,-424,-308,-293,-361,74,29,-519,284,-626,141,-4105,-113,-293,89,-742,189,-369,140,-1223,414,-1166,-79,-192,33,-443,430,-609,-43,-265,105,-392,208,-376,507,-603,673,-555,731,-417,1613,-667,748,-201,3845,-413,1076,208,357,-147,-264,19,-78,-80,834,-259,1769,-383,317,-240,-40,-361,218,-500,772,-1260,1072,-703,494,-480,1451,-717,347,-90,444,-359,1577,-688,1439,-820,839,-306,2792,-444,1783,-417,1849,-266,1780,-416,1851,198,1645,484,5207,895,3364,819,3319,596,4383,239,719,138,487,330,-23,-380,-566,-159,-711,-70,-583,-165,-411,85,-581,-130,-1099,62,219,-149,328,12,-278,-62,242,-258,408,-146,1555,-111,327,-119,1251,275,188,247,4,1033,-54,171,-337,130,256,485,-237,296,-160,368,-223,844,-348,795,-235,2104,-345,989,-46,440,-357,1336,-178,2871,518,1745,-39,272,115,314,-35,1163,-148,311,-199,911,78,1025,269,733,468,583,171,360,-99,298,150,96,508,1029,-99,-26,-15,209,-134,102,-348,98,-62,131,-203,68,-258,542,-112,68,-723,73,-201,-115,-195,234,-259,570,-97,-71,199,-476,-306,218,-68,186,106,271,-73,281,341,205,-297,23,-2,211,224,455,-646,-413,141,-71,97,-1099,-478,553,-126,529,-217,17,69,425,-103,59,-307,-484,11,530,194,569,-273,-205,205,478,-273,-68,80,296,-285,-228,-74,74,-547,-74,-189,-124,-91,7,7,191,-68,0,-185,-198,-294,-75,138,273,-416,-74,-137,136,-546,-136,36,186,-583,156,-887,-206,479,-204,-183,-224,-92,-291,138,-584,-26,-244,-96,-119,-104,21,-246,1418,-482,618,-35,173,95,194,381,307,126,334,328,317,635,1206,342,286,378,-61,-363,-196,-289,-313,-133,-372,-239,-205,57,-251,371,-39,1094,169,633,-21,200,-54,454,-498,757,-131,93,1,41,101,-39,174,-166,65,129,255,417,-324,191,4,291,220,202,49,322,-129,202,86,-246,255,-645,149,-179,124,254,114,9,108,-224,254,-615,-19,-71,363,-310,278,62,-484,-687,643,-269,47,137,-280,-279,136,5,-190,188,-191,17,-165,-341,179,-39,357,170,768,-365,-50,-114,118,332,127,841,835,-143,199,521,109,-110,164,410,368,74,184,-137,-68,-172,132,-517,5,-546,279,-352,41,-332,-115,-421,-366,-441,-187,-451,178,-652,397,-467,-227,-721,-69,281,274,-1068,-210,-312,73,-301,401,-176,-128,-2,-106,241,-338,103,-686,447,-440,376,-546,411,-280,0,-68,-477,204,410,-347,-69,-62,-451,382,-423,663,-354,118,-119,163,-125,596,-87,107,-962,594,-494,493,76,434,222,568,-373,469,124,88,-256,259,-188,385,30,385,346,1722,137,330,1128,1405,51,361,-406,173,100,276,-51,65,357,100,-62,348,235,750,379,757,79,346,-148,1095,447,-242,43,-116,-73,-331,539,-615,279,-689,345,-205,474,69,-156,-140,-416,-143,61,-161,313,-240,53,-300,115,-41,634,-13,836,485,-210,-420,111,-61,748,72,87,47,50,331,255,213,120,-39,-68,-335,235,-350,626,-259,218,1,722,365,75,795,246,386,373,-46,323,-216,-74,-205,55,-210,156,-131,-211,-273,268,-576,148,-181,283,-95,51,-104,-198,-378,162,-244,839,69,577,-64,322,269,530,206,630,-158,773,243,71,156,-410,175,872,16,297,128,611,-14,-147,-380,352,-137,1509,-29,-410,142,126,130,397,78,155,127,-1122,2,-143,485,-351,698,45,324,-250,27,17,156,233,28,392,305,192,30,895,-470,446,-139,30,-144,-310,-346,371,-71,1158,168,492,121,177,232,514,230,470,634,40,166,-132,307],[534685,395849,234,131,119,-119,92,51,63,-273,204,-243,-53,-119,-282,-191,-143,0,-290,652,56,111],[506189,403000,-313,6,-148,94,-98,149,23,129,130,-78,286,78,144,-117,44,-157,-68,-104],[503884,404017,-347,-18,50,243,-327,339,4,238,341,-75,23,-208,325,-332,-69,-187],[541908,242272,-100,179,-682,266,-110,261,136,207,218,84,513,-494,105,-244,-80,-259],[540369,264884,-815,42,-323,139,-203,297,101,140,326,149,733,-95,143,-52,34,-236,140,-90,-25,-240,-111,-54],[533171,268000,-180,-93,-763,88,-330,157,-404,327,287,90,844,-233,749,-49,446,-256,-649,-31],[495654,273518,1234,-341,-184,-63,-631,111,-419,-247,-273,137,159,168,-227,179,-437,-121,-314,-437,-26,260,186,256,290,185,301,50,341,-137],[483382,294628,350,-197,158,-182,84,-374,-805,395,-477,27,8,263,111,151,571,-83],[530300,390613,276,331,241,33,62,-96,-291,-210,-48,-403,481,-2717,-74,0,-317,1096,-228,420,-138,1327,36,219],[536570,241584,-288,58,151,221,479,204,316,232,543,0,711,452,53,-124,-53,-81,148,-199,293,-169,623,-168,103,-284,-139,-229,-306,-99,-358,14,-296,110,-56,220,-120,32,-104,-190,75,-62,-272,-162,-326,-59,-1177,283],[533228,242627,-141,159,-327,101,-99,-149,-523,71,-273,-50,48,245,506,-26,877,383,87,0,195,-209,89,40,-51,316,375,506,177,114,68,-211,234,-119,-66,-385,-706,-401,-240,-29,-142,-98,-88,-258],[505516,261942,431,-339,252,252,129,-387,129,-10,-102,-114,-6,-187,-201,-45,36,-1465,-149,-1101,-382,-651,-339,957,-636,724,-73,277,304,627,-57,376,-363,760,123,636,203,174,349,-29,290,-120,413,148,66,-39,158,-303,-56,-106,-519,-35],[545264,263096,210,-192,-264,-394,-288,146,-41,324,187,232,196,-116],[563223,268344,45,267,144,182,629,138,51,-309,-300,-235,-382,-111,-187,68],[564730,271060,316,-171,1,-272,-385,-178,-316,109,23,252,185,228,176,32],[503058,292713,289,-126,-83,-498,-198,65,-233,535,117,63,108,-39],[480789,300041,-205,-206,-273,-125,-203,95,-15,64,454,376,545,35,-31,-104,-272,-135],[542664,242945,-271,-133,-171,33,-391,305,15,221,192,166,286,39,410,-547,-70,-84],[543259,243730,102,-227,-107,-290,-165,-74,-298,505,323,-91,-194,292,129,14,210,-129],[523097,245395,229,-141,66,-238,-130,-210,-120,-49,-310,213,-9,134,274,291],[545466,259265,66,-267,-100,-67,-295,96,-39,111,368,127],[558943,266794,97,-342,-143,-214,-204,-108,-161,80,23,231,128,223,260,130],[536394,266888,198,-200,-129,-116,-351,101,-100,123,80,109,302,-17],[520047,242528,119,48,88,-119,-175,-349,-136,84,104,336],[530608,248935,186,-25,0,-375,-162,198,-24,202],[542111,252494,200,-59,87,-349,-255,56,-164,178,132,174],[525745,243439,127,166,239,127,234,-66,164,-417,-21,-154,-566,-561,-361,535,21,199,163,171],[543826,244395,-478,137,0,158,615,537,-69,-211,73,-181,547,-303,183,-167,9,-115,-139,-42,-741,187],[550487,258858,57,-212,-218,-100,-142,50,-63,220,316,113,50,-71],[589063,206260,80,-382,396,-679,-39,-110,-1059,-716,-358,-577,-207,-651,-24,-350,-609,-643,-330,-74,-167,-283,-224,-90,-147,480,-16,585,123,918,457,384,68,239,505,90,296,269,148,714,573,749,384,810,150,37,120,-165,-120,-555],[562124,270030,453,-143,218,-149,79,-187,-322,-163,-617,-143,-221,-177,-342,-621,-564,-594,-380,-172,-664,-565,-294,-153,-230,87,-474,379,-1039,-545,-871,21,-1827,-956,-617,-63,-717,-245,-299,49,-198,-207,-293,2,-99,362,86,289,-154,362,109,104,472,-149,200,21,529,266,1694,467,662,399,654,227,410,0,274,136,-74,136,153,157,36,188,-47,446,-78,171,-406,342,254,131,1397,-472,379,80,1054,609,1322,266,392,7],[483527,297098,-496,-646,-368,-292,-373,-161,-432,40,-242,258,-765,1381,-390,326,672,387,59,345,-341,63,100,148,385,-148,251,-7,78,67,-57,157,329,148,37,90,-161,97,-341,0,-68,347,-177,-1,-60,44,42,73,412,143,266,-122,1558,-1929,150,-361,-68,-447],[550180,249765,-252,-105,-227,63,-69,57,147,-60,-166,115,-25,-97,-9,283,135,223,198,26,-244,-129,-49,-274,344,-184,114,52,-122,214,-45,-149,22,159,-93,-142,77,159,-129,-143,122,165,-164,-132,151,152,-194,-105,185,113,-192,-57,181,79,-161,2,152,26,-111,45,100,-11,-64,47,70,-27,11,66,1,-75,62,86,-40,-107,111,103,-89,-127,174,98,-163,-123,211,79,-202,-94,232,31,-217,-48,218,1,-208,-21,198,-32,-187,12,160,-57,-165,31,139,-219,74,50,56,363,-292,151,418,-182,-102,40,50,-171,-132,-220],[503977,261747,215,-86,43,-461,-376,32,-32,365,150,150],[506016,262789,312,85,225,-107,11,-301,279,-246,-54,-140,-53,-54,-161,86,-97,279,-354,22,-129,215,21,161],[507743,257216,266,95,0,-63,-177,-278,126,-121,-335,-170,139,-292,-107,-88,88,-177,-177,-323,-190,158,114,253,-76,532,329,474],[553203,262783,23,-242,-196,-58,-127,69,-3,177,195,101,108,-47],[490631,304795,11,-149,-258,51,-91,-119,-25,84,-183,-3,-17,107,47,222,283,38,224,-14,9,-217],[520047,242528,119,48,88,-119,-175,-349,-136,84,104,336],[530608,248935,186,-25,0,-375,-162,198,-24,202],[549928,249660,-227,63,-69,57,147,-60,-166,115,-30,-91,8,310,220,243,101,-27,-244,-129,-49,-274,344,-184,114,52,-122,214,-45,-149,22,159,-93,-142,77,159,-129,-143,122,165,-164,-132,151,152,-194,-105,185,113,-192,-57,181,79,-161,2,152,26,-111,45,100,-11,-64,47,70,-27,11,66,1,-75,62,86,-40,-107,111,103,-89,-127,174,98,-163,-123,211,79,-202,-94,232,31,-217,-48,218,1,-208,-21,198,-32,-187,12,160,-57,-165,31,139,-219,74,50,56,363,-292,151,418,-182,-102,40,54,-145,-106,-225,-282,-126],[542111,252494,200,-59,87,-349,-255,56,-164,178,132,174],[550487,258858,57,-212,-218,-100,-142,50,-63,220,316,113,50,-71],[553203,262783,23,-242,-196,-58,-127,69,-3,177,195,101,108,-47],[490631,304795,11,-149,-258,51,-91,-119,-25,84,-183,-3,-17,107,47,222,283,38,224,-14,9,-217]],[[416000,196000,0,218000,248000,0,0,-158085,-123,9,-151,115,29,218,-168,-112,-201,-64,-354,-35,-119,13,-208,57,-124,4,-183,-121,-359,-67,-205,-116,-162,-155,-114,-168,-184,-355,-58,-54,-107,-38,-113,-92,-97,-110,-55,-96,267,4,793,127,127,35,105,81,179,190,82,31,54,4,37,28,-20,137,13,46,210,69,302,40,271,-6,119,-72,44,-107,108,-52,135,-33,115,-50,115,-133,0,-602,-405,167,-476,97,-332,-75,-269,55,-323,-80,-325,-120,-278,-60,-902,-7,-644,-166,-801,-110,-430,10,-231,-21,-344,-153,-237,-64,-349,-178,-410,-68,-528,-238,-195,-29,-224,24,-1416,362,-203,23,-217,-44,-232,-86,-222,-57,-184,45,47,52,84,159,-326,-17,-266,-53,-230,-84,-209,-119,-325,154,-275,-97,-212,-229,-231,-368,-78,-73,-100,-42,-149,-34,-119,-2,-254,60,-284,37,-308,89,-168,21,-614,0,-599,105,-310,13,-286,-118,-220,87,-318,32,-629,-45,-259,-96,-225,-168,-174,-208,-100,-217,-58,-260,5,-121,53,-103,113,-52,164,-44,129,-64,10,-113,-79,-6,-473,-131,-144,9,-254,66,-148,0,266,384,7,169,-171,232,-176,96,-276,89,-283,57,-187,-3,-118,-87,-146,-212,-118,-43,-127,-10,-282,-58,-218,63,-347,306,-221,115,-425,93,-431,38,-93,26,-130,129,-82,50,-607,21,-894,172,2,140,90,180,32,175,-52,55,-94,51,-88,75,-39,127,42,105,100,51,124,15,112,0,235,-44,100,32,44,148,-46,45,-101,20,-133,4,-457,-100,-251,-21,-111,86,-558,-249,-130,-126,148,39,57,29,71,-176,75,-47,98,54,137,135,136,3,129,-173,179,-342,-129,-187,-70,-17,-177,-1,-371,-55,-178,-7,-174,62,-256,-96,-375,63,-1017,338,-671,103,-679,-17,-652,-92,-322,-94,-181,-88,-168,-117,-271,-279,-147,-252,-106,-71,-157,50,46,-162,76,-129,370,-393,-8,-67,-62,-139,-51,-48,-61,-18,-317,53,-577,235,-341,53,-689,-74,-167,24,-472,186,-657,166,-344,29,-310,-58,-621,-309,-232,-38,-854,74,-1719,341,-1655,41,-775,-18,-503,-51,-122,-219,26,-137,218,-93,-199,-75,-252,72,-305,-74,-285,-141,-194,-130,-112,-100,-116,-139,-69,-157,29,-151,129,-119,212,-44,140,-68,-61,-140,-414,-2,-497,26,-339,86,347,261,85,41,90,-6,70,20,28,116,-141,251,-65,182,-433,269,-284,21,-340,60,-466,-17,-652,-212,-210,-356,141,-110,47,-229,111,-93,83,-113,-216,-64,-398,23,-467,51,-596,15,-484,-66,-147,-276,-90,-86,-101,-289,-121,5,-203,-122,-244,-84,-356,-43,-253,83,-95,156,57,215,100,106,-73,136,39,85,171,127,105,111,27,66,11,130,30,107,133,168,36,107,-6,148,-35,31,-127,-49,-118,-106,-56,-24,-52,18,-132,91,-175,40,-111,89,-83,35,-114,11,-326,-11,-161,34,-99,5,-118,-39,-242,16,-63,146,-21,168,-175,113,-30,62,-48,31,-98,-58,-29,-57,-14,-161,-31,-61,211,-199,-214,22,-162,59,-166,2,-216,-151,236,-69,98,-49,82,-87,-54,-97,-156,-183,-47,-105,-11,-93,-79,-68,-144,-70,-545,-147,145,-92,-234,-283,-1682,525,-584,113,4,164,-152,248,-1397,454,-1639,248,-1390,298,-942,106,-165,82,153,129,-241,315,-32,135,-3,561,-31,88,-364,326,-155,83,-176,20,-179,-16,-686,-191,-171,-86,-95,-136,-157,-171,-80,-110,-3,-66,31,-63,39,-203,228,-83,86,1,43,-26,40,-63,105,-102,-109,14,-2,-22,290,-135,-29,-128,-116,25,-728,275,-202,103,-434,-7,-289,214,94,160,43,39,-146,60,-181,24,-363,-16,-335,-68,-89,-92,0,-59,25,-49,209,-129,-68,-186,-272,2,-201,121,-110,33,-342,45,-78,53,-110,130,-159,79,-367,-21,-509,-71,-536,-19,-370,-250,-421,132,-418,361,-450,107,-1158,-65,-451,4,-760,160,-476,437,-365,181,-566,-98,-2020,-289,-569,-244,-212,-43,-85,15,-74,65,-72,42,-272,-79,-229,11,-198,36,-169,65,-130,99,-462,669,-246,269,-390,161,-349,-7,-93,41,-151,275,-115,32,-857,0,-1816,301,-623,-90,-536,33,-187,80,72,160,-293,-17,-321,-57,-135,-65,-230,-173,-152,-35,-69,25,-34,41,-49,-2,-197,-150,-102,-30,-88,11,-37,71,-59,-25,-351,-221,-369,-52,-325,57,-317,91,-331,47,-269,113,-220,270,-299,573,-311,340,-379,81,-413,-97,-405,-188,-341,-250,-220,-124,-157,2,42,441,72,201,-16,78,-102,229,-157,122,-209,50,-250,8,-225,-21,-554,-115,-122,21,-208,94,-116,21,-416,-67,-249,18,-682,193,75,61,-1338,80,-147,71,-71,157,-57,489,-243,507,-124,405,-84,191,-99,80,-17,39,-223,241,-44,8,-127,-19,-40,11,-45,160,-136,359,-40,166,-97,195,-22,119,63,207,311,306,109,200,-137,320,-661,655,53,267,-74,62,-57,453,-71,224,-111,180,-192,167,-47,75,-29,89,-40,321,171,1247,-34,466,-651,2322,-137,179,-339,264,-121,158,13,161,-308,183,-102,96,146,-8,332,145,-84,69,-13,94,35,97,62,82,-307,-119,-102,-18,-93,21,-100,94,-100,56,-53,66,-69,40,-196,-86,-58,35,-25,82,5,102,-129,-26,-68,52,3,73,94,37,49,35,176,170,86,62,0,75,-293,36,-239,144,-162,209,-64,226,-116,-103,-128,-40,-271,-1,-149,44,-168,192,-95,43,-1038,11,-226,64,-68,-75,-243,121,-300,55,-624,30,-297,52,-524,186,-311,41,-618,-31,-316,-73,-230,-141,-214,-92,-650,-25,-265,-48,-81,-49,-167,-147,-33,-49,-21,-105,-54,-34,-77,-14,-259,-182,-672,-362,-242,-184,-4,-41,-234,-172,-109,-33,-446,-47,-413,-89,-107,-11,-334,11,-111,-21,-148,-94,-88,-21,-374,0,-315,66,-100,2,-189,-76,-336,-279,-127,-61,-110,-77,-541,-538,144,42,61,31,74,64,40,-245,-60,-300,-119,-283,-140,-203,-328,-259,-376,-171,-419,-76,-449,23,-806,249,-459,54,-379,-161,-119,-190,-54,-179,-97,-131,-242,-52,-196,-21,-439,-115,-149,-63,-654,-524,-110,-63,-962,-699,-1087,-569,-205,-176,-105,-24,-125,21,-169,89,-119,21,-859,-69,-438,62,-171,228,-123,290,-293,247,-447,78,-910,-32,-362,158,-180,257,-148,320,-189,306,-296,216,-212,37,-200,-29,-193,-50,-762,-47,-210,21,-687,179,-172,25,-108,30,-192,137,-83,38,-104,4,-207,-39,-657,-276,-459,-57,-407,-102,-220,-8,-447,130,-244,18,-234,-114,-122,39,-523,405,-752,397,-971,655,-143,158,-58,195,-23,476,-80,199,-170,186,-320,179,-3401,1033,-219,17,-214,55,-134,132,-106,159,-125,138,-596,133,-92,99,-87,218,-204,111,-460,122,-805,644,-356,216,-1309,516,-206,194,-16,205,95,127,166,66,613,33,125,99,-89,233,-160,123,-406,138,-151,111,-79,119,-160,329,-69,101,-751,687,-329,232,-365,140,-1782,348,-377,168,-1180,972,-366,220,-414,153,-475,57,-694,-75,-159,45,-188,105,-357,-23,-386,-81,-625,-104,-394,55,-983,187,-50,65,-12,95,-34,75,-52,48,-312,40,-427,114,-213,205,-230,340,-239,136,-78,-279,-205,-15,-196,597,-197,250,-154,363,-377,544,-377,334,-50,200,221,538,-16,266,-205,296,-348,279,-124,130,-352,484,-330,307,-75,103,-612,1331,-82,314,-10,1274,-127,432,-224,366,-255,266,-322,175,-422,87,-405,20,-198,47,-85,107,-77,198,-470,522,-81,189,-61,275,38,247,207,108,195,-59,197,-146,164,-181,98,-166,106,80,-13,73,-46,83,15,111,71,73,202,158,68,105,34,218,-25,231,-97,144,-185,-41,-84,290,-67,102,-122,92,-236,-78,-36,44,-12,170,-20,83,-37,54,-239,36,-781,-41,-181,-29,-265,-138,-278,30,-221,171,-89,278,-18,242,27,122,90,121,136,301,91,74,151,-142,44,408,25,69,-96,28,-63,60,-121,192,71,245,-4,390,-51,396,-78,272,-132,207,-194,233,-153,64,-5,-299,-58,111,-283,373,-528,380,-86,129,-68,172,-158,193,-327,287,-591,206,-91,104,-63,199,-146,191,-270,262,-267,337,-454,724,-241,304,-187,144,-413,219,-389,350,-35,45,-30,121,-9,183,-35,105,157,17,36,58,-58,72,-135,59,108,338,-230,567,59,261,-141,96,-157,182,-132,204,-53,163,-60,105,-146,89,-347,117,-358,36,-373,-49,-364,-111,-3138,-1738,-363,-133,-323,61,-281,358,-25,162,-4,452,-78,173,-136,187,-205,91,-94,20,-217,13,-442,-68,-112,21,-144,94,-85,21,-206,-30,-375,-138,-205,-36,-262,16,-94,86,14,413,-169,115,-42,59,0,204,15,76,42,64,-5,64,-120,69,-58,-170,-105,-168,-144,-118,-171,-21,-181,97,-85,128,-108,101,-173,14,-232,70,-662,335,-136,111,-66,322,-176,202,-262,117,-321,73,106,164,168,39,408,-61,214,9,329,98,183,24,204,-43,410,-187,141,-43,222,-19,167,-62,136,-105,129,-156,59,135,189,291,295,327,57,107,9,171,-206,-37,-149,84,-93,154,-78,365,-118,-47,-156,-146,-156,-100,15,127,54,78,-83,113,-86,-18,-102,-66,-140,-29,-59,36,-111,138,-69,31,-63,-12,-144,-57,-201,27,-180,46,-169,9,-171,-82,-358,45,-285,-154,-74,-205,271,-102,317,-55,251,-137,78,-178,-200,-176,-168,3,-540,64,-117,-30,-547,-440,-127,-165,-51,-125,114,-89,-141,-205,74,-215,175,-153,203,-134,164,-156,83,-177,65,-226,57,-450,-20,-126,-89,-205,-28,-113,6,-106,57,-191,5,-113,-62,-197,-133,-178,-181,-128,-205,-49,-679,69,-174,-69,-194,79,-700,-5,-425,203,-162,32,-27,-173,49,-120,134,-188,27,-138,-29,-99,-73,-86,-176,-120,-230,-60,-734,60,0,69,-53,-61,-13,-76,241,3,44,-99,-124,-119,-264,-58,-1086,95,-764,230,-359,231,-349,95,-555,305,-434,130,-466,75,-429,6,-380,-87,-693,-328,-71,262,-34,303,-68,277,-169,188,123,-326,14,-122,-24,-129,-44,-121,-8,-108,76,-89,-5,-236,71,-167,104,-152,98,-195,44,-211,-2,-372,32,-236,129,-330,261,-480,307,-367,265,10,171,-448,232,-447,421,-529,196,-394,-41,-203,-223,-28,-410,155,-210,112,-66,92,-620,98,-584,-85,-295,-223,-254,-222,-613,-298,-423,-344,-220,-306,-211,-241,-455,-187,-42,-157,-95,-149,223,-17,647,106,456,150,139,-73,-286,-168,1,-120,-63,-138,245,-147,170,1,413,122,62,241,148,56,191,-55,201,130,105,148,158,66,73,-59,175,-214,147,-116,381,-115,370,66,-72,-443,-10,-185,33,-295,107,-442,86,-202,137,-194,54,-203,247,-1363,175,-335,499,-655,151,-126,385,-113,29,-150,-42,-197,-13,-201,83,-197,273,-339,59,-122,104,-138,235,-88,413,-78,-98,-154,-42,-176,11,-183,60,-170,-205,136,-12,-79,10,-51,45,-38,94,-42,-75,-85,-47,-25,-82,47,-68,0,-9,-209,92,-49,137,61,120,123,28,-103,41,-481,35,-123,82,-134,156,-183,355,-331,124,-79,258,-105,39,-72,92,-437,1,-335,-88,-223,-229,74,-49,-66,-24,-71,195,-12,166,37,124,94,66,155,116,-69,-6,-89,-110,-184,-61,-261,-7,-118,51,-236,127,-200,835,-815,51,-120,-144,-192,-74,-187,-9,-196,57,-213,100,-160,316,-385,67,-104,-27,-155,157,-84,342,-137,109,-11,342,11,88,-23,200,-98,120,-22,41,-27,-5,-62,-70,-116,-64,-26,-141,26,-172,-76,-44,-64,13,-139,96,-133,200,-182,229,-162,185,-69,5,-45,225,-299,402,-355,48,-101,-89,-201,-12,-127,8,-118,33,-51,-22,-71,-90,-158,-127,-166,-136,-89,70,117,15,84,-22,246,30,140,58,81,33,81,-47,144,-148,-139,-163,-372,-168,-103,184,431,21,115,-49,189,-81,-14,-85,-136,-188,-703,-7,-161,-57,-90,12,-55,114,8,55,48,71,168,73,63,0,-446,40,-106,93,14,94,85,52,106,70,-110,11,-133,-18,-167,126,-43,96,50,73,97,51,101,4,-173,-21,-61,-51,-45,49,-91,-11,-61,-65,-33,-110,-8,137,-279,-243,109,-101,-2,-71,-107,210,-79,180,10,140,95,90,179,68,0,69,-143,-122,-110,-42,-196,56,-161,176,-5,73,73,-44,70,-77,69,-20,67,78,92,107,52,231,49,194,16,132,-57,356,-294,369,-169,98,-120,-193,-121,142,-60,127,13,60,70,-56,113,169,-67,174,-42,380,-27,84,21,177,94,81,21,411,-74,202,-53,153,-127,230,-292,210,-133,62,-78,26,-76,19,-178,30,-81,-127,-5,-74,48,-28,94,19,130,-69,0,-210,-224,-551,52,-196,-170,-73,0,-68,172,-174,2,-379,-174,83,-42,220,-56,113,-44,217,-158,124,-47,65,-77,50,-35,56,16,169,150,2,21,53,43,23,58,29,32,144,-94,92,-39,-70,-138,-193,-120,-78,-84,-30,-110,-6,-259,-27,-115,107,26,117,55,216,158,114,36,134,-33,206,-105,-79,-195,30,-192,72,-195,39,-204,-19,-427,55,-180,169,21,-11,-182,68,-68,108,22,109,92,-51,149,91,96,155,9,145,-118,62,75,53,-113,-149,-414,-87,-33,-219,13,79,-115,243,-44,80,-120,101,54,64,84,115,203,8,-45,60,-17,-100,-178,83,-30,255,72,156,-26,270,-104,161,-13,-271,264,-82,157,150,131,123,5,185,-122,100,-25,78,30,194,175,-35,-159,-92,-243,-8,-144,60,-229,55,-126,54,-55,187,-79,183,-187,577,-811,293,-327,88,-61,284,-112,92,-66,146,-137,103,-70,622,-256,388,-255,223,-22,231,12,249,-32,309,-159,290,-254,500,-611,171,-273,728,-473,166,-164,34,-257,-452,362,-242,137,-546,61,-142,43,-97,113,-76,368,-88,-62,-91,-170,-48,-162,-5,-245,33,-109,72,-96,100,-96,27,-50,-42,-612,15,-167,269,-761,112,-161,165,-146,182,-101,858,-267,293,-235,176,-341,74,-456,-6,-1088,-38,-238,-102,-199,-196,-113,-5,154,-78,52,-107,-35,-88,-110,64,-251,-26,-386,-80,-393,-90,-272,-156,105,-44,142,4,158,-15,147,-70,121,-265,220,-55,38,-46,0,-31,24,-20,277,-59,145,-78,99,-122,109,-133,66,-114,-34,-261,-455,-191,-126,52,-135,105,-130,58,-49,22,-73,93,-144,16,-96,-172,-88,-32,-76,61,-288,8,-144,-69,-155,168,-53,142,80,72,150,-41,165,96,-26,68,-51,115,-129,54,-22,72,2,23,-171,344,-68,102,-135,52,-178,110,-178,0,-69,-199,-188,105,-468,236,-518,200,-334,601,-653,252,-380,103,-475,-63,0,-175,476,-70,77,-121,24,-146,63,-125,77,-125,168,-158,114,-145,15,-33,-195,73,-139,256,-169,81,-102,68,144,69,0,380,-720,1139,-1331,263,-209,-30,133,-65,156,-28,129,194,99,45,-23,41,-219,121,-107,81,-139,185,-79,342,-93,86,-97,194,-449,-75,-69,122,-153,135,-265,113,-288,47,-221,-12,-125,-52,-222,-11,-131,22,-128,93,-158,56,-173,144,-242,25,-153,-62,-409,81,-407,87,-231,106,-119,76,193,259,-195,272,-313,113,-163,168,-151,198,-661,252,-150,198,-172,86,-383,23,-612,127,-291,106,-167,107,-94,148,2,218,194,188,21,261,213,68,256,-85,952,-83,253,-428,727,-34,148,108,280,23,196,-11,180,-62,78,-267,149,-73,339,-15,368,-91,236,72,181,-16,210,-44,222,-12,219,80,542,-7,209,-141,751,115,431,13,197,-128,123,270,323,191,29,114,-127,31,-183,89,-76,0,-195,267,-44,-159,404,-34,173,-12,180,55,230,7,124,-62,124,-82,49,-219,38,-116,50,114,127,132,33,139,15,134,67,96,210,41,32,66,-22,63,-94,74,-21,53,-75,-19,-169,-66,-271,10,-282,80,-190,48,-55,72,-56,100,27,20,27,-6,48,40,234,7,240,44,106,114,106,69,-31,82,-69,139,-6,63,70,140,292,77,122,-277,-96,-256,-42,-211,78,-145,266,-12,142,74,472,24,45,97,73,22,52,-12,42,-52,60,-11,42,0,300,138,-31,48,80,33,108,93,54,68,-34,59,-87,36,-115,4,-117,141,86,93,136,29,163,-52,167,-68,-68,-145,143,18,213,261,571,42,195,27,455,114,-86,29,-58,62,0,227,599,200,261,285,109,152,31,420,151,88,57,53,153,234,215,55,150,182,-61,206,59,363,207,795,-389,162,-163,16,-193,-21,-249,8,-217,105,-93,189,-68,59,-167,10,-206,49,-186,156,-129,203,-32,432,31,245,-21,200,-58,175,-88,166,-112,133,-123,109,-154,72,-176,172,-1089,-2,-137,-29,-116,-81,-48,-59,33,-56,144,-87,34,-79,-42,-70,-99,-38,-114,15,-93,89,-75,86,10,67,59,37,74,161,-230,-133,-232,-200,-71,-39,260,-136,-37,-342,-167,146,-55,152,-85,122,-100,58,-102,-34,-218,-136,-88,-171,-37,-137,-67,-137,62,23,-524,-23,-165,-56,-88,-82,-94,-57,-97,24,-93,367,-578,59,-141,19,-140,-68,-960,12,-219,56,-112,125,-49,587,-84,91,-89,85,-198,70,-353,19,-826,-108,-1030,53,-118,-87,-86,-154,-604,-128,-190,-347,-355,-106,-245,-237,-103,-48,-87,-275,-960,-53,-107,-117,-80,-54,-190,-68,-419,-132,-153,-404,-220,-85,-74,-53,-232,-127,-156,-137,-125,-92,-139,-117,149,38,141,89,158,53,204,-78,111,-180,20,-351,-32,-16,175,-63,5,-102,-68,-133,-44,-176,-17,-160,-59,-84,-105,50,-160,512,68,94,-56,82,-105,88,-58,112,82,11,-77,-12,-90,-39,-75,-65,-30,-56,-51,19,-107,47,-97,27,-19,-30,-343,58,-47,177,55,136,94,274,440,141,130,127,80,79,112,-5,230,147,-70,184,-14,155,-32,65,-123,49,-132,122,-18,156,-2,152,-86,0,-75,-162,-69,-207,-57,-177,-87,-75,-160,-39,0,-228,-229,-47,-81,-50,-132,-45,-67,-591,-400,-93,-118,-205,-301,-41,-320,-27,-96,1,-181,-38,-24,-155,-3,-18,-31,2,-327,34,-48,628,-52,228,52,300,185,151,20,661,-126,179,-126,292,-300,432,-121,214,282,9,442,-176,358,198,205,86,-170,214,-286,41,-196,0,-577,66,-351,142,-83,142,142,97,453,68,-123,99,-311,67,-103,47,-25,91,-8,85,20,53,47,13,48,-40,21,192,428,187,130,207,-285,27,-216,-102,-641,14,-231,123,-495,11,-107,-11,-337,21,-107,93,-204,21,-98,102,-177,239,-58,485,-10,118,-35,89,-47,172,-153,90,-57,77,0,27,45,-57,79,-20,109,215,29,571,-30,69,18,70,-18,125,-108,310,-137,505,75,177,-44,99,55,100,-55,156,69,533,6,166,56,381,218,168,23,319,2,133,36,370,305,142,43,166,29,192,74,161,101,124,220,304,119,148,109,132,123,175,120,176,93,135,36,110,74,30,169,4,184,27,120,196,101,181,-58,157,-138,360,-452,112,-39,41,27,32,51,88,36,227,-7,409,-109,217,-27,127,20,215,94,107,29,116,-2,228,-73,851,-68,96,17,355,126,47,37,29,98,61,1,51,-30,85,-106,293,-222,184,-81,400,160,205,-72,188,-94,169,35,-137,74,-39,95,-4,114,-30,127,229,45,263,-109,240,-179,162,-167,138,-206,82,-54,553,-30,1279,240,88,0,88,-54,137,-141,105,-66,142,-31,148,9,115,54,181,-126,108,-55,92,-24,41,-38,129,-182,69,-59,83,-14,225,19,171,80,278,-85,308,136,150,84,293,-78,1217,-7,251,28,109,85,614,304,631,96,199,94,210,37,264,115,305,39,105,29,128,73,183,133,164,158,70,151,99,74,658,175,531,357,91,14,80,125,190,-9,406,-152,75,113,372,262,187,240,396,722,-56,251,32,117,161,76,-93,57,-44,11,0,75,156,-14,245,-104,146,-25,-64,126,-170,171,-35,119,452,-166,95,-107,63,0,-31,263,-188,83,-264,13,-268,50,-586,360,-234,51,0,61,121,32,123,74,102,108,51,-146,81,-68,-27,103,34,89,130,156,68,0,79,-276,194,-270,245,-169,239,32,-61,30,-149,113,115,-6,215,-63,85,-6,120,174,51,32,375,688,-166,65,-76,89,37,80,171,33,104,61,29,136,58,142,185,77,0,62,-87,58,-117,358,53,72,-72,42,-78,73,28,161,92,93,392,242,96,161,57,56,324,-143,148,28,144,91,50,133,-136,158,1088,581,489,322,304,255,200,122,378,113,441,235,-54,205,330,63,47,-34,746,799,1021,1186,52,159,-8,137,190,158,160,-22,149,-196,51,-136,-42,-132,-131,-184,278,78,53,177,-77,220,-201,339,-27,79,56,87,301,297,88,34,151,-8,-46,126,7,120,61,100,115,64,101,-79,201,156,318,401,62,0,44,-122,57,-7,59,75,45,122,68,-68,136,371,95,162,110,87,-124,60,63,122,129,159,69,168,44,169,110,198,153,162,171,61,-85,-164,-110,-134,-64,-124,60,-130,155,-58,626,126,63,79,155,390,88,145,265,258,161,112,344,121,256,329,110,75,217,48,113,54,49,68,44,23,297,73,356,263,544,625,272,211,-59,-91,-64,-205,-102,-174,41,-60,72,-18,38,32,21,150,93,283,23,188,63,86,421,361,164,220,61,142,41,184,-68,0,-36,-92,-59,-79,-78,-59,-93,-36,261,395,216,424,180,635,87,184,95,358,662,946,241,449,101,91,164,80,0,-191,116,-163,-31,-56,-44,-143,75,0,96,90,260,13,53,65,61,29,131,-44,118,-112,31,-177,70,111,69,-6,86,-41,117,5,272,180,107,24,305,-76,66,8,28,84,-45,90,-79,71,-71,28,-196,21,-121,-7,-88,-48,-156,-151,-117,-56,-112,36,-1,111,76,420,0,158,293,-212,132,-42,54,145,-47,78,-113,101,-138,87,-117,35,42,93,55,18,61,0,59,32,123,137,55,119,-13,218,33,147,62,0,136,-273,205,136,75,-74,-51,-101,51,-98,95,71,58,-25,50,-66,71,-54,232,-57,251,-5,-75,205,212,68,101,-252,-21,-98,-140,-10,-254,12,-168,-56,-299,-237,-166,-97,12,0,-3,-58,-86,-104,223,-211,114,-82,135,-42,91,41,104,80,109,19,111,-140,-185,-297,-92,-34,-63,194,-103,-11,-110,11,49,-162,-49,-111,126,-118,151,-81,132,-103,69,-182,-117,2,-107,24,-96,47,-88,70,-144,-63,-122,46,-74,122,-9,162,-266,-131,-5,107,19,81,47,56,75,30,-227,34,-248,-131,-148,-186,71,-127,-50,-108,-11,-122,19,-129,42,-126,88,202,83,108,108,32,63,-63,10,-117,-28,-129,-45,-100,195,-74,897,11,-86,-132,-152,-118,-309,-165,-291,-100,-91,-89,35,-159,253,121,140,-113,5,-185,-230,-141,46,-100,133,-166,38,-73,91,-39,221,-55,-107,-79,-36,-132,-148,71,-163,42,-146,-15,-97,-98,158,-238,-68,-219,-164,-211,-124,-213,-12,-74,12,-237,-198,-174,-166,-271,-111,-128,-145,-78,0,211,-139,-213,-141,-325,-72,-365,72,-333,53,-119,212,-112,230,-84,167,-32,80,-115,220,-674,-62,-924,45,-370,-13,-74,-78,-125,10,-91,223,-405,11,-133,-9,-113,-43,-196,-31,-298,-93,-436,-40,-1519,434,-1600,642,-1220,107,-102,65,-233,67,-416,1177,-2039,244,-249,565,-462,1093,-1222,217,-319,92,-186,88,-287,984,-1079,1188,-928,932,-695,328,-193,1420,-503,1833,-449,768,-317,588,-170,416,-70,229,-12,677,38,183,-38,287,-346,106,-75,242,-60,285,-132,251,-31,1303,68,437,-25,448,-88,616,-239,171,-34,171,-69,368,-343,182,-134,348,-105,463,-54,485,7,410,78,219,75,88,66,72,185,86,3,191,-50,428,-8,228,-41,203,-94,88,-125,200,-398,88,-85,50,-19,119,-124,150,15,63,-15,143,-111,78,-84,45,-79,75,0,62,137,62,-127,12,-77,69,0,61,137,85,-57,126,57,240,-300,69,-164,-36,-151,80,-138,102,-457,130,-193,586,-505,360,-152,143,-180,170,-430,97,-157,303,-269,152,-201,84,-591,636,-601,42,-80,58,-298,42,-70,326,-256,532,-288,338,-236,248,-274,177,-310,361,-855,37,-144,77,-194,182,-132,361,-183,398,-590,56,-161,135,-153,418,-367,314,-153,229,-187,230,-122,57,-48,10,-105,-61,-25,-84,21,-64,34,2,-141,73,-64,121,-12,146,12,770,247,267,-101,404,-283,61,-5,157,20,55,-15,28,-46,18,-107,27,-51,-13,-74,8,-60,67,-71,51,-27,192,-42,35,50,-65,108,-145,153,43,135,306,32,268,-67,217,-258,145,-336,52,-300,-197,-1639,-131,-440,-200,-393,-571,-750,-298,-235,-167,-169,-75,-176,-27,-232,-183,-479,-47,-483,-97,-199,-397,-156,-122,-174,-164,-365,-791,-1000,-303,-899,-190,-415,-936,-1392,-75,-321,-33,-89,-80,-70,-1409,-586,-290,-163,-1119,-857,-1352,-1334,-411,-599,-102,-90,-136,-92,-157,-211,-307,-537,-34,-92,-26,-354,-31,-102,-58,-86,-581,-444,41,-208,-168,-142,-419,-196,12,-19,-77,-183,-125,-119,-23,-55,25,-92,62,-93,87,-79,101,-49,148,65,168,148,112,60,-13,-199,-99,-133,-182,-128,-181,-49,-91,105,-62,0,-56,-141,-76,-270,-79,-142,-79,-67,-221,-120,-109,-91,-127,-194,-110,-254,-75,-279,-28,-263,-254,-479,-138,-350,12,-161,-56,-76,-54,-333,-29,-76,-215,-60,-135,-66,-95,-78,-66,-269,-217,-109,-281,10,-586,220,-327,11,-126,-19,-238,-94,-144,-29,31,89,58,46,-49,28,-354,94,-199,22,-214,83,-24,197,129,409,-2,-126,41,-111,75,-98,98,-81,39,201,-102,450,97,205,133,199,103,289,26,295,-91,217,-202,64,-292,-24,-294,-86,-321,-195,-407,-101,-127,-83,-63,-87,-173,-470,-6,-113,65,-106,28,-92,-83,-75,-123,-53,-245,-53,-183,-85,-181,-111,-237,-211,-86,-103,-63,-113,-24,-132,32,-95,141,-150,32,-96,-73,-221,-179,-126,-437,-168,-166,-101,-179,-137,-144,-164,-57,-182,-55,-112,-114,-129,-98,-172,-7,-244,190,-406,60,-243,-163,-365,-154,-546,-27,-437,-232,-530,-167,-561,-116,-249,-632,-886,-97,-262,42,-307,70,-115,164,-192,32,-137,6,-305,-17,-146,-31,-80,-161158,0],[547468,409957,-248,243,-319,392,-121,54,0,63,225,-26,239,-90,430,-225,-65,87,-199,123,-84,68,-125,159,-17,47,15,68,44,60,50,30,33,-29,-165,171,-274,60,-293,33,-230,85,-14,297,-346,296,-2000,1167,-886,293,-170,92,-367,285,-542,240,-13835,0,-47,-113,-22,-94,19,-98,122,-249,96,-417,68,-627,73,-166,527,-834,57,-175,-54,-207,-212,-295,-8,-221,-68,0,-55,96,-160,105,-57,72,-16,110,78,306,2,232,-36,208,-70,193,-103,186,-203,205,-25,120,27,190,-2,99,-222,587,-17,97,-125,85,-161,381,-157,86,-134,21,-85,59,-26,58,-36692,0,573,-902,145,-161,125,-187,60,-218,124,-868,64,-183,109,-77,69,-115,170,-716,477,-601,1199,-1030,100,-114,89,-162,212,-139,455,-214,223,45,189,-127,179,-169,200,-84,110,-97,-44,-219,-175,-373,-59,-194,-15,-105,13,-111,41,-63,134,-128,106,-148,178,-128,195,-112,134,-48,435,-20,195,-40,159,-70,356,-241,197,-73,501,-52,428,-102,236,-16,184,28,555,177,240,32,1138,-32,84,-64,121,-209,178,-168,191,-131,202,-86,905,-149,175,-74,109,-150,123,-231,151,-215,198,-94,217,-60,185,-152,147,-201,99,-207,103,-826,69,-82,83,-187,51,-207,-32,-139,-192,286,-208,247,-248,222,-494,307,-211,90,-226,65,-447,47,-376,94,-200,21,-112,-10,-229,-65,-384,0,-176,-57,-338,-216,-201,0,-71,48,-129,158,-79,67,-105,32,-257,34,-262,109,-199,-84,-332,-228,69,-236,-282,-221,-407,-163,-664,-114,-582,-260,-765,-217,-179,-100,-385,-325,-172,-93,-111,-109,-21,-216,55,-272,7,-106,-540,-162,-100,-154,25,-202,136,-203,90,-75,142,-85,78,-75,42,-103,-56,-64,-100,-49,-176,-126,-153,-71,-72,-102,-45,-120,-6,-90,51,-201,115,-214,34,-116,-46,-116,-220,-181,-19,-95,78,-169,-10,-71,-42,-43,-163,-93,-61,-141,4,-63,57,-69,-46,-131,57,-137,228,-244,-12,-86,-138,-81,-258,-113,-468,-437,-192,-250,10,-172,-116,-166,-103,-220,-79,-232,-43,-202,9,-270,99,-185,931,-659,121,-114,80,-130,-8,-44,-45,-35,-63,-333,14,-100,84,-115,-123,50,-92,62,-125,161,-62,0,37,-148,85,-164,123,-143,157,-86,0,-74,-226,42,-141,122,-127,142,-513,264,-333,-99,-258,-259,-102,-317,7,-1095,-81,-308,-141,-323,-48,-156,-29,-354,-46,-213,-94,-178,-751,-410,-395,-120,-278,177,32,117,-3,81,14,67,94,76,449,69,154,61,132,153,81,200,9,200,-113,189,-200,80,-478,11,0,89,-58,410,-39,115,-177,116,-190,38,-427,-11,-119,-33,-58,-80,-39,-101,-83,-144,-5,-160,-21,-78,-122,-31,-18,-467,34,-246,162,-215,-40,-244,-269,-717,-230,-424,-308,-293,-361,74,7,-356,22,-163,45,-158,239,-468,141,-4105,-113,-293,70,-213,19,-529,189,-369,140,-1223,414,-1166,-79,-192,-10,-227,43,-216,77,-154,353,-455,3,-104,-46,-161,105,-392,208,-376,507,-603,673,-555,731,-417,1613,-667,748,-201,3845,-413,412,50,341,111,323,47,357,-147,-95,-12,-169,31,-78,-80,834,-259,1301,-238,468,-145,317,-240,-40,-361,88,-139,130,-361,91,-145,145,-179,235,-541,301,-395,349,-268,723,-435,494,-480,151,-73,194,-44,1106,-600,208,-39,139,-51,295,-256,149,-103,1577,-688,1439,-820,839,-306,2792,-444,1783,-417,1849,-266,1780,-416,1851,198,1645,484,1719,342,1782,273,1706,280,3364,819,3319,596,448,60,3935,179,719,138,487,330,-23,-380,-566,-159,-711,-70,-458,-114,-125,-51,-143,18,-268,67,-150,-19,-277,-86,-154,-25,-586,62,-513,0,79,-112,140,-37,328,12,-199,-54,-79,-8,242,-258,408,-146,1555,-111,156,-71,171,-48,1251,275,119,80,69,167,4,1033,-54,171,-147,69,-190,61,28,145,228,340,-237,296,-160,368,-223,844,-303,653,-45,142,-235,2104,-99,397,-187,397,-59,195,-46,440,-357,1336,-178,2871,32,164,137,331,102,488,247,762,-39,272,115,314,17,429,-52,734,-15,80,-133,231,-26,98,-22,204,-151,609,-13,219,91,806,113,402,156,331,468,583,171,360,-99,298,150,96,78,179,58,203,90,164,110,142,120,199,52,142,-99,-26,-15,209,-134,102,-348,98,-62,131,-203,68,-95,144,-49,204,-114,194,-112,68,-389,11,-334,62,-105,-34,-48,-60,-48,-21,-109,84,-86,150,-198,470,-61,100,-97,-71,30,-157,89,-165,80,-92,0,-62,-161,67,-145,151,-68,186,106,271,-80,183,7,98,59,63,282,142,-297,23,-2,211,224,455,-207,-90,-276,-165,-163,-158,141,-71,97,-1099,-117,152,-248,254,-113,147,-46,179,-12,201,-68,149,-217,17,52,126,35,160,-18,139,-103,59,-55,-66,-161,-317,-91,-101,-36,234,47,296,194,569,-273,-205,165,340,40,138,-273,-68,110,215,-30,81,-122,-50,-163,-178,-74,74,-113,-52,-434,-22,-189,-124,-91,7,7,191,-68,0,-76,-100,-109,-98,-137,-68,-157,-7,49,64,89,209,-280,0,-136,-74,-100,117,-37,19,-133,-36,-255,-97,-158,-3,0,74,62,73,-26,39,-322,38,-152,89,-109,29,-201,-9,-483,-113,-203,-84,360,-177,119,-27,-183,-224,-65,-130,-27,-161,18,-168,120,-416,-26,-244,-96,-119,-104,21,-246,1418,-64,121,-418,497,-35,173,95,194,93,94,288,213,47,93,79,241,201,127,127,190,364,778,271,428,342,286,378,-61,-210,-90,-153,-106,-289,-313,-41,-82,-92,-290,-239,-205,57,-251,371,-39,1094,169,633,-21,200,-54,120,-128,87,-155,108,-136,139,-79,169,-43,414,-20,174,-68,93,1,41,101,-7,101,-32,73,-61,45,-105,20,129,255,124,-34,134,-161,159,-129,191,4,291,220,202,49,322,-129,86,-7,116,93,-30,101,-107,91,-109,63,-223,70,-422,79,-179,124,161,42,93,72,9,108,-90,150,-134,104,-135,22,-480,-41,-34,62,-6,198,-31,103,-80,118,-108,104,-122,56,62,-342,0,-142,-62,0,-364,444,-261,199,-269,47,137,-280,-279,136,5,-190,188,-191,17,-165,-341,179,-39,357,170,768,-117,-51,-124,-16,-124,17,-114,50,0,68,332,127,523,567,318,268,-55,52,-88,147,177,61,200,13,144,35,-1,75,-62,69,-47,20,112,122,154,113,144,133,74,184,-103,-40,-34,-28,-172,132,-148,27,-369,-22,-170,44,-229,163,-147,72,-177,38,-175,3,-168,-37,-164,-78,-421,-366,-165,-51,-203,-115,-73,-21,-78,21,-178,94,-195,63,-652,397,-171,-51,-149,-114,-147,-62,-721,-69,115,161,166,113,-692,-173,-376,-37,-312,73,-162,296,-139,105,-176,-128,-2,-106,73,-134,168,-204,37,-119,66,-567,58,-83,285,-294,104,-63,376,-546,312,-227,99,-53,0,-68,-477,204,135,-76,275,-271,-69,-62,-319,243,-132,139,-286,528,-137,135,-354,118,-119,163,-69,209,-56,387,-87,107,-962,594,-346,277,-148,216,76,434,77,241,82,147,63,180,-102,187,-271,282,124,88,-45,99,-211,160,-188,385,30,385,346,1722,137,330,222,331,600,639,306,435,51,361,-90,58,-260,49,-56,66,22,91,78,185,-4,34,-47,31,127,61,164,48,66,-9,22,95,-16,107,-68,146,235,750,379,757,79,346,-143,693,-5,402,108,-62,241,-102,98,-78,43,-116,-24,-116,-43,-113,-6,-102,102,-193,437,-422,78,-169,118,-381,83,-139,320,-169,25,-36,253,-2,115,19,106,52,-156,-140,-244,-68,-172,-75,61,-161,232,-155,81,-85,22,-90,0,-113,31,-97,115,-41,444,-28,190,15,223,76,452,365,161,44,-165,-266,-45,-154,111,-61,748,72,87,47,17,238,33,93,147,159,108,54,120,-39,11,-57,-71,-185,-8,-93,86,-195,149,-155,196,-104,287,-59,143,-96,101,-18,117,19,224,117,362,129,136,119,55,205,-17,428,37,162,246,386,54,18,127,0,93,-19,99,-45,79,-57,63,-93,181,-66,5,-63,-79,-142,55,-210,52,-77,104,-54,-86,-142,-125,-131,114,-173,154,-403,148,-181,100,-47,100,-15,83,-33,51,-104,-26,-72,-140,-217,-32,-89,162,-244,385,0,454,69,577,-64,166,117,156,152,430,185,100,21,101,-16,275,-115,254,-27,197,49,186,72,312,61,78,61,52,79,19,77,-320,107,-90,68,579,-19,293,35,297,128,611,-14,28,-26,-45,-63,-130,-291,42,-32,310,-105,1509,-29,-196,91,-214,51,126,130,397,78,155,127,-993,-12,-129,14,-76,91,-25,214,-42,180,-189,273,-64,262,-98,163,-24,84,19,67,63,99,-13,74,-62,19,-100,-11,-88,19,-24,109,41,47,161,7,72,21,257,227,135,78,192,30,288,-98,607,-372,166,-2,280,-137,30,-144,-125,-160,-185,-186,371,-71,1158,168,337,98,155,23,177,232,420,171,94,59,376,477,94,157,40,166,-38,166,-94,141],[534685,395849,115,84,119,47,119,-119,48,-6,44,57,63,-273,204,-243,-53,-119,-124,-116,-158,-75,-143,0,-53,77,-113,318,-70,124,-54,133,56,111],[506189,403000,-188,37,-125,-31,-148,94,-98,149,23,129,130,-78,96,23,88,52,102,3,144,-117,44,-157,-68,-104],[503884,404017,-149,-26,-198,8,50,243,-327,339,4,238,122,-50,151,38,68,-63,23,-208,98,-110,124,-86,103,-136,10,-119,-79,-68],[541908,242272,-100,179,-214,87,-253,66,-215,113,-110,261,136,207,218,84,134,-109,379,-385,105,-244,-80,-259],[540369,264884,-815,42,-323,139,-203,297,101,140,147,99,179,50,194,-10,168,-52,371,-33,143,-52,27,-64,7,-172,72,-36,68,-54,19,-120,-44,-120,-111,-54],[533171,268000,-180,-93,-193,0,-570,88,-175,67,-155,90,-313,234,-91,93,39,43,152,42,96,5,844,-233,749,-49,233,-82,213,-174,-145,-35,-384,30,-120,-26],[495654,273518,197,-75,1037,-266,-184,-63,-153,32,-147,64,-166,34,-165,-19,-155,-57,-142,-85,-122,-105,-79,77,-57,-15,-137,75,0,62,133,51,26,55,-42,62,-83,74,-102,43,-110,-16,-327,-105,-127,-118,-110,-157,-77,-162,-26,260,186,256,290,185,301,50,112,-18,229,-119],[483382,294628,157,-54,193,-143,158,-182,105,-273,-21,-101,-244,64,-95,55,-276,212,-190,64,-265,36,-212,-9,8,263,111,151,174,20,397,-103],[530300,390613,103,197,173,134,241,33,62,-96,0,-47,-291,-163,-48,-403,134,-800,120,-833,227,-818,-41,-125,4,-53,37,-88,-74,0,-26,237,-291,859,-161,270,-67,150,-18,102,16,265,-21,268,-93,461,-22,231,36,219],[536570,241584,-175,21,-113,37,-4,77,155,144,128,71,351,133,190,156,126,76,161,48,94,-3,220,-72,68,27,239,178,276,107,110,60,86,107,53,-124,-53,-81,102,-154,46,-45,293,-169,343,-64,280,-104,103,-284,-139,-229,-306,-99,-358,14,-296,110,21,92,-77,128,-120,32,-104,-190,75,-62,-272,-162,-326,-59,-332,34,-572,232,-273,17],[533228,242627,-141,159,-142,11,-185,90,-99,-149,-523,71,-273,-50,-24,53,5,58,67,134,30,26,375,-74,101,22,257,105,105,78,515,200,87,0,98,-159,97,-50,89,40,22,109,-12,108,-61,99,375,506,177,114,9,-57,59,-154,234,-119,-66,-385,-128,-125,-393,-167,-185,-109,-240,-29,-142,-98,-1,-110,-87,-148],[505516,261942,431,-339,102,144,150,108,64,-151,65,-236,129,-10,-102,-114,-6,-187,-201,-45,58,-582,-22,-883,-149,-1101,-90,-219,-292,-432,-67,303,-114,331,-158,323,-200,278,-436,446,-73,277,195,336,109,291,-57,376,-152,370,-170,270,-41,120,7,164,116,472,73,117,130,57,224,-6,125,-23,290,-120,413,148,66,-39,41,-131,73,-90,44,-82,-56,-106,-94,-24,-285,36,-140,-47],[545264,263096,125,-69,48,-54,37,-69,-210,-385,-54,-9,-117,32,-117,55,-54,59,-41,324,41,116,62,78,84,38,96,-18,100,-98],[563223,268344,45,267,144,182,253,105,376,33,51,-309,-300,-235,-382,-111,-187,68],[564730,271060,106,-62,115,-40,95,-69,39,-145,-38,-127,-94,-94,-135,-60,-156,-24,-316,109,23,252,185,228,176,32],[503058,292713,289,-126,-46,-173,29,-174,-66,-151,-99,-13,-99,78,-99,221,-62,196,-72,118,117,63,108,-39],[480789,300041,-205,-206,-273,-125,-74,-11,-74,38,-55,68,-15,64,138,83,205,238,111,55,391,48,154,-13,-31,-104,-272,-135],[542664,242945,-91,-68,-95,-45,-85,-20,-110,2,-61,31,-171,184,-127,82,-93,39,-36,64,51,157,73,91,119,75,142,43,144,-4,88,-168,100,-142,222,-237,-70,-84],[543259,243730,94,-90,8,-137,-107,-290,-165,-74,-273,436,-25,69,70,11,111,-26,142,-76,13,45,-28,54,-147,100,-32,93,129,14,210,-129],[523097,245395,229,-141,66,-238,-130,-210,-120,-49,-145,72,-53,61,-112,80,-9,134,163,229,111,62],[545466,259265,50,-88,16,-179,-100,-67,-136,29,-159,67,-39,111,130,63,238,64],[558943,266794,77,-106,20,-236,-143,-214,-204,-108,-161,80,23,231,128,223,162,113,98,17],[536394,266888,118,-50,80,-150,-129,-116,-176,21,-175,80,-100,123,80,109,200,6,102,-23],[520047,242528,119,48,88,-119,-25,-69,19,-40,-69,-144,-100,-96,-136,84,43,71,0,107,61,158],[517241,246074,113,-79,41,-88,-93,-255,-51,38,-11,136,25,61,-38,-17,-5,76,-8,-13,-30,2,4,-57,-60,48,-11,96,80,55,44,-3],[530608,248935,186,-25,37,-171,-37,-204,-65,55,-14,48,-83,95,-50,130,26,72],[542111,252494,200,-59,87,-349,-128,56,-127,0,-164,178,132,174],[525745,243439,127,166,239,127,234,-66,109,-159,55,-258,-21,-154,-216,-259,-350,-302,-131,129,-110,168,-120,238,21,199,163,171],[543826,244395,-478,137,0,158,405,346,141,191,69,0,-69,-211,73,-181,176,-129,371,-174,183,-167,9,-115,-139,-42,-263,44,-478,143],[550487,258858,12,-97,45,-115,-79,-62,-82,-7,-57,-31,-96,83,-46,-33,6,61,-69,159,144,71,172,42,50,-71],[589063,206260,21,-213,59,-169,396,-679,-39,-110,-88,-80,-384,-268,-405,-213,-182,-155,-239,-343,-119,-234,-117,-481,-90,-170,18,-280,-42,-70,-337,-315,-181,-234,-91,-94,-90,-31,-240,-43,-48,-63,-34,-106,-85,-114,-110,-81,-114,-9,-96,167,-51,313,-10,312,22,170,-28,103,70,791,53,127,164,190,178,128,76,26,39,40,68,239,169,59,336,31,177,115,119,154,44,146,42,383,62,185,93,151,480,598,184,363,113,329,87,118,150,37,120,-165,-13,-172,-68,-184,-39,-199],[562124,270030,197,-42,256,-101,218,-149,79,-187,-322,-163,-617,-143,-221,-177,-227,-448,-115,-173,-413,-378,-65,-134,-86,-82,-380,-172,-86,-91,-86,-49,-492,-425,-294,-153,-230,87,-218,198,-256,181,-668,-308,-185,-142,-186,-95,-214,1,-455,60,-202,-40,-214,-90,-538,-346,-559,-213,-340,-223,-176,-84,-617,-63,-439,-108,-185,-105,-93,-32,-197,49,-102,0,-89,-154,-109,-53,-214,-47,-79,49,-51,115,-48,247,68,176,18,113,-52,52,-102,310,109,104,472,-149,109,45,91,-24,529,266,1336,390,195,20,163,57,463,254,199,145,654,227,410,0,74,28,103,78,97,30,-74,136,153,157,36,188,-47,446,-78,171,-171,146,-167,116,-68,80,254,131,1397,-472,379,80,1054,609,1322,266,392,7],[483527,297098,-189,-305,-307,-341,-368,-292,-373,-161,-432,40,-242,258,-349,726,-416,655,-114,119,-200,103,-76,104,524,303,110,26,38,58,59,345,-159,55,-182,8,100,148,141,-11,244,-137,113,-16,138,9,78,67,-57,157,181,69,148,79,37,90,-161,97,-114,14,-132,-54,-95,40,-44,66,-24,105,-10,106,10,70,-177,-1,-60,44,42,73,127,83,144,52,141,8,137,-38,129,-84,1558,-1929,150,-361,-68,-447],[550180,249765,-121,-66,-131,-39,-15,35,-31,15,-87,9,-9,-20,63,-7,-5,-11,-143,42,-83,50,14,7,95,-64,52,-15,0,19,-90,38,-76,77,-21,-11,-4,-86,0,89,30,21,-20,15,-19,53,0,105,46,99,89,124,97,53,99,-4,2,-23,-194,-87,-50,-42,7,-17,-31,-38,-30,-90,5,-91,19,-27,-19,-11,17,-19,17,9,-9,-7,32,-38,59,-40,101,-27,36,7,3,-28,40,-15,14,11,34,-37,88,20,26,16,0,16,-26,4,-101,185,12,11,-7,14,-42,-57,-3,-92,-14,3,0,73,36,83,-56,-63,-20,-87,-17,8,28,83,49,76,-58,-38,-43,-63,-10,-44,-18,2,30,72,92,93,-93,-51,-55,-94,-16,13,41,74,55,45,55,19,0,14,-85,-22,-93,-86,-16,3,8,23,55,46,65,35,57,9,-6,13,-83,-9,-103,-61,-3,17,45,32,81,28,58,2,-16,18,-62,6,-83,-22,0,15,57,16,95,-5,-4,14,-109,17,2,14,100,-11,-59,31,-5,16,70,-27,11,66,1,-75,62,86,-40,-107,76,93,35,10,-74,-77,-15,-50,108,87,66,11,-1,-11,-110,-42,-52,-70,117,74,94,5,-5,-13,-76,-3,-43,-17,-78,-61,12,-6,96,47,124,-10,-7,-13,-116,11,-94,-46,128,18,90,-17,-8,-13,-109,19,-91,-27,135,-2,63,-30,-18,-10,-85,29,-84,-7,85,-14,75,-43,-9,-15,-109,55,-47,-9,3,-10,22,4,100,-166,20,-11,-20,-24,14,-12,74,50,-1,74,34,39,-18,11,28,32,26,70,-1,81,-23,44,11,12,-127,99,-68,18,-104,-5,7,39,105,-4,96,-29,74,-54,29,-57,34,16,80,-54,-80,50,-22,-10,27,-79,-8,-108,22,-5,12,86,-14,60,15,6,-4,-131,-34,-92,-13,2,33,52,-22,10,-34,-65,-20,-3,-17,-29,5,-74,-30,-21],[503977,261747,107,-32,108,-54,0,-171,43,-290,-183,43,-193,-11,-54,161,22,204,150,150],[506016,262789,312,85,225,-107,11,-301,150,-193,129,-53,-54,-140,-53,-54,-161,86,-97,279,-268,54,-86,-32,-129,215,21,161],[507743,257216,82,-12,184,107,0,-63,-25,-88,-152,-190,126,-121,-38,-50,-120,25,-177,-145,44,-133,76,-95,19,-64,-70,-25,-37,-63,-13,-82,57,-38,44,-57,-63,-57,-108,-177,26,-64,-32,-25,-114,51,-76,107,114,253,-6,234,-89,89,19,209,38,133,101,145,190,196],[507756,257527,76,31,69,-6,13,-63,-108,-38,-50,76],[508047,256792,152,-6,-32,-95,-82,-50,-44,57,-19,50,25,44],[507933,256520,183,-25,51,-51,-13,-76,-38,-50,-88,25,-120,-38,-45,82,19,51,-31,44,19,45,63,-7],[550511,250354,-78,-55,31,-30,173,124,-11,26,-99,-56,102,62,30,-79,-193,-113,-47,61,92,60],[551460,250882,-19,26,54,53,-35,-79],[551219,250961,53,-22,120,6,22,-16,6,18,5,-15,-45,-16,-103,-2,-75,34,2,21,15,-8],[551646,251107,8,-6,-36,-13,-11,-26,-28,-6,37,55,30,-4],[551554,250963,-101,69,-44,3,17,28,-20,43,-13,-55,12,-63,-15,-3,-10,42,8,81,-22,-50,-3,-79,-12,-3,-2,64,30,76,-46,-59,-28,-85,13,78,49,77,-68,-64,-23,-75,-16,-6,28,91,70,62,-57,-26,-83,-88,1,23,42,47,83,52,-52,-11,-85,-48,46,42,73,26,-102,-10,37,22,49,2,-62,9,-4,12,24,5,-5,20,25,1,1,23,13,3,20,-53,1,71,11,6,7,-95,11,59,40,61,10,-11,-41,-61,-3,-60,47,90,40,40,18,0,-80,-91,-14,-48,44,60,101,55,0,-13,-95,-53,-40,-55,84,63,69,19,-90,-45,-50,-49,56,34,88,20,-1,-15,-82,-17,-50,-33,54,25,75,2,0,-13,-77,-2,-36,-20,45,-18,17,26,12,-27,-10,-8,23,-19,32,21,14,-10,-23,-25,57,-52,-32,-35],[551553,251303,49,-69,5,-72,-13,-39,-15,5,21,7,-18,11,-1,86,-41,59,13,12],[551185,250966,-37,52,-6,112,25,64,46,62,89,70,62,22,93,1,83,-31,-12,-16,-73,24,-69,1,-53,-31,-28,-1,-49,-37,-53,-63,-38,-78,20,-151],[528738,251601,111,-96,18,-160,-118,68,-11,188],[551712,251800,-45,-13,-150,2,-88,39,-28,50,43,-55,94,-33,151,5,27,17,8,44,10,0,-22,-56],[551774,251820,-27,0,131,54,48,33,-39,-35,-113,-52],[551856,251888,-14,5,5,10,23,2,-14,-17],[551766,251904,-15,9,16,3,-1,-12],[551831,251875,-14,0,0,21,8,31,16,10,25,-21,-32,-9,-3,-32],[551799,251924,-9,6,13,11,-4,-17],[551576,251949,-18,8,19,4,-1,-12],[551698,251951,-13,4,9,15,4,-19],[551675,251963,-16,8,18,9,-2,-17],[551731,251973,-17,0,20,13,8,-8,-11,-5],[551536,251975,-15,3,3,10,12,-13],[551720,251993,-12,3,12,9,0,-12],[551757,251988,-7,-6,-8,20,15,-14],[551496,251988,-9,9,17,11,-8,-20],[551658,251985,-15,11,16,12,-1,-23],[551516,252002,-2,12,22,-6,-20,-6],[551686,252002,-13,-1,-1,15,16,-2,-2,-12],[551658,252017,-9,4,13,4,-4,-8],[551712,252011,-14,10,18,6,-4,-16],[551511,252025,-13,-1,8,12,5,-11],[551592,252017,-14,-1,3,26,11,-25],[551471,252030,-15,6,9,13,6,-19],[551493,252033,-10,4,16,14,-6,-18],[551589,252049,-17,7,14,5,3,-12],[551561,252049,-9,-2,4,15,5,-13],[551476,252058,-24,12,18,2,6,-14],[551536,252058,-9,15,17,-4,-8,-11],[551505,252060,-22,20,23,-8,-1,-12],[551593,252071,-12,11,21,-4,-9,-7],[551757,252069,-14,8,13,5,1,-13],[551860,252066,-38,17,16,9,22,-26],[551877,252084,-12,-5,-1,16,13,-11],[551895,252069,-19,-1,6,29,13,-28],[551777,252089,-19,1,23,9,-4,-10],[551494,252097,-18,5,3,10,23,0,-8,-15],[551856,252104,-5,-9,-12,8,11,12,6,-11],[551463,252103,-10,12,15,-1,-5,-11],[551714,252098,-14,1,5,19,9,-20],[551834,252109,-19,7,17,8,2,-15],[551768,252115,-13,-11,-24,11,15,9,22,-9],[551808,252117,-11,1,8,15,10,-4,-7,-12],[551720,252123,-11,13,11,5,12,-17,-12,-1],[552004,252106,-17,-7,38,42,-21,-35],[551577,252128,-16,-3,-2,19,18,-16],[551690,252136,-19,10,14,5,5,-15],[551911,252130,-11,-3,-14,21,25,-18],[551465,252145,-9,-4,1,15,8,-11],[551451,252150,-11,-4,1,20,12,-1,-2,-15],[551564,252163,-5,-10,-12,16,17,-6],[551494,252158,-15,9,19,7,-4,-16],[551757,252163,-11,6,13,5,-2,-11],[551694,252163,-19,-5,-3,15,22,-10],[551711,252158,-7,-8,-3,24,10,-16],[551774,252161,-12,2,15,11,-3,-13],[551949,252000,-8,-9,-14,11,-3,32,15,51,44,41,11,34,-15,7,15,12,34,-18,-17,-2,-28,-57,-34,-25,-10,-53,10,-24],[551655,252166,-24,16,23,0,1,-16],[551464,252175,-11,-1,3,12,15,0,-7,-11],[551712,252180,-11,1,12,10,-1,-11],[551506,252185,-18,2,16,7,2,-9],[551681,252186,-10,-9,-1,15,11,-6],[551399,252195,19,-8,-21,-45,36,-22,-24,-12,15,-22,-13,-32,41,-41,-24,-25,6,-24,-23,-15,6,-11,39,1,-11,-17,-39,-6,-5,24,-26,9,17,8,-13,9,19,1,-8,34,13,-8,19,23,-17,11,0,-17,-30,-2,16,67,-14,22,-2,51,24,47],[551572,252186,-13,-6,-15,16,15,4,13,-14],[551799,252191,-11,0,5,11,6,-11],[551699,252190,-10,1,12,11,-2,-12],[551820,252192,-12,2,19,10,-7,-12],[551782,252190,-11,0,8,15,3,-15],[551671,252205,-12,-9,0,18,12,-9],[551954,251946,94,116,51,155,-50,-160,-39,-60,-56,-51],[551458,252205,-10,0,5,13,5,-13],[551490,252209,-12,-4,1,18,11,-14],[551444,252208,-13,3,3,12,13,-1,-3,-14],[551697,252213,-7,-7,-13,18,20,-11],[551734,252195,-21,28,26,-18,-5,-10],[551805,252209,-21,17,15,-10,26,12,0,-17,-20,-2],[551541,252205,-31,21,41,-11,-10,-10],[551501,252223,-44,5,38,16,17,-9,-11,-12],[551639,252225,-10,-10,-6,27,16,-17],[551740,252234,-11,-6,-1,16,12,-10],[551777,252236,-13,4,10,10,22,-1,-19,-13],[551924,252244,-15,2,11,9,4,-11],[551437,252242,-9,-7,3,23,14,-1,-8,-15],[551757,252244,-10,13,14,2,-4,-15],[551867,252223,-32,13,-5,23,37,-36],[551820,252240,-15,6,2,15,15,-6,-2,-15],[551886,252252,0,10,20,-7,-20,-3],[551860,252249,-17,3,16,10,1,-13],[551720,252251,-17,-2,-6,16,23,-14],[551966,252240,3,-14,-22,2,10,39,17,-8,-8,-19],[551488,252259,-13,7,18,5,-5,-12],[551669,252239,-14,-16,-5,25,15,24,16,-1,-12,-32],[551629,252267,-12,-5,-1,11,15,5,-2,-11],[551841,252271,-23,5,21,10,2,-15],[551865,252280,-14,5,25,4,-11,-9],[551712,252286,-13,-6,-9,15,22,-9],[552002,252228,-7,-15,-18,3,23,55,-50,5,-2,16,26,8,37,-23,57,2,-18,-20,11,15,-59,-12,0,-34],[551739,252291,-19,4,22,9,-3,-13],[551777,252295,-14,8,19,7,-5,-15],[551849,252299,-15,-1,-3,13,22,1,-4,-13],[551720,252301,-17,9,17,4,0,-13],[551810,252306,-16,4,24,5,-8,-9],[551681,252285,-18,-4,1,21,9,15,21,0,-13,-32],[551937,252294,-16,-1,1,15,39,17,-23,7,49,5,47,-15,19,-26,-35,13,-37,-6,-11,26,-41,-21,8,-14],[551826,252328,-11,-3,4,14,7,-11],[551911,252337,-7,9,12,0,-5,-9],[551766,252341,29,-9,13,18,4,-10,-22,-18,-59,20,35,-1],[551716,252337,-11,-7,1,23,10,-16],[551852,252332,-14,-4,-4,23,13,0,5,-19],[552074,252310,-44,41,-47,-5,70,3,21,-39],[551799,252350,-17,5,12,7,5,-12],[551698,252337,-18,-9,1,31,16,3,1,-25],[551636,252342,-2,-17,-10,15,9,25,3,-23],[551827,252358,-11,8,25,2,-14,-10],[551768,252368,-17,-3,7,14,10,-11],[551742,252368,-23,8,18,7,5,-15],[551861,252383,-53,-2,35,21,18,-19],[551903,252384,-14,-9,-6,28,20,-19],[551671,252381,-25,-5,-2,27,25,-1,2,-21],[552002,252387,-42,35,51,-14,-25,2,16,-23],[551694,252412,-17,-3,-9,14,26,-11],[551704,252390,-10,9,28,30,20,-26,-38,-13],[551793,252425,-6,-12,-14,6,20,6],[551834,252422,-3,17,16,0,-13,-17],[551764,252407,-26,20,13,18,19,-5,-15,-23,9,-10],[551735,252435,-6,7,13,4,-7,-11],[551797,252433,-15,13,19,2,-4,-15],[551869,252441,-10,-5,-3,17,13,-12],[551410,252368,-44,-69,-41,-105,-31,-171,27,-82,55,-91,-31,29,-57,147,33,173,105,243,19,25,22,4,-31,-23,-26,-80],[552092,252356,11,-67,-15,-54,11,59,-34,118,-82,80,76,-59,33,-77],[551818,252451,-42,0,-5,11,94,30,5,-15,-36,-24,-23,13,7,-15],[551754,252464,-26,-3,2,19,12,21,37,8,-25,-45],[551481,252429,122,98,144,51,141,-17,127,-45,-127,39,-140,17,-144,-51,-123,-92],[553203,262783,28,-150,-19,-63,14,-29,-96,-56,-100,-2,-81,19,-46,50,-39,99,36,78,195,101,108,-47],[490631,304795,11,-149,-241,10,-4,38,-13,3,-10,-43,-81,-76,-27,41,2,43,-50,-47,-133,44,-17,107,5,90,37,36,5,96,176,32,36,-40,26,2,45,44,157,2,67,-16,12,-52,-19,-38,-35,-20,36,-25,15,-82],[520047,242528,119,48,88,-119,-25,-69,19,-40,-69,-144,-100,-96,-136,84,43,71,0,107,61,158],[517241,246074,113,-79,41,-88,-93,-255,-51,38,-11,136,25,61,-38,-17,-5,76,-8,-13,-30,2,4,-57,-60,48,-11,96,80,55,44,-3],[530608,248935,186,-25,37,-171,-37,-204,-65,55,-14,48,-83,95,-50,130,26,72],[549928,249660,-15,35,-31,15,-87,9,-9,-20,63,-7,-5,-11,-143,42,-83,50,14,7,95,-64,52,-15,0,19,-90,38,-76,77,-21,-11,-9,-80,5,83,30,21,-20,15,-19,53,-5,63,17,75,107,172,48,44,65,27,99,-4,2,-23,-194,-87,-50,-42,7,-17,-31,-38,-30,-90,5,-91,19,-27,-19,-11,17,-19,17,9,-9,-7,32,-38,59,-40,101,-27,36,7,3,-28,40,-15,14,11,34,-37,88,20,26,16,0,16,-26,4,-101,185,12,11,-7,14,-42,-57,-3,-92,-14,3,0,73,36,83,-56,-63,-20,-87,-17,8,28,83,49,76,-58,-38,-43,-63,-10,-44,-18,2,30,72,92,93,-93,-51,-55,-94,-16,13,41,74,55,45,55,19,0,14,-85,-22,-93,-86,-16,3,8,23,55,46,65,35,57,9,-6,13,-83,-9,-103,-61,-3,17,45,32,81,28,58,2,-16,18,-62,6,-83,-22,0,15,57,16,95,-5,-4,14,-109,17,2,14,100,-11,-59,31,-5,16,70,-27,11,66,1,-75,62,86,-40,-107,76,93,35,10,-74,-77,-15,-50,108,87,66,11,-1,-11,-110,-42,-52,-70,117,74,94,5,-5,-13,-76,-3,-43,-17,-78,-61,12,-6,96,47,124,-10,-7,-13,-116,11,-94,-46,128,18,90,-17,-8,-13,-109,19,-91,-27,135,-2,63,-30,-18,-10,-85,29,-84,-7,85,-14,75,-43,-9,-15,-109,55,-47,-9,3,-10,22,4,100,-166,20,-11,-20,-24,14,-12,74,50,-1,74,34,39,-18,11,28,32,26,70,-1,81,-23,44,11,12,-127,99,-68,18,-104,-5,7,39,105,-4,96,-29,74,-54,29,-57,34,16,80,-54,-80,50,-22,-10,27,-79,-9,-106,23,-7,10,50,-12,96,15,6,0,-105,-38,-118,-13,2,33,52,-22,10,-34,-65,-20,-3,-17,-29,5,-74,-151,-87,-131,-39],[550511,250354,-78,-55,31,-30,173,124,-11,26,-99,-56,102,62,30,-79,-193,-113,-47,61,92,60],[551460,250882,-19,26,54,53,-35,-79],[551219,250961,53,-22,120,6,22,-16,6,18,5,-15,-45,-16,-103,-2,-75,34,2,21,15,-8],[551646,251107,8,-6,-36,-13,-11,-26,-28,-6,37,55,30,-4],[551554,250963,-101,69,-44,3,17,28,-20,43,-13,-55,12,-63,-15,-3,-10,42,8,81,-22,-50,-3,-79,-12,-3,-2,64,30,76,-46,-59,-28,-85,13,78,49,77,-68,-64,-23,-75,-16,-6,28,91,70,62,-57,-26,-83,-88,1,23,42,47,83,52,-52,-11,-85,-48,46,42,73,26,-102,-10,37,22,49,2,-62,9,-4,12,24,5,-5,20,25,1,1,23,13,3,20,-53,1,71,11,6,7,-95,11,59,40,61,10,-11,-41,-61,-3,-60,47,90,40,40,18,0,-80,-91,-14,-48,44,60,101,55,0,-13,-95,-53,-40,-55,84,63,69,19,-90,-45,-50,-49,56,34,88,20,-1,-15,-82,-17,-50,-33,54,25,75,2,0,-13,-77,-2,-36,-20,45,-18,17,26,12,-27,-10,-8,23,-19,32,21,14,-10,-23,-25,57,-52,-32,-35],[551553,251303,49,-69,5,-72,-13,-39,-15,5,21,7,-18,11,-1,86,-41,59,13,12],[551185,250966,-37,52,-6,112,25,64,46,62,89,70,62,22,93,1,83,-31,-12,-16,-73,24,-69,1,-53,-31,-28,-1,-49,-37,-53,-63,-38,-78,20,-151],[528738,251601,111,-96,18,-160,-118,68,-11,188],[551712,251800,-45,-13,-150,2,-88,39,-28,50,43,-55,94,-33,151,5,27,17,8,44,10,0,-22,-56],[551774,251820,-27,0,131,54,48,33,-39,-35,-113,-52],[551856,251888,-14,5,5,10,23,2,-14,-17],[551766,251904,-15,9,16,3,-1,-12],[551831,251875,-14,0,0,21,8,31,16,10,25,-21,-32,-9,-3,-32],[551799,251924,-9,6,13,11,-4,-17],[551576,251949,-18,8,19,4,-1,-12],[551698,251951,-13,4,9,15,4,-19],[551675,251963,-16,8,18,9,-2,-17],[551731,251973,-17,0,20,13,8,-8,-11,-5],[551536,251975,-15,3,3,10,12,-13],[551720,251993,-12,3,12,9,0,-12],[551757,251988,-7,-6,-8,20,15,-14],[551496,251988,-9,9,17,11,-8,-20],[551658,251985,-15,11,16,12,-1,-23],[551516,252002,-2,12,22,-6,-20,-6],[551686,252002,-13,-1,-1,15,16,-2,-2,-12],[551658,252017,-9,4,13,4,-4,-8],[551712,252011,-14,10,18,6,-4,-16],[551511,252025,-13,-1,8,12,5,-11],[551592,252017,-14,-1,3,26,11,-25],[551471,252030,-15,6,9,13,6,-19],[551493,252033,-10,4,16,14,-6,-18],[551589,252049,-17,7,14,5,3,-12],[551561,252049,-9,-2,4,15,5,-13],[551476,252058,-24,12,18,2,6,-14],[551536,252058,-9,15,17,-4,-8,-11],[551505,252060,-22,20,23,-8,-1,-12],[551593,252071,-12,11,21,-4,-9,-7],[551757,252069,-14,8,13,5,1,-13],[551860,252066,-38,17,16,9,22,-26],[551877,252084,-12,-5,-1,16,13,-11],[551895,252069,-19,-1,6,29,13,-28],[551777,252089,-19,1,23,9,-4,-10],[551494,252097,-18,5,3,10,23,0,-8,-15],[551856,252104,-5,-9,-12,8,11,12,6,-11],[551463,252103,-10,12,15,-1,-5,-11],[551714,252098,-14,1,5,19,9,-20],[551834,252109,-19,7,17,8,2,-15],[551768,252115,-13,-11,-24,11,15,9,22,-9],[551808,252117,-11,1,8,15,10,-4,-7,-12],[551720,252123,-11,13,11,5,12,-17,-12,-1],[552004,252106,-17,-7,38,42,-21,-35],[551577,252128,-16,-3,-2,19,18,-16],[551690,252136,-19,10,14,5,5,-15],[551911,252130,-11,-3,-14,21,25,-18],[551465,252145,-9,-4,1,15,8,-11],[551451,252150,-11,-4,1,20,12,-1,-2,-15],[551564,252163,-5,-10,-12,16,17,-6],[551494,252158,-15,9,19,7,-4,-16],[551757,252163,-11,6,13,5,-2,-11],[551694,252163,-19,-5,-3,15,22,-10],[551711,252158,-7,-8,-3,24,10,-16],[551774,252161,-12,2,15,11,-3,-13],[551949,252000,-8,-9,-14,11,-3,32,15,51,44,41,11,34,-15,7,15,12,34,-18,-17,-2,-28,-57,-34,-25,-10,-53,10,-24],[551655,252166,-24,16,23,0,1,-16],[551464,252175,-11,-1,3,12,15,0,-7,-11],[551712,252180,-11,1,12,10,-1,-11],[551506,252185,-18,2,16,7,2,-9],[551681,252186,-10,-9,-1,15,11,-6],[551399,252195,19,-8,-21,-45,36,-22,-24,-12,15,-22,-13,-32,41,-41,-24,-25,6,-24,-23,-15,6,-11,39,1,-11,-17,-39,-6,-5,24,-26,9,17,8,-13,9,19,1,-8,34,13,-8,19,23,-17,11,0,-17,-30,-2,16,67,-14,22,-2,51,24,47],[551572,252186,-13,-6,-15,16,15,4,13,-14],[551799,252191,-11,0,5,11,6,-11],[551699,252190,-10,1,12,11,-2,-12],[551820,252192,-12,2,19,10,-7,-12],[551782,252190,-11,0,8,15,3,-15],[551671,252205,-12,-9,0,18,12,-9],[551954,251946,94,116,51,155,-50,-160,-39,-60,-56,-51],[551458,252205,-10,0,5,13,5,-13],[551490,252209,-12,-4,1,18,11,-14],[551444,252208,-13,3,3,12,13,-1,-3,-14],[551697,252213,-7,-7,-13,18,20,-11],[551734,252195,-21,28,26,-18,-5,-10],[551805,252209,-21,17,15,-10,26,12,0,-17,-20,-2],[551541,252205,-31,21,41,-11,-10,-10],[551501,252223,-44,5,38,16,17,-9,-11,-12],[551639,252225,-10,-10,-6,27,16,-17],[551740,252234,-11,-6,-1,16,12,-10],[551777,252236,-13,4,10,10,22,-1,-19,-13],[551924,252244,-15,2,11,9,4,-11],[551437,252242,-9,-7,3,23,14,-1,-8,-15],[551757,252244,-10,13,14,2,-4,-15],[551867,252223,-32,13,-5,23,37,-36],[551820,252240,-15,6,2,15,15,-6,-2,-15],[551886,252252,0,10,20,-7,-20,-3],[551860,252249,-17,3,16,10,1,-13],[551720,252251,-17,-2,-6,16,23,-14],[551966,252240,3,-14,-22,2,10,39,17,-8,-8,-19],[551488,252259,-13,7,18,5,-5,-12],[551669,252239,-14,-16,-5,25,15,24,16,-1,-12,-32],[551629,252267,-12,-5,-1,11,15,5,-2,-11],[551841,252271,-23,5,21,10,2,-15],[551865,252280,-14,5,25,4,-11,-9],[551712,252286,-13,-6,-9,15,22,-9],[552002,252228,-7,-15,-18,3,23,55,-50,5,-2,16,26,8,37,-23,57,2,-18,-20,11,15,-59,-12,0,-34],[551739,252291,-19,4,22,9,-3,-13],[551777,252295,-14,8,19,7,-5,-15],[551849,252299,-15,-1,-3,13,22,1,-4,-13],[551720,252301,-17,9,17,4,0,-13],[551810,252306,-16,4,24,5,-8,-9],[551681,252285,-18,-4,1,21,9,15,21,0,-13,-32],[551937,252294,-16,-1,1,15,39,17,-23,7,49,5,47,-15,19,-26,-35,13,-37,-6,-11,26,-41,-21,8,-14],[551826,252328,-11,-3,4,14,7,-11],[551911,252337,-7,9,12,0,-5,-9],[551766,252341,29,-9,13,18,4,-10,-22,-18,-59,20,35,-1],[551716,252337,-11,-7,1,23,10,-16],[551852,252332,-14,-4,-4,23,13,0,5,-19],[552074,252310,-44,41,-47,-5,70,3,21,-39],[551799,252350,-17,5,12,7,5,-12],[551698,252337,-18,-9,1,31,16,3,1,-25],[551636,252342,-2,-17,-10,15,9,25,3,-23],[551827,252358,-11,8,25,2,-14,-10],[551768,252368,-17,-3,7,14,10,-11],[551742,252368,-23,8,18,7,5,-15],[551861,252383,-53,-2,35,21,18,-19],[551903,252384,-14,-9,-6,28,20,-19],[551671,252381,-25,-5,-2,27,25,-1,2,-21],[552002,252387,-42,35,51,-14,-25,2,16,-23],[551694,252412,-17,-3,-9,14,26,-11],[551704,252390,-10,9,28,30,20,-26,-38,-13],[551793,252425,-6,-12,-14,6,20,6],[551834,252422,-3,17,16,0,-13,-17],[551764,252407,-26,20,13,18,19,-5,-15,-23,9,-10],[551735,252435,-6,7,13,4,-7,-11],[551797,252433,-15,13,19,2,-4,-15],[551869,252441,-10,-5,-3,17,13,-12],[551410,252368,-44,-69,-41,-105,-31,-171,27,-82,55,-91,-31,29,-57,147,33,173,105,243,19,25,22,4,-31,-23,-26,-80],[552092,252356,11,-67,-15,-54,11,59,-34,118,-82,80,76,-59,33,-77],[542111,252494,200,-59,87,-349,-128,56,-127,0,-164,178,132,174],[551818,252451,-42,0,-5,11,94,30,5,-15,-36,-24,-23,13,7,-15],[551754,252464,-26,-3,2,19,12,21,37,8,-25,-45],[551481,252429,122,98,144,51,141,-17,127,-45,-127,39,-140,17,-144,-51,-123,-92],[550487,258858,12,-97,45,-115,-79,-62,-82,-7,-57,-31,-96,83,-46,-33,6,61,-69,159,144,71,172,42,50,-71],[553203,262783,28,-150,-19,-63,14,-29,-96,-56,-100,-2,-81,19,-46,50,-39,99,36,78,195,101,108,-47],[490631,304795,11,-149,-241,10,-4,38,-13,3,-10,-43,-81,-76,-27,41,2,43,-50,-47,-133,44,-17,107,5,90,37,36,5,96,176,32,36,-40,26,2,45,44,157,2,67,-16,12,-52,-19,-38,-35,-20,36,-25,15,-82]]],"bathy":[{"d":0,"r":[[616124,252005,818,0,553,-273,336,148,-630,-1506,348,-239,924,244,338,651,2161,41,-382,545,210,356,652,212,1090,-64,433,-269,178,-549,-592,-316,1250,-110,61,140,-481,231,40,308,707,510,756,77,-218,93,96,356,2933,28,2573,-415,1163,405,3564,-672,182,272,-492,684,263,21,767,736,1653,203,2063,-504,1156,97,199,204,-308,515,-371,-192,-146,223,-205,-68,688,375,819,35,234,-24,2,-193,-571,-3,-142,-156,273,-308,-124,-495,2662,-529,786,-484,527,111,264,299,470,-54,623,-417,-273,-553,546,-75,552,137,-416,273,0,484,274,425,484,264,1763,31,2346,-310,1045,843,325,-154,1031,273,-131,-211,184,-45,671,187,1843,-409,2063,730,3008,294,926,260,1482,-244,0,602,-636,447,-783,-103,7,-183,-457,-334,-1187,-166,1095,1184,1716,325,-29,-218,274,-124,0,-59915,-86842,0,42,531,-308,751,729,1148,515,1340,344,1348,-243,893,468,759,961,532,-45,807,1138,691,-87,311,236,557,1441,489,202,-64,65,-512,-333,-693,63,-651,-212,416,-105,-606,767,-199,-40,-163,835,131,867,-230,378,456,350,126,732,2271,536,472,211,553,334,-56,281,261,13,199,-428,-273,-252,368,1317,1311,149,634,464,748,2001,2115,1119,857,1779,819,1044,1802,493,1314,1077,1539,397,156,429,1569,1236,1547,276,2379,-362,594,-574,35,70,-440,-248,134,-68,338,-944,384,-1110,-183,197,216,-1248,877,-589,904,-543,315,-652,1503,-1444,1054,-142,448,-636,601,-84,591,-722,1057,-1219,1030,-146,746,-309,464,-341,-137,-74,204,-137,-137,-479,274,-545,751,-1136,190,-379,-326,-1358,-31,-898,582,-958,342,-2439,76,-527,192,-393,421,-1505,82,-3189,936,-1748,696,-2120,1623,-984,1079,-397,792,-1902,1933,-1177,2039,-132,649,-749,1322,-434,1600,216,2562,-244,629,108,1493,-300,789,-609,228,-125,452,352,903,0,-211,145,78,475,573,356,954,-158,238,554,0,143,211,-312,94,-217,339,225,326,-393,-8,-35,159,929,604,-1092,63,0,409,-279,-342,-71,612,396,317,227,-34,-136,-274,266,131,83,-284,674,-126,-478,484,0,273,213,0,63,-194,277,331,-111,140,-439,-98,-337,293,542,496,562,54,-80,350,-212,-68,75,-205,-251,5,-506,131,-75,273,-205,-136,-198,273,-75,-484,-340,-280,415,-301,-54,-145,-425,254,-75,-689,594,226,267,-49,96,-245,-371,68,-721,-273,-280,333,-545,-197,-41,553,-265,-171,-903,-1395,-362,-1177,-477,-819,266,266,27,-184,-709,-809,-137,-621,-151,46,225,470,-1172,-1099,-830,-341,-1026,-820,-306,-614,-781,-68,199,552,-171,-61,-785,-1658,-172,-129,-163,129,-519,-557,-216,15,-22,-346,-596,-410,252,-815,-278,-78,173,316,-360,354,-2001,-2439,-377,-29,54,-205,-2900,-1628,136,-158,-194,-224,-472,115,-545,-459,-120,-254,301,-665,-547,-449,205,-234,-546,-894,-415,75,210,-143,-239,-32,-518,715,-205,-348,-132,214,-346,-214,820,-472,720,-146,31,-263,-610,273,269,-416,-547,143,137,-143,-161,-76,24,-368,-396,-722,-634,-615,-596,161,-702,-496,-658,-175,-644,-589,-2688,-827,-1510,85,-458,-220,-674,-14,-703,498,-405,-32,-330,261,-1920,-210,-885,715,-229,-45,210,-410,-169,-35,-393,166,-400,-160,-613,439,-588,-279,-1195,143,-1463,-114,-810,687,-196,-101,-61,-473,-1304,-894,-1031,-552,-1167,-335,-1570,-106,-505,263,-640,12,-215,-29,-27,-233,-351,257,-842,103,-360,1525,61,1088,-207,285,-490,-694,-372,570,-239,-595,-142,83,-107,1124,-300,456,-198,-205,167,-800,-214,-282,-432,121,-471,426,-661,126,-679,-257,-628,52,-36,375,211,58,272,898,684,518,484,669,546,288,-1030,477,-74,-342,-855,-799,-121,613,161,323,-888,69,-50,160,655,293,79,-180,531,12,15,-763,409,652,621,447,567,1756,866,980,241,690,-34,2327,-176,287,-712,133,-19,1431,-450,812,195,279,0,689,581,130,-24,320,-420,240,478,204,39,-260,333,303,-161,230,-190,-143,-104,168,187,255,202,-211,110,164,-242,1402,-583,477,-1080,80,-274,688,-294,161,-3,659,-957,552,-751,-205,-342,-518,-945,-348,-427,-860,-205,144,-348,-1434,213,-75,23,-330,-234,-222,-167,353,-312,-211,75,-444,-217,-642,157,-408,744,60,-280,-484,-404,0,-205,-682,-200,301,22,797,-203,137,-137,-242,-405,-115,-114,-127,479,-261,143,-1111,-267,44,-425,552,-270,-323,128,-123,-60,-2962,179,-943,329,-227,-120,-656,545,-1128,85,-952,-329,-469,-406,-215,-255,92,-233,458,-109,995,-450,322,-198,661,-553,627,-441,121,-131,1200,-315,701,28,699,-489,1224,-613,269,-288,488,-194,-99,123,-418,-263,209,-1139,1331,-380,720,-137,-144,-337,271,-40,334,145,-15,675,-446,308,-553,-103,475,-853,1033,-436,852,-105,468,199,257,-264,491,-772,465,-31,-315,-310,-27,0,587,204,164,-346,627,566,615,333,-274,79,-422,397,-282,281,-673,132,1302,195,145,83,-206,298,312,44,1326,-250,797,-1333,603,-277,307,-469,2136,227,394,173,-481,688,-104,694,-499,-34,257,-894,637,-961,1138,-1012,201,-1723,957,-1294,1459,-115,355,135,546,-272,-205,-285,147,-273,-136,353,-421,-925,101,32,240,-280,-341,-323,164,-79,115,306,20,149,414,-415,147,-257,-359,-57,250,-169,-21,-98,1393,-340,138,-554,-275,63,484,341,342,-236,133,-332,-320,-872,459,379,174,242,-174,269,170,551,-52,210,224,279,-267,-75,335,-655,630,-1678,127,-131,-196,-142,60,193,121,-98,120,-857,520,-532,-117,-10,-371,-232,166,95,449,-298,-274,-390,69,415,0,-137,279,175,41,30,431,-220,-248,-189,453,-239,-205,-40,552,-325,-232,337,1090,130,-175,-205,-546,479,614,47,-144,-184,-749,353,413,82,568,-1390,1346,31,203,452,254,-1399,391,-513,1017,176,695,-962,1015,133,888,-667,-205,302,63,88,223,-93,772,-932,770,-186,841,-349,-135,9,209,272,63,-137,210,205,-136,69,683,-648,166,-519,796,26,548,-536,239,-674,990,-631,2404,49,923,-751,49,-395,389,-1278,-708,-415,146,348,426,-139,73,-1326,-239,1023,1040,1585,1087,1204,-13,909,-331,41,203,-1020,1818,-265,-10,-568,847,-608,2794,342,-1030,693,328,809,81,2927,-1066,1086,-95,388,177,-285,96,66,137,734,-129,406,180,102,185,-183,619,587,-235,1952,-25,314,306,131,1051,-205,853,-542,443,-47,509,725,730,825,-37,200,176,-329,315,-588,157,359,359,529,37,757,-13,239,-205,328,113,14,-318,430,293,171,-519,355,-47,-609,-1031,-265,261,-1144,354,-1134,-70,-274,-203,583,-190,378,-635,1441,-745,315,139,163,338,120,-69,-52,-408,211,-174,80,-499,1048,188,1299,-192,214,-360,29,-614,281,-358,686,72,3138,1738,737,160,705,-153,689,-839,171,-828,-108,-338,193,-131,-193,-75,109,-454,989,-713,1532,-2121,591,-206,1508,-1645,5,299,153,-64,326,-440,62,-1303,280,-280,-69,-477,-151,142,-317,-496,80,-642,499,-201,1466,172,105,-351,236,78,273,-484,282,-103,-306,-1052,-106,-80,-654,552,-207,-108,23,-522,713,-1016,1025,-154,801,-807,219,-2020,612,-1331,1434,-1599,-155,-1004,754,-878,547,-1210,205,15,78,279,682,-681,739,-154,148,-283,983,-187,1762,153,1516,-132,2337,-1513,2147,-488,1080,-919,308,-549,717,-372,-36,-332,-613,-33,-261,-193,222,-399,1309,-516,1161,-860,664,-233,179,-317,596,-133,365,-429,4154,-1284,474,-1214,2246,-1457,1267,-65,1730,474,1346,-413,1577,68,813,-1099,1719,-204,587,-765,1710,-124,1397,769,1726,1286,1026,251,270,500,379,161,1714,-326,795,247,587,745,20,545,-279,-137,1114,955,2734,313,1844,1339,2293,410,2299,-485,1332,0,412,-279,515,144,226,-435,532,-180,-405,-379,214,-283,254,51,415,-277,409,137,0,-342,-478,-137,994,-1041,651,-2322,-97,-2034,379,-511,149,-1006,798,-975,-420,-506,-41,-326,318,-880,550,-360,726,-1820,1338,-80,607,-254,2349,-9,275,-429,-114,-642,1123,560,792,16,830,-1183,1242,-308,2486,679,-72,-160,187,-80,1159,57,2673,-301,266,-307,832,-195,708,-938,497,-200,732,-54,781,287,2586,387,841,-618,760,-160,1609,61,1289,-600,370,250,1412,111,347,-262,925,-201,-77,515,879,60,146,-60,-137,-199,289,-214,1480,-396,-295,436,-357,108,-67,332,503,503,1041,187,519,-409,66,-784,241,-315,-153,-129,165,-82,3971,-652,1397,-454,148,-412,2266,-638,234,283,-145,92,689,217,347,546,-416,205,216,151,542,-83,-211,199,74,279,351,-148,84,-314,242,-16],[540369,264884,136,294,-317,378,-733,95,-427,-289,526,-436,815,-42],[562124,270030,-1714,-273,-1433,-689,-1397,472,-254,-131,484,-513,-68,-927,-4223,-1495,-672,128,58,-1117,2124,464,1827,956,871,-21,1039,545,704,-466,1338,890,1127,1392,939,306,-297,336,-453,143],[563223,268344,569,43,300,235,-51,309,-629,-138,-189,-449],[558943,266794,-260,-130,-151,-454,365,28,143,214,-97,342],[564730,271060,-361,-260,-23,-252,316,-109,385,178,-1,272,-316,171],[533171,268000,649,31,-446,256,-1880,192,734,-484,943,5],[495654,273518,-642,87,-476,-441,26,-260,314,437,437,121,227,-179,-159,-168,273,-137,419,247,815,-48,-1234,341],[503058,292713,-225,-24,233,-535,198,-65,83,498,-289,126],[483382,294628,-571,83,-119,-414,477,-27,805,-395,-84,374,-508,379],[483527,297098,-82,808,-1558,1929,-266,122,-412,-143,263,-463,502,-97,-366,-238,-21,-224,-636,155,-100,-148,341,-63,-59,-345,-672,-387,390,-326,765,-1381,242,-258,432,-40,741,453,496,646],[480789,300041,303,239,-545,-35,-439,-440,203,-95,478,331],[545264,263096,-196,116,-187,-231,41,-325,288,-146,264,394,-210,192],[505516,261942,519,35,-102,409,-479,-109,-639,149,-203,-174,-123,-636,420,-1136,-304,-627,73,-277,636,-724,339,-957,382,651,171,1984,-259,1073,-431,339],[523097,245395,-265,-425,310,-213,250,259,-295,379],[543826,244395,880,-145,-739,585,-4,392,-615,-537,0,-158,478,-137],[533228,242627,230,356,946,430,66,385,-302,330,-552,-620,51,-316,-371,169,-877,-383,-506,26,-48,-245,796,-21,99,149,468,-260],[525745,243439,-184,-370,361,-535,587,715,-164,417,-234,66,-366,-293],[536570,241584,1177,-283,598,221,29,252,472,-362,664,85,139,229,-103,284,-916,337,-148,404,-711,-452,-543,0,-795,-436,-151,-221,288,-58],[541908,242272,-25,503,-513,494,-218,-84,-136,-207,110,-261,782,-445],[542664,242945,-340,631,-478,-205,-15,-221,391,-305,442,100],[543259,243730,-339,115,194,-292,-323,91,298,-505,272,364,-102,227],[589063,206260,120,555,-270,128,-957,-1559,-148,-714,-296,-269,-505,-90,-525,-623,-123,-918,163,-1065,1330,1090,231,1001,358,577,1059,716,-437,1171],[547468,409957,92,-473,-470,-634,-1183,-583,-1529,-97,280,490,-1341,609,-817,-363,-17,-156,250,-27,-45,-324,494,-1183,1122,-2,-678,-335,410,-142,-1509,29,-352,137,147,380,-611,14,-1169,-144,410,-175,-71,-156,-773,-243,-630,158,-852,-475,-1416,-5,-162,244,198,378,-482,380,-268,576,211,273,-211,341,74,205,-323,216,-373,46,-246,-386,-75,-795,-722,-365,-844,258,-287,724,-392,-591,-859,-11,210,420,-836,-485,-634,13,-542,742,572,283,-474,-69,-345,205,-279,689,-539,615,30,447,-447,242,69,-1441,-614,-1507,62,-348,-357,-100,-49,-341,406,-173,-51,-361,-1128,-1405,-483,-2052,-30,-385,693,-1201,-298,-1002,1456,-1087,331,-866,354,-118,874,-1045,-341,409,477,-136,-1234,1266,-103,686,-241,338,178,234,301,-401,312,-73,1068,210,-281,-274,721,69,467,227,1103,-575,1194,668,1724,-389,-484,-552,110,-164,-521,-109,143,-199,-1173,-962,479,-68,-131,-1125,341,-179,-205,356,-5,190,279,-136,-137,280,956,-690,-62,484,310,-278,71,-363,615,19,224,-254,-263,-222,824,-273,246,-255,-524,43,-684,-273,-417,324,-129,-255,205,-239,-134,-102,-757,131,-654,552,-2098,-109,-57,251,372,577,652,509,-378,61,-1907,-2644,517,-791,246,-1418,200,98,-112,828,275,515,-479,204,887,206,583,-156,-36,-186,1099,74,-138,-273,479,273,152,-198,810,124,285,228,-80,-296,273,68,-205,-478,273,205,-205,-1099,410,425,-69,-425,217,-17,126,-529,478,-553,-97,1099,-141,71,646,413,-222,-666,297,-23,-341,-205,35,-738,306,-218,-102,547,454,-804,924,42,370,-610,861,-582,-1467,-3099,-78,-1025,347,-1222,35,-1163,-594,-2331,178,-2871,748,-2765,235,-2104,968,-2303,-256,-485,391,-301,-4,-1033,-188,-247,-1251,-275,-1882,230,-650,404,278,62,-547,137,2091,-17,1294,235,566,159,23,380,-487,-330,-719,-138,-4383,-239,-11890,-2310,-1645,-484,-1851,-198,-8204,1543,-839,306,-5258,2674,-1566,1183,-772,1260,-178,861,-317,240,-2603,642,342,61,-357,147,-1076,-208,-4593,614,-2344,1084,-1180,1158,-270,1033,-430,609,46,635,-743,2758,-117,5140,-313,1145,361,-74,538,717,309,961,-178,928,328,594,736,6,177,-116,97,-614,478,-11,313,-269,-222,-553,-697,-206,-43,-265,278,-177,1240,708,345,1354,-7,1095,360,576,333,99,1007,-570,-402,615,402,-273,18,627,-1132,903,-108,455,331,992,1056,881,-288,730,483,909,-194,621,602,532,-513,743,640,316,-41,594,668,527,2597,854,282,221,-69,236,531,312,624,-175,279,-273,1440,348,1023,-162,931,-462,648,-755,32,139,-405,1509,-747,507,-383,596,-1282,309,-574,572,-1138,32,-1215,-221,-929,154,-1849,732,-294,450,293,891,-678,477,-890,308,-1388,1306,-477,601,-596,2177,-843,1250,36692,0,402,-224,286,-466,239,-1093,376,-584,-28,-856,272,-273,342,723,-657,1175,-236,1598,13835,0,3965,-2077,346,-296,14,-297,797,-178,165,-171,-125,-176,473,-437,-894,278,688,-689],[503884,404017,69,187,-348,540,-341,75,323,-577,-50,-243,347,18],[530300,390613,102,-1546,619,-1516,-481,2717,48,403,291,210,-303,63,-276,-331],[534685,395849,234,-763,425,191,-214,635,-445,-63]]},{"d":200,"r":[[664000,196000,-80427,0,1852,1349,1201,3119,1637,1883,1625,192,637,1126,1621,2079,1680,1681,481,1679,719,1200,0,1680,720,1201,508,1823,1432,3092,219,1067,-240,1698,1440,1919,-438,1015,61,755,282,329,-467,687,-406,263,-3111,791,-948,680,-904,917,-593,1351,-2244,2405,-428,761,-164,1086,-1439,1440,-241,720,-1439,481,-239,720,-1148,1142,-1770,813,-4831,393,-2298,727,-754,1725,-500,-71,-677,-751,-504,101,-480,960,480,721,-1680,1200,-1920,960,-479,479,-1066,332,-2217,3656,-62,511,560,1581,1489,1019,575,1062,2908,2609,625,244,787,-213,241,-480,480,0,582,-1212,377,-229,897,95,1681,1262,1247,-50,2847,-1875,-155,-558,-1239,-212,243,-687,511,-270,688,135,241,481,1199,479,1441,-720,2159,481,1593,108,2940,-1088,1272,-210,1395,-11,1920,720,1680,-233,1440,233,480,-479,961,0,1828,-1078,1673,-340,1368,205,651,492,312,889,700,35,667,-1403,1921,0,1041,-1058,1105,-758,2417,-658,1436,-647,805,368,2185,365,1571,707,1199,-479,2081,1347,443,98,6039,-957,1478,226,1240,-235,1270,461,2340,-215,675,-287,994,-919,620,168,1637,1116,1103,397,1680,-480,961,480,1200,-240,1661,655,1939,64,2639,1201,721,-481,960,0,1440,-1199,1199,-240,721,-481,1920,241,1707,-572,422,-531,257,-770,14,-1007,-582,-711,-1099,-489,-937,-1722,35,-451,1382,-948,-240,-960,1201,-479,719,-1681,721,-479,2014,-2947,0,-39682],[618878,214069,-1523,-454,-274,-277,25,-389,451,-215,1030,386,428,512,-137,437],[572466,242228,-571,108,-1371,967,-630,652,45,377,350,-33,977,-871,1154,-513,205,-429,-159,-258],[512169,400555,1294,229,812,-171,1606,-1999,1513,-1110,511,-987,52,-1142,-749,-2500,453,-1379,-8,-699,-696,-1792,-576,-3236,899,-2618,462,-636,2375,-1682,658,-282,2266,-323,3485,-2028,2026,-2172,1278,-1964,1072,-2442,-45,-744,-540,-608,-1979,-499,-3323,-1770,-5015,-574,-3746,-125,-2837,553,-1222,595,-2103,541,-3694,2222,-581,571,-1625,580,-605,1329,-505,580,-1950,1062,-1359,242,-2225,-219,-1300,382,-429,421,-465,1324,283,1101,-92,463,-2273,3555,-503,1421,8,1482,460,1408,876,879,735,1886,672,391,916,-148,738,126,796,1113,993,947,343,641,290,1517,-34,742,-491,1036,165,283,1075,738,739,986,707,492,1790,-57,3455,1588,3373,1005,897,-21,897,-504],[515193,414000,404,-2185,-565,-3687,629,-2153,-519,-1223,-518,-359,-681,-164,-1265,226,-569,341,-396,479,-246,899,-1500,2585,-1084,1244,-773,427,-950,221,-2665,-291,-1861,332,-920,417,-1121,1201,-3995,1690,18595,0]]},{"d":1000,"r":[[507003,389880,-443,-379,-583,135,-276,580,137,651,655,348,574,-217,127,-532,-191,-586],[664000,196000,-77236,0,753,1040,0,1680,720,480,240,960,479,240,481,1200,1652,1454,994,1523,2481,2407,633,856,240,1440,720,960,0,2160,1464,2643,457,2157,1099,1671,839,6168,-76,496,-470,760,-433,265,-1440,240,-1200,1440,-1680,0,-671,1260,-1810,1966,-399,854,-720,480,-355,1865,-1085,775,0,480,-1200,1440,-1680,720,240,960,-564,815,-3104,440,-1289,412,-1523,-227,-1919,1920,-1920,480,-3601,3840,-2196,1617,-204,303,-114,969,723,980,196,1724,558,467,557,-60,480,-480,1680,0,719,-720,1202,0,719,-480,1679,240,962,-720,5519,-480,1920,-1200,2018,176,1582,-896,568,16,1112,464,1457,-237,547,338,636,1099,2616,571,1514,-862,10323,-618,2593,-1624,642,-111,1033,244,1494,-689,2698,131,2219,792,1748,6,1680,960,1882,-228,1238,228,1679,-480,2641,-240,1681,-960,2158,1200,1642,-647,758,-75,1681,242,1571,-208,588,208,481,480,2444,-977,437,17,142,-819,337,-141,1198,188,631,384,121,680,-368,762,279,269,2477,718,1663,839,720,-960,547,-73,897,221,475,-148,959,-1680,383,-19,1298,499,2179,-632,221,-328,-297,-811,-2860,-2575,-444,-214,0,-480,-983,-762,-216,-438,210,-921,224,-274,610,-207,1117,442,655,767,303,-47,-964,-3258,90,-499,1355,-563,3361,-3120,1200,-721,239,-719,480,-240,883,-1586,0,-34734],[639517,231058,-447,116,-913,-294,-318,-1059,318,-621,647,-217,495,171,331,426,121,1085,-234,393],[642369,228553,-1546,-324,-985,-1429,-961,0,-1167,-1450,-1450,-810,22,-601,232,-365,418,-249,1120,-94,1671,976,1479,530,314,1583,1182,1042,19,638,-348,553],[621830,218515,43,866,-203,772,-481,585,-970,285,-545,-354,-1965,-2270,-335,-1114,143,-565,405,-456,595,-249,1400,-15,671,298,566,581,676,1636],[620330,214189,-284,467,-747,287,-1866,-223,-1299,-819,-375,-771,77,-490,1198,-401,1861,217,896,672,539,1061]]},{"d":2000,"r":[[664000,196000,-75850,0,1047,800,-239,1440,1137,2759,782,1081,479,0,575,1447,5640,6193,120,1777,866,423,0,1680,481,240,479,960,0,1680,1200,960,-240,1200,240,2880,481,1680,-241,1680,480,1440,-537,1114,-500,570,-788,534,-1534,182,-480,480,-987,393,-935,806,-719,1441,-1317,392,-775,963,-788,325,-578,1476,-622,444,0,480,-1919,1440,-240,959,-1057,1392,-3264,1729,-961,0,-1439,720,-1919,241,-545,623,-575,1234,-65,909,358,304,631,75,3969,-533,1026,27,1201,479,1442,-735,1357,206,560,770,3120,-480,240,-960,946,-82,1339,219,1526,1266,749,277,4561,0,1440,-240,1907,367,1100,-271,1108,-750,3563,-307,1900,-1347,397,-91,1545,479,1920,-240,2892,846,5209,-314,538,188,47,648,194,72,745,-271,511,-817,511,-132,2072,1220,1841,-235,1905,222,814,-228,961,481,958,-240,1166,713,126,-1242,377,-350,624,-148,1058,142,969,885,1344,-231,2128,599,610,-368,208,-439,561,-29,1241,286,1407,679,4465,278,1409,628,1727,-166,502,-517,-107,-350,-3767,-3913,-208,-537,242,-1200,478,-240,0,-481,1822,-387,114,-418,-382,-543,-1554,-1051,-720,-1680,-1038,-791,-881,-1369,-2401,-1919,-2561,135,-557,-135,-228,-528,614,-1217,-588,-336,-884,242,-2024,2097,-912,670,-857,129,-1227,-395,-615,-662,-240,-961,-592,-391,-712,-50,-149,-811,234,-737,686,-506,1099,-300,154,-326,-960,0,-384,-423,-89,-601,-486,-415,-2471,-270,-1219,-770,-872,-880,-1439,-240,-796,-1228,-232,-1103,232,-576,570,-425,796,-258,1611,83,1900,1587,958,0,1202,720,1440,239,1678,1201,1921,479,240,480,1336,614,712,1188,1312,839,721,1440,634,-591,491,-123,1515,1193,1199,-239,2639,960,1703,-502,935,287,50,-2022,432,-644,1921,0,1532,404,709,-323,878,-81,-135,-1908,1336,-1211,1739,-543,584,-1064,0,-26073],[639002,233720,841,1018,1501,633,792,84,2004,-304,510,189,1203,1622,705,398,457,565,21,382,-832,343,-2046,-90,-794,-571,-2326,92,-1260,-899,-1381,-62,-246,-362,-233,-1318,-1672,-1728,-365,-804,115,-349,553,-322,796,-96,1293,180,326,299,38,1100],[646077,235201,-484,-620,341,-492,709,-177,635,328,105,493,-278,392,-494,188,-534,-112],[623862,223962,-953,-119,-765,-462,-297,-708,310,-606,807,-207,1274,379,20,1374,-396,349],[618192,211029,2287,2136,534,853,104,782,-846,845,1034,781,532,1254,480,240,240,2399,-472,766,-718,407,-783,121,-845,-180,-2643,-2914,-128,-1162,449,-1466,-140,-611,-1494,276,-358,-161,-308,-1555,-816,-1337,96,-583,403,-321,1756,-159,431,-451,420,-111,785,151]]},{"d":3000,"r":[[589885,196000,1891,0,198,671,343,369,1172,323,28,877,-410,597,1224,438,-782,972,-32,393,478,65,1012,-738,579,-15,328,210,177,545,547,413,1680,240,825,1419,615,1700,-118,1819,356,582,721,480,0,1440,455,549,-57,652,-638,959,314,1413,1127,1467,480,1680,960,240,480,480,410,-100,369,-442,1052,574,408,627,400,1501,1735,1955,150,1243,-205,881,-720,1440,-1479,372,-440,348,-146,1848,-460,817,-1257,780,-1904,756,-2234,2041,-1680,238,-1199,1681,-479,240,-1247,1568,-434,352,-1681,0,-1200,1680,-1439,960,-961,1201,-210,1363,-297,565,-1468,301,-2099,1191,38,404,410,233,860,284,846,-21,479,479,1441,-720,1921,-241,2539,703,646,-22,1550,-792,4089,-1065,1926,281,1249,-1024,526,109,915,851,1389,-448,1490,208,1422,-509,1267,50,2977,-531,6283,1073,1251,637,960,-480,2400,0,1681,480,3118,-240,5761,960,1062,-453,1228,1,1637,705,1154,168,200,-180,-1681,-961,-299,-1038,95,-726,601,-406,803,70,477,392,98,-667,-640,-620,-665,-180,-1294,34,-1461,668,-526,1,-633,-640,-156,-1448,-2639,-960,-625,267,-751,778,-785,-85,-480,-1440,-1679,-1200,-1074,228,-1088,-62,-1266,-296,-414,-590,-1439,0,-144,-329,384,-1111,-479,-720,239,-961,-396,-1076,417,-1215,-80,-142,-1141,34,-265,-611,-43,-1958,317,-1893,-126,-371,-2044,-1887,-478,-1440,-2160,-2160,-241,-1681,-1322,-1408,-495,-1309,-1873,-1963,-1590,-839,-1169,-2354,-31,-767,401,-346,915,14,1804,1053,992,-1134,688,-1506,940,-81,981,560,959,1440,0,1681,1201,240,3359,4320,-224,1695,944,1425,459,-309,1014,-1754,771,-17,548,584,183,1978,353,1194,-239,545,-840,417,-87,630,833,1664,240,881,96,1887,269,460,2638,28,1442,2132,481,0,0,480,1200,480,218,1394,260,285,392,-5,963,-680,692,27,1303,1253,1410,219,242,-238,-243,-474,-1879,-821,-958,-1679,-1151,-642,-1015,-1103,-1195,-656,-480,-1440,-2233,-1685,-197,-363,29,-1073,-772,-264,-390,-375,-38,-800,316,-708,646,-492,1311,-160,1105,79,703,560,1857,-657,784,178,239,479,1051,-499,449,159,1738,1630,794,126,1018,-663,555,-692,-91,-892,410,-2649,296,-210,483,39,505,314,900,1375,510,1416,776,306,1059,-82,1067,-397,1679,240,962,-1200,1945,-102,215,-379,-887,-943,-179,-1244,179,-817,406,-355,616,96,1543,1824,1342,-192,120,-186,-261,-2743,-1201,-1439,-1167,-102,-633,-471,-53,-533,175,-334,959,-240,-1440,-720,-480,-480,-719,-240,-894,-1687,-628,-660,80,-533,293,-220,604,11,971,275,1254,654,4079,-240,1751,282,599,-105,1491,-1137,382,-1474,859,-979,325,-1036,-176,-1319,-1151,-1433,-480,-240,-454,-937,-1170,-28,-1948,-794,-64380,0],[609106,196000,42,1192,-102,258,-464,197,-904,-127,-1681,-1200,34,-320,3075,0],[610299,200838,-359,178,-1063,-136,-207,-905,207,-775,560,-197,459,134,336,358,222,960,-155,383],[609467,206039,-331,596,-462,64,-1322,-591,-254,-264,-18,-387,410,-537,821,-34,796,456,360,697],[645886,241723,-1723,-1306,-855,-383,-526,-2,-1265,928,-1033,-91,-165,133,481,975,1822,317,2322,1612,626,232,2278,213,1002,-1053,-2964,-1575],[644380,232537,-464,-217,-745,144,-213,-384,0,-720,-1681,240,-527,281,-539,601,-107,560,482,784,1611,590,761,-896,1294,-354,128,-629]]},{"d":4000,"r":[]},{"d":5000,"r":[]}],"lakes":[[450387,404964,-450,23,-218,83,-115,126,62,174,459,212,-76,162,-274,162,-26,247,114,121,1045,-253,92,-118,1218,-568,254,-233,497,-309,-6,-180,68,-38,477,-97,88,115,-91,82,73,212,483,-206,336,-265,512,-559,927,-403,657,-704,120,-224,50,-279,-47,-236,-129,-185,-186,-118,-221,-41,-450,50,-544,-256,-404,173,-241,27,-398,-215,-238,-53,-500,0,-445,83,-318,203,-209,318,-126,421,59,1301,-195,279,-412,-135,-374,135,-70,498,-307,44,-521,424],[469412,408314,-441,173,-2797,580,-1622,-97,-697,-112,-477,139,324,250,1162,150,371,356,-224,153,-347,389,-256,135,0,74,810,-97,288,23,721,224,236,-80,117,-394,271,-312,365,-230,1772,-594,695,-460,1749,-485,117,-133,47,-235,-744,247,-268,-9,-592,-209,-277,368,-303,186],[434465,332521,-303,0,-224,70,-432,277,-462,180,-171,167,79,274,109,71,327,41,179,156,142,689,547,-280,83,-491,159,-56,321,-324,85,56,209,-80,179,286,410,-183,268,-444,-165,-456,-156,-218,-159,-144,-362,-39,-262,-182,-201,-53,-376,173,-21,86,112,123,-56,95,141,206],[432999,337228,-85,-30,-168,127,-135,-142,-259,295,-124,38,-221,300,124,47,-53,86,-356,256,-353,409,-121,259,-286,277,-179,318,-21,76,124,186,-124,59,68,144,-138,0,0,62,138,123,-38,427,106,206,-221,103,-35,192,120,450,-9,271,-241,768,77,233,214,182,-38,480,100,59,165,-150,71,-259,76,0,-65,285,36,94,259,-294,112,-24,-68,-61,112,-109,6,-142,-118,-303,238,-135,221,-562,256,-227,30,-168,209,-68,170,-244,377,-103,-44,-230,44,-114,274,273,103,-368,-35,-108,170,8,109,-64,62,-292,74,0,238,244,177,-8,268,-236,73,-471,309,-135,33,-139,147,15,79,-150,42,-486,-180,9,-74,68,-291,-77,350,-85,268,-194,-203,76,-218,-76,68,-53,-100,-409,250,-251,-56,-341,-224,-380,-247,-115,-544,183,-645,91,-141,121,-89,-97],[438263,327246,718,-206,-62,-857,-185,-303,-713,-418,-332,-409,-115,120,-165,-56,79,145,-141,344,-73,0,-65,-144,-74,0,-68,206,-67,-62,-177,59,-53,-256,-79,-77,-127,50,-47,121,3,303,274,0,-156,74,-527,-138,200,206,-474,129,-100,-168,-359,47,-389,168,-538,668,-159,312,100,209,-136,68,92,147,-39,162,-194,380,141,-74,239,371,-30,112,-144,-56,-127,206,-144,56,0,74,342,129,335,-129,0,62,-170,17,-3,53,144,206,171,33,76,312,-415,409,47,123,292,286,176,-79,133,38,82,112,32,135,-76,580,132,103,3,-412,203,-339,692,-273,-85,-224,285,-427,215,-574,660,-1145,223,-233,412,-73,307,-203],[459021,374008,112,-267,-44,-112,-333,112,-409,-180,-109,-62,-97,-268,-656,-382,-310,6,-150,88,-73,129,53,159,-409,-135,-360,-456,-53,-713,-182,-429,-150,-183,-183,-77,-344,207,-203,0,-83,-18,-20,-127,-389,-88,-671,751,-238,32,-156,112,-180,412,-215,132,-138,710,-206,274,247,85,171,188,-318,839,-303,298,203,515,-3,176,-336,306,142,106,-280,542,44,112,230,156,-92,645,-323,456,-374,171,-144,156,-233,-89,-857,280,30,109,-150,854,120,338,315,274,471,79,427,153,121,209,62,542,-62,177,-203,212,-3,135,-68,0,-115,-247,-144,-112,-150,50,-135,241,-610,-327,-218,-20,-250,135,-62,215,62,162,115,-32,180,309,161,38,-20,433,468,176,2143,45,533,-65,556,-409,480,-489,194,-103,88,-94,92,-610,-289,-529,124,-92,-94,-300,111,-156,-341,-141,138,-136,-335,-241,-280,-350,68,-851,88,-177,318,-368,256,-109,150,-232,239,103,41,238,1233,59,657,-427,309,-129,135,156,50,-277,156,-209,206,-135,-70,-239,-168,-70,-1101,103,-29,-41,182,-189,271,-82,88,-371,118,-124,400,-324,271,-56,74,-194,100,-59,12,-209,456,-562,450,-227],[455427,373437,150,-32,-12,115,-268,450,0,100,130,50,-15,59,-120,139,-186,76,-138,-29,-27,-103,145,-142,-204,-50,-44,-67,180,-156,306,-106,103,-304],[456525,374871,138,-68,-23,215,-165,62,-433,0,-150,203,-206,-159,15,-180,-62,-73,403,-150,74,-124,409,274],[431313,383169,-1122,-3,-247,188,-489,12,-103,74,180,335,-171,153,-177,-8,-70,97,-136,41,71,271,203,-141,-9,91,147,50,-138,206,-144,-68,-406,68,73,73,-53,109,189,24,-209,203,97,62,-36,53,-79,-12,-118,-309,-173,-41,-374,118,-39,-251,-67,-97,-174,-65,-821,-14,-286,335,-115,65,-529,68,-151,79,-79,144,-341,-135,-209,-203,-195,-29,-265,129,-88,103,38,144,-126,80,-474,-206,-141,-3,-115,120,-145,-103,-418,-103,-197,3,-85,201,100,103,400,106,412,485,292,41,50,56,-171,206,27,106,833,68,-212,135,-68,207,-306,447,29,171,295,159,1330,418,1083,147,242,103,686,-109,79,-71,1066,112,400,-123,1360,197,833,403,312,474,-291,85,-327,-11,-77,67,-61,-123,-212,-156,338,23,39,-150,-183,-135,-324,64,-250,348,-62,326,62,53,386,30,512,141,415,-79,677,223,444,-82,-67,268,185,-127,233,-9,29,174,236,30,244,138,1407,-206,480,0,229,-159,283,-53,177,-130,-145,-67,145,-74,-1243,-194,-135,-280,-200,-141,-724,-124,-162,-85,-227,-277,-203,183,-306,50,-303,-103,-136,-289,-32,-276,-474,-92,-250,-150,-86,-341,-347,-351,-203,-482,-230,-127,-500,-129,0,-77,68,0,341,153,518,53,150,-41,259,-339,545,-173,450,-271,92,-559,-189,-468,-391,5,-830,-512,-218,-62,-150,-173,-24,-145,79,-244,-217,-97],[467054,307506,433,76,212,-76,0,-68,-138,0,61,-197,-379,85,-371,180,182,0],[476032,307120,212,-74,89,-220,-925,-206,-106,141,-132,-141,-371,-27,-44,-112,-141,47,-336,-47,-235,97,-45,280,-109,144,-1981,95,-709,270,-280,9,130,177,3,62,-97,29,-274,-115,-627,-112,-150,-88,123,-88,-176,-44,-168,106,138,203,-476,76,-95,80,92,132,-74,130,-185,50,-251,-56,-382,-274,615,-206,35,-144,-515,-197,-300,53,-200,79,-183,209,297,221,318,126,0,62,-282,74,-268,-74,-138,144,211,203,0,77,-880,-168,-82,91,-136,0,0,77,410,197,-86,174,-353,118,-109,126,462,15,224,56,132,132,127,-47,218,248,-68,-209,53,-109,91,-18,65,135,-38,153,103,86,138,-6,142,-209,550,38,-74,-185,74,-150,62,206,618,-280,-68,-135,189,-33,500,-380,-68,-67,201,-56,450,330,244,-30,92,-65,-304,-35,0,-77,201,-67,241,65,174,-133,203,106,185,-71,295,-309,-159,-50,-36,-91,53,-68,206,50,274,-94,138,50,427,-141,286,59,533,653,97,41,998,-67,111,-136,-320,-232,-451,-177,-580,0,186,-238,285,-41,627,135,312,0,203,-135,413,53,170,-53,0,-62,-274,62,101,-136,214,-47],[664000,409563,-2668,370,-186,103,139,141,1006,-38,465,126,251,-32,474,-138,519,-37,0,-495]],"rivers":[[472716,359017,682,60,106,157,122,75,431,140,130,286,203,117,100,231,95,52,310,-7,276,81,210,-98,199,-15,567,61,289,115,808,-21,1279,-252,378,0,241,31,356,124,739,-87,973,78,250,243,200,31,120,531,-381,328,-592,222,-845,131,-166,128,-243,375,-279,62,-12,75,86,198,-61,242,21,89,102,79,-206,306,-134,417,-479,512,-310,651,110,182,-27,166,-256,366,-62,211,-213,69,-99,409,-124,42,-12,231,-144,105,-370,763,-254,187,-751,1050,-67,274,184,160,-96,90,161,307,621,542,391,631,212,175,219,651,-71,165,-140,697,36,214,304,500,254,640,-11,117,69,44,-9,187,-150,91,76,223,46,63,688,315,76,136,180,161,358,221,228,11,477,-86,360,134,226,-35,734,-303,264,-185,865,-20,109,-107,-17,-95,-240,-270,-126,-454,44,-144,186,-203,134,-244,666,-470,-74,-205,314,130,341,13,145,-61,139,-229,522,-98,76,-307,93,-125,46,-209,63,-54,533,-294,278,-242,304,-136,104,-39,195,79,125,-6,223,-66,371,-204,933,-758,342,-137,172,-247,292,-110,423,-537,477,-130,565,-452,201,-100,407,-137,619,-91,506,-349,191,-53,261,4,131,136,211,-136,754,34,184,73,149,127,346,528,69,205,241,37,306,285],[467830,355992,-46,179,-189,341,-34,203,71,178,273,323,128,377,319,317,97,177,-68,410,354,22,162,136,1172,-61,259,25,114,119,232,117,1311,157,714,6],[494898,368818,215,211,473,839,1524,1245,323,659,245,152,241,550,1170,289,53,189,205,310,23,808,132,391],[416123,377632,606,64,398,-201,516,58,218,-148,299,-544,101,-474,70,-127,243,-197,30,-135,-5,-338,-271,-620,-52,-272,63,-259,157,-173,200,-71,220,1,377,80,985,41,615,-334,339,-137,206,0,143,-210,342,-137,298,-357,6,-258,440,-137,185,120,64,-14,136,-205,410,-248,64,-127,-177,-558,191,-189,26,-423,196,-333,4,-145],[423766,370625,209,-454,171,-215,380,-301,179,-106,175,2,195,180,-35,-514,166,-32,-74,-219,24,-93,193,-241,-262,-14,-47,-104,107,-80,202,62,311,-130,169,-100,135,-305,160,-67,423,-6,147,110,210,-2,568,-456,253,-63,88,-74,-317,-128,-24,-77,68,-83,457,149,299,-118,137,-220,178,179,264,19,46,-62,-146,-347,280,-80,-11,-168,-179,-113,-226,87,-328,-10,-20,-126,-105,-133,37,-146,-263,-74,-241,-182,-179,-247,-68,-276,39,-193,105,-68,333,22,1407,-101,444,-207,-115,-175,3,-191,319,-241,481,-184,128,65,624,3,-69,-175,279,-343,273,-170,137,-410,-137,0,327,-495,230,-154,93,-181,299,-195,75,-204,124,-150,159,-86,-85,-201,41,-397,376,-485,38,-187,-38,-207,97,-138,-165,-614,52,-75,220,-68,42,-235,-112,-196,-180,-83,-159,105,0,-557,-66,-127],[433091,357949,-103,8,-83,-66,-22,-537,342,-266,-39,-145,-377,-91,-226,-296,-170,-110,259,-386,-129,-300,-128,-98,-8,-120,353,-827,-88,-197,47,-92,-47,-215,23,-95,530,-492,423,-173,61,-128,-140,-133,66,-112,-130,-273,510,-71,210,-80,-38,-190,-298,-130,-44,-109,126,-215,966,-903,463,-217,-52,-208,424,-266,67,-110,-111,-337,-302,-266,-205,-376,32,-85,139,-69,3,-355,62,-160,160,-90,28,-211,119,-207,10,-255,173,-39,164,-122,247,-60,44,-237,187,-39,170,-270,9,-130,-117,-83,287,-280,0,-372,30,-119,137,-176,57,-431,47,-69,183,-84,306,-87,52,-201,68,-1369,205,-276,254,-587,12,-229,-61,-280,66,-125,412,-386,242,-516,338,-270,428,-204,2235,-294,388,-237,368,144,209,-50,397,-221,468,-183,501,-377,197,-281,24,-379,-61,-174,-341,-447,-205,-519,22,-182,318,-323,24,-84,-180,-259,-168,-612,-57,-77,-78,-45,-346,-6,-202,-113,-29,-100,85,-190,-21,-103,-176,-241,-37,-413,62,-277,52,-93,254,-162,67,-103,-37,-465,220,-208,97,-293,140,-232,-148,-151,40,-157,228,-104,366,75,88,-27,105,-284,255,-169,56,-108,4,-254,-64,-218,34,-127,403,-154,234,-215,103,-152,156,-481,105,-28,176,120,77,-49,199,-381,336,-229,229,-35,263,130,236,-24,26,-96,-169,-303,38,-92,164,-25,225,164,94,-16,381,-292,152,129,98,19,264,-350,312,-45,200,-93,405,-418,117,-55,229,17,494,226,186,-55,56,-72,-13,-96,-307,-139,-73,-73,5,-101,766,-604,335,82,416,-174,887,-28,115,-81,4,-142,-217,-429,-17,-157,62,-42,319,37,122,-37,108,-96,178,-316,72,-21,229,69,141,-46,108,-102,260,-535,106,-109,185,-33,174,143,495,106,108,-62,68,-123,-92,-265,4,-93,58,-65,177,-14,306,208,98,17,211,-176,222,5,202,203,127,53,377,-80,190,-272,185,-113,435,142,118,-3,85,-67,95,-225],[433091,357949,66,-5,-66,5],[458069,325109,52,-50,195,66,323,327,367,105,246,-46,225,444,171,147,661,120,219,173,515,151,363,-44,213,-93,146,-111,300,-464,273,-182,782,-150,369,-219,495,-43,832,54,738,-252,803,-117,374,-218,747,-1035,17,-90,-19,-83,-315,-169,-91,-148,-9,-157,155,-351,2,-101,-69,-161,-213,-204,-17,-94,215,-428,61,-398,159,-124,318,-123,219,-290,410,43,327,-173,365,-1135,663,-794,237,-70,235,9,109,148,750,180,361,-321,49,-198,-136,-341,136,-376,101,-609,336,-161,83,-198,26,-341,415,-320,64,-190,415,-589,523,-207,385,-383,55,-86,-104,-225,0,-113,60,-107,507,-327,77,-116,12,-193,-211,-322,271,-761,2,-307,-149,-359,12,-113,280,-204,-348,-422,11,-93,120,-146,-60,-482,60,-161],[458091,325022,-38,-317,104,-150,566,-116,399,-207,190,-164,93,-181,-20,-155,-149,-222,-34,-132,106,-376,-106,-140,374,-550,419,-149,118,-195,44,-477,-68,-220,-472,-909,198,-379,-255,-571,259,-355,101,-71,578,-101,261,-255,144,-402,325,-2965,65,-245,243,-185,351,-949,393,-658,616,-599,195,-82,254,-29,117,-78,149,-186,93,-225,-52,-194,200,-138,333,-76,18,-270,-106,-354,-166,-261,-270,-180,-9,-99,59,-62,282,-75,7,-151,-80,-185,-258,-346],[663892,373474,-689,-180,-263,20,-367,256,-391,180,-556,21,-200,82,-634,558,-2245,670,-260,178,-249,396,-76,41,-855,273,-620,69,-472,347,-497,264,-664,115,-269,176,-557,172,-957,-26,-420,186,-261,604,-257,340,-670,1219,-280,378,-319,265,-613,364,-173,52,-717,545,-384,159,-436,47,-1781,552,-680,295,-391,94,-308,261,-196,95,-671,176,-809,554,-892,1140,-1035,663,-234,244,-571,1170,-253,327,-942,655,-81,182,-68,792,-515,580,-82,316,-239,229,-194,104,-479,68,-278,187,-293,108,-385,592,-303,281,-384,195,-895,282,-360,210,-534,603,-404,217,-484,69,-257,228,-342,104,-413,311,-217,108,-210,17,-608,-92,-551,155,-306,-80,-398,73,-273,192,-396,560,108,276,36,465,-71,699,-653,341,-103,168,-47,212,-124,178,-176,127,-205,60,-855,0,-202,81,-513,767,-486,172,-370,201,-74,314,-102,122,-469,313,-76,128,-28,387,-178,327,-717,695,-285,829,-27,229,179,579,-36,212,-308,512,-86,667,-340,576,-61,185,-32,423,-95,89,-830,363,-473,109,-216,124,-204,410,-373,379,-135,211,-206,614,-443,414,-109,133,-80,212,-115,457,-425,1037,74,75,-49,147,-60,909,-84,167,-735,934,-195,162,-2236,1243,-870,284,-1342,226,-225,-83,-135,-210,-96,-354,-280,28,-810,390,-215,533,-127,145,-530,445,-189,83],[663882,335477,-816,-554,-156,-413,-49,-444,-894,-31,-345,-146,-1073,-920,-84,-168,68,-361,-279,-133,-341,-605,-233,-310,-177,-169,-275,-155,-273,-366,-202,-100,-427,68,-195,-28,-484,-476,-416,-260,-1337,-484,-201,-115,-236,-7,-62,-95,62,-172,-100,-333,-525,-370,17,-197,-69,0,118,-218,-40,-206,-214,-396,-152,-403,-1130,-1707,-164,-87,78,-152,-146,-230,68,-226,-57,-346,-65,-146,-199,-112,-103,-122,-161,-401,-372,-183,-146,35,-274,-60,-127,100,-620,-274,-24,259,-147,73,-166,-49,-173,-242,-588,-314,-441,-856,-185,-186,-602,-398,-258,-270,-569,-1101,-414,-543,-149,-291,-536,-265,-573,-483,-426,-114,-232,-125,-1270,-886,-534,-483,-248,-94],[616041,312044,327,-867,302,-517,237,-280,827,-440,188,-205,119,-235,38,-683,-61,-29,-39,-251,62,-204,-204,-205,142,-342,-74,-68,342,-378,-63,-547,137,-1198,-180,-920,-26,-353,430,-748,779,-486,366,-49,276,-125,552,0,472,-83,1168,-532,2122,-599,465,-50,843,35,2229,657,400,55,514,182,859,0,375,136,416,-136,245,38,717,389,359,445,188,152,663,136,156,281,303,262,651,394,492,381,402,184,594,186,201,223,532,187,181,32,689,-233,997,-146,725,-180,391,-21,247,61,583,314,408,589,177,491,235,18,54,73,201,340,200,530,61,345,-32,146,77,166,-121,169,63,343,122,270,267,358,241,596,176,220,-175,363,-21,184,217,362,48,531,819,1230,621,582,261,337,148,384,31,195,-285,313,-18,147,-4,1299,38,227,102,159],[447861,314639,219,-6,160,-62,291,-553,1136,-267,458,-59,211,-78,168,-291,184,-97,562,-164,134,99,398,-321,83,-23,30,234,92,117,362,99],[589093,371240,-168,57,-421,427,-417,139,-431,65,-447,-43,-276,-236,-705,-377,-843,-35,-859,171,-911,319,-377,261,-74,111,-749,518,-594,167,-173,278,-188,160,-998,575,-5022,1102,-283,284,-269,101,-562,412,-463,537,-191,77,-378,37,-223,131,-327,-32,-204,225,-167,85,-244,29,-1809,-134,-270,46,-589,370,-417,100,-2153,34,-376,197,-617,147,-668,625,-444,155,-1011,217,-97,151,-421,109,-293,400,-452,130,-505,16,-361,-96,-187,87,-1985,-181,-442,-141,-917,-92,-236,-83,-159,70,-254,28,-141,182,-526,108,-360,193,-365,97,-667,80,-539,0,-381,300,-824,252,-708,-74,-671,-218,-92,-158,-893,-177,-266,-335,-371,-104,-130,-240,-468,-413,-1504,-820,-428,-424,-100,-357,-163,-311,10,-211,153,-138,58,-136,-43,-383,-168,-404,-300,-241,-601,-342,-244,105,-273,18,-842,-115,-497,-176,-503,-81,-604,-192,-289,-43,-1123,0,-176,-95,-218,-42,-221,19,-459,185,-99,68,-204,349,-480,52,-672,-142,-636,-249,-388,-264],[443539,322410,49,-306,152,-296,109,-391,481,-410,643,-216,337,-260,85,-324,102,-150,341,-279,51,-126,-51,-321,135,-276,40,-222,98,-154,203,-130,-203,-143,-122,-177,-16,-130,136,-481,-386,-370,-55,-120,-36,-981],[442685,327313,474,-374,137,-303,186,-204,-108,-150,335,-266,305,116,62,-344,304,-942,206,-325,301,-247,404,-176,1369,-154,207,11,286,184,125,-41,65,-104,-6,-242,42,-107,451,-646,261,-117,80,-94,-117,-177,22,-276,164,-571,2,-242,-145,-822,160,-129,704,-269,570,-524,188,-63,28,-275,63,-146,-376,-649,-27,-155,434,-602,38,-614,62,-127,421,-454,341,-137,177,-304,268,-106,654,-688,331,-162,614,-432,236,-297,185,-543,-376,-195,-170,-16,-385,140,-167,-72],[416113,344795,795,-256,226,26,561,353,44,249,64,49,146,-71,472,-399,144,-22,409,83,176,-136,528,46,190,-130,-74,-75,510,-619,247,-200,702,-368,57,-77,-9,-275,144,-181,323,81,527,268,152,8,46,-7,-25,-234,52,-173,119,-67,137,45,109,161,-58,182,35,224,107,190,148,80,240,-54,100,-72,42,-107,341,-108,38,-127,-25,-181,-74,-161,-109,-71,-419,-96,-117,-127,18,-187,332,-230,391,-117,-54,-92,19,-660,-140,-189,10,-89,336,-168,74,-385,126,-159,215,-46,478,348,117,-98,150,-380,285,-186,68,-93,51,-238,-48,-220,-137,-179,-219,-115,126,-144,-51,-129,236,-164,309,-46,165,86,176,397,274,54,354,-61,539,-198,259,-223,-64,-170,-337,-295,7,-161,273,-249,3,-194,-351,-284,348,-204,149,67,163,-118,234,-291,482,-278,139,-132,236,-444,393,-300,53,-183,416,-35,170,97,203,-35,547,-388,100,72,79,173,136,150,215,37,502,-180,958,-698,200,-48,233,46,333,194,153,34,279,-205,137,62,168,-131,217,61,76,-225,364,-46,0,75,62,0,-64,-158,34,-81,110,-30,322,11,282,183,111,-226,89,-32,86,59,227,-155,40,-87,-29,-37,228,-21,105,57,36,175,244,-84,245,-162,336,-375,75,0,65,169,62,28,72,-54,14,-376,54,-108,169,56,70,-25,233,-515,74,0,0,136,208,-50,56,-165,10,-393,176,-221,181,-11,89,105,-99,127,288,73,161,-185,134,-252,198,-127,80,21,78,94,170,22,809,-273,0,-62,-219,32,-76,-22,-46,-78,234,-80,163,-218,267,-100,87,-86,-136,0,273,-267,139,-233,80,-51,122,66,198,-460,-31,-519,269,-88,127,-370,381,-91,86,-144,93,-333,187,-322,-108,-144,-137,-607,-95,-83,-353,-1085,23,-374,166,-340,562,-697,70,-201,-144,-364,283,-555,173,-588,207,-212,-4,-264,-104,-445,137,-857,309,-295,101,-356,485,-510,116,-382,195,-280,98,-1193,166,-505,-30,-208,-222,-183,-51,-91,3,-132,200,-453,555,-383,643,-208,106,-97,23,-130,218,-145,306,-376,605,-301,188,-40,179,-231,127,-42,96,129,166,92,363,52,123,-53,418,-402,292,-150,181,-16,348,143,580,-273,866,119,330,-164,348,-98,373,-741],[452376,313277,315,58,673,-80,1040,-267,265,64],[452376,313277],[454631,313052,114,22,187,-109,324,-40,64,-47,-29,-362,205,-410,171,-74,116,-19,155,125,230,-76,497,-273,209,-167,191,112,182,45,185,-15,475,-235,116,95,585,-141,127,-52,102,-125,108,-19,801,-73,213,-70,127,114,319,5,198,-119,262,-240,87,-142,92,-43,641,-166,835,-108,318,-195,267,-279,525,-317,642,-154,402,-482,441,-181,246,6,284,179,1837,596,2022,-20,217,24,369,171,1089,-143,454,-14,926,68,302,-183,113,-21,97,49,76,178,62,39,1125,398,198,-14,87,-142,66,-323],[489832,339478,-287,253,-261,531,-408,532,-119,576,-99,200,57,374,-267,409,-670,589,-354,222,-466,151,-155,141,-199,34,-168,-64,-235,124,-2118,-90,-245,-55,-165,-152,-358,30,-478,-142,-443,68,-94,-37,-174,-264,-149,-81,-173,-4,-984,181,-171,76,-329,333,-835,280,-1901,80,-296,125,-196,-84,-573,286,-14,449,-166,84,-220,-17,-216,-84,-437,-357,-548,-116,-578,-297,-281,-445,-92,-477,-583,-860,259,-389,239,-64,209,-286,66,-196,-16,-294,168,-342,487,-544,171,-355,-96,-67,226,-890,-64,-104,-277,-100,-767,-828,-400,-134,-631,-69,-202,7,-261,96,-141,-34,-274,-205,-342,143,-278,-211,-463,-64,-246,6,-172,58,-101,-128,32,-145,-136,-80,-349,-364,112,-325,-5,-136,-175,85,-182,-68,-432,273,-449,13,-445,-87,-182,-537,12,-78,156,-75,224,-333,316,-139,261,-277,858,-379,24,-187,-114,-174,28,-84,262,-230,557,-170,65,-122,71,-21,104,58,145,-4,599,-401,177,-69,-1,-131,182,-157,256,-129,425,-88,1230,-516,161,-230,388,-84,240,-235,195,-314,129,-122,337,-110,511,-416,581,-244,297,-50,276,-116,240,69,170,-143,337,-96,80,-41,199,-296,962,-448,529,-474,125,-79,242,-47,175,-124,231,-375,143,-143,0,-205,199,-307,-234,-307,-783,-301,-180,-136,2,-146,100,-151,-20,-61,-346,-72,-292,-383,-4,-108,237,0,49,-185,216,-127,75,-115,291,208,137,-13,138,-191,310,-212,645,75,280,-273,39,-111,-39,-268,23,-224,112,-570,-61,-335,168,-274,235,-683,278,-446,-117,-420,49,-96,-59,-140,59,-685,199,-130,342,-416,-228,-338,166,-140,-101,-164,6,-436,59,-89,386,-96,188,-33,207,54,140,-322,139,-108,171,-41,288,-252,88,-158,210,0,100,-310,272,-103,109,-302,181,-142,363,-179,488,-390,24,-116,-161,-133,-1209,-535,-168,-207,138,-320,-591,-355,-98,42,-75,119,-546,119,-488,358,-863,200,-213,-12,-335,-190,-153,-156,-134,-365,-164,-2,-412,200,-315,42,-207,-75,-173,137,-926,130,-402,-52,-288,-159,-268,-203,-622,-332,-314,-225,-254,-271,-104,-291,-357,-439,123,-349,24,-242,-62,-217,-178,-93,-443,-578,-43,-195,-108,-162,-265,-227,111,-255,-194,-746,-252,-165,-181,-325,-125,-29],[463384,409000,481,17,1818,331,1649,-136,547,-100,1015,-354,779,-378,183,-107,345,-473],[432883,409753,-53,-281,221,-338,515,-548,161,-327,106,-109,182,-42,343,62,106,-23,202,-169],[428223,409207,-126,-25,-250,-186,-607,134,-247,8,-921,-142,-61,54,-79,294,-1014,321,-333,35,-312,140,467,872,248,207,276,117,1181,217,504,-27,130,37,765,613,287,156,228,27,205,-64,389,-222,267,-51,545,39,245,-90,286,94,558,-17,249,205,484,828,234,221,789,307,220,324,84,59,337,76,-84,211],[450693,413996,42,-94,173,-68,49,-71,64,-398,466,-341,197,-89,435,-77,639,-293,1129,-100,653,-173,477,0,308,-211,193,-64,175,-335,145,-154,415,-62,444,-273,382,8,99,-42,98,-382,220,-89,400,-39,70,-250,96,-89,661,-215,340,-233,139,-41,386,95,128,-57,383,-335,61,69,0,123,-65,105,223,83,391,-492,98,108,237,96,139,-43,277,-229,410,204,515,-279,1015,-273],[470201,407800,317,-174,61,-70,27,-291,175,-102,-168,-322,77,-68,297,-36,290,53,176,-123,112,-272,378,-34,-142,-375,6,-121,136,-159,342,-229,-84,-109,21,-221,411,286,177,-101,-88,-366,391,-307,-5,-97,500,5,-19,-158,-61,-79,-287,-194,541,-150,80,-110,-205,-224,191,-58,377,46,115,-125,-102,-172,-29,-203,50,17,104,-89,85,-167,791,-75,-78,-82,-186,-62,-135,-142,599,-813,516,240,241,-23,205,-217,294,61,122,-61,307,299,117,6,47,-267,70,-130,475,-100,63,-372,118,-196,299,88,106,-16,286,-89,227,-173,213,131,491,-145,54,49,31,412,107,47,341,-152,403,233,156,9,61,-279,75,-117,540,-256,173,-34,44,-41,-14,-135,324,124,359,12,242,-162,67,-163,204,126,239,63,241,-205,489,66,164,-66,197,112,212,-44,211,-137,106,-3,388,135,530,489,199,141,137,0,251,-244,112,-51,369,85,41,-254,739,-192,77,-136,888,-168,339,-211,428,-396,39,-100,-105,-211,2,-87,321,-442,0,-335,136,-278,-134,-225,34,-83,464,-370,15,-108,-247,-419,-132,-99,349,-122,99,-113,36,-213,177,-193,27,-110,-273,-205,0,-69,161,-70,81,-94,31,-285,-63,-159,-281,-208,-65,-114,182,-184,797,-79,376,-184,1245,-62,698,-240,333,-196,205,-254],[457556,377272,478,674,338,343,453,144,408,23,110,119,-6,267,-262,337,67,143,555,164,266,239,881,438,285,388,164,114,409,97,276,174,376,103,103,191,112,81,248,-22,141,-88,225,-253,246,-88,929,391,259,73,817,103,410,136,240,29,1714,-74,310,204,671,-76,495,76,194,-85,134,-199,156,-399,130,-196,141,-102,685,-67,211,-63,398,-186,-62,0,648,-484,572,-121,152,-83,302,-291,173,-87,340,-64,199,-141,299,-69,195,-100,132,41,415,-246,520,16,188,144,541,172,489,82,1011,645,536,693,-41,162,-127,185,-154,556],[663901,346468,-192,236,-262,28,-1123,-92,-1039,-272,-718,-347,-1300,-26,-1409,-452,-219,73,-234,-8,-501,-87,-315,-115,-114,32,-193,247,-442,69,-889,-353,-450,-63,-1273,155,-2452,-310,-254,-124,66,-177,-133,-77,-1866,-166,-752,-260,-463,-71,-1712,0,-340,-205,-108,-13,-1002,-11,-623,-146,-881,-54,-335,-117,-478,62,-264,-114,-2083,-172,-319,93,-294,-143,-459,0,-454,-74,-478,74,-373,-73,-1037,73,-375,137,-376,0,-1349,273,-277,24,-978,-84,-734,190,-214,-47,-655,-429,-795,-343,-592,-352,-358,-86,-490,-245,-275,-11,-438,169,-1958,310,-2098,-81,-576,-182,-517,-26,-508,36,-474,117,-417,221,-369,-136,-471,2,-806,196,-544,425,-179,59,-1099,149,-919,10,-403,120,-1539,267,-1034,455,-289,194,-232,239,-167,304,-182,77,-141,245,-596,212,-166,362,-461,209,-119,2,-672,302,-95,82,-195,706,-352,590,124,682,-62,376,31,126,173,283,179,570,58,414,314,423,-105,90,32,285,-436,535,161,89,4,96,-106,140,-6,97,68,427,144,96,451,37,192,90,80,178,-46,514,46,205,324,445,86,313,110,192,368,422,62,209,-131,610,-451,627,-26,267,205,239,0,233,66,237,-3,99,-63,73,65,225,-8,162,-143,685,-194,307,-334,290,-585,170,442,359,-31,295,31,121,242,127,89,387,175,242,-192,974,-177,293,-22,336,-144,225,-176,85,75,137,-145,286,58,490,217,806,-79,269,160,279,56,234,-267,856,-74,137,-138,69,137,136,0,75,-193,13,-149,123,59,208,-401,816,-244,56,-623,492,-224,-138,-53,52,-152,22,-615,546,-245,443,-34,172,-683,484,-245,307,-106,221,83,292,-42,101,-652,718,-69,211,-239,102,-207,233,-209,10,-96,207,0,205,-210,62,-112,447,-152,200,-151,88,-70,289,-70,106,-202,168,-308,375,239,593,-33,403,-247,382,-88,346,-241,302,-342,656,-256,174,-570,849,-83,575,-181,490,-433,398,-133,331,-1110,856,-114,197],[662346,400436,-1301,92,-2261,-371,-425,66,-432,213,-210,-53,-384,193,-407,111,-439,432,-606,310,-347,243,-1056,235,-225,-19,-361,-193,-523,-37,-796,126,-2326,121,-1088,-293,-708,-22,-154,-95,-611,-891,-357,-228,-1185,-418,-376,-233,-197,-35,-564,78,-549,-49,-98,-183,-485,-201,-306,-189,-234,-225,-68,-136,-103,-521,-117,-133,-297,-196,-202,-221,-517,-157,-136,-205,-205,0,-508,-259,-358,-263,-737,-345,-395,-95,-405,-547,-352,-136,-346,-236,-268,-116,-5,-188,222,-422,403,-381,209,-286,0,-227,-78,-292,205,-387,-120,-270,-284,-212,-1260,-551,-640,-129,-108,-115,-184,-849],[476332,306824,300,-614,145,-171,664,-281,188,-26],[434666,407978,627,-74,20,-178,129,-70,149,-231,112,-12,197,-124,621,-242,164,-459,253,-119,128,-347,-424,-379,-132,-206,11,-241,-211,75,74,-143,-236,-22,-215,-114,-342,-311,40,-132,617,-445,-155,-472,-155,-275,102,-157,270,-195,445,-443,154,-274,-184,-108,107,-177,377,-407,-95,-129,-455,-75,-138,-100,129,-288,457,-194,916,-201,1093,-464,1204,-156,508,229,212,44,309,-137,1199,211,338,0,367,-87,1386,-624,836,-608,111,-145,84,-239,236,-153,71,-268,134,64,361,-322,185,-87,258,-34,672,-700,250,-328,117,-378,138,-155,182,-82,444,-37,-70,-74,212,-118,120,-216,300,-960,122,-202,208,-143,-81,-121,37,-71,254,-144,240,-22,91,-120,361,-191,169,-227,193,-135,479,-721,171,-650,260,63,1042,-268,187,83,93,-8,0,-243,371,-124,57,-107,-87,-147,68,-102,274,-171,170,-379,334,-138,48,-67,-93,-271,19,-107,115,-107,438,-199,485,-151,969,-137,890,-8,743,-227,2108,-346,660,-234,581,-114,765,78,886,434,872,109,1357,-426,181,8,376,148,294,219,531,733,181,120,581,230,164,123,288,451,324,170,449,532,319,159,160,2,428,-128,121,18,667,293,157,171,167,379,493,635,480,227,996,301,414,183,334,264,497,496,327,212,418,179,923,205,659,484,1384,602,778,566,237,49,884,12,404,348,36,410,242,409,228,51,212,172,166,-98,171,402,117,88,205,6,14,157,547,1,341,139,397,-24,477,341,516,131,266,178,146,32,512,274,343,341],[474685,309685,686,-966,825,-870,469,-252,463,-80,160,-79,129,-250,51,-281,27,-842,61,-212,144,-152,514,-203,529,-622,233,-91,2325,-308,271,-212,128,-196,90,-218,83,-441,124,-169,229,-58,612,52,215,-104,203,-294,709,-625,118,-186,-6,-215,-249,-244,-22,-111,145,-302,285,-316,290,-821,113,-123,287,-174,392,-108],[435839,394124,542,677,323,226,91,127,-98,339,-334,255,-735,294,-373,81,-838,57,-367,73,-385,243,-301,62,-140,141,-101,32,-451,-68,-383,47,-1112,362,-665,34,-92,-64,-410,-652,-273,68,-49,-67,49,-138,-174,-174,-276,-99,-77,-218,-99,-88,-594,-250,-840,-138,-417,-132,-299,-234,-377,-521,-241,-64,-305,-341,-288,-218,-96,-123,-268,-713,-40,-271,72,-183,-88,-329,19,-224,-115,-314,-126,-28,-449,69,-635,-12,-258,-57,-236,104,-1003,-114,-405,79,-169,-53,-296,45,-157,-61,-423,-312,-593,-72,-376,-298,-254,35,-60,-35,-131,137,-115,-138,-162,-83,-177,-6,-166,90,-4,-244,-129,-95,-603,-9,-1219,-199,-221,16,-500,189,-341,0]],"borders":[[485966,299306,-362,269,-294,39],[562358,252112,574,346,512,207,47,275,-397,73,-187,262,-301,36],[562606,253311,-270,-186,113,-345,-365,-226,-8,-346,282,-96],[561513,260748,114,-12,208,-591,-88,-480,-41,-897,-309,-538,44,-171,279,-406,-308,-326,39,-619,57,-120,380,-134,170,-276,157,-40],[560774,260610,739,138],[562215,256138,576,136],[449795,410820,394,-71,111,-286,-143,-231],[450157,410232,-362,94,-125,122,-63,151,33,139,155,82],[429876,413947,1363,-818,601,-139,14,-52,-282,-241,-541,-209,272,-65],[431523,412442,197,-19,202,-173,240,-445,144,-79],[431303,412423,220,19],[433518,411936,315,-64,543,-310,142,-236,-114,-260],[432306,411726,1212,210],[449172,412618,380,9,472,278],[448207,412733,965,-115],[448215,412062,263,27,99,104,-106,115,-376,136,-82,141,194,148],[441910,412300,940,-391],[441036,411752,408,109,157,118,83,257,226,64],[446129,412231,620,-146,1466,-23],[445515,411770,399,388,215,73],[443449,412132,657,-255,443,-72],[442850,411909,235,29,364,194],[445166,412068,144,-253,205,-45],[444549,411805,243,53,267,208,107,2],[440613,411842,423,-90],[437297,411067,440,78,467,310,428,135,926,15,1055,237],[435666,411241,1631,-174],[434603,411045,638,183,425,13],[434404,411066,199,-21],[450024,412905,370,-593,-101,-211,56,-124,995,-98,524,-310,130,-142,12,-160,-343,-189],[451667,411078,-989,31],[450678,411109,-106,-321,128,-167,217,-111,193,-15],[451200,410796,1016,-652,471,-41,667,-165],[451110,410495,90,301],[454191,410173,61,-236,-88,-324,629,-314,586,-540,613,-132,18,-221,-188,-412,-263,-228,-1180,-432,-391,-245,-252,-336,-1,-426,143,-232,568,-431,108,-428,300,-183,408,-643,592,-423,2330,-1009,433,-365,200,-9],[453354,409938,561,213,276,22],[459246,402662,290,-166,275,-318,-181,-761,-122,-245,-413,-345,-223,-643,-134,-86,-699,-53],[458817,402604,429,58],[458039,400045,-1643,209],[456396,400254,-633,-315,31,-237,317,-110,1043,-83,274,-104,216,-184,524,-829,451,-347,542,-213,631,-147,274,-206,385,-603,314,-195,552,-159,379,-481,146,-109,223,-53],[463095,396205,342,-19,377,-336,348,-110],[462065,395879,347,56,683,270],[464793,395787,327,-111,123,-130,30,-164,-90,-128,-263,-152,62,-364,-189,-119,-736,-107,-317,-152,-131,-257,137,-315,328,-197,879,-351,224,-452,802,-537,47,-96,-298,-40,-587,-271],[464162,395740,631,47],[465141,391844,-607,240,-351,35],[464183,392119,-230,-167,10,-308,830,-496,126,-329,56,-284,-29,-280,-188,-499,-7,-245,389,-689],[450335,397704,340,-132,738,-728,146,-352,-115,-594,39,-145,196,-98],[448931,397184,341,63,688,358,375,99],[448493,397189,438,-5],[447746,397028,747,161],[452600,395997,530,-659,619,-79,492,-322,220,-62],[451679,395655,369,68,284,204,268,70],[457379,395698,502,-208,90,-127,-31,-424,91,-457,-45,-158,-336,-429,-64,-200,84,-151,567,-113,635,-434,716,-273,270,-230,2,-147,-309,-315,-61,-254,91,-263,674,-877,521,-1133,583,-868],[454461,394875,1403,579,1515,244],[427805,373755,206,-64,44,-172,86,-51,1229,-266],[423572,371100,2041,366,157,326,1253,1461,134,300,648,202],[431148,373711,1638,-633],[429370,373202,426,116,639,285,713,108],[433242,373222,1554,-788],[432786,373078,456,144],[440356,373182,524,-70,965,-320,387,-251,203,-403,48,-441,-82,-117,-341,-114,-168,-174,-92,-416,543,-1039,505,-145],[438094,371997,306,174,536,78,602,626,366,250,452,57],[435295,372539,647,-244,241,-25],[434796,372434,499,105],[437208,372326,498,-68,388,-261],[436183,372270,1025,56],[446289,371790,1049,-118,200,-80,123,-173],[442848,369692,218,80,365,652,1113,339,850,674,388,227,507,126],[445904,397715,154,-83,407,-437,598,-215,1007,-581],[442950,393812,737,224,193,109,168,199,-31,369,50,224,101,118,-28,554,436,778,-26,484,45,114,1062,674,247,56],[441765,394115,239,-20,691,-266,255,-17],[440992,393985,773,130],[440770,394006,222,-21],[443634,383646,-500,72,-239,105,-29,87,9,627,139,575,-92,508,48,603,-145,231,-382,136,162,202,-119,426,312,924,-48,294,-530,198,-162,123,-276,450,-36,251,-226,188,-128,292,399,411,-92,395,249,461,-82,246,-1089,550,50,356,-155,283,22,230,-222,509,-323,362,315,219,306,46],[442544,378708,-348,45,-175,219,234,321,-40,395,239,396,241,216,264,490,379,219,-67,275,335,195,161,536,-43,480,644,474,224,255,-81,316,-264,230,-156,48],[444091,383818,-457,-172],[444121,378077,-189,134,-153,330,-587,228],[443192,378769,-648,-61],[444505,377666,-141,12,-73,113,47,220,-83,97],[444255,378108,-134,-31],[446616,373757,-234,369,-154,93,-507,89,-62,164,134,298,-94,374,19,248,156,448,-39,171,-426,316,44,303,531,440,-23,94,-367,356,-529,273],[445065,377793,-560,-127],[447661,371419,62,193,-188,541,70,179,380,271,31,324,-226,211,-576,295,-234,367],[446980,373800,-364,-43],[560780,247298,403,56,365,513,164,373,705,184,666,528,110,673,97,102,543,55],[559354,249777,430,-59,272,-156,237,-950],[558472,242114,-795,135,-120,54,-16,152,533,953,35,484,-98,173,-265,194,-9,694,-139,632,242,278,62,336,280,235,-234,605,22,745,-83,768,104,309,303,351,676,474,384,91],[560293,248612,-509,249],[559784,248861,-175,-49,-33,-125,72,-148,373,-309,294,-689,306,-223,159,-20],[558071,240075,1164,436,633,143,111,159,-372,611,-275,783,-300,115],[559032,242322,-560,-208],[557624,240281,261,-185,186,-21],[557126,240192,498,89],[556469,240250,657,-58],[551868,227036,108,1459,-63,1460,35,296,311,962,952,1538,221,612,321,1330,700,830,330,1241,600,936,-77,1047,-160,219,-530,340,-88,180,40,146,430,74,1185,495,286,49],[480016,413621,-224,-97],[475678,412055,-205,2,-181,109,-282,297,-1254,131,-1072,434,-176,132,-99,229,19,524],[479792,413524,-260,34],[479532,413558,-105,-84,-132,-338,-374,-303,-28,-209,96,-333,-43,-98,-659,-209,-850,-57],[477437,411927,-1012,346,-200,18],[476225,412291,-547,-236],[465425,413950,491,-221,158,-279],[450978,413499,-954,-594],[460174,411638,-482,45,-1485,405,-696,322,-414,267,-238,285,222,209,372,121,-12,62,-885,170,-1438,422],[466229,413496,656,-652,32,-159],[466074,413450,155,46],[466917,412685,-83,10],[466834,412695,-88,-78,-51,-318,-250,-219,-234,-934,-193,-206,-197,-23],[464749,410441,-179,83,-444,395,-803,240,-1037,795,-180,48],[462106,412002,-975,-42,-517,-251,-440,-71],[465821,410917,-386,53],[465435,410970,-211,-100,-256,-422,-219,-7],[451877,409984,328,-194,-106,-110],[452099,409680,-231,28,-96,230,105,46],[455202,406604,405,-128,-135,-260,-335,-196],[455137,406020,-344,78,-80,201,80,203,409,102],[510389,245599,-600,78,-503,195,-476,492,-731,1102],[512153,246258,-678,-495,-520,-161,-566,-3],[476742,300982,572,-96,2166,-946],[465324,290957,1795,1757,626,921,789,811,297,679,747,1079,196,376,114,547,366,594,851,1888,342,424,524,309,1611,579,576,61,2584,0],[463782,389247,1358,-425],[461359,388637,666,68,888,434,869,108],[434404,411066,-41,-234,83,-318,159,-285,191,-138,428,-46,430,-164,395,-248,313,-298,115,-196,118,-619,611,-891,88,-858,-299,-425,77,-227,-424,-378,-133,-207,10,-240],[436525,405294,-210,75],[436315,405369,75,-143,-237,-22,-216,-114,-342,-311,41,-132,617,-445,-311,-748,102,-156,716,-638,154,-274,-183,-109,483,-583,-98,-129,-452,-76,-139,-99,129,-288,458,-195,916,-200,1093,-464,1203,-157],[442891,400434,365,-87,1387,-624,579,-388,369,-366,84,-239,236,-152,71,-268],[441355,400223,1198,211,338,0],[441045,400360,310,-137],[440324,400086,721,274],[446115,398373,362,-322,236,-92],[445982,398310,133,63],[446824,397972,922,-944],[446713,397959,111,13],[479573,397073,334,-130,613,-442,1681,-1561,685,-490,281,-298,222,-363,-364,-90,-527,-275,-626,-98,-337,-136,-289,-214,-184,-284,-19,-344,135,-268,244,-268,569,-430,572,-184,150,-115,355,-629,-131,-408,-93,-108,-412,-199,-1847,-255,-61,-205,-524,-253,-93,-114,24,-411,199,-285,650,-407,1450,-594,73,-229,-23,-364,485,-304,338,-316,308,-6],[479229,396841,123,24,221,208],[478469,396853,760,-12],[469416,391589,789,311,104,96,220,453,493,635,479,227,1413,485,828,760,327,212,419,179,924,205,658,484,1383,602,585,461,431,154],[448070,396399,208,-111,445,-37,-69,-75,210,-116,120,-216,300,-962,123,-201,209,-143,-83,-122,37,-71,307,-151],[449986,394196,531,-328,443,-457,398,-626,169,-650],[449877,394194,109,2],[451789,392198,1042,-267],[451527,392135,262,63],[453017,392014,94,-9,28,-63,-28,-179,371,-124,57,-107,-86,-148,340,-272,171,-379,333,-138,48,-67,-74,-379,327,-218,833,-260,847,-116,891,-7,742,-227,2107,-346,662,-234,581,-114],[452831,391931,186,83],[468987,391717,429,-128],[465140,388822,397,76,317,179,668,852,762,351,164,123,290,451,322,170,450,531,320,159,157,3],[461261,388627,98,10],[484153,386181,184,-481,1149,-1137,273,-359,320,-244,512,-34],[483411,385996,507,185,235,0],[487777,384448,966,-107],[486591,383926,512,145,674,377],[447746,397028,97,-126,114,-378,113,-125],[661746,373755,-317,96,-632,558,-2245,670,-261,177,-248,397,-429,131],[657614,375784,-87,-405,-133,-88],[657394,375291,-411,3],[656983,375294,-295,-88,-101,-103,-330,-575,-47,-224,85,-650,-54,-203,-872,-880,-355,-148,-4383,-91,-740,-195,-2103,-957,-186,-254,-46,-390,232,-1151,-136,-339,-1604,-2440,-128,-395,-30,-409,215,-793,-46,-398,-292,-715,-990,-1180,-331,-216,-1074,-240,-335,-145,-118,-121,-158,-402,-100,-67],[663207,373291,-263,21,-367,256,-500,201],[662077,373769,-331,-14],[663896,373472,-689,-181],[642661,361525,-702,134],[641959,361659,-372,-56,-353,-142,-788,-538,-84,-159,89,-777],[640451,359987,-1231,350],[639220,360337,-621,-116,-940,-448,-402,-84,-1436,-99,-187,-84,-523,-488,-809,-308,-873,-147],[633429,358563,-2176,39],[631253,358602,-212,-37,-155,-131,-42,-173,276,-562,653,-530,371,-176,-67,-161,-278,-167,-767,-205,-266,-213,8,-659,32,-123,166,-110,35,-105,-205,-879,-134,-115,-815,-110,-671,-264,-906,-589,-671,-269,-519,-464,-1041,-366],[613639,355982,-124,89,94,139,-167,99],[613442,356309,-745,-124],[617396,354138,-1349,168,-660,217,-1110,905,-345,108,-129,137,32,192,-180,120],[613655,355985,-16,-3],[622862,351406,-352,617,2,581,-69,177,-253,282,-827,351,-1025,826,-263,149,-298,120,-583,9],[619194,354518,-1204,-343,-594,-37],[625355,352274,-766,545],[624589,352819,-270,-13,-326,-247,-973,-1084,-158,-69],[626045,352194,-383,114],[625662,352308,-307,-34],[422112,373249,114,-109,6,-259,440,-136],[418964,371543,1128,213,438,210,753,567,502,530,327,186],[422858,372866,200,-221,409,-247,65,-128,-179,-558,193,-188,26,-424],[422672,372745,186,121],[448112,370419,-139,66,-89,217,-277,154,-82,275,136,288],[448772,367765,-460,154,-78,174,107,247,493,528,54,241,-196,565,56,266,126,219,-468,313],[448406,370472,-294,-53],[451108,364025,-385,209,-102,319,-230,245,-9,142,-468,397,20,160,199,82,116,553,194,361,16,187,-106,216,-391,521,-414,106,-321,236,-145,20],[449082,367779,-310,-14],[453596,359769,-215,24,-179,148,-65,163,59,206,246,365,41,200,-437,529,-72,863,-332,235,-57,120,242,127,-188,194,-69,174,-74,662,-107,251,-176,179,-253,15],[451960,364224,-560,-180,-292,-19],[457490,358110,-180,41,-123,132,-255,516,-463,533,-299,222,-271,42,-499,344,-607,180],[454793,360120,-262,-3,-935,-348],[461635,357975,-344,180,-141,309,-546,108],[460604,358572,-555,-192],[460049,358380,-636,23],[459413,358403,-322,-90],[459091,358313,-308,39],[458783,358352,-435,-247,-206,-12],[462170,357136,209,19,292,286,463,274,117,163,20,157,-75,134,-166,96,-216,18],[462814,358283,-540,-226,-639,-82],[458142,358093,-275,109],[457867,358202,-377,-92],[461777,357154,393,-18],[461070,356898,707,256],[460371,356916,699,-18],[459992,355721,28,138,-97,385,36,340,206,273,206,59],[459687,355797,305,-76],[461154,352263,-139,80,-27,157,286,391,-72,294,-792,631,-640,837,-134,381,210,277,-253,476,94,10],[460945,350858,486,137,80,121,-207,198,351,585,38,263,-151,104],[461542,352266,-388,-3],[460766,350897,179,-39],[460092,350609,674,288],[459202,350896,462,-189],[458350,348902,152,166,161,427,27,189,-122,396,51,248,106,86,266,55,3,217,208,210],[459792,350716,300,-107],[459664,350707,128,9],[457783,349109,567,-207],[456956,345502,100,75,30,214,-141,195,-69,546,-207,368,-395,308,76,162,278,263,40,436,98,114,411,68,277,159,97,690,232,9],[455007,345917,732,-244,1217,-171],[454793,343291,-185,114,-128,216,-309,823,97,131,525,98,242,269,13,296,-83,404,42,275],[454497,339374,-260,14,-227,107,-206,241,395,207,350,756,896,696,0,111,-178,287,210,372,153,728,-54,227,-154,196,-207,109],[455215,343425,-223,-1,-199,-133],[457346,335831,-69,70,3,355,-69,152,-471,282,-288,289,-285,708,-419,352,-955,1373],[454793,339412,-296,-38],[458994,334763,-297,58,-171,123,156,172,474,242,123,151,-70,221,-389,272,40,307],[458860,336309,-702,-51,-638,-390,-174,-37],[460892,331157,373,161,407,365,65,219,-160,155,65,376,-89,169,-458,335,-398,472,-335,270,-168,705,-450,524,-162,66],[459582,334974,-285,-179,-303,-32],[460724,331168,168,-11],[461556,329484,-586,59,-213,400,438,367,67,170,-58,137,-144,108,-627,110,-140,100,10,122,201,94,220,17],[470584,324945,-3011,2217,-414,398,-655,334,-460,313,-971,473,-280,238,-997,400,-1062,277],[462734,329595,-1178,-111],[471526,324552,-316,58,-624,335],[470586,324945,-2,0],[482230,303181,-309,132,-216,754,-296,352,-215,89,-1058,131,-14,5252,-107,55,-3286,1,60,4132,1524,3539,60,227,-28,212,-137,179,-555,405,-143,341,-326,241,-358,546,-145,355,-350,145,-153,150,-397,643,-345,84,-169,188,-354,152,12,219,167,433,-52,129,-195,127,-54,127,-766,714,-66,185,221,344,-72,189,-267,173,-408,461,-920,268],[472513,324855,-635,-271,-352,-32],[485310,299614,-380,104,-352,231,-339,887,-408,548,2,181,247,244,26,106,-70,210,-776,710,-203,293,-340,110],[482717,303238,-487,-57],[553568,413891,158,-135,401,-677,168,-171,488,-240,310,-79],[559101,413266,683,-49],[555093,412589,1262,55,589,172,929,101,893,328,335,21],[570102,412541,193,85,506,594,466,176,325,215,22,69,-76,44,-502,92,-294,134],[600942,413895,2057,-797,604,-335,542,-410,288,-156,348,-76],[559784,413217,8151,-334,2167,-342],[614332,413003,1341,-225,871,-284,2235,-1244,195,-162,819,-1100,110,-1056,-76,-75,426,-1037,115,-457,189,-345,444,-414,206,-614,135,-212,372,-378,204,-410,216,-124,475,-109,924,-453,93,-607,339,-577,86,-668,307,-510,39,-213,-181,-578,204,-791,108,-268,718,-695,686,-495,8844,-4873,634,-468,1075,-1166,608,-486,4113,-2292,595,-166],[612432,411563,382,10,345,132,281,233,190,314,245,106,97,352,136,210,224,83],[608603,412530,700,-128,477,-374],[604781,412121,600,11,1208,306,2014,92],[610103,412372,125,-203],[609780,412028,323,344],[610819,412245,178,-4,1029,-553,406,-125],[610228,412169,591,76],[643136,389825,237,-115,870,-880,2106,-1389,1285,-581,1471,-407,672,-330,2276,-1627,3988,-2122,675,-177],[641801,389451,259,44,774,302,302,28],[658429,382753,338,-23,1007,-384,661,-84,901,-509,975,-265,758,-684],[656716,382197,686,44,742,421,285,91],[574963,379223,-1439,452,-253,266,197,528,-25,342,-214,240,-115,299,-445,419,-411,655,-75,227,-434,125],[571749,382776,-283,-78,-438,-478,-644,-347],[570384,381873,-600,154,-1660,263,-830,420],[567294,382710,-479,-64,-963,-300],[565852,382346,-570,228],[565282,382574,-917,-23,-364,-110,-337,-186,-630,-461,-63,-136,271,-247,48,-173,-135,-343,-158,-93,-856,-114],[559784,380659,-734,197,-509,4,-538,218,-916,109],[557087,381187,-1977,-329,-636,-21,-243,-78,-1156,-671,-787,-230,-91,-158,-894,-177,-268,-335,-369,-104,-131,-240,-467,-413,-1502,-820,-299,-258,-131,-167,-263,-667,10,-211,211,-275,-43,-383,-214,-475,-1051,-575,-246,-211,-371,-59],[562141,380688,-926,177],[561215,380865,-1431,-206],[576123,379166,-677,134],[575446,379300,-483,-77],[577384,378980,-472,223,-151,2],[576761,379205,-638,-39],[578000,378676,-150,50,-150,213,-153,71],[577547,379010,-163,-30],[583718,376304,-530,227,-779,92,-341,164,-75,435,-194,308,13,219,-77,67,-1326,241,-1568,596,-346,74],[578495,378727,-495,-51],[586817,376427,-658,168,-666,421],[585493,377016,-195,-12,-155,-89,-346,-474,-174,-66,-905,-71],[592331,375147,-214,16,-1334,764,-437,318,-424,70,-535,224,-777,142,-599,266],[588011,376947,-80,-219,-133,-132,-208,-34],[587590,376562,-213,32],[587377,376594,-113,0,-221,-148,-226,-19],[595095,371898,-478,178,-29,72,106,259,-990,787,-221,899,137,299,-88,192,31,222,-46,132,-394,365,-231,49],[592892,375352,-561,-205],[546169,374330,-609,106],[545560,374436,-227,-28,-1691,-781,-578,-95],[543064,373532,-231,25],[542833,373557,-218,-9,-370,-241,-379,-70],[541866,373237,-2729,191],[596050,371239,-135,84,-188,511,-167,144,-148,20],[595412,371998,-317,-100],[603423,366371,-331,149,-206,291,-290,613,-211,273,-1059,1037,-462,566,-375,640,-297,318,-376,130,-821,118,-367,172,-656,444,-1546,380],[596426,371502,-281,-247,-95,-16],[612697,356185,-380,534,-25,267,205,239,66,470,-66,172,58,387,-145,685,-192,306,-335,291,-585,169,442,360,0,415,242,128,91,387,174,242,-192,974,-179,292,-22,337,-143,224,-176,85,74,137,-142,287,58,490,215,805,-77,270,199,390,-2,249,-202,586,-903,115],[610755,366478,-7332,-107],[609358,346357,117,23,105,114,19,738,497,378,252,452,306,85,123,683,-29,501,141,188,210,666,60,414,314,422,-105,91,31,285,-435,535,160,88,4,96,-105,140,2,311,58,213,144,97,452,37,192,90,80,177,-47,515,47,205,267,341,252,609,368,422,62,208,-130,611,-73,93],[609228,346365,130,-8],[607339,335549,-783,50,-808,279,-630,506,-249,730,80,327,309,581,22,392,-412,2529,60,447,281,471,315,340,350,302,476,209,156,142,-69,212,2468,123,-1111,1362,-366,184,-239,377,-192,52,147,210,249,106,797,119,195,110,569,574,274,82],[608444,298582,9579,9889,-24,244,85,99,-82,800,191,325,70,407,-170,525,-175,318,-126,622,-365,584,65,629,-69,185,-554,523,-257,87,-8062,1008,-333,120,-117,937,-174,717,127,739,-138,925,-22,485,74,618,-127,525,86,220,-177,159,339,440,60,167,135,795,20,815,-780,2457,-1748,4997,-146,640,-14,790,61,140,1894,2150,721,500,56,200,-25,482,177,99,622,71,88,126,-89,143,-324,203,-722,95],[608074,335582,-735,-33],[650364,295402,11592,2951,796,499,472,613,181,101,-801,665,-352,213,-59,135,170,537,646,1140,44,192,-23,605,188,1321,-80,409,-319,398,-170,397,31,436,983,3215,91,138,169,79],[608444,298582,15301,-4333,1030,-171],[644777,295704,3426,-25,1663,-263,498,-14],[640861,293866,273,97,364,622,228,258,351,157,2700,704],[635686,294975,4034,-679,1141,-430],[624775,294078,10911,897],[625756,282290,-202,113,-631,604,-280,491,-433,188,-305,375,-277,128,-1321,236,-832,328,-984,110,-780,327,-783,236,-951,840,-415,474,-1032,823,-290,313,-287,551,-288,283,-133,511,-423,853,-406,285,5,120,164,150,6,178,-269,132,-232,457,-291,90,-107,105,-109,475,-447,479,-95,204,138,742,-92,253,-582,322,-4348,4516],[628006,272252,-582,416,257,76,107,254,-31,271,-197,212,526,1053,61,416,-344,3347,-446,1653,307,2165,-49,349,-222,119],[627393,282583,-1637,-293],[633196,271173,-340,673,-250,292,-452,194,-258,213,-226,42],[631670,272587,-676,-159],[630994,272428,-167,16],[630827,272444,-1903,-309],[628924,272135,-631,201],[628293,272336,-287,-84],[633024,271234,172,-61],[631413,266254,225,197,105,399,80,1452,73,158,571,136,149,121,33,183,-299,511,-36,1247,295,498,415,78],[627536,266442,3153,-117],[626710,265977,470,128,247,308,109,29],[630980,266384,433,-130],[630689,266325,291,59],[626406,266051,304,-74],[623864,265366,103,25,218,232,1768,184,205,64,248,180],[623653,265375,211,-9],[622434,263506,217,104,-161,555,489,575,-59,272,150,125,583,238],[621238,263740,1196,-234],[617219,257997,174,36,152,167,56,176,498,3298,230,580,242,170,1206,308,546,297,619,119,91,103,36,246,169,243],[617026,258001,193,-4],[615882,252021,318,834,232,3278,93,240,210,210,29,345,-160,764,210,263,212,46],[416354,313040,4400,-2241,7833,-5852,18331,-12929,257,-87,16400,-1300],[463575,290631,1749,326],[474334,289947,-9010,1010],[476681,285335,-83,265,-630,488,-151,227,-233,600,-85,791,-554,1334,-610,907],[474335,289947,-1,0],[484328,285405,-7647,-70],[423572,371100,197,-332,3,-146,-956,-682,-4378,-3761,-539,-286],[551868,227036,4399,-6798,103,-219,6,-229,-6592,-19836,-11773,-3923],[515693,242562,62,-385,-23,-899,53,-260,150,-235,9450,-11235,200,-162,246,-75,25222,-3102],[551053,226209,151,25,664,802],[562738,252813,145,-94,-53,-164,-200,-63],[562630,252492,-34,268,142,53]],"reefs":[[518272,249050,-75,-148,-401,-185,-145,-138,621,471],[516416,250223,509,-559,37,-335,-546,894],[514777,259670,426,-71,636,-368,99,-163,-1161,602],[512730,261868,-385,159,-245,-9,-134,-150,764,0],[511072,261048,-324,-97,-222,-244,-264,-168,-71,-103,-7,-213,888,825],[509775,262625,-219,327,-122,-122,-19,-309,155,-244,205,348],[507305,261048,-137,348,-497,60,-254,342,-211,70,1099,-820],[506274,262352,186,-48,243,-302,86,-26,52,133,-15,516,-136,341,-416,-614],[506485,263035,-465,-30,-138,-105,50,-139,553,274],[505176,264133,58,247,596,473,77,264,-195,235,-267,140,-611,-260,-205,-553,74,-266,-142,-218,105,-214,168,-121,342,273]],"cities":[[42.123,38.394,"بتلیس","Bitlis",7,62811],[48.0,29.333,"حولی","Hawalli",9,164212],[64.36,31.583,"لشکرگاه","Lashkar Gah",7,201546],[43.0,36.867,"دهوک","Duhok",6,986000],[43.875,34.194,"سامرا","Samarra",7,158508],[51.594,30.659,"یاسوج","Yasuj",7,96786],[50.854,32.321,"شهرکرد","Shahrekord",6,129153],[55.406,25.371,"شارجه","Sharjah",7,1103027],[60.496,37.379,"تجن","Tejen",6,67294],[42.282,38.507,"تاتوان","Tatvan",6,73222],[43.741,37.574,"حکاری","Hakkâri",7,77699],[42.599,20.009,"بیشه","Qal at Bishah",6,88291],[46.756,23.489,"ال هیلا","Al Hillah",7,594605],[49.566,25.429,"المبرز","Al Mubarraz",7,298562],[50.012,26.52,"قطیف","Al-Qatif",7,368892],[50.158,26.291,"ظهران","Az Zahran",7,97446],[48.084,29.077,"احمدی","Al Ahmadi",7,68763],[47.658,29.337,"الجهراء","Al Jahra",7,194193],[52.821,29.801,"مرودشت","Marv Dasht",7,125000],[54.963,36.423,"شاهرود","Shahrud",7,131889],[51.647,35.317,"ورامین","Varamin",6,179603],[49.3,31.98,"مسجدسلیمان","Masjed Soleyman",6,153663],[48.8,33.92,"بروجرد","Borujerd",7,251958],[47.708,30.389,"زبیر","Az Aubayr",7,262219],[44.924,31.989,"دیوانیه","Ad Diwaniyah",6,358408],[46.177,31.418,"شطره","Ash Shatrah",6,161949],[48.85,34.32,"ملایر","Malayer",6,176573],[48.5,36.67,"زنجان","Zanjan",6,357471],[45.0,37.53,"ارومیه","Urmia",6,577307],[47.063,38.483,"اهر","Ahar",7,103639],[47.02,35.3,"سنندج","Sanandaj",6,349176],[58.82,36.22,"نیشابور","Neyshabur",6,221700],[57.32,37.47,"بجنورد","Bojnurd",7,208582],[55.73,29.47,"سیرجان","Sirjan",6,175000],[43.3,33.42,"رمادی","Ar Ramadi",7,295121],[44.29,32.779,"مسیب","Al Musayyib",8,76454],[43.847,40.789,"گیومری","Gyumri",7,148381],[44.488,40.813,"وانادزور","Vanadzor",7,101098],[46.35,40.685,"گنجه","Ganca",6,303268],[49.63,40.58,"سومقاییت","Sumqayt",7,279159],[65.738,36.658,"شبرغان","Sheberghan",7,93241],[55.011,24.976,"جبل علی","Jabal Ali",7,80000],[55.943,25.792,"راس الخیمه","Ras al Khaymah",6,160849],[56.337,25.123,"فجیره","Al Fujayrah",6,94163],[55.74,24.23,"العین","Al Ayn",6,408733],[54.365,39.512,"بلخانآباد","Balkanabat",6,110827],[64.546,39.721,"کاگان","Kogon",6,107566],[65.355,40.11,"نوایی","Navoi",6,214828],[65.8,38.87,"نخشب","Qarshi",6,386361],[43.051,39.72,"آغری","Ağrı",6,87854],[43.097,40.608,"قارص","Kars",6,77486],[43.4,38.495,"وان","Van",6,371713],[43.963,26.366,"بریده","Buraydah",6,398581],[43.495,29.62,"رفحاء","Rafha",6,64755],[47.312,24.156,"الخرج","Al Kharj",6,298428],[50.098,26.43,"دمام","Dammam",6,2054710],[45.96,28.434,"حفر الباطن","Hafar al Batin",6,249194],[49.646,27.005,"الجبیل","Al Jubayl",6,237274],[56.517,23.225,"عبری","Ibri",6,101640],[42.687,37.145,"زاخو","Zakho",6,134863],[42.45,36.376,"تلعفر","Tall Afar",6,144465],[44.024,32.615,"کربلا","Karbala",6,510692],[51.86,32.011,"شهرضا","Qomsheh",6,118301],[51.58,33.98,"کاشان","Kashan",6,250000],[51.47,32.7,"خمینیشهر","Khomeini Shahr",6,437138],[53.671,28.972,"فسا","Fasa",6,124458],[55.171,37.252,"گنبد کاووس","Gonbad-e Kavus",6,159982],[54.48,36.83,"گرگان","Gorgan",6,281023],[52.363,36.471,"آمل","Amol",6,221650],[53.1,36.55,"ساری","Sari",6,271467],[53.374,35.555,"سمنان","Semnan",6,124826],[50.968,35.802,"کرج","Karaj",6,1423000],[50.261,30.582,"بهبهان","Behbehan",6,85707],[48.47,32.38,"دزفول","Dezful",6,315482],[48.35,33.48,"خرمآباد","Khorramabad",6,375198],[46.43,33.63,"ایلام","Ilam",6,152894],[45.28,31.31,"سماوه","As Samawah",6,174978],[46.268,31.043,"ناصریه","An Nasiriyah",6,451547],[47.151,31.842,"عماره","Al Amarah",6,345007],[45.83,32.491,"کوت","Al Kut",6,321521],[50.331,35.022,"ساوه","Saveh",6,175533],[49.7,34.08,"اراک","Arak",6,503647],[45.72,36.77,"مهاباد","Mahabad",6,162434],[44.97,38.53,"خوی","Khvoy",6,202728],[46.22,37.42,"مراغه","Maragheh",6,151385],[45.431,35.561,"سلیمانیه","As Sulaymaniyah",6,723170],[44.657,33.748,"بعقوبه","Baqubah",6,299479],[60.613,35.223,"تربت جام","Torbat-e Jam",6,104578],[58.501,37.112,"قوچان","Quchan",6,145531],[60.63,25.3,"چابهار","Chabahar",6,65801],[43.777,33.348,"فلوجه","Al Fallujah",6,231819],[44.422,32.472,"حله","Al Hillah",6,594605],[48.92,39.932,"شیروان","Şirvan",6,70684],[48.851,38.754,"لنکران","Lankaran",6,60180],[64.77,35.93,"میمنه","Meymaneh",6,199795],[65.101,36.932,"اندخوی","Andkhvoy",6,71730],[45.412,39.209,"نخجوان","Naxcivan",6,94788],[49.586,25.349,"هفوف","Hofuf",6,637389],[63.072,25.992,"تربت","Turbat",6,147791],[56.734,24.362,"صحار","Suhar",6,151349],[58.183,23.68,"السیب","Seeb",6,237816],[44.007,36.181,"اربیل","Irbil",6,926000],[58.451,35.181,"کاشمر","Kashmar",6,157135],[58.362,29.108,"بم","Bam",6,99268],[57.08,30.3,"کرمان","Kerman",6,577514],[45.572,20.462,"السليل","As Sulayyil",6,24097],[57.531,22.926,"نزوی","Nizwa",6,72076],[59.535,22.576,"صور","Sur",6,71152],[50.83,28.92,"بندر بوشهر","Bandar-e Bushehr",6,169060],[48.28,30.331,"آبادان","Abadan",6,370180],[48.3,38.25,"اردبیل","Ardabil",6,414603],[50.948,34.652,"قم","Qom",6,973000],[50.0,36.27,"قزوین","Qazvin",6,464551],[47.058,34.382,"کرمانشاه","Kermanshah",6,828313],[49.63,37.3,"رشت","Rasht",5,594590],[59.22,32.88,"بیرجند","Birjand",6,324703],[57.63,36.22,"سبزوار","Sabzewar",6,226183],[61.481,31.021,"زابل","Zabol",6,233968],[60.83,29.5,"زاهدان","Zahedan",6,598887],[62.097,32.392,"فراه","Farah",6,73647],[52.97,40.023,"ترکمنباشی","Türkmenbaşy",5,68292],[64.43,39.78,"بخارا","Bukhara",5,319476],[63.58,39.11,"ترکمنآباد","Türkmenabat",5,234817],[61.833,37.6,"ماری","Mary",5,178708],[51.533,25.287,"دوحه","Doha",5,1450000],[44.392,35.472,"کرکوک","Kirkuk",5,601433],[43.143,36.347,"موصل","Mosul",5,1316000],[44.335,32.0,"نجف","Najaf",5,665552],[54.37,31.92,"یزد","Yazd",5,477905],[48.718,31.282,"اهواز","Ahvaz",5,996000],[47.812,30.515,"بصره","Basra",5,870000],[56.272,27.204,"بندرعباس","Bandar-e-Abbas",5,461499],[48.515,34.796,"همدان","Hamadan",5,528256],[46.299,38.088,"تبریز","Tabriz",5,1413000],[62.17,34.33,"هرات","Herat",5,481009],[50.583,26.236,"منامه","Manama",5,563920],[54.367,24.467,"ابوظبی","Abu Dhabi",5,603492],[58.383,37.95,"عشقآباد","Ashgabat",5,727700],[58.593,23.613,"مسقط","Muscat",5,734697],[51.698,32.702,"اصفهان","Isfahan",5,1628000],[52.568,29.632,"شیراز","Shiraz",5,1240000],[44.512,40.183,"ایروان","Yerevan",5,1102000],[49.86,40.397,"باکو","Baku",5,2122300],[65.695,31.61,"قندهار","Kandahar",5,715542],[47.976,29.372,"کویتشهر","Kuwait City",4,2063000],[59.568,36.272,"مشهد","Mashhad",4,2469000],[55.278,25.232,"شهر دبی","Dubai",3,1379000],[44.392,33.341,"بغداد","Baghdad",3,5054000],[51.422,35.674,"تهران","Tehran",3,7873000],[46.771,24.643,"ریاض","Riyadh",3,4465000]],"seas":[[51.6,27.0,"خلیج فارس",6,11],[58.2,24.6,"دریای عمان",6,11],[56.5,26.55,"تنگه هرمز",8,9],[50.8,38.7,"دریای خزر",5,11],[60.5,22.6,"دریای عرب",5,11],[48.2,29.9,"اروندرود",9,8]],"countries":[[54.0,32.4,"ایران",5],[44.0,32.5,"عراق",5],[45.0,24.5,"عربستان سعودی",5],[47.6,29.4,"کویت",7],[51.2,25.3,"قطر",7],[50.55,26.05,"بحرین",8],[54.3,23.9,"امارات",6],[57.5,22.3,"عمان",5],[64.0,30.0,"پاکستان",5],[58.8,39.0,"ترکمنستان",5],[48.0,40.2,"آذربایجان",6],[63.5,33.5,"افغانستان",5]]};
;

/* ==== skin/local-map.js ==== */
/* local-map.js — نقشهٔ آفلاین باکیفیت (بدون اینترنت و بدون کاشی).
 * داده: Natural Earth (دامنهٔ عمومی) در local-map-data.js — ساحل با جزئیات بالا برای ناحیهٔ خلیج فارس/دریای عمان/ایران،
 * عمق دریا (سایه‌روشن)، دریاچه، رود، مرز، شهرها با نام فارسی، شبکهٔ مختصات، مقیاس و قطب‌نما.
 * روی هر نقشهٔ Leaflet به‌صورت یک بوم (canvas) زیر نشانگرها کشیده می‌شود؛ نشانگر بویه را برنامهٔ اصلی با دادهٔ GPS می‌گذارد. */
(function () {
  'use strict';
  if (!window.L || !window.SAYRA_MAP) return;
  var D = window.SAYRA_MAP, SC = D.S || 1e4, R = D.region;
  var TAU = Math.PI * 2;

  /* ---------- رمزگشایی تنبل ---------- */
  function dec(rings) {
    var out = [];
    for (var i = 0; i < rings.length; i++) {
      var r = rings[i], n = r.length >> 1, a = new Float64Array(n * 2), x = 0, y = 0;
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (var j = 0; j < n; j++) {
        if (j === 0) { x = r[0]; y = r[1]; } else { x += r[j * 2]; y += r[j * 2 + 1]; }
        var lo = x / SC, la = y / SC; a[j * 2] = lo; a[j * 2 + 1] = la;
        if (lo < x0) x0 = lo; if (lo > x1) x1 = lo; if (la < y0) y0 = la; if (la > y1) y1 = la;
      }
      out.push({ p: a, b: [x0, y0, x1, y1] });
    }
    return out;
  }
  var G = null;
  function geo() {
    if (G) return G;
    G = { world: dec(D.world), land: D.land.map(dec), lakes: dec(D.lakes), rivers: dec(D.rivers), borders: dec(D.borders), reefs: dec(D.reefs || []),
      bathy: D.bathy.map(function (b) { return { d: b.d, r: dec(b.r) }; }) };
    return G;
  }

  /* ---------- رنگ‌ها ---------- */
  function pal(light) {
    return light ? {
      sea0: '#cfe5f4', sea1: '#bcd9ee', bathy: ['#d8ecf8', '#c9e2f3', '#b9d6ee', '#aacbe7', '#9bbfdf', '#8db3d6', '#80a6cc'],
      land: '#f3efe6', landEdge: '#9c8f7a', shelf: 'rgba(255,255,255,.55)', lake: '#bcd9ee', river: 'rgba(80,140,190,.7)',
      border: 'rgba(120,100,80,.65)', grat: 'rgba(30,60,100,.16)', gratTxt: 'rgba(30,50,80,.65)', txt: '#1e293b', halo: 'rgba(255,255,255,.9)',
      sea: '#3a6d96', dot: '#0f4c81', reef: 'rgba(60,150,170,.45)'
    } : {
      sea0: '#08182b', sea1: '#050f1c', bathy: ['#123c61', '#10345a', '#0d2c4b', '#0b2540', '#091f35', '#081a2d', '#061625'],
      land: '#2c4764', landEdge: 'rgba(150,208,255,.8)', shelf: 'rgba(70,160,235,.13)', lake: '#0f3150', river: 'rgba(90,170,240,.55)',
      border: 'rgba(160,190,230,.45)', grat: 'rgba(125,190,255,.12)', gratTxt: 'rgba(160,210,255,.6)', txt: '#e2efff', halo: 'rgba(6,16,30,.92)',
      sea: '#6aa6d8', dot: '#7dd3fc', reef: 'rgba(80,200,210,.4)'
    };
  }

  /* ---------- لایهٔ بوم ---------- */
  var Base = L.Layer.extend({
    onAdd: function (map) {
      this._map = map;
      var c = this._cv = document.createElement('canvas');
      c.className = 'sxm-cv'; c.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:0';
      map.getContainer().insertBefore(c, map.getContainer().firstChild);
      this._raf = 0;
      map.on('move zoom resize viewreset moveend zoomend', this._q, this);
      map.on('zoomanim', this._za, this);
      var self = this;
      this._mo = new MutationObserver(function () { self._q(); });
      this._mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-bs-theme'] });
      this._q();
    },
    onRemove: function () {
      this._map.off('move zoom resize viewreset moveend zoomend', this._q, this); this._map.off('zoomanim', this._za, this);
      if (this._mo) this._mo.disconnect(); if (this._cv.parentNode) this._cv.parentNode.removeChild(this._cv);
    },
    _za: function (e) { this._view = { z: e.zoom, c: e.center }; this._q(); },
    _q: function () { var s = this; if (s._raf) return; s._raf = requestAnimationFrame(function () { s._raf = 0; s.draw(); }); },
    draw: function () {
      var map = this._map; if (!map || !map._loaded) return;
      var cv = this._cv, size = map.getSize(), dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      if (!size.x || !size.y) return;
      var W = Math.round(size.x * dpr), H = Math.round(size.y * dpr);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      var ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var v = this._view; this._view = null;
      var z = v ? v.z : map.getZoom(), ctr = v ? v.c : map.getCenter();
      var light = document.documentElement.getAttribute('data-bs-theme') === 'light';
      var P = pal(light), g = geo();
      var sc = 256 * Math.pow(2, z), cx = (ctr.lng + 180) / 360 * sc, sn = Math.sin(ctr.lat * Math.PI / 180);
      var cy = (0.5 - Math.log((1 + sn) / (1 - sn)) / (4 * Math.PI)) * sc;
      var ox = cx - size.x / 2, oy = cy - size.y / 2;
      function X(lo) { return (lo + 180) / 360 * sc - ox; }
      function Y(la) { var s = Math.sin(la * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * sc - oy; }
      var w = size.x, h = size.y, mg = 40;

      /* دریا */
      var gr = ctx.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, P.sea0); gr.addColorStop(1, P.sea1);
      ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);

      var rx0 = X(R[0]), ry0 = Y(R[3]), rx1 = X(R[2]), ry1 = Y(R[1]);
      function ringPath(r, step) {
        var b = r.b, a = r.p;
        var px0 = X(b[0]), px1 = X(b[2]), py0 = Y(b[3]), py1 = Y(b[1]);
        if (px1 < -mg || px0 > w + mg || py1 < -mg || py0 > h + mg) return false;
        var n = a.length >> 1, lx = 0, ly = 0, first = true;
        for (var i = 0; i < n; i++) {
          var x = X(a[i * 2]), y = Y(a[i * 2 + 1]);
          if (first) { ctx.moveTo(x, y); lx = x; ly = y; first = false; continue; }
          if (i < n - 1 && Math.abs(x - lx) + Math.abs(y - ly) < step) continue;
          ctx.lineTo(x, y); lx = x; ly = y;
        }
        ctx.closePath(); return true;
      }
      function polyPass(rings, step) { var any = false; ctx.beginPath(); for (var i = 0; i < rings.length; i++) if (ringPath(rings[i], step)) any = true; return any; }
      function linePass(rings, step) {
        ctx.beginPath();
        for (var i = 0; i < rings.length; i++) {
          var r = rings[i], b = r.b, a = r.p;
          if (X(b[2]) < -mg || X(b[0]) > w + mg || Y(b[1]) < -mg || Y(b[3]) > h + mg) continue;
          var n = a.length >> 1, lx = 0, ly = 0;
          for (var j = 0; j < n; j++) {
            var x = X(a[j * 2]), y = Y(a[j * 2 + 1]);
            if (j === 0) { ctx.moveTo(x, y); lx = x; ly = y; continue; }
            if (j < n - 1 && Math.abs(x - lx) + Math.abs(y - ly) < step) continue;
            ctx.lineTo(x, y); lx = x; ly = y;
          }
        }
      }
      var lod = z <= 6 ? 0 : z <= 8 ? 1 : 2, step = lod === 2 ? 0.45 : 0.8;

      /* --- داخل ناحیه: عمق دریا + ساحل با جزئیات --- */
      ctx.save(); ctx.beginPath(); ctx.rect(rx0, ry0, rx1 - rx0, ry1 - ry0); ctx.clip();
      for (var bi = 0; bi < g.bathy.length; bi++) {
        if (!g.bathy[bi].r.length) continue;
        ctx.fillStyle = P.bathy[Math.min(bi, P.bathy.length - 1)];
        if (polyPass(g.bathy[bi].r, 1.2)) ctx.fill('evenodd');
      }
      var land = g.land[lod];
      // درخشش فلات قاره کنار ساحل
      if (polyPass(land, step)) { ctx.lineJoin = 'round'; ctx.strokeStyle = P.shelf; ctx.lineWidth = Math.min(14, 3 + z * 1.1); ctx.stroke(); }
      ctx.fillStyle = P.land; polyPass(land, step); ctx.fill('evenodd');
      if (g.lakes.length) { ctx.fillStyle = P.lake; if (polyPass(g.lakes, step)) { ctx.fill('evenodd'); ctx.strokeStyle = P.landEdge; ctx.lineWidth = .8; ctx.stroke(); } }
      if (z >= 6 && g.rivers.length) { linePass(g.rivers, 1.2); ctx.strokeStyle = P.river; ctx.lineWidth = z >= 8 ? 1.3 : .8; ctx.lineJoin = 'round'; ctx.stroke(); }
      if (g.borders.length) { linePass(g.borders, 1.2); ctx.strokeStyle = P.border; ctx.lineWidth = 1; ctx.setLineDash([5, 3]); ctx.stroke(); ctx.setLineDash([]); }
      polyPass(land, step); ctx.strokeStyle = P.landEdge; ctx.lineWidth = z >= 8 ? 1.4 : 1; ctx.lineJoin = 'round'; ctx.stroke();
      if (z >= 8 && g.reefs.length) { ctx.fillStyle = P.reef; if (polyPass(g.reefs, step)) ctx.fill('evenodd'); }
      ctx.restore();

      /* --- بیرون ناحیه: خشکی ساده --- */
      ctx.save(); ctx.beginPath(); ctx.rect(-5, -5, w + 10, h + 10); ctx.rect(rx0, ry0, rx1 - rx0, ry1 - ry0); ctx.clip('evenodd');
      ctx.fillStyle = P.land; if (polyPass(g.world, 0.8)) { ctx.fill('evenodd'); ctx.strokeStyle = P.landEdge; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.restore();

      /* --- شبکهٔ مختصات --- */
      var steps = [20, 10, 5, 2, 1, .5, .25, .1, .05, .02, .01], gs = steps[steps.length - 1];
      for (var si = 0; si < steps.length; si++) { if (steps[si] * sc / 360 >= 95) gs = steps[si]; else break; }
      var lo0 = (ox) / sc * 360 - 180, lo1 = (ox + w) / sc * 360 - 180;
      function lat(py) { var n = Math.PI - TAU * (py + oy) / sc; return 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))); }
      var la1 = lat(0), la0 = lat(h);
      ctx.lineWidth = 1; ctx.strokeStyle = P.grat; ctx.beginPath();
      var ln, lt;
      for (ln = Math.ceil(lo0 / gs) * gs; ln <= lo1; ln += gs) { var gx = Math.round(X(ln)) + .5; ctx.moveTo(gx, 0); ctx.lineTo(gx, h); }
      for (lt = Math.ceil(la0 / gs) * gs; lt <= la1; lt += gs) { var gy = Math.round(Y(lt)) + .5; ctx.moveTo(0, gy); ctx.lineTo(w, gy); }
      ctx.stroke();
      ctx.font = '600 10px ui-monospace,Menlo,Consolas,monospace'; ctx.fillStyle = P.gratTxt; ctx.textBaseline = 'top'; ctx.direction = 'ltr';
      var dp = gs >= 1 ? 0 : gs >= .5 ? 1 : 2;
      for (ln = Math.ceil(lo0 / gs) * gs; ln <= lo1; ln += gs) { ctx.textAlign = 'left'; ctx.fillText(Math.abs(ln).toFixed(dp) + '°' + (ln < 0 ? 'W' : 'E'), X(ln) + 3, h - 14); }
      ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      for (lt = Math.ceil(la0 / gs) * gs; lt <= la1; lt += gs) { ctx.fillText(Math.abs(lt).toFixed(dp) + '°' + (lt < 0 ? 'S' : 'N'), 4, Y(lt) - 2); }

      /* --- نام‌ها --- */
      ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      function label(txt, x, y, size, color, weight, italic) {
        if (x < -20 || x > w + 20 || y < -10 || y > h + 10) return;
        ctx.font = (italic ? 'italic ' : '') + (weight || 700) + ' ' + size + 'px Vazirmatn,Tahoma,sans-serif';
        ctx.lineWidth = 3.2; ctx.strokeStyle = P.halo; ctx.strokeText(txt, x, y); ctx.fillStyle = color; ctx.fillText(txt, x, y);
      }
      var i2;
      for (i2 = 0; i2 < D.countries.length; i2++) { var cc = D.countries[i2]; if (z >= cc[3] - 0 && z <= 8) label(cc[2], X(cc[0]), Y(cc[1]), 13 + Math.min(4, z - 5), P.gratTxt, 800); }
      for (i2 = 0; i2 < D.seas.length; i2++) { var se = D.seas[i2]; if (z >= se[3] && z <= se[4]) label(se[2], X(se[0]), Y(se[1]), 12 + Math.min(4, z - 5), P.sea, 600, true); }
      var placed = [];
      for (i2 = 0; i2 < D.cities.length; i2++) {
        var ct = D.cities[i2], big = ct[5] > 1500000;
        if (z < Math.min(ct[4], big ? 5 : 7)) continue;
        if (z < 7 && ct[5] < 400000) continue;
        var px = X(ct[0]), py = Y(ct[1]); if (px < 0 || px > w || py < 0 || py > h) continue;
        var clash = false; for (var k = 0; k < placed.length; k++) if (Math.abs(placed[k][0] - px) < 54 && Math.abs(placed[k][1] - py) < 16) { clash = true; break; }
        if (clash) continue; placed.push([px, py]);
        ctx.beginPath(); ctx.arc(px, py, big ? 3.6 : 2.6, 0, TAU); ctx.fillStyle = P.dot; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = P.halo; ctx.stroke();
        label(ct[2], px, py - 11, big ? 12.5 : 11, P.txt, big ? 800 : 600);
      }
    }
  });

  /* ---------- ابزارهای کنار نقشه ---------- */
  var css = document.createElement('style');
  css.textContent =
    '.leaflet-container{background:#0a1c33!important}html[data-bs-theme=light] .leaflet-container{background:#cfe5f4!important}' +
    '.sxm-tag{position:absolute;z-index:500;left:50%;transform:translateX(-50%);top:10px;padding:4px 10px;border-radius:999px;font-size:.66rem;color:#7dd3fc;letter-spacing:.3px;pointer-events:none;' +
      'background:rgba(8,20,36,.7);border:1px solid rgba(56,189,248,.3);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);direction:ltr}' +
    'html[data-bs-theme=light] .sxm-tag{color:#0f4c81;background:rgba(255,255,255,.8);border-color:rgba(15,76,129,.25)}' +
    '.sxm-compass{position:absolute;z-index:500;right:12px;bottom:34px;width:44px;height:44px;border-radius:50%;pointer-events:none;background:radial-gradient(circle,rgba(15,42,71,.85),rgba(8,20,36,.85));border:1px solid rgba(125,190,255,.4);box-shadow:0 4px 14px rgba(0,0,0,.4)}' +
    'html[data-bs-theme=light] .sxm-compass{background:radial-gradient(circle,#fff,#e8eef6);border-color:rgba(15,76,129,.3);box-shadow:0 4px 14px rgba(15,23,42,.18)}' +
    '.sxm-compass b{position:absolute;left:50%;top:4px;transform:translateX(-50%);font:800 .62rem/1 system-ui;color:#f87171}' +
    '.sxm-compass i{position:absolute;left:50%;top:50%;width:0;height:0;margin:-14px 0 0 -4px;border-left:4px solid transparent;border-right:4px solid transparent;border-bottom:14px solid #f87171;filter:drop-shadow(0 0 4px rgba(248,113,113,.6))}' +
    '.sxm-compass i::after{content:"";position:absolute;left:-4px;top:14px;border-left:4px solid transparent;border-right:4px solid transparent;border-top:14px solid #7dd3fc}' +
    '.leaflet-control-scale-line{background:rgba(8,20,36,.72)!important;color:#cfe8ff!important;border:1px solid rgba(125,190,255,.5)!important;border-top:0!important;font-size:.62rem!important;border-radius:0 0 6px 6px;text-shadow:none!important}' +
    'html[data-bs-theme=light] .leaflet-control-scale-line{background:rgba(255,255,255,.85)!important;color:#1e293b!important;border-color:rgba(15,76,129,.5)!important}' +
    /* نشانگر بویه: حلقهٔ ضربان */
    '.custom-buoy-icon .buoy-marker-circle{position:relative}' +
    '.custom-buoy-icon.active .buoy-marker-circle::after{content:"";position:absolute;inset:-6px;border-radius:50%;border:2px solid currentColor;border-color:rgba(56,189,248,.8);animation:sxmPulse 2s ease-out infinite}' +
    '@keyframes sxmPulse{0%{transform:scale(.7);opacity:.9}100%{transform:scale(1.9);opacity:0}}';
  document.head.appendChild(css);

  function setup(map) {
    try {
      if (map.__sxm) return; map.__sxm = true;
      var base = new Base(); base.addTo(map);
      try { map.setMaxZoom(12); map.setMinZoom(3); } catch (e) {}
      L.control.scale({ metric: true, imperial: false, position: 'bottomleft', maxWidth: 110 }).addTo(map);
      var c = map.getContainer();
      if (!c.querySelector('.sxm-tag')) {
        var t = document.createElement('div'); t.className = 'sxm-tag'; t.innerHTML = '<i class="fa-solid fa-satellite-dish"></i> OFFLINE MAP · GNSS';
        var cp = document.createElement('div'); cp.className = 'sxm-compass'; cp.innerHTML = '<b>N</b><i></i>';
        c.appendChild(t); c.appendChild(cp);
      }
    } catch (e) { try { console.warn('local-map', e); } catch (x) {} }
  }
  L.Map.addInitHook(function () { var m = this; m.whenReady(function () { setTimeout(function () { setup(m); }, 0); }); });
  if (document.fonts && document.fonts.load) { try { document.fonts.load('700 12px Vazirmatn'); } catch (e) {} }
})();
;

/* ==== skin/local-fan.js ==== */
/* local-fan.js — کنترل فن (PWM) در صفحهٔ اصلی (اول کارت «کنترل بویه») و در تنظیمات بویه.
 * خودکار: فقط از شروع ارسال پیامک تلمتری تا پایانش (سرعت: نوار یا انتخاب خودکار بویه).
 * دستی: روشن دائم با سطح کم/متوسط/زیاد تا وقتی خاموش کنید. فرمان‌ها مستقیم به ESP32 می‌روند (بدون پیامک). */
(function () {
  'use strict';
  var T = {
    fa: { title: 'فن', auto: 'خودکار', manual: 'دستی', autoSel: 'انتخاب خودکار سرعت توسط بویه', autoNote: 'خودکار: فن فقط از شروع ارسال پیامک تلمتری تا پایانش کار می‌کند. اگر «انتخاب خودکار» روشن باشد، سرعت از دمای داخلی بویه تعیین می‌شود: تا ۳۵°C حدود ۴۰٪ و از ۶۰°C به بعد ۱۰۰٪.',
      speed: 'سرعت', autoNote0: 'فقط هنگام ارسال تلمتری', on2: 'روشن کردن فن', off2: 'خاموش کردن فن', low: 'کم', mid: 'متوسط', high: 'زیاد', on: 'روشن', off: 'خاموش', manNote: 'در حالت دستی فن دائم روشن می‌ماند تا خاموشش کنید.', fail: 'فرمان فن اجرا نشد', nopin: 'پایهٔ فن در فریمور تنظیم نشده است' },
    en: { title: 'Fan', auto: 'Auto', manual: 'Manual', autoSel: 'Let the buoy pick the speed', autoNote: 'In auto mode the fan runs only from the start of telemetry SMS sending until it finishes.',
      speed: 'Speed', autoNote0: 'Only while sending telemetry', on2: 'Turn fan on', off2: 'Turn fan off', low: 'Low', mid: 'Medium', high: 'High', on: 'On', off: 'Off', manNote: 'In manual mode the fan stays on until you switch it off.', fail: 'Fan command failed', nopin: 'Fan pin not set in firmware' },
    ar: { title: 'المروحة', auto: 'تلقائي', manual: 'يدوي', autoSel: 'دع العوامة تختار السرعة', autoNote: 'في الوضع التلقائي تعمل المروحة من بدء إرسال رسالة القياس حتى انتهائه.',
      speed: 'السرعة', autoNote0: 'فقط أثناء إرسال القياس', on2: 'تشغيل المروحة', off2: 'إيقاف المروحة', low: 'منخفض', mid: 'متوسط', high: 'عالٍ', on: 'تشغيل', off: 'إيقاف', manNote: 'في الوضع اليدوي تبقى المروحة تعمل حتى تطفئها.', fail: 'فشل أمر المروحة', nopin: 'لم يتم تعيين طرف المروحة' }
  };
  function tr() { try { return T[currentLang()] || T.fa; } catch (e) { return T.fa; } }
  var S = { m: 0, a: 1, p: 70, l: 2, on: 0 }, boxes = [], busy = 0, tmr = null;

  function html(t) {
    return '<div class="sx-fan">' +
      '<div class="sxf-top"><div class="sxf-rotorwrap"><i class="fa-solid fa-fan sxf-rotor"></i><span class="sxf-air"><i></i><i></i><i></i></span></div>' +
        '<div class="sxf-read"><div class="sxf-title">' + t.title + '</div><div class="sxf-pct" data-f="bigpct">—</div><div class="sxf-state" data-f="state"></div></div>' +
        '<div class="sxf-seg"><button type="button" data-m="0">' + t.auto + '</button><button type="button" data-m="1">' + t.manual + '</button><span class="sxf-thumb"></span></div></div>' +
      '<div class="sx-fan-auto">' +
        '<label class="sxf-pill"><input type="checkbox" data-f="autosel"><span class="sxf-sw"></span><span>' + t.autoSel + '</span></label>' +
        '<div class="sxf-slide"><input type="range" min="0" max="100" step="5" data-f="range"><div class="sxf-ticks"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div></div>' +
        '<div class="sx-fan-note">' + t.autoNote + '</div></div>' +
      '<div class="sx-fan-man">' +
        '<div class="sxf-levels"><button type="button" data-l="1"><span class="sxf-bars"><i></i><i></i><i></i></span>' + t.low + '</button><button type="button" data-l="2"><span class="sxf-bars"><i></i><i></i><i></i></span>' + t.mid + '</button><button type="button" data-l="3"><span class="sxf-bars"><i></i><i></i><i></i></span>' + t.high + '</button></div>' +
        '<button type="button" class="sxf-power" data-f="power"><i class="fa-solid fa-power-off"></i><span data-f="onlbl"></span></button>' +
        '<div class="sx-fan-note">' + t.manNote + '</div></div></div>';
  }
  function send(form) {
    busy++;
    return window.__esp.cmd(Object.assign({ kind: 'fan' }, form)).then(function (r) {
      busy--; if (!r.ok || !r.json || !r.json.ok) { try { sxToast(tr().fail, 'err'); } catch (e) {} }
      return refresh(true);
    }, function () { busy--; });
  }
  function render() {
    var t = tr(), lvl = { 1: t.low, 2: t.mid, 3: t.high }, lp = { 1: 35, 2: 65, 3: 100 };
    boxes.forEach(function (b) {
      var q = function (x) { return b.querySelector(x); };
      var run = S.m === 1 && !!S.on, pct = run ? lp[S.l] : (S.a ? null : S.p);
      b.querySelectorAll('[data-m]').forEach(function (x) { x.classList.toggle('active', +x.getAttribute('data-m') === S.m); });
      q('.sxf-seg').setAttribute('data-pos', S.m);
      b.querySelectorAll('[data-l]').forEach(function (x) { var l = +x.getAttribute('data-l'); x.classList.toggle('active', l === S.l); x.setAttribute('data-n', l); });
      q('.sx-fan-auto').style.display = S.m === 0 ? '' : 'none';
      q('.sx-fan-man').style.display = S.m === 1 ? '' : 'none';
      q('[data-f=autosel]').checked = !!S.a;
      var r = q('[data-f=range]'); if (document.activeElement !== r) r.value = S.p; r.disabled = !!S.a;
      r.style.setProperty('--v', (S.a ? 0 : r.value) + '%'); q('.sxf-slide').classList.toggle('off', !!S.a);
      var big = run ? lvl[S.l] : (S.m === 1 ? t.off : (S.a ? t.auto : S.p + '٪'));
      q('[data-f=bigpct]').textContent = big;
      q('[data-f=state]').textContent = run ? t.on + ' · ' + lp[S.l] + '٪' : (S.m === 1 ? t.off : t.autoNote0);
      q('[data-f=onlbl]').textContent = S.on ? t.off2 : t.on2;
      q('[data-f=power]').classList.toggle('on', !!S.on);
      var rot = q('.sxf-rotor'), wrap = q('.sxf-rotorwrap');
      rot.style.setProperty('--d', (run ? (2.4 - lp[S.l] * 0.02) : 6) + 's'); wrap.classList.toggle('run', run);
    });
  }
  function refresh(force) {
    var sh = document.getElementById('app-shell'); if (!sh || sh.offsetParent === null) return Promise.resolve();   // قبل از ورود درخواست نفرست
    if (busy && !force) return Promise.resolve();
    return window.__esp.state(force).then(function (s) {
      var f = s && s.set && s.set.fan; if (!f) return;
      S = { m: f.m, a: f.a, p: f.p, l: f.l, on: f.on }; render();
    });
  }
  function wire(b) {
    b.addEventListener('click', function (e) {
      var m = e.target.closest('[data-m]'), l = e.target.closest('[data-l]'), pw = e.target.closest('[data-f=power]');
      if (pw) { send({ mode: 1, on: S.on ? 0 : 1 }); return; }
      if (m) send({ mode: m.getAttribute('data-m') });
      else if (l) send({ mode: 1, level: l.getAttribute('data-l') });
    });
    b.addEventListener('change', function (e) {
      var f = e.target.getAttribute('data-f');
      if (f === 'autosel') send({ mode: 0, auto: e.target.checked ? 1 : 0 });
      else if (f === 'range') send({ mode: 0, auto: 0, pct: e.target.value });

    });
    b.querySelector('[data-f=range]').addEventListener('input', function (e) { e.target.style.setProperty('--v', e.target.value + '%'); b.querySelector('[data-f=bigpct]').textContent = e.target.value + '٪'; });
  }
  function make(cls) { var d = document.createElement('div'); d.className = cls; d.innerHTML = html(tr()); wire(d); boxes.push(d); return d; }

  var WT = { fa: ['بخش آفلاین / وای‌فای', 'وای‌فای و داشبورد آفلاین خاموش شود؟ بویه به چرخهٔ عادی (ارسال سر وقت + خواب) برمی‌گردد و ارتباط شما قطع می‌شود.', 'وای‌فای خاموش شد. برای روشن کردن دوباره پیامک فعال‌ساز بفرستید.'],
    en: ['Offline / Wi-Fi', 'Turn off Wi-Fi and the offline dashboard? The buoy returns to its normal cycle and you will be disconnected.', 'Wi-Fi is off. Send the activation SMS to turn it on again.'],
    ar: ['وضع عدم الاتصال / واي فاي', 'إيقاف الواي فاي واللوحة المحلية؟ تعود العوامة للدورة العادية وينقطع اتصالك.', 'تم إيقاف الواي فاي. أرسل رسالة التفعيل لتشغيله مجددًا.'] };
  function mountWifi() {
    var d = document.getElementById('displayToggle'), row = d && d.closest('label');
    if (!row || document.getElementById('wifiToggle')) return;
    var w = WT[(function () { try { return currentLang(); } catch (e) { return 'fa'; } })()] || WT.fa;
    var n = document.createElement('label'); n.className = 'sx-ctl-row';
    n.innerHTML = '<i class="fa-solid fa-wifi sx-ctl-ico text-success"></i><span class="visually-hidden">' + w[0] + '</span>' +
      '<span class="form-check form-switch"><input checked class="form-check-input" id="wifiToggle" type="checkbox"></span>';
    row.parentNode.insertBefore(n, row.nextSibling);
    var cb = n.querySelector('input');
    cb.addEventListener('click', function (e) {
      e.preventDefault();
      sxAsk(w[1], function () {
        window.__esp.cmd({ kind: 'wifi', on: 0 }).then(function () {
          cb.checked = false; try { sxToast(w[2], 'ok'); } catch (x) {}
          window.__espLink = false; try { window.dispatchEvent(new Event('esp-link')); } catch (x) {}
        });
      });
    });
  }
  function mount() {
    if (!window.__esp) return;
    mountWifi();
    var rd = document.getElementById('sec-recent-data');
    if (rd && !document.querySelector('.sx-fan-main')) rd.appendChild(make('sx-fan-wrap sx-fan-main'));
    [].forEach.call(document.querySelectorAll('#sec-buoy-settings .sx-fan-wrap'), function (e) { e.parentNode.removeChild(e); });   // فن فقط در صفحهٔ اول است
    render(); refresh(true);
    clearInterval(tmr); tmr = setInterval(function () { if (!document.hidden) refresh(); }, 4000);
  }
  var css = document.createElement('style');
  css.textContent =
    '.sx-fan-wrap{border-radius:18px;padding:14px;background:radial-gradient(120% 140% at 0% 0%,rgba(56,189,248,.16),rgba(15,23,42,.0) 55%),linear-gradient(160deg,#16233b,#0f1a2e);border:1px solid rgba(56,189,248,.35);box-shadow:0 8px 28px rgba(2,132,199,.14),inset 0 1px 0 rgba(255,255,255,.05);margin-top:12px}' +
    '.sx-fan{display:flex;flex-direction:column;gap:12px}.sxf-top{display:flex;align-items:center;gap:12px;flex-wrap:wrap}' +
    '.sxf-rotorwrap{position:relative;width:68px;height:68px;flex:0 0 68px;display:flex;align-items:center;justify-content:center;border-radius:50%;background:radial-gradient(circle,rgba(56,189,248,.22),rgba(56,189,248,.03) 70%);border:1px solid rgba(56,189,248,.3)}' +
    '.sxf-rotor{font-size:2.3rem;color:#38bdf8;animation:sxfspin var(--d,6s) linear infinite;animation-play-state:paused;filter:drop-shadow(0 0 8px rgba(56,189,248,.55))}.sxf-rotorwrap.run .sxf-rotor{animation-play-state:running}' +
    '@keyframes sxfspin{to{transform:rotate(360deg)}}' +
    '.sxf-air{position:absolute;inset:-6px;pointer-events:none;opacity:0;transition:opacity .4s}.sxf-rotorwrap.run .sxf-air{opacity:1}.sxf-air i{position:absolute;left:50%;top:50%;width:80px;height:80px;margin:-40px;border-radius:50%;border:2px solid rgba(56,189,248,.5);animation:sxfair 1.8s ease-out infinite}.sxf-air i:nth-child(2){animation-delay:.6s}.sxf-air i:nth-child(3){animation-delay:1.2s}' +
    '@keyframes sxfair{from{transform:scale(.55);opacity:.8}to{transform:scale(1.25);opacity:0}}' +
    '.sxf-read{flex:1;min-width:110px}.sxf-title{font-size:.72rem;color:#94a3b8;letter-spacing:.3px}.sxf-pct{font-size:1.9rem;font-weight:800;line-height:1.15;background:linear-gradient(90deg,#38bdf8,#22d3ee);-webkit-background-clip:text;background-clip:text;color:transparent;transition:.2s}.sxf-state{font-size:.7rem;color:#94a3b8}' +
    '.sxf-seg{position:relative;display:flex;background:rgba(2,6,23,.55);border:1px solid rgba(148,163,184,.25);border-radius:12px;padding:3px;min-width:170px}.sxf-seg button{position:relative;z-index:1;flex:1;border:0;background:transparent;color:#94a3b8;font-size:.8rem;padding:6px 10px;border-radius:9px;cursor:pointer;transition:color .2s}.sxf-seg button.active{color:#06202e;font-weight:700}' +
    '.sxf-thumb{position:absolute;top:3px;bottom:3px;width:calc(50% - 3px);border-radius:9px;background:linear-gradient(135deg,#38bdf8,#22d3ee);box-shadow:0 2px 10px rgba(34,211,238,.4);transition:inset-inline-start .25s cubic-bezier(.4,1.3,.5,1);inset-inline-start:3px}.sxf-seg[data-pos="1"] .sxf-thumb{inset-inline-start:calc(50%)}' +
    '.sxf-pill{display:flex;align-items:center;gap:10px;margin:0;cursor:pointer;font-size:.82rem}.sxf-pill input{display:none}.sxf-sw{position:relative;width:42px;height:24px;border-radius:12px;background:#334155;transition:.25s;flex:0 0 42px}.sxf-sw:after{content:"";position:absolute;top:3px;inset-inline-start:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:.25s}.sxf-pill input:checked+.sxf-sw{background:#22d3ee}.sxf-pill input:checked+.sxf-sw:after{inset-inline-start:21px}' +
    '.sxf-slide{margin-top:10px;transition:opacity .25s}.sxf-slide.off{opacity:.4}.sxf-slide input{-webkit-appearance:none;appearance:none;width:100%;height:12px;border-radius:8px;outline:none;margin:0;background:linear-gradient(90deg,#38bdf8,#22d3ee) 0/var(--v,0%) 100% no-repeat,#1e293b;border:1px solid rgba(148,163,184,.25)}' +
    '.sxf-slide input::-webkit-slider-thumb{-webkit-appearance:none;width:26px;height:26px;border-radius:50%;background:#fff;border:3px solid #22d3ee;box-shadow:0 2px 10px rgba(34,211,238,.6);cursor:pointer}.sxf-slide input::-moz-range-thumb{width:22px;height:22px;border-radius:50%;background:#fff;border:3px solid #22d3ee;cursor:pointer}' +
    '.sxf-ticks{display:flex;justify-content:space-between;font-size:.62rem;color:#64748b;margin-top:4px;direction:ltr}' +
    '.sxf-levels{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.sxf-levels button{display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 4px;border-radius:14px;border:1px solid rgba(148,163,184,.3);background:rgba(2,6,23,.4);color:#cbd5e1;font-size:.78rem;cursor:pointer;transition:.2s}.sxf-levels button.active{border-color:#22d3ee;background:rgba(34,211,238,.14);color:#e0f7ff;box-shadow:0 0 16px rgba(34,211,238,.25)}' +
    '.sxf-bars{display:flex;align-items:flex-end;gap:3px;height:18px}.sxf-bars i{width:6px;border-radius:2px;background:#475569;transition:.2s}.sxf-bars i:nth-child(1){height:7px}.sxf-bars i:nth-child(2){height:12px}.sxf-bars i:nth-child(3){height:18px}' +
    '.sxf-levels button[data-n="1"].active .sxf-bars i:nth-child(1),.sxf-levels button[data-n="2"].active .sxf-bars i:nth-child(-n+2),.sxf-levels button[data-n="3"].active .sxf-bars i{background:#22d3ee}' +
    '.sxf-power{width:100%;display:flex;align-items:center;justify-content:center;gap:8px;padding:11px;border-radius:14px;border:1px solid rgba(34,197,94,.5);background:rgba(34,197,94,.12);color:#86efac;font-weight:700;font-size:.9rem;cursor:pointer;margin-top:2px;transition:.2s}.sxf-power.on{border-color:rgba(239,68,68,.6);background:rgba(239,68,68,.14);color:#fca5a5}' +
    '.sx-fan-note{font-size:.68rem;color:#94a3b8;line-height:1.6}.sx-fan-man{display:flex;flex-direction:column;gap:10px}.sx-fan-auto{display:flex;flex-direction:column}' +
    '@media(max-width:520px){.sxf-seg{width:100%}.sxf-top{gap:10px}}' +
    /* بازهٔ تاریخ و ساعت نمودارها: همه زیر هم، یکدست و خوش‌ظاهر */
    '@media(max-width:700px){.sx-dfilter-row{display:flex!important;flex-direction:column!important;gap:10px!important}.sx-dfilter .sx-dfield{width:100%!important;max-width:none!important;flex:none!important;display:flex;flex-direction:column;gap:4px}' +
    '.sx-dfilter .sx-dfield label{font-size:.74rem;color:#94a3b8;margin:0}.sx-dfilter .form-control,.sx-dfilter .form-select{width:100%!important;height:42px;border-radius:12px;background:#0f172a;border:1px solid rgba(56,189,248,.28)}.sx-dfilter .sx-daterange{width:100%;display:flex;gap:6px}.sx-dfilter .sx-dbox{flex:1;height:42px;border-radius:12px}}';
  document.head.appendChild(css);
  window.addEventListener('esp-settings', function () { refresh(true); });
  // بعد از ورود (وقتی برنامه نمایش داده می‌شود) نصب کن
  var tries = 0, iv = setInterval(function () { tries++; if (document.getElementById('sec-recent-data') && window.__esp) { clearInterval(iv); mount(); } else if (tries > 100) clearInterval(iv); }, 300);
})();
;

/* ==== skin/local-ctl.js ==== */
/* local-ctl.js — کارت «کنترل بویه» در حالت آفلاین:
 *  - هر کلید یک LED شیشه‌ای دارد (شکل و رنگش با روشن/خاموش عوض می‌شود)
 *  - نوار کوچک تأیید زیر هر کلید: تا پر نشود فرمان هنوز تأیید نشده؛ آفلاین حدود نیم ثانیه
 *  - کلید «ارسال آنی تلمتری»
 *  - صفحهٔ «نصب و راه‌اندازی لنگرها» (فعلاً خالی؛ بعداً تکمیل می‌شود)
 *  - تأیید سریع فرمان‌ها (پرسش مکرر هر ۷۰ میلی‌ثانیه به‌جای ۱ ثانیه) */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  var FA = (function () { try { return (document.documentElement.lang || 'fa').slice(0, 2) !== 'en'; } catch (e) { return true; } })();
  var TX = FA ? { telem: 'ارسال آنی تلمتری', telemSub: 'همین الان یک تلمتری ذخیره و برای شماره‌ها پیامک می‌شود', send: 'ارسال', sending: 'در حال ارسال…', done: 'تلمتری ارسال شد', fail: 'ارسال انجام نشد', anchor: 'نصب و راه‌اندازی لنگرها', anchorSub: 'ثبت و تنظیم لنگرهای بویه', back: 'بازگشت', soon: 'به‌زودی', soonTxt: 'این بخش در به‌روزرسانی بعدی کامل می‌شود.' }
                 : { telem: 'Instant telemetry', telemSub: 'Stores one telemetry now and sends it by SMS', send: 'Send', sending: 'Sending…', done: 'Telemetry sent', fail: 'Not sent', anchor: 'Anchor installation & setup', anchorSub: 'Register and configure buoy anchors', back: 'Back', soon: 'Coming soon', soonTxt: 'This section will be completed in the next update.' };

  /* ---------------------------------------------------------------- تأیید سریع فرمان (آفلاین) */
  function fastWait() {
    if (typeof window.waitCommand !== 'function' || window.waitCommand.__fast) return;
    var origWait = window.waitCommand;
    var f = async function (cmdId, onLate) {
      var mode = window.__connMode;
      if (mode === 'online' || !mode) return origWait.apply(this, arguments);
      // v2.6: آفلاین (esp = مستقیم؛ sms = همین گوشی یا گوشی میزبان). در حالت پیامک، وضعیت فرمان فقط با تازه‌کردن داده‌ی محلی عوض می‌شود
      // (قبلاً هر ۳ ثانیه)، پس هر دور اول تازه می‌کنیم و فاصله‌ها کوتاه می‌مانند؛ مهلت همان مهلت اصلی صفحه است.
      var limit = mode === 'esp' ? 15000 : (typeof CMD_WAIT_MS === 'number' ? CMD_WAIT_MS : 60000);
      var t0 = Date.now(), step = 60, maxStep = mode === 'esp' ? 350 : 500;
      while (Date.now() - t0 < limit) {
        await new Promise(function (r) { setTimeout(r, step); });
        step = Math.min(Math.round(step * 1.4), maxStep);
        try {
          if (mode !== 'esp' && sb) { if (typeof sb.refreshCommands === 'function') await sb.refreshCommands(); else if (typeof sb.refresh === 'function') await sb.refresh(); }
          var res = await sb.from('commands').select('status, error').eq('id', cmdId).maybeSingle();
          var d = res && res.data; if (!d) continue;
          if (d.status === 'acked') return 'acked';
          if (d.status === 'rejected') return 'rejected';
          if (d.status === 'failed') return 'failed';
          if (d.status === 'expired') return d.error === 'superseded' ? 'superseded' : 'timeout';
        } catch (e) { /* دوباره */ }
      }
      try { if (onLate && typeof lateWatch === 'function') lateWatch(cmdId, onLate); } catch (e) {}
      return 'timeout';
    };
    f.__fast = true; window.waitCommand = f;
  }

  /* ---------------------------------------------------------------- LED ها */
  var LED_SVG = '<svg class="sxled" viewBox="0 0 20 28" aria-hidden="true"><path d="M3 12V7a7 7 0 0 1 14 0v5z" fill="currentColor" fill-opacity=".9"/><path d="M5.5 5.5a4.6 4.6 0 0 1 3.2-2.2" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.6" stroke-linecap="round"/><rect x="1" y="12" width="18" height="3.2" rx="1" fill="currentColor"/><rect x="5.6" y="15.2" width="1.8" height="11" fill="currentColor" fill-opacity=".75"/><rect x="12.6" y="15.2" width="1.8" height="8" fill="currentColor" fill-opacity=".75"/></svg>';
  var DEFS = {
    robotPowerSwitch: { k: 'robot', ic: 'fa-power-off', on: '#22c55e', off: '#8b1d3a' },
    rs485Toggle:      { k: 'skt',   ic: 'fa-plug', on: '#dcb555', off: '#7a6a45' },
    displayToggle:    { k: 'disp',  svg: LED_SVG, on: '#ef6262', off: '#8a3a42' },
    wifiToggle:       { k: 'wifi',  ic: 'fa-wifi', on: '#38bdf8', off: '#64748b' }
  };
  var bars = {};
  function barOf(k) { return bars[k]; }
  function mkBar(label) {
    var b = document.createElement('span'); b.className = 'sxu-bar'; b.innerHTML = '<i></i>'; label.appendChild(b); return b;
  }
  function barStart(k) {
    var b = barOf(k); if (!b) return; clearTimeout(b._t);
    b.className = 'sxu-bar'; void b.offsetWidth; b.classList.add('run'); b._t0 = Date.now();
  }
  function barDone(k, ok) {
    var b = barOf(k); if (!b || !b.classList.contains('run')) return; clearTimeout(b._t);
    var wait = Math.max(0, 260 - (Date.now() - b._t0));                       // حداقل نمایش، تا حرکت دیده شود
    b._t = setTimeout(function () {
      b.classList.remove('run'); if (ok === false) b.classList.add('err'); b.classList.add('done');
      b._t = setTimeout(function () { b.classList.add('out'); b._t = setTimeout(function () { b.className = 'sxu-bar'; }, 500); }, 520);
    }, wait);
  }
  function decorate() {
    Object.keys(DEFS).forEach(function (id) {
      var inp = $(id), d = DEFS[id]; if (!inp) return;
      var label = inp.closest('label.sx-ctl-row'); if (!label || label.getAttribute('data-sxl')) return;
      label.setAttribute('data-sxl', d.k); label.classList.add('sxl-row');
      var old = label.querySelector('.sx-ctl-ico');
      var lens = document.createElement('span'); lens.className = 'sxl' + (d.slash ? ' slash' : ''); lens.innerHTML = d.svg ? d.svg : '<i class="fa-solid ' + d.ic + '"></i>';
      if (old) old.parentNode.replaceChild(lens, old); else label.insertBefore(lens, label.firstChild);
      [].forEach.call(label.childNodes, function (n) { if (n.nodeType === 3) label.removeChild(n); });   // هیچ نوشتهٔ اضافه‌ای جلوی کلید نباشد
      var pend = label.querySelector('.sx-pend'); if (pend) pend.style.display = 'none';
      bars[d.k] = mkBar(label);
      if (pend) {                                                                   // نوار تأیید با همان وضعیت «در انتظار تأیید» برنامه
        new MutationObserver(function () {
          var on = pend.classList.contains('on');
          if (on && !bars[d.k].classList.contains('run')) barStart(d.k); else if (!on) barDone(d.k, true);
        }).observe(pend, { attributes: true, attributeFilter: ['class'] });
      }
      inp.setAttribute('data-k', d.k);
    });
  }
  var last = {}, decBound = false;
  function sync() {
    if (document.hidden) return;
    decorate();
    if (!decBound) {
      decBound = true;
      Object.keys(DEFS).forEach(function (id) {
        var el = $(id); if (el) el.addEventListener('change', function () { setTimeout(sync, 20); });
      });
    }
    Object.keys(DEFS).forEach(function (id) {
      var inp = $(id), d = DEFS[id]; if (!inp) return;
      var label = inp.closest('label.sx-ctl-row'); if (!label) return;
      var on = !!inp.checked, c = on ? d.on : d.off;
      if (last[id] === on) return;
      var first = last[id] === undefined; last[id] = on;
      label.classList.toggle('on', on); label.style.setProperty('--lc', c);
      var lens = label.querySelector('.sxl'), ic = lens && lens.querySelector('i');
      
      if (lens && !first) { lens.classList.remove('pop'); void lens.offsetWidth; lens.classList.add('pop'); }
    });
  }

  /* ---------------------------------------------------------------- ارسال آنی تلمتری */
  var telemBusy = false;
  function mountTelem() {
    var card = document.querySelector('.sx-ctl'); if (!card || card.querySelector('.sxu-telem')) return;
    var row = document.createElement('div'); row.className = 'sx-ctl-row sxu-telem'; row.setAttribute('data-sxl', 'telem'); row.style.setProperty('--lc', '#f59e0b');
    row.innerHTML = '<span class="sxl on"><i class="fa-solid fa-bolt-lightning"></i></span>' +
      '<span class="sxt-txt"><b>' + TX.telem + '</b><small>' + TX.telemSub + '</small></span>' +
      '<button type="button" class="sxt-btn"><i class="fa-solid fa-paper-plane"></i><span>' + TX.send + '</span></button>';
    card.appendChild(row); bars.telem = mkBar(row);
    row.querySelector('.sxt-btn').addEventListener('click', function () { instant(row); });
  }
  function instant(row) {
    if (telemBusy || !window.__esp) return;
    telemBusy = true; row.classList.add('busy'); row.querySelector('.sxt-btn span').textContent = TX.sending;
    barStart('telem');
    window.__esp.cmd({ kind: 'telem' }).then(function (r) {
      var stt = r && r.json && r.json.state;
      if (stt === 'cancelled' || stt === 'batched') {
        telemBusy = false; row.classList.remove('busy'); row.querySelector('.sxt-btn span').textContent = TX.send;
        barDone('telem', true); return;
      }
      var ok = r && r.ok && r.json && r.json.ok !== 0;
      barDone('telem', ok);
      if (!ok) { fin(row, false); return; }
      if (window.__connMode !== 'esp') { fin(row, true); return; }   // آنلاین/آفلاین-دور: پیامک رفت؛ پاسخ بویه از راه پیامک می‌رسد
      // فرمان تأیید شد؛ تا پایان ارسال (GPS + پیامک) LED در حال «ارسال» می‌ماند
      var t0 = Date.now(), seen = false;
      (function poll() {
        window.__esp.state(true).then(function (s) {
          var tx = s && s.st && s.st.tx;
          if (tx) seen = true;
          if ((seen && !tx) || Date.now() - t0 > 150000) fin(row, seen && !tx);
          else setTimeout(poll, 1200);
        }, function () { setTimeout(poll, 2000); });
      })();
    }, function () { barDone('telem', false); fin(row, false); });
  }
  function fin(row, ok) {
    telemBusy = false; row.classList.remove('busy'); row.querySelector('.sxt-btn span').textContent = TX.send;
    try { sxToast(ok ? TX.done : TX.fail, ok ? 'ok' : 'err'); } catch (e) {}
    if (ok) { row.classList.add('okflash'); setTimeout(function () { row.classList.remove('okflash'); }, 1600); }
  }

  /* ---------------------------------------------------------------- نصب و راه‌اندازی لنگرها */
  function mountAnchor() {
    var bs = $('sec-buoy-settings'); if (!bs || $('sec-anchor')) return;
    var sec = document.createElement('div'); sec.id = 'sec-anchor'; sec.style.display = 'none';
    sec.innerHTML = '<div class="card p-4 sxa-card"><div class="sxa-head"><button type="button" class="sxa-back"><i class="fa-solid fa-arrow-right"></i><span>' + TX.back + '</span></button>' +
      '<h4 class="mb-0"><i class="fa-solid fa-anchor me-2 text-primary"></i>' + TX.anchor + '</h4></div><hr>' +
      '<div class="sxa-empty"><div class="sxa-orb"><i class="fa-solid fa-anchor"></i><b></b><b></b></div><div class="sxa-soon">' + TX.soon + '</div><p>' + TX.soonTxt + '</p></div></div>';
    bs.parentNode.insertBefore(sec, bs.nextSibling);
    sec.querySelector('.sxa-back').addEventListener('click', function () { window.showSection('buoy-settings'); });
    var card = bs.querySelector('.card'), h = card && card.querySelector('h4');
    if (card) {
      var e = document.createElement('button'); e.type = 'button'; e.className = 'sxa-entry';
      e.innerHTML = '<span class="sxl on" style="--lc:#38bdf8"><i class="fa-solid fa-anchor"></i></span><span class="sxa-et"><b>' + TX.anchor + '</b><small>' + TX.anchorSub + '</small></span><i class="fa-solid fa-chevron-left sxa-chev"></i>';
      e.addEventListener('click', function () { window.showSection('anchor-setup'); });
      card.insertBefore(e, h ? h.nextSibling : card.firstChild);
    }
    var orig = window.showSection;
    window.showSection = function (s) {
      var a = $('sec-anchor');
      if (s === 'anchor-setup') { orig('buoy-settings'); $('sec-buoy-settings').style.display = 'none'; if (a) a.style.display = 'block'; try { window.scrollTo(0, 0); } catch (x) {} return; }
      if (a) a.style.display = 'none';
      return orig.apply(this, arguments);
    };
  }

  /* ---------------------------------------------------------------- ظاهر */
  var css = document.createElement('style');
  css.textContent = [
    '.sx-ctl{padding-bottom:6px}',
    '.sx-ctl-row.sxl-row,.sxu-telem{position:relative;padding:8px 6px!important;border-top:1px solid rgba(148,163,184,.12)!important}',
    /* لنز LED */
    '.sxl{position:relative;flex:0 0 auto;width:42px;height:42px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:1.1rem;color:var(--lc,#64748b);' +
      'background:radial-gradient(circle at 32% 26%,rgba(255,255,255,.28) 0,rgba(255,255,255,.04) 28%,transparent 40%),radial-gradient(circle at 50% 60%,color-mix(in srgb,var(--lc,#64748b) 16%,#0b1424) 0,#070d19 75%);' +
      'box-shadow:0 0 0 1px rgba(255,255,255,.10) inset,0 0 0 3px rgba(2,6,23,.55),0 5px 12px rgba(0,0,0,.5),0 -1px 0 rgba(255,255,255,.06) inset;transition:color .35s,box-shadow .35s,background .35s}',
    '.sxl::after{content:"";position:absolute;left:9px;top:5px;width:15px;height:8px;border-radius:50%;background:linear-gradient(180deg,rgba(255,255,255,.55),rgba(255,255,255,0));transform:rotate(-24deg);opacity:.55;pointer-events:none}',
    '.sxl i{filter:drop-shadow(0 0 0 transparent);transition:filter .35s;position:relative;z-index:1}',
    '.sx-ctl-row.on .sxl,.sxu-telem .sxl.on{box-shadow:0 0 0 1px color-mix(in srgb,var(--lc) 55%,transparent) inset,0 0 0 3px rgba(2,6,23,.55),0 0 20px color-mix(in srgb,var(--lc) 70%,transparent),0 0 38px color-mix(in srgb,var(--lc) 35%,transparent),0 5px 12px rgba(0,0,0,.5)}',
    '.sx-ctl-row.on .sxl i,.sxu-telem .sxl i{filter:drop-shadow(0 0 7px var(--lc))}',
    '.sxl.slash::before{content:"";position:absolute;left:8px;right:8px;top:50%;height:2.5px;border-radius:2px;background:#ef4444;transform:rotate(-42deg) scaleX(1);transition:transform .35s;z-index:2;box-shadow:0 0 6px rgba(239,68,68,.8)}',
    '.sx-ctl-row.on .sxl.slash::before{transform:rotate(-42deg) scaleX(0)}',
    '.sxl.pop{animation:sxlPop .5s ease}@keyframes sxlPop{40%{transform:scale(1.14)}}',
    '@keyframes sxlFlip{0%{transform:scale(.7) rotateY(90deg)}60%{transform:scale(1.14) rotateY(-12deg)}100%{transform:none}}',
    '.sx-ctl-row .sxl{transition:color .55s ease,box-shadow .55s ease,background .55s ease}',
    '@keyframes sxlGlow{50%{filter:brightness(1.18)}}',
    /* نوار تأیید */
    '.sxu-bar{position:absolute;right:6px;left:6px;bottom:-1px;height:3px;border-radius:3px;background:rgba(148,163,184,.14);overflow:hidden;opacity:0;transition:opacity .25s;pointer-events:none}',
    '.sxu-bar i{position:absolute;inset:0 auto 0 0;width:0;border-radius:3px;background:linear-gradient(90deg,color-mix(in srgb,var(--lc,#38bdf8) 70%,#fff 0),var(--lc,#38bdf8));box-shadow:0 0 10px var(--lc,#38bdf8);transform-origin:right}',
    'html[dir="rtl"] .sxu-bar i{inset:0 0 0 auto}',
    '.sxu-bar.run{opacity:1}.sxu-bar.run i{animation:sxbRun .9s cubic-bezier(.1,.7,.2,1) forwards}',
    '@keyframes sxbRun{from{width:0}to{width:88%}}',
    '.sxu-bar.done{opacity:1}.sxu-bar.done i{width:100%;animation:none;transition:width .16s ease-out;background:linear-gradient(90deg,#16a34a,#4ade80);box-shadow:0 0 12px #4ade80}',
    '.sxu-bar.err i{width:100%;animation:none;background:#ef4444;box-shadow:0 0 12px #ef4444}',
    '.sxu-bar.out{opacity:0;transition:opacity .45s}',
    /* ارسال آنی */
    '.sxu-telem{display:flex;align-items:center;gap:10px;margin-top:2px}',
    '.sxt-txt{flex:1;min-width:0;display:flex;flex-direction:column;line-height:1.35}.sxt-txt b{font-size:.84rem}.sxt-txt small{font-size:.66rem;opacity:.65}',
    '.sxt-btn{display:inline-flex;align-items:center;gap:7px;border:0;border-radius:999px;padding:8px 14px;font-weight:700;font-size:.78rem;color:#1b1203;cursor:pointer;white-space:nowrap;' +
      'background:linear-gradient(180deg,#fde68a,#f59e0b 60%,#d97706);box-shadow:0 6px 16px rgba(245,158,11,.45),0 1px 0 rgba(255,255,255,.7) inset,0 -2px 0 rgba(0,0,0,.18) inset;transition:transform .18s,box-shadow .2s,filter .2s}',
    '.sxt-btn:hover{transform:translateY(-1px);filter:brightness(1.06)}.sxt-btn:active{transform:translateY(1px) scale(.97)}',
    '.sxu-telem.busy .sxt-btn{pointer-events:none;filter:saturate(.7) brightness(.9)}',
    '.sxu-telem.busy .sxt-btn i{animation:sxtFly 1s ease-in-out infinite}@keyframes sxtFly{50%{transform:translate(-4px,-3px) rotate(-12deg)}}',
    '.sxu-telem.busy .sxl{animation:sxtPulse .8s ease-in-out infinite}@keyframes sxtPulse{50%{transform:scale(1.1);filter:brightness(1.4)}}',
    '.sxu-telem.okflash .sxl{--lc:#4ade80;animation:sxlFlip .6s}',
    /* ورودی «لنگرها» */
    '.sxa-entry{width:100%;display:flex;align-items:center;gap:12px;margin:2px 0 16px;padding:12px 14px;border-radius:18px;border:1px solid rgba(56,189,248,.28);cursor:pointer;color:inherit;text-align:start;' +
      'background:linear-gradient(135deg,rgba(56,189,248,.16),rgba(14,165,233,.04)),rgba(15,23,42,.35);box-shadow:0 8px 22px rgba(2,6,23,.35),0 1px 0 rgba(255,255,255,.08) inset;transition:transform .2s,box-shadow .25s,border-color .25s}',
    '.sxa-entry:hover{transform:translateY(-2px);border-color:rgba(56,189,248,.6);box-shadow:0 14px 30px rgba(2,6,23,.45),0 0 0 1px rgba(56,189,248,.25)}.sxa-entry:active{transform:scale(.985)}',
    '.sxa-et{flex:1;display:flex;flex-direction:column;line-height:1.4}.sxa-et b{font-size:.95rem}.sxa-et small{opacity:.65;font-size:.72rem}.sxa-chev{opacity:.6;transition:transform .25s}.sxa-entry:hover .sxa-chev{transform:translateX(-4px);opacity:1}',
    '.sxa-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:space-between}',
    '.sxa-back{display:inline-flex;align-items:center;gap:8px;border-radius:999px;padding:7px 14px;border:1px solid rgba(148,163,184,.3);background:rgba(148,163,184,.1);color:inherit;font-size:.8rem;cursor:pointer;transition:.2s}.sxa-back:hover{background:rgba(56,189,248,.18);border-color:rgba(56,189,248,.5)}',
    '.sxa-empty{display:flex;flex-direction:column;align-items:center;text-align:center;padding:34px 10px 26px;gap:10px}',
    '.sxa-orb{position:relative;width:92px;height:92px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:2.4rem;color:#38bdf8;background:radial-gradient(circle at 32% 26%,rgba(255,255,255,.25),transparent 40%),radial-gradient(circle,#10304f,#07121f 75%);box-shadow:0 0 0 1px rgba(125,211,252,.35) inset,0 12px 30px rgba(2,6,23,.55),0 0 36px rgba(56,189,248,.35)}',
    '.sxa-orb i{animation:sxaSway 3.6s ease-in-out infinite;filter:drop-shadow(0 0 8px rgba(56,189,248,.7))}@keyframes sxaSway{0%,100%{transform:rotate(-9deg)}50%{transform:rotate(9deg) translateY(3px)}}',
    '.sxa-orb b{position:absolute;inset:-4px;border-radius:50%;border:2px solid rgba(56,189,248,.5);animation:sxaRing 2.6s ease-out infinite}.sxa-orb b+b{animation-delay:1.3s}@keyframes sxaRing{from{transform:scale(.9);opacity:.8}to{transform:scale(1.7);opacity:0}}',
    '.sxa-soon{font-weight:800;font-size:1.1rem;background:linear-gradient(90deg,#38bdf8,#34d399);-webkit-background-clip:text;background-clip:text;color:transparent}.sxa-empty p{opacity:.65;font-size:.8rem;margin:0}',
    '@media (prefers-reduced-motion:reduce){.sxl,.sxl *,.sxu-bar i,.sxa-orb *{animation:none!important}}'
  ].join('\n');
  document.head.appendChild(css);

  window.__sxForceCtlSync = sync;
  function boot() {
    fastWait();
    var tries = 0, iv = setInterval(function () {
      tries++;
      if ($('sec-recent-data') && $('robotPowerSwitch') && window.__esp) {
        mountTelem(); mountAnchor(); sync(); setInterval(sync, 1200);
        // دکمهٔ وای‌فای در رفتار خودش (local-fan) نوار ندارد: دور فرمان را می‌پیچیم
        var oc = window.__esp.cmd;
        window.__esp.cmd = function (form) {
          var k = form && form.kind === 'wifi' ? 'wifi' : null;
          if (k) barStart(k);
          var p = oc.apply(this, arguments);
          if (k) p.then(function () { barDone(k, true); }, function () { barDone(k, false); });
          return p;
        };
        clearInterval(iv);
      } else if (tries > 160) clearInterval(iv);
    }, 250);
  }
  boot();
})();
;

/* ==== skin/local-cards.js ==== */
/* local-cards.js — کادرهای اطلاعات (باتری، GSM، GPS، ماموریت، موقعیت، نشتی، دمای داخل/بیرون):
 * المان‌های کوچک متحرک + سلسله‌مراتب بهتر نوشته‌ها. شناسه‌ها و منطق برنامهٔ اصلی دست‌نخورده می‌ماند؛
 * آیکن‌های اصلی پنهان می‌شوند و رنگشان روی المان جدید کپی می‌شود. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  var P = '۰۱۲۳۴۵۶۷۸۹', A = '٠١٢٣٤٥٦٧٨٩';
  function num(el) {
    if (!el) return NaN; var t = (el.textContent || '');
    t = t.replace(/[۰-۹]/g, function (d) { return P.indexOf(d); }).replace(/[٠-٩]/g, function (d) { return A.indexOf(d); });
    var m = t.match(/\d+(\.\d+)?/); if (!m) return NaN; var v = parseFloat(m[0]);
    return (/[-−–]/.test(t) && v > 0 && /dbm/i.test(t)) ? -v : v;
  }
  function col(el, d) {
    if (!el) return d;
    if (el.style && el.style.color) return el.style.color;
    var c = el.className || '';
    if (/text-danger|status-bad|status-err/.test(c)) return '#ef4444';
    if (/text-warning/.test(c)) return '#f59e0b';
    if (/text-success/.test(c)) return '#22c55e';
    if (/text-info|text-primary/.test(c)) return '#38bdf8';
    if (/text-secondary|text-muted/.test(c)) return '#94a3b8';
    return d;
  }

  var css = document.createElement('style');
  css.textContent = [
    /* سلسله‌مراتب نوشته‌ها */
    '.sx-top-grid .sx-box,.sx-bottom-grid .sx-box{display:flex;flex-direction:column;justify-content:space-between}',
    '.sx-top-grid .sx-box>.d-flex:first-child span.small,.sx-bottom-grid .sx-box>.d-flex:first-child span.small{white-space:nowrap;font-size:.68rem!important;font-weight:600;opacity:.85}',
    '.sx-top-grid .status-block-value{font-size:.95rem!important;margin-top:.1rem!important;font-weight:800;letter-spacing:-.2px}',
    '.sx-box .sx-row b{font-size:.86rem;font-weight:800}',
    '.sx-box .sx-sub{font-size:.66rem!important;opacity:.8}',
    '.sx-c-bat .metric-val{white-space:nowrap;font-size:1.25rem!important;font-weight:800;line-height:1;margin-top:.2rem!important}',
    '.sx-c-bat .metric-val small{font-size:.7rem!important;font-weight:700}',
    '#leak-card .metric-val{font-size:1.2rem!important;font-weight:800}',
    '#val-gps-coords{font-size:.82rem!important;font-weight:800;letter-spacing:.2px;font-variant-numeric:tabular-nums}',
    '@media (min-width:576px){.sx-top-grid .status-block-value{font-size:1.15rem!important}.sx-c-bat .metric-val{font-size:1.6rem!important}#leak-card .metric-val{font-size:1.35rem!important}#val-gps-coords{font-size:1rem!important}}',
    '.sx-bottom-grid .sx-row{font-size:.7rem!important}.sx-bottom-grid .badge{font-size:.78rem;font-weight:800;padding:.32em .6em;border-radius:9px;box-shadow:0 2px 8px rgba(0,0,0,.25)}',
    /* المان‌های متحرک: جایگزین آیکن اصلی */
    '.sxc-hide{display:none!important}',
    '.sxc-ico{position:relative;flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;width:24px;height:22px;color:var(--c,#22c55e);transition:color .5s}',
    /* سیگنال GSM */
    '.sxc-sig{display:flex;align-items:flex-end;gap:2px;height:14px}',
    '.sxc-sig i{display:block;width:3px;border-radius:2px;background:currentColor;opacity:.2;transform-origin:bottom;transition:opacity .5s,box-shadow .5s;animation:sxcRise .7s cubic-bezier(.3,1.5,.5,1) backwards}',
    '.sxc-sig i:nth-child(1){height:4px;animation-delay:.0s}.sxc-sig i:nth-child(2){height:7px;animation-delay:.08s}.sxc-sig i:nth-child(3){height:10px;animation-delay:.16s}.sxc-sig i:nth-child(4){height:14px;animation-delay:.24s}',
    '.sxc-sig i.on{opacity:1;box-shadow:0 0 8px currentColor}.sxc-sig i.top{animation:sxcRise .7s cubic-bezier(.3,1.5,.5,1) backwards,sxcBlink 1.8s ease-in-out .8s infinite}',
    '@keyframes sxcRise{from{transform:scaleY(0)}}@keyframes sxcBlink{50%{opacity:.45}}',
    /* رادار GPS */
    '.sxc-radar{width:20px;height:20px;border-radius:50%;border:1.5px solid currentColor;position:relative;box-shadow:0 0 10px color-mix(in srgb,currentColor 40%,transparent),inset 0 0 8px color-mix(in srgb,currentColor 25%,transparent);overflow:hidden}',
    '.sxc-radar::before{content:"";position:absolute;inset:0;background:conic-gradient(from 0deg,transparent 0 60%,color-mix(in srgb,currentColor 65%,transparent) 100%);animation:sxcSpin 2.4s linear infinite}',
    '.sxc-radar::after{content:"";position:absolute;inset:4px;border-radius:50%;border:1px dashed color-mix(in srgb,currentColor 55%,transparent)}',
    '.sxc-radar b{position:absolute;width:4px;height:4px;border-radius:50%;background:currentColor;box-shadow:0 0 6px currentColor;animation:sxcBlip 2.4s ease-in-out infinite}',
    '.sxc-radar b:nth-child(1){left:3px;top:4px}.sxc-radar b:nth-child(2){right:3px;top:7px;animation-delay:.8s}.sxc-radar b:nth-child(3){left:8px;bottom:2px;animation-delay:1.5s}',
    '@keyframes sxcSpin{to{transform:rotate(360deg)}}@keyframes sxcBlip{0%,100%{opacity:.25;transform:scale(.7)}40%{opacity:1;transform:scale(1.3)}}',
    /* باتری */
    '.sxc-bat{position:relative;height:9px;border-radius:6px;background:rgba(148,163,184,.18);box-shadow:inset 0 1px 2px rgba(0,0,0,.4);overflow:hidden;margin-top:4px;flex:0 0 9px}',
    '.sxc-bat i{position:absolute;inset:0 auto 0 0;width:50%;border-radius:6px;background:linear-gradient(180deg,color-mix(in srgb,var(--c) 70%,#fff),var(--c));box-shadow:0 0 10px var(--c);transition:width 1.1s cubic-bezier(.2,.9,.3,1),background .6s}',
    '.sxc-bat i::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.55) 50%,transparent 70%);transform:translateX(-120%);animation:sxcShine 2.6s ease-in-out infinite}',
    'html[dir=rtl] .sxc-bat i{inset:0 0 0 auto}html[dir=rtl] .sxc-bat i::after{animation-name:sxcShineR}',
    '@keyframes sxcShine{to{transform:translateX(120%)}}@keyframes sxcShineR{from{transform:translateX(120%)}to{transform:translateX(-120%)}}',
    '.sxc-batico{width:30px;height:15px;border:2px solid currentColor;border-radius:4px;position:relative}',
    '.sxc-batico::after{content:"";position:absolute;right:-5px;top:3px;width:3px;height:6px;border-radius:0 2px 2px 0;background:currentColor}',
    '.sxc-batico i{position:absolute;inset:2px auto 2px 2px;width:60%;border-radius:2px;background:currentColor;transition:width 1s;animation:sxcPulse 2s ease-in-out infinite}',
    'html[dir=rtl] .sxc-batico i{inset:2px 2px 2px auto}html[dir=rtl] .sxc-batico::after{right:auto;left:-5px;border-radius:2px 0 0 2px}',
    '@keyframes sxcPulse{50%{opacity:.55}}',
    /* ساعت شنی */
    '.sx-c-mis .fa-hourglass-half{animation:sxcFlip 4.5s ease-in-out infinite;transform-origin:50% 55%;filter:drop-shadow(0 0 6px rgba(59,130,246,.55))}',
    '@keyframes sxcFlip{0%,55%{transform:rotate(0)}70%,100%{transform:rotate(180deg)}}',
    /* سنجاق موقعیت */
    '.sxc-pin i{position:relative;z-index:2;animation:sxcBounce 2.2s ease-in-out infinite;filter:drop-shadow(0 0 6px currentColor)}',
    '.sxc-pin u{position:absolute;left:50%;bottom:3px;width:8px;height:8px;margin-left:-4px;border-radius:50%;border:1.5px solid currentColor;opacity:0;animation:sxcRipple 2.2s ease-out infinite;transform:scale(.4)}',
    '.sxc-pin u+u{animation-delay:.7s}',
    '@keyframes sxcBounce{0%,100%{transform:translateY(0)}35%{transform:translateY(-5px)}55%{transform:translateY(0)}}',
    '@keyframes sxcRipple{0%{opacity:.9;transform:scale(.4)}100%{opacity:0;transform:scale(3.2)}}',
    /* قطره / نشتی */
    '.sxc-drop{overflow:visible}.sxc-drop i{animation:sxcDrip 2.6s ease-in infinite;filter:drop-shadow(0 0 5px currentColor)}',
    '.sxc-drop u{position:absolute;left:50%;bottom:0;width:20px;height:6px;margin-left:-10px;border-radius:50%;border:1.5px solid currentColor;opacity:0;animation:sxcPool 2.6s ease-out infinite}',
    '.sxc-drop.bad i{animation:sxcShake .5s linear infinite}',
    '@keyframes sxcDrip{0%{transform:translateY(-6px) scale(.8);opacity:0}15%{opacity:1;transform:translateY(-3px) scale(1)}60%{transform:translateY(5px) scale(1,1.1);opacity:1}72%,100%{transform:translateY(7px) scale(.6);opacity:0}}',
    '@keyframes sxcPool{0%,62%{opacity:0;transform:scale(.2)}70%{opacity:.9}100%{opacity:0;transform:scale(1.2)}}@keyframes sxcShake{25%{transform:translateX(-2px)}75%{transform:translateX(2px)}}',
    /* دماسنج */
    '.sxc-th{width:6px;height:15px;border:1.2px solid color-mix(in srgb,#ef4444 40%,#94a3b8);border-radius:4px;position:relative;margin-bottom:6px;background:rgba(148,163,184,.14)}',
    '.sxc-th i{position:absolute;left:0;right:0;bottom:0;height:50%;border-radius:2px;background:linear-gradient(90deg,#b91c1c,#ef4444 55%,#f87171);transition:height 1.1s cubic-bezier(.2,.9,.3,1)}',
    '.sxc-th::after{content:"";position:absolute;left:50%;bottom:-6px;width:9px;height:9px;margin-left:-4.5px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fca5a5,#ef4444 50%,#b91c1c);box-shadow:0 0 5px rgba(239,68,68,.55)}',
    '.sxc-batw{width:34px}',
    /* موج دریا */
    '.sxc-wave{width:34px;height:24px;overflow:hidden;border-radius:8px}',
    '.sxc-wave{position:relative}.sxc-wave svg{position:absolute;left:0;top:7px;display:block;width:68px;height:17px;animation:sxcWave 3.2s linear infinite}.sxc-wave svg+svg{top:2px;opacity:.5;animation-duration:2.2s;animation-direction:reverse}',
    '@keyframes sxcWave{to{transform:translateX(-34px)}}',
    '.sx-top-grid .sx-box>.d-flex:first-child{gap:2px 5px;min-width:0;justify-content:flex-start!important;flex-wrap:wrap}.sx-top-grid .sx-box>.d-flex:first-child>:first-child{flex:0 0 100%;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sx-c-mis .sx-box>.d-flex:first-child{flex-wrap:nowrap;justify-content:space-between!important}.sx-c-mis .sx-box>.d-flex:first-child>:first-child{flex:1 1 auto}.sx-c-gsm #gsm-icon,.sx-c-gps #gps-icon{font-size:1.05rem!important}.sx-c-gsm .sxc-ico,.sx-c-gps .sxc-ico,.sx-c-bat .sxc-ico{margin:0!important;flex:0 0 auto}.sx-c-gsm .sxc-ico,.sx-c-gps .sxc-ico{width:20px}.sx-c-bat .battery-icon-wrap{display:inline-flex}.sx-c-bat .sxc-batw{width:32px}',
    '@media (max-width:575.98px){.sx-c-bat .metric-val{font-size:1.02rem!important}.sx-top-grid .sx-box.p-3{padding:.55rem .6rem!important}.sx-top-grid .status-block-value{font-size:.86rem!important}.sx-c-mis .status-block-value,.sx-c-mis .sx-row,.sx-c-mis .sx-sub{font-size:.62rem!important}.sx-c-mis .status-block-value{font-size:.88rem!important}.sx-bottom-grid .sx-row{font-size:.62rem!important}.sx-bottom-grid .badge{font-size:.68rem}#val-gps-coords{font-size:.7rem!important}#leak-card .metric-val{font-size:.98rem!important}.sx-c-bat .metric-val{font-size:1.1rem!important}}',
    '@media (prefers-reduced-motion:reduce){.sxc-ico *,.sx-c-mis .fa-hourglass-half{animation:none!important}}'
  ].join('\n');
  document.head.appendChild(css);

  function hideOrig(el) { if (el) el.classList.add('sxc-hide'); }
  function add(origEl, html, cls) {
    if (!origEl || origEl.__sxc) return null;
    var w = document.createElement('span'); w.className = 'sxc-ico ' + (cls || ''); w.innerHTML = html;
    origEl.parentNode.insertBefore(w, origEl); origEl.__sxc = w; hideOrig(origEl); return w;
  }
  var W = {};
  function mount() {
    if (W.done || !$('val-bat') || !$('gsm-icon')) return;
    W.done = true;
    W.sig = add($('gsm-icon'), '<span class="sxc-sig"><i></i><i></i><i></i><i></i></span>');
        W.rad = add($('gps-icon'), '<span class="sxc-radar"><b></b><b></b><b></b></span>');
    
    // عنوان کادر باتری حذف و به المان باتری تبدیل می‌شود (بدون نوار پایین)
    W.batico = null; // v4.6: آیکن باتری حذف شد
    ['val-rssi', 'val-satellites', 'val-speed'].forEach(function (id) { var r = $(id) && $(id).closest('.sx-row'); if (r) r.classList.add('sxc-hide'); });
    var mis = document.querySelector('.sx-c-mis .fa-hourglass-half'); if (mis) mis.style.fontSize = '1.25rem';
    var loc = document.querySelector('.sx-bottom-grid .fa-location-dot'); W.pin = add(loc, '<i class="fa-solid fa-location-dot"></i><u></u><u></u>', 'sxc-pin'); if (loc) { W.pinC = col(loc); }
    W.drop = add($('leak-icon'), '<i class="fa-solid fa-droplet"></i><u></u>', 'sxc-drop');
    W.th = add(document.querySelector('.sx-bottom-grid .fa-temperature-half'), '<span class="sxc-th"><i></i></span>');
    var svg = '<svg viewBox="0 0 68 17" preserveAspectRatio="none"><path d="M0 8 Q8.5 0 17 8 T34 8 T51 8 T68 8 V17 H0Z" fill="currentColor" fill-opacity=".85"/></svg>';
    W.wave = add(document.querySelector('.sx-bottom-grid .fa-water'), '<span class="sxc-wave">' + svg + svg + '</span>');
    if (W.wave) W.wave.style.setProperty('--c', '#38bdf8');
    if (W.pin) W.pin.style.setProperty('--c', '#3b82f6');
  }
  var UPREV = {};
  function upd() {
    if (document.hidden) return;
    var sec = $('sec-recent-data'); if (sec && sec.style.display === 'none') return;
    mount(); if (!W.done) return;
    try {
      var CF = window.SAYRA_LOCAL || {}, PN = (CF.pins || {}).vbat;
      // برچسب‌ها: «محفظه» و «(دریا)» حذف
      [['txt-temp-in', /\s*محفظه\s*/g], ['txt-rh-in', /\s*محفظه\s*/g], ['txt-temp-out', /\s*\(دریا\)\s*/g]].forEach(function (x) { var e = $(x[0]); if (e && x[1].test(e.textContent)) { x[1].lastIndex = 0; e.textContent = e.textContent.replace(x[1], ' ').replace(/\s+:/, ':').trim(); } });
      // سیگنال
      var r = num($('val-rssi')), n = isNaN(r) ? 0 : (r > -70 ? 4 : r > -85 ? 3 : r > -95 ? 2 : r > -105 ? 1 : 0);
      if (W.sig) { W.sig.style.setProperty('--c', col($('gsm-icon'), '#22c55e')); var bars = W.sig.querySelectorAll('i'); for (var i = 0; i < 4; i++) { bars[i].classList.toggle('on', i < n); bars[i].classList.toggle('top', i === n - 1); } }
      if (W.rad) W.rad.style.setProperty('--c', col($('gps-icon'), '#22c55e'));
      // باتری
      var soc = num($('val-soc')); if (isNaN(soc)) soc = 0; soc = Math.max(0, Math.min(100, soc));
      var bc = soc > 40 ? '#22c55e' : soc > 20 ? '#f59e0b' : '#ef4444';
      if (W.batico) { W.batico.style.setProperty('--c', bc); W.batico.firstChild.firstChild.style.width = Math.max(6, soc) + '%'; }
      var bv = num($('val-bat')), bs = $('val-bat-status');
      if (bs && !window.__sxStatusNow) { var okb = !isNaN(bv) && bv > 0, tx = okb ? 'متصل' : 'قطع'; if (bs.textContent !== tx) bs.textContent = tx; bs.style.color = okb ? '#16a34a' : '#ef4444'; bs.style.fontSize = '.86rem'; bs.style.fontWeight = '800'; }
      // نشتی
      if (W.drop) { var lk = $('val-leak-status'); var bad = !!(lk && (/(text-danger|status-bad|status-err|danger)/.test(lk.className) || (lk.style && /ef4444|239,\s*68,\s*68/i.test(lk.style.color)))); if (UPREV.bad !== bad) { UPREV.bad = bad; W.drop.classList.toggle('bad', bad); W.drop.style.setProperty('--c', bad ? '#ef4444' : col($('leak-icon'), '#38bdf8')); } }
      // دما: ارتفاع جیوه
      [[W.th, 'val-temp-in']].forEach(function (x) { if (!x[0]) return; var t = num($(x[1])); var i = x[0].querySelector('.sxc-th i'); i.style.height = isNaN(t) ? '8%' : Math.max(8, Math.min(100, (t + 5) / 60 * 100)) + '%'; });
    } catch (e) {}
  }
  // متن‌هایی که برنامه مدام دوباره می‌نویسد: همان لحظه اصلاح می‌شوند
  function fixTexts() { try { upd(); var cb = $('txt-current-buoy-display'); if (cb) { var nt = cb.textContent.replace(/بویه فعال\s*:/, 'بویه :').replace(/\s*[\(（][^\)）]*[\)）]\s*$/, '').replace(/Active buoy\s*:/i, 'Buoy :'); if (nt !== cb.textContent) cb.textContent = nt; } var sp = $('val-speed'); if (sp && /null|NaN|undefined/i.test(sp.textContent)) sp.textContent = '—'; } catch (e) {} }
  var mo = new MutationObserver(fixTexts), tries = 0;
  var iv = setInterval(function () { tries++; var ids = ['txt-current-buoy-display', 'txt-temp-in', 'txt-rh-in', 'txt-temp-out', 'val-speed']; if ($('val-speed') && $('txt-current-buoy-display')) { ids.forEach(function (i) { if ($(i)) mo.observe($(i), { childList: true, characterData: true, subtree: true }); }); clearInterval(iv); } else if (tries > 100) clearInterval(iv); }, 300);
  setInterval(upd, 1500); upd();
})();
;

/* ==== skin/local-power.js ==== */
/* local-power.js — کارت «توان باتری»: ظرفیت ثابت ۸ ولت / ۲۰۰۰۰ میلی‌آمپرساعت.
 * هیچ فرم/تنظیمی ندارد. خود بویه مصرف را از روی بیداری، وای‌فای، GPS و تک‌تک پیامک‌های ارسالی
 * (دوره‌ای، آنی، پاسخ‌ها، همگام‌سازی…) جمع می‌زند و داشبورد فقط نشان می‌دهد (st.pw).
 * فقط یک‌بار (وقتی بویه هنوز نمی‌داند) می‌پرسد باتری الان کامل شارژ است یا نه؛ بعد از آن خودش حدس می‌زند. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  var fa = (document.documentElement.lang || 'fa').indexOf('fa') === 0;
  function lang() { try { return currentLang(); } catch (e) { return 'fa'; } }
  function nf(n, d) { var l = lang(); return Number(n).toLocaleString(l === 'en' ? 'en-US' : l === 'ar' ? 'ar' : 'fa-IR', { maximumFractionDigits: d || 0, minimumFractionDigits: d || 0 }); }
  var T = {
    fa: { title: 'توان باتری', cap: 'ظرفیت', left: 'باقی‌مانده', used: 'مصرف‌شده', avg: 'میانگین مصرف', volt: 'ولتاژ تخمینی', time: 'زمان تخمینی تا خالی شدن',
      mission: 'تا پایان ماموریت', ok: 'کافی', low: 'کم', no: 'ناکافی', d: 'روز', h: 'ساعت', m: 'دقیقه', note: 'برآورد خودکار بویه: بیداری، وای‌فای، GPS و هر پیامک (دوره‌ای، آنی، پاسخ‌ها) در نظر گرفته می‌شود.',
      ask: 'باتری الان کاملاً شارژ است؟\n«بله» = شمارش از صفر شروع شود\n«خیر / بستن» = از روی ولتاژ فعلی تخمین زده شود\n(این سؤال فقط همین یک‌بار پرسیده می‌شود)', wait: 'در حال دریافت…' },
    en: { title: 'Battery power', cap: 'Capacity', left: 'Remaining', used: 'Used', avg: 'Average draw', volt: 'Est. voltage', time: 'Est. time to empty',
      mission: 'Until mission end', ok: 'Enough', low: 'Low', no: 'Not enough', d: 'd', h: 'h', m: 'min', note: 'Automatic estimate by the buoy: awake time, WiFi, GPS and every SMS sent (periodic, instant, replies).',
      ask: 'Is the battery fully charged right now?\nYes = start counting from zero\nNo / close = estimate from the current voltage\n(asked only once)', wait: 'Waiting…' }
  };
  function tr() { return T[lang()] || T.fa; }
  function dur(h) {
    var t = tr(); if (!isFinite(h) || h < 0) return '—';
    var d = Math.floor(h / 24), hh = Math.floor(h % 24), mm = Math.floor((h * 60) % 60);
    return d > 0 ? nf(d) + ' ' + t.d + ' ' + nf(hh) + ' ' + t.h : hh > 0 ? nf(hh) + ' ' + t.h + ' ' + nf(mm) + ' ' + t.m : nf(mm) + ' ' + t.m;
  }
  var built = false;
  function build() {
    var card = $('pw-card'); if (!card) return false;
    var t = tr();
    card.innerHTML =
      '<div class="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-2"><h6 class="mb-0"><i class="fa-solid fa-battery-half me-2 text-warning"></i><span>' + t.title + '</span></h6>' +
      '<span class="badge bg-secondary" id="pw-status">—</span></div>' +
      '<div class="sxp-top"><div class="sxp-big" id="sxp-pct">—</div><div class="sxp-bar"><i id="sxp-fill"></i></div></div>' +
      '<div class="sxp-grid">' +
        '<div><small>' + t.volt + '</small><b id="sxp-v">—</b></div>' +
        '<div><small>' + t.left + '</small><b id="sxp-left">—</b></div>' +
        '<div><small>' + t.used + '</small><b id="sxp-used">—</b></div>' +
        '<div><small>' + t.avg + '</small><b id="sxp-avg">—</b></div>' +
        '<div class="sxp-w"><small>' + t.time + '</small><b id="sxp-time">—</b></div>' +
        '<div class="sxp-w"><small>' + t.mission + '</small><b id="sxp-need">—</b></div>' +
      '</div>' +
      '<p class="text-muted small mt-2 mb-0">' + t.cap + ': ۸ V · ' + nf(20000) + ' mAh — ' + t.note + '</p>';
    built = true; return true;
  }
  var css = document.createElement('style');
  css.textContent = '.sxp-top{display:flex;align-items:center;gap:14px;margin:4px 0 10px}.sxp-big{font-size:1.9rem;font-weight:800;min-width:74px;line-height:1}' +
    '.sxp-bar{flex:1;height:14px;border-radius:9px;background:rgba(148,163,184,.2);box-shadow:inset 0 1px 3px rgba(0,0,0,.35);overflow:hidden;position:relative}' +
    '.sxp-bar i{position:absolute;inset:0 auto 0 0;width:0;border-radius:9px;background:linear-gradient(180deg,color-mix(in srgb,var(--c,#22c55e) 70%,#fff),var(--c,#22c55e));box-shadow:0 0 10px var(--c,#22c55e);transition:width 1.2s cubic-bezier(.2,.9,.3,1),background .6s}' +
    'html[dir=rtl] .sxp-bar i{inset:0 0 0 auto}' +
    '.sxp-bar i::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.55) 50%,transparent 70%);animation:sxpShine 2.8s ease-in-out infinite}' +
    '@keyframes sxpShine{from{transform:translateX(-120%)}to{transform:translateX(120%)}}html[dir=rtl] .sxp-bar i::after{animation-direction:reverse}' +
    '.sxp-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.sxp-grid>div{padding:8px 10px;border-radius:12px;background:rgba(148,163,184,.1);border:1px solid rgba(148,163,184,.18);display:flex;flex-direction:column;gap:2px;min-width:0}' +
    '.sxp-grid small{font-size:.68rem;opacity:.75}.sxp-grid b{font-size:.92rem;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sxp-w{grid-column:span 2}' +
    '@media (max-width:575.98px){.sxp-grid{grid-template-columns:repeat(2,1fr)}.sxp-w{grid-column:span 2}}' +
    'html[data-bs-theme=light] .sxp-grid>div{background:linear-gradient(180deg,#fff,#edf3fa);border-color:#b9c7da;box-shadow:0 1px 0 #fff inset,0 2px 5px rgba(15,23,42,.08)}' +
    'html[data-bs-theme=light] .sxp-bar{background:#cfd9e7}';
  document.head.appendChild(css);

  var asked = false;
  function ask(s) {
    if (asked || !s.pw || s.pw.i !== 0) return;
    asked = true;
    var go = function (full) { window.__esp.cmd({ kind: 'pwinit', full: full ? 1 : 0 }).then(function () { setTimeout(tick, 600); }); };
    try { confirmAsync(tr().ask).then(go); } catch (e) { if (window.confirm(tr().ask)) go(true); else go(false); }
  }
  function render(s) {
    if (!built && !build()) return;
    var t = tr(), pw = s && s.pw; if (!pw) return;
    var cap = pw.c || 20000, used = Math.min(cap, Math.max(0, pw.u || 0)), left = cap - used, pct = left / cap * 100;
    var col = pct > 40 ? '#22c55e' : pct > 20 ? '#f59e0b' : '#ef4444';
    $('sxp-pct').textContent = nf(pct, 0) + '٪'; $('sxp-pct').style.color = col;
    var f = $('sxp-fill'); f.style.width = Math.max(3, pct) + '%'; f.style.setProperty('--c', col);
    $('sxp-v').textContent = nf(6 + 2.5 * pct / 100, 2) + ' V';
    $('sxp-left').textContent = nf(left, 0) + ' mAh'; $('sxp-used').textContent = nf(used, 0) + ' mAh';
    var avg = pw.a > 0 ? pw.a : NaN;
    $('sxp-avg').textContent = isFinite(avg) ? nf(avg, 1) + ' mA' : '—';
    var hLeft = isFinite(avg) && avg > 0 ? left / avg : NaN;
    $('sxp-time').textContent = dur(hLeft);
    var need = '—', ok = true;
    var set = s.set || {};
    if (set.mon && set.me > 0 && isFinite(avg)) {
      var hr = Math.max(0, (set.me * 1000 - Date.now()) / 36e5), nd = avg * hr;
      ok = nd <= left; need = nf(nd, 0) + ' mAh' + (ok ? '' : ' > ' + nf(left, 0));
    }
    $('sxp-need').textContent = need;
    var st = $('pw-status'); st.textContent = !ok ? t.no : pct < 20 ? t.low : t.ok; st.className = 'badge ' + (!ok ? 'bg-danger' : pct < 20 ? 'bg-warning text-dark' : 'bg-success');
  }
  var busy = false;
  function tick() {
    var sh = $('app-shell'), sec = $('sec-buoy-detail');
    if (window.__connMode !== 'esp') { if (built) { built = false; try { if (typeof renderPowerCard === 'function') renderPowerCard(); } catch (e) {} } return; }
    if (!window.__esp || busy || document.hidden || !sh || sh.offsetParent === null) return;
    busy = true;
    window.__esp.state().then(function (s) { busy = false; if (!s) return; ask(s); if (sec && sec.offsetParent !== null) render(s); }, function () { busy = false; });
  }
  // ورودی‌های قدیمی (ذخیرهٔ پارامتر / ریست) دیگر وجود ندارند
  window.pwSaveParams = function () {}; window.pwResetFull = function () {};
  setInterval(tick, 3000); setTimeout(tick, 1500);
})();
;

/* ==== skin/local-ui.js ==== */
/* local-ui.js — ظاهر و رفتار زندهٔ داشبورد آفلاین:
 *  ۱) نوار بالا: Core / GPS / GSM با سنسور و مقدار زنده. نارنجی = در حال اتصال، سبز = متصل، قرمز = قطع
 *  ۲) هر کارت سنسور تا رسیدن داده، نام سنسور و پایه‌اش را نشان می‌دهد و مقدار بلافاصله جایش می‌نشیند
 *  ۳) اعلان‌های آفلاین (نشتی، ولتاژ کم، دمای بالا) با انیمیشن «کوچک → کامل» و صدای نرمِ تدریجی
 *  ۴) سطح‌بندی سه‌بعدی، شیشه‌ای، حرکت و نور روی کارت‌ها
 * به هیچ فایل خارجی نیاز ندارد؛ صدا با WebAudio ساخته می‌شود. */
(function () {
  'use strict';
  var CFG = window.SAYRA_LOCAL || {}, P = CFG.pins || {};
  var WARN_BATT = CFG.warnBatt || 6.6, WARN_TEMP = CFG.warnTemp || 45;
  function $(id) { return document.getElementById(id); }
  function pin(n) { return n >= 0 ? 'IO' + n : 'IO؟'; }
  function has(v) { return v !== undefined && v !== null && !(typeof v === 'number' && isNaN(v)); }
  function fa(n) { return String(n).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[d]; }); }

  /* ================================================================= CSS */
  var css = document.createElement('style');
  css.textContent = [

    /* ---- پس‌زمینهٔ زنده (شفق) ---- */
    'body{background-image:radial-gradient(60vw 40vh at 85% -5%,rgba(56,189,248,.13),transparent 60%),radial-gradient(55vw 45vh at 5% 105%,rgba(16,185,129,.10),transparent 60%);background-attachment:fixed}',
    '[data-bs-theme=light] body{background-image:radial-gradient(60vw 40vh at 85% -5%,rgba(56,189,248,.18),transparent 60%),radial-gradient(55vw 45vh at 5% 105%,rgba(16,185,129,.12),transparent 60%)}',

    /* ---- نوار بالا: کپسول‌های وضعیت ---- */
    '.sx-island-badges{display:flex;gap:6px;align-items:center}',
    '.sxu-pill{--c:#64748b;position:relative;display:inline-flex!important;align-items:center;gap:5px;padding:4px 9px 4px 7px!important;border-radius:999px!important;font-weight:700;letter-spacing:.2px;color:#fff;' +
      'background:linear-gradient(150deg,color-mix(in srgb,var(--c) 92%,#fff 8%),color-mix(in srgb,var(--c) 70%,#000 30%))!important;' +
      'box-shadow:0 0 0 1px color-mix(in srgb,var(--c) 55%,transparent),0 4px 14px color-mix(in srgb,var(--c) 38%,transparent),inset 0 1px 0 rgba(255,255,255,.35);' +
      'transition:background .5s,box-shadow .5s,transform .25s;direction:ltr;overflow:visible;white-space:nowrap}',
    '.sxu-pill:hover{transform:translateY(-1px) scale(1.04)}',
    '.sxu-pill[data-st=ok]{--c:#10b981}.sxu-pill[data-st=wait]{--c:#f97316;animation:sxuWait 1.3s ease-in-out infinite}.sxu-pill[data-st=bad]{--c:#ef4444;animation:sxuBad .9s ease-in-out infinite}.sxu-pill[data-st=unk]{--c:#64748b}',
    '@keyframes sxuWait{50%{filter:brightness(1.18) saturate(1.2);box-shadow:0 0 0 1px color-mix(in srgb,var(--c) 70%,transparent),0 0 20px color-mix(in srgb,var(--c) 70%,transparent),inset 0 1px 0 rgba(255,255,255,.35)}}',
    '@keyframes sxuBad{0%,100%{transform:none}20%{transform:translateX(-1.5px)}40%{transform:translateX(1.5px)}60%{transform:translateX(-1px)}80%{transform:translateX(1px)}}',
    '.sxu-pill .sxu-lb{font-size:.66rem;line-height:1}',
    '.sxu-pill .sxu-val{font-size:.66rem;line-height:1;font-weight:800;font-variant-numeric:tabular-nums;background:rgba(0,0,0,.26);padding:2px 6px;border-radius:999px;min-width:16px;text-align:center;transition:.3s}',
    '.sxu-pill .sxu-val:empty{display:none}',
    '.sxu-pill .sxu-val.pop{animation:sxuPop .55s cubic-bezier(.2,1.5,.3,1)}',
    '.sxu-ic{position:relative;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;font-size:.72rem}',
    '.sxu-bars{display:inline-flex;align-items:flex-end;gap:1.5px;height:12px}.sxu-bars i{display:block;width:2.5px;border-radius:1px;background:rgba(255,255,255,.35);transition:background .3s,height .3s}',
    '.sxu-bars i:nth-child(1){height:4px}.sxu-bars i:nth-child(2){height:6.5px}.sxu-bars i:nth-child(3){height:9px}.sxu-bars i:nth-child(4){height:12px}',
    '.sxu-bars i.on{background:#fff;box-shadow:0 0 5px rgba(255,255,255,.8)}',
    '.sxu-pill[data-st=wait] .sxu-bars i{animation:sxuBar 1.2s ease-in-out infinite}.sxu-pill[data-st=wait] .sxu-bars i:nth-child(2){animation-delay:.15s}.sxu-pill[data-st=wait] .sxu-bars i:nth-child(3){animation-delay:.3s}.sxu-pill[data-st=wait] .sxu-bars i:nth-child(4){animation-delay:.45s}',
    '@keyframes sxuBar{0%,100%{background:rgba(255,255,255,.3)}40%{background:#fff}}',
    '.sxu-radar{position:absolute;inset:-3px;border-radius:50%;border:1.5px solid rgba(255,255,255,.7);opacity:0}',
    '.sxu-pill[data-st=wait] .sxu-radar{animation:sxuRadar 1.4s ease-out infinite}.sxu-pill[data-st=wait] .sxu-radar+.sxu-radar{animation-delay:.7s}',
    '@keyframes sxuRadar{from{transform:scale(.4);opacity:.9}to{transform:scale(1.7);opacity:0}}',
    '.sxu-pill[data-st=ok] .sxu-ic i.fa-microchip{animation:sxuBeat 1.6s ease-in-out infinite}',
    '@keyframes sxuBeat{0%,100%{transform:scale(1)}12%{transform:scale(1.22)}24%{transform:scale(1)}36%{transform:scale(1.14)}48%{transform:scale(1)}}',
    '.sxu-pill[data-st=ok] .sxu-ic i.fa-location-crosshairs{animation:sxuSpin 6s linear infinite}',
    '@keyframes sxuSpin{to{transform:rotate(360deg)}}',
    '.sxu-led{position:absolute;top:-2px;right:-2px;width:7px;height:7px;border-radius:50%;background:#fff;box-shadow:0 0 6px #fff;opacity:.95}',
    '.sxu-pill[data-st=wait] .sxu-led{animation:sxuLed .7s steps(2,start) infinite}',
    '@keyframes sxuLed{50%{opacity:.2}}',
    '@media (max-width:520px){.sxu-pill .sxu-lb{display:none}.sxu-pill{padding:4px 7px!important;gap:4px}.sx-island .sxu-pill .sxu-ic i{display:inline-block!important}}',

    /* ---- کارت‌ها: شیشه‌ای، سه‌بعدی، نور لبه ---- */
    '.sx-box{position:relative;will-change:transform;transition:transform .25s cubic-bezier(.2,.8,.2,1),box-shadow .3s,border-color .3s;transform:perspective(900px) rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg))}',
    '[data-bs-theme=dark] .sx-box{background:linear-gradient(155deg,rgba(51,65,99,.42),rgba(15,23,42,.78) 55%,rgba(15,23,42,.9))!important;-webkit-backdrop-filter:blur(14px) saturate(1.4);backdrop-filter:blur(14px) saturate(1.4);' +
      'border:1px solid rgba(148,163,184,.16)!important;box-shadow:0 14px 34px rgba(2,6,23,.45),0 2px 0 rgba(255,255,255,.04) inset,0 -10px 24px rgba(2,6,23,.35) inset}',
    '.sx-box::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;' +
      'background:conic-gradient(from var(--ang,0deg),transparent 0 62%,rgba(56,189,248,.75) 74%,rgba(16,185,129,.7) 86%,transparent 96%);' +
      '-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;opacity:.55;animation:sxuRim 7s linear infinite}',
    '@property --ang{syntax:"<angle>";inherits:false;initial-value:0deg}',
    '@keyframes sxuRim{to{--ang:360deg}}',
    '.sx-box::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:radial-gradient(260px 180px at var(--mx,30%) var(--my,0%),rgba(255,255,255,.10),transparent 65%);opacity:0;transition:opacity .3s}',
    '.sx-box:hover::after{opacity:1}.sx-box:hover{box-shadow:0 20px 44px rgba(2,6,23,.55),0 0 0 1px rgba(56,189,248,.25),0 -10px 24px rgba(2,6,23,.3) inset}',
    '.sx-box:active{transform:perspective(900px) scale(.985)}',
    '.sx-box .fa-solid,.sx-box .fa-regular{filter:drop-shadow(0 3px 5px rgba(0,0,0,.45))}',
    '.metric-val,.status-block-value{text-shadow:0 2px 12px color-mix(in srgb,currentColor 35%,transparent)}',
    '.sx-cell{animation:sxuRise .7s cubic-bezier(.2,.9,.2,1) backwards}',
    '.sx-cell:nth-child(2){animation-delay:.06s}.sx-cell:nth-child(3){animation-delay:.12s}.sx-cell:nth-child(4){animation-delay:.18s}.sx-cell:nth-child(5){animation-delay:.24s}.sx-cell:nth-child(6){animation-delay:.3s}.sx-cell:nth-child(7){animation-delay:.36s}.sx-cell:nth-child(8){animation-delay:.42s}',
    '@keyframes sxuRise{from{opacity:0;transform:translateY(26px) scale(.94) rotateX(14deg)}to{opacity:1;transform:none}}',
    '#txt-app-title{background:linear-gradient(90deg,#38bdf8,#34d399,#38bdf8);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:sxuFlow 6s linear infinite;letter-spacing:.3px}',
    '@keyframes sxuFlow{to{background-position:200% 0}}',
    '#sec-recent-data h4 .fa-anchor,.text-primary .fa-anchor{animation:sxuBob 3.2s ease-in-out infinite;display:inline-block}',
    '@keyframes sxuBob{50%{transform:translateY(-3px) rotate(-8deg)}}',
    /* آیکون‌های کارت‌ها */
    '#battery-icon{animation:sxuCharge 2.4s ease-in-out infinite}@keyframes sxuCharge{50%{opacity:.55;transform:scale(1.08)}}',
    '#leak-icon{animation:sxuDrip 2.8s ease-in infinite;display:inline-block}@keyframes sxuDrip{0%,60%{transform:translateY(0) scale(1)}80%{transform:translateY(3px) scale(.92,1.1)}100%{transform:translateY(0) scale(1)}}',

    /* ---- جای‌گیر سنسور: نام و پایه تا رسیدن مقدار ---- */
    '.sxu-waiting{font-size:0!important;line-height:0!important;background:none!important;box-shadow:none!important;color:transparent!important;padding:0!important}',
    '.sxu-waiting *{display:none!important}',
    '.sxu-waiting::after{content:"—";display:inline-block;font:700 1.1rem/1.1 Vazirmatn,sans-serif;color:#64748b;letter-spacing:0}',
    '.sx-row .sxu-waiting::after,.badge.sxu-waiting::after{font-size:.9rem}',
    '.metric-val.sxu-waiting::after{font-size:1.5rem}',
    '.sxu-pop{animation:sxuPop .7s cubic-bezier(.2,1.5,.3,1)}',
    '@keyframes sxuPop{0%{opacity:0;transform:scale(.4) translateY(8px);filter:blur(6px)}60%{opacity:1;transform:scale(1.14);filter:none}100%{transform:none}}',
    '.sxu-tick{animation:sxuTick .9s ease-out}',
    '@keyframes sxuTick{0%{text-shadow:0 0 0 transparent}25%{text-shadow:0 0 16px currentColor;filter:brightness(1.5)}100%{text-shadow:none}}',

    /* ---- اعلان‌ها ---- */
    '#sxu-toasts{position:fixed;top:calc(env(safe-area-inset-top,0px) + 74px);left:0;right:0;z-index:10050;display:flex;flex-direction:column;align-items:center;gap:10px;pointer-events:none;padding:0 12px}',
    '.sxu-t{--c:#f59e0b;--c2:#b45309;pointer-events:auto;position:relative;overflow:hidden;direction:rtl;display:flex;align-items:center;gap:0;height:auto;min-height:50px;max-height:50px;width:50px;border-radius:25px;color:#fff;' +
      'background:linear-gradient(135deg,var(--c),var(--c2));box-shadow:0 10px 36px color-mix(in srgb,var(--c) 55%,transparent),0 0 0 1px rgba(255,255,255,.25) inset,0 2px 0 rgba(255,255,255,.35) inset;' +
      'transform:scale(.1);opacity:0;transition:width .6s cubic-bezier(.2,1.1,.3,1),min-height .55s cubic-bezier(.2,1.1,.3,1),max-height .55s cubic-bezier(.2,1.1,.3,1),border-radius .55s,transform .45s cubic-bezier(.2,1.6,.3,1),opacity .25s}',
    '.sxu-t.crit{--c:#ef4444;--c2:#991b1b}.sxu-t.warn{--c:#f59e0b;--c2:#b45309}.sxu-t.info{--c:#0ea5e9;--c2:#0369a1}',
    '.sxu-t.show{transform:scale(1);opacity:1}',
    '.sxu-t.open{width:min(94vw,430px);min-height:80px;max-height:180px;border-radius:22px}',
    '.sxu-t.open.crit{animation:sxuShake .6s .5s both}',
    '@keyframes sxuShake{0%,100%{transform:none}15%{transform:translateX(-7px) rotate(-.6deg)}35%{transform:translateX(7px) rotate(.6deg)}55%{transform:translateX(-4px)}75%{transform:translateX(3px)}}',
    '.sxu-t.gone{transform:scale(.1)!important;opacity:0!important;width:50px!important;min-height:50px!important;max-height:50px!important;border-radius:25px!important;transition-duration:.45s!important}',
    '.sxu-t .ti{flex:0 0 50px;align-self:flex-start;height:50px;display:flex;align-items:center;justify-content:center;font-size:1.3rem;position:relative}',
    '.sxu-t .ti::before,.sxu-t .ti::after{content:"";position:absolute;inset:6px;border-radius:50%;border:2px solid rgba(255,255,255,.7);opacity:0;animation:sxuRing 1.8s ease-out infinite}.sxu-t .ti::after{animation-delay:.9s}',
    '@keyframes sxuRing{from{transform:scale(.7);opacity:.9}to{transform:scale(1.9);opacity:0}}',
    '.sxu-t .ti i{filter:drop-shadow(0 2px 4px rgba(0,0,0,.35));animation:sxuWob 1.6s ease-in-out infinite}@keyframes sxuWob{20%{transform:rotate(-14deg)}40%{transform:rotate(12deg)}60%{transform:rotate(-8deg)}80%{transform:rotate(4deg)}}',
    '.sxu-t .tb{flex:1;min-width:0;padding:0 4px 0 12px;opacity:0;transform:translateX(14px);transition:opacity .35s .22s,transform .45s .22s cubic-bezier(.2,1.2,.3,1);white-space:nowrap}',
    '.sxu-t.open .tb{opacity:1;transform:none;white-space:normal}',
    '.sxu-t .tt{font-weight:800;font-size:.98rem;line-height:1.35}.sxu-t .tx{font-size:.78rem;opacity:.92;line-height:1.45;margin-top:1px}',
    '.sxu-t .tv{flex:0 0 auto;font-weight:800;font-size:1.15rem;font-variant-numeric:tabular-nums;background:rgba(0,0,0,.22);padding:4px 10px;border-radius:12px;margin-inline-start:6px;direction:ltr;opacity:0;transition:opacity .3s .35s}.sxu-t.open .tv{opacity:1}',
    '.sxu-t .tc{flex:0 0 38px;align-self:stretch;border:0;background:transparent;color:#fff;opacity:0;font-size:1rem;cursor:pointer;transition:opacity .3s .4s}.sxu-t.open .tc{opacity:.85}.sxu-t .tc:hover{opacity:1}',
    '.sxu-t .tp{position:absolute;left:0;bottom:0;height:3px;width:100%;background:rgba(255,255,255,.75);transform-origin:right;transform:scaleX(0)}',
    '.sxu-t.open .tp{animation:sxuProg linear forwards;animation-duration:var(--dur,14s)}@keyframes sxuProg{from{transform:scaleX(1)}to{transform:scaleX(0)}}',
    '.sxu-t.sticky .tp{display:none}',
    '.sxu-t .tbtns{display:flex;gap:6px;margin-top:5px}.sxu-t .tbn{border:0;border-radius:999px;padding:3px 13px;font-size:.72rem;font-weight:800;line-height:1.5;cursor:pointer;color:#0c4a6e;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.25)}',
    '.sxu-t .tbn.ghost{background:rgba(255,255,255,.18);color:#fff;box-shadow:none;border:1px solid rgba(255,255,255,.5)}',
    '.sxu-t::after{content:"";position:absolute;inset:0;background:linear-gradient(110deg,transparent 30%,rgba(255,255,255,.35) 50%,transparent 70%);transform:translateX(-120%);pointer-events:none}.sxu-t.open::after{animation:sxuSweep 1.1s .35s ease-out}',
    '@keyframes sxuSweep{to{transform:translateX(120%)}}',
    '@media (prefers-reduced-motion:reduce){.sxu-pill,.sx-box::before,.sxu-t,.sxu-t *,.sx-cell,#txt-app-title{animation:none!important}.sxu-t{transition:none!important}}'
  ].join('\n');
  document.head.appendChild(css);

  /* ================================================================= نوار بالا */
  var pills = {};
  function buildPills() {
    var m = [
      ['badge-esp32', 'Core', '<i class="fa-solid fa-microchip"></i>'],
      ['badge-gps', 'GPS', '<i class="fa-solid fa-location-crosshairs"></i><b class="sxu-radar"></b><b class="sxu-radar"></b>'],
      ['badge-gsm', 'GSM', '<span class="sxu-bars"><i></i><i></i><i></i><i></i></span>']
    ];
    m.forEach(function (x) {
      var el = $(x[0]); if (!el) return;
      el.classList.add('sxu-pill'); el.setAttribute('data-st', 'wait');
      el.innerHTML = '<span class="sxu-ic">' + x[2] + '</span><span class="sxu-lb">' + x[1] + '</span><span class="sxu-val"></span><i class="sxu-led"></i>';
      pills[x[0]] = { el: el, val: el.querySelector('.sxu-val'), last: '' };
    });
  }
  function setPill(id, st, val, title) {
    var p = pills[id]; if (!p) return;
    if (p.el.getAttribute('data-st') !== st) p.el.setAttribute('data-st', st);
    if (val !== p.last) { p.last = val; p.val.textContent = val; p.val.classList.remove('pop'); void p.val.offsetWidth; if (val) p.val.classList.add('pop'); }
    if (title) p.el.title = title;
  }
  // وضعیت: ok / wait / bad / unk
  var STN = ['bad', 'wait', 'ok'];
  var NAMES = { ok: 'متصل', wait: 'در حال اتصال…', bad: 'قطع', unk: 'نامشخص' };
  var statusNow = { core: 'wait', gsm: 'wait', gps: 'wait' };
  function renderTop(s) {
    var L = (s && s.live) || {}, S = (s && s.st) || null;
    var linkOk = window.__espLink;
    var core = linkOk === true ? 'ok' : (linkOk === false ? 'bad' : 'wait');
    var gsm, gps;
    if (core !== 'ok') { gsm = core; gps = core; }      // v2.4: لینک قطع/در حال اتصال ⇒ همهٔ نشانگرها یک‌جور (قبلاً «نامشخص» بود و با کارت‌ها نمی‌خواند)
    else {
      gsm = S && has(S.gsm) ? STN[S.gsm] : (has(L.rssi) && L.rssi < 0 ? 'ok' : 'wait');
      gps = S && has(S.gps) ? STN[S.gps] : ((L.fix === '2D' || L.fix === '3D') ? 'ok' : 'wait');
    }
    statusNow = { core: core, gsm: gsm, gps: gps };
    var tc = S && has(S.tc) ? S.tc : null;
    setPill('badge-esp32', core, tc !== null && core === 'ok' ? fa(Math.round(tc)) + '°' : '', 'Core · ESP32-S3 — ' + NAMES[core]);
    setPill('badge-gps', gps, gps === 'ok' && has(L.sats) ? fa(L.sats) : '', 'GPS · MC60 GNSS — ' + NAMES[gps]);
    var bars = 0;
    if (gsm === 'ok' && has(L.rssi)) { var r = L.rssi; bars = r > -70 ? 4 : r > -85 ? 3 : r > -100 ? 2 : 1; }
    var gp = pills['badge-gsm'];
    if (gp) [].forEach.call(gp.el.querySelectorAll('.sxu-bars i'), function (b, i) { b.classList.toggle('on', gsm === 'ok' && i < bars); });
    setPill('badge-gsm', gsm, gsm === 'ok' && has(L.rssi) ? L.rssi + '' : '', 'GSM · MC60 — ' + NAMES[gsm] + (has(L.rssi) ? ' (' + L.rssi + ' dBm)' : ''));
    window.__sxStatusNow = statusNow;
    applyCards();
  }
  // متن/رنگ وضعیت داخل کارت‌های GSM / GPS / باتری دقیقاً از همان statusNow نوار بالا (تک منبع حقیقت)
  var CT = { ok: ['متصل', '#10b981'], wait: ['در حال اتصال…', '#f97316'], bad: ['قطع', '#ef4444'], unk: ['—', '#94a3b8'] };
  function applyCards() {
    if (document.hidden) return;
    var bv = parseFloat(String(($('val-bat') || {}).textContent || '').replace(/[^\d.]/g, ''));
    var bat = statusNow.core !== 'ok' ? statusNow.core : (bv > 0 ? 'ok' : 'bad');
    [['val-gsm-status', statusNow.gsm], ['val-gps-status', statusNow.gps], ['val-bat-status', bat]].forEach(function (x) {
      var e = $(x[0]); if (!e) return; var t = CT[x[1]] || CT.unk;
      if (e.textContent !== t[0]) e.textContent = t[0];
      if (e.style.color !== t[1]) e.style.color = t[1];
    });
  }
  setInterval(applyCards, 1500);

  /* ================================================================= جای‌گیرهای سنسور */
  var PH = [
    { id: 'val-bat', box: '.metric-val', ph: 'ADC · ' + pin(P.vbat), f: 'bat', ok: function (L) { return L.bat > 1; } },
    { id: 'val-rssi', box: null, ph: 'MC60 · ' + pin(P.rx) + '/' + pin(P.tx), f: 'rssi', ok: function (L, S) { return has(L.rssi) && L.rssi < 0 && statusNow.gsm === 'ok'; } },
    { id: 'val-satellites', box: null, ph: 'MC60', f: 'sats', ok: function (L) { return has(L.sats) && L.sats > 0; } },
    { id: 'val-gps-coords', box: null, ph: 'GNSS · MC60', f: 'lat', ok: function (L) { return has(L.lat); } },
    { id: 'val-leak-status', box: null, ph: 'LEAK · ' + pin(P.leak), f: 'leak', ok: function (L) { return has(L.leak); } },
    { id: 'val-temp-in', box: '.badge', ph: 'AHT20 · ' + pin(P.sda) + '/' + pin(P.scl), f: 'tb', ok: function (L, S) { return S && has(S.tb); } },
    { id: 'val-rh', box: '.badge', ph: 'AHT20 · ' + pin(P.sda) + '/' + pin(P.scl), f: 'hum', ok: function (L) { return has(L.hum); } },
    { id: 'val-temp-out', box: '.badge', ph: 'DS18B20 · ' + pin(P.ow), f: 'temp', ok: function (L) { return has(L.temp); } }
  ];
  var phReady = {};
  function renderPlaceholders(s) {
    var L = (s && s.live) || {}, S = (s && s.st) || {}, have = !!(s && s.live);
    // دمای داخل بدنه از AHT20 (برنامهٔ اصلی این را نمی‌داند)
    var ti = $('val-temp-in');
    var sa = $('val-satellites');
    if (sa && statusNow.gps === 'ok' && has(L.sats) && L.sats > 0) { var n = String(L.sats); if (sa.textContent !== n) sa.textContent = n; }
    if (ti && has(S.tb)) { var t = S.tb.toFixed(1); if (ti.textContent !== t) ti.textContent = t; }
    PH.forEach(function (x) {
      var el = $(x.id); if (!el) return;
      var box = x.box ? el.closest(x.box) : el; if (!box) return;
      var ready = have && !!x.ok(L, S);
      if (ready && (el.textContent || '').replace(/[\s—–-]/g, '') === '') ready = false;
      box.setAttribute('data-ph', x.ph);
      var was = phReady[x.id];
      box.classList.toggle('sxu-waiting', !ready);
      if (ready && was === false) { box.classList.remove('sxu-pop'); void box.offsetWidth; box.classList.add('sxu-pop'); }
      phReady[x.id] = ready;
    });
  }
  // مقدار که عوض شد، یک درخششِ کوتاه
  function watchTicks() {
    var last = {};
    PH.forEach(function (x) {
      var el = $(x.id); if (!el) return; last[x.id] = el.textContent;
      new MutationObserver(function () {
        var t = el.textContent; if (t === last[x.id]) return;
        var was = last[x.id]; last[x.id] = t;
        var box = x.box ? el.closest(x.box) : el;
        if (box && !box.classList.contains('sxu-waiting') && was !== undefined && /\d/.test(was)) { el.classList.remove('sxu-tick'); void el.offsetWidth; el.classList.add('sxu-tick'); }
      }).observe(el, { childList: true, characterData: true, subtree: true });
    });
  }

  /* ================================================================= صدا */
  var AC = null, unlocked = false;
  function ctx() {
    try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); return AC; } catch (e) { return null; }
  }
  function unlock() { if (ctx()) unlocked = true; }
  ['pointerdown', 'touchstart', 'keydown', 'click'].forEach(function (ev) { window.addEventListener(ev, unlock, { passive: true, once: false }); });
  // یک زنگ نرم: سینوس + هارمونیک، با شروع آرام و ته‌نشین شدن
  function bell(c, t, f, vol, dur) {
    [[1, 1], [2.01, .32], [3.02, .12]].forEach(function (h) {
      var o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = f * h[0];
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol * h[1], t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur / h[0] * 1.2);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .1);
    });
  }
  var master = null;
  function chime(level) {
    var c = ctx(); if (!c || c.state !== 'running') return false;
    master = c.createGain(); master.connect(c.destination);
    var t = c.currentTime + 0.02;
    // کم‌کم بلند می‌شود، همزمان با باز شدن اعلان
    master.gain.setValueAtTime(0.05, t);
    master.gain.linearRampToValueAtTime(level === 'crit' ? 1 : 0.8, t + 0.55);
    if (level === 'crit') {
      [[880, 0], [1108.7, .16], [1318.5, .32], [880, .62], [1108.7, .78], [1318.5, .94], [1760, 1.16]].forEach(function (n) { bell(c, t + n[1], n[0], .26, .9); });
    } else if (level === 'warn') {
      bell(c, t, 659.3, .26, 1.1); bell(c, t + .2, 987.8, .26, 1.4);
    } else { bell(c, t, 784, .2, 1); bell(c, t + .16, 1174.7, .18, 1.1); }
    return true;
  }

  /* ================================================================= اعلان‌ها */
  var host = null, toasts = {};
  function ensureHost() { if (host) return host; host = document.createElement('div'); host.id = 'sxu-toasts'; document.body.appendChild(host); return host; }
  function closeToast(key) {
    var t = toasts[key]; if (!t) return;
    clearTimeout(t.timer); delete toasts[key];
    t.el.classList.remove('open'); t.el.classList.add('gone');
    setTimeout(function () { if (t.el.parentNode) t.el.parentNode.removeChild(t.el); }, 700);
  }
  function notify(key, level, icon, title, text, value, opt) {
    opt = opt || {};
    ensureHost();
    if (toasts[key] && opt.replace) closeToast(key);
    if (toasts[key]) { var old = toasts[key]; old.el.querySelector('.tv').textContent = value || ''; old.el.querySelector('.tx').textContent = text; return; }
    var el = document.createElement('div');
    el.className = 'sxu-t ' + level + (opt.sticky ? ' sticky' : '');
    el.setAttribute('role', 'alert');
    el.style.setProperty('--dur', (opt.dur || 14) + 's');
    el.innerHTML = '<div class="ti"><i class="fa-solid ' + icon + '"></i></div><div class="tb"><div class="tt"></div><div class="tx"></div></div><div class="tv"></div><button class="tc" type="button" aria-label="بستن"><i class="fa-solid fa-xmark"></i></button><div class="tp"></div>';
    el.querySelector('.tt').textContent = title; el.querySelector('.tx').textContent = text; el.querySelector('.tv').textContent = value || '';
    el.querySelector('.tc').addEventListener('click', function () { closeToast(key); if (opt.onClose) { try { opt.onClose(); } catch (e) {} } });
    if (opt.buttons && opt.buttons.length) {
      var bw = document.createElement('div'); bw.className = 'tbtns';
      opt.buttons.forEach(function (bd) {
        var bt = document.createElement('button'); bt.type = 'button'; bt.className = 'tbn' + (bd.ghost ? ' ghost' : ''); bt.textContent = bd.label;
        bt.addEventListener('click', function (ev) { ev.stopPropagation(); closeToast(key); try { if (bd.fn) bd.fn(); } catch (e) {} });
        bw.appendChild(bt);
      });
      el.querySelector('.tb').appendChild(bw);
    }
    host.insertBefore(el, host.firstChild);
    var rec = toasts[key] = { el: el, timer: 0 };
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('show'); }); });
    // اول کوچک و گرد پدیدار می‌شود، بعد کامل باز می‌شود؛ صدا هم کم‌کم بلند می‌شود
    setTimeout(function () { el.classList.add('open'); if (!opt.silent) chime(level); }, opt.fast ? 40 : 220);
    try { if (navigator.vibrate) navigator.vibrate(level === 'crit' ? [180, 90, 180, 90, 320] : [120, 60, 120]); } catch (e) {}
    if (!opt.sticky) rec.timer = setTimeout(function () { closeToast(key); }, ((opt.dur || 14) + 0.9) * 1000);
  }
  window.__sxuNotify = notify;
  window.__sxuCloseToast = closeToast;
  window.__sxuEnsureHost = ensureHost;

  var active = {}, lastAt = {};
  var REPEAT_MS = 5 * 60 * 1000;
  function rule(key, on, off, fire) {                    // on: شرط فعال شدن، off: شرط خاموش شدن (با پسماند)
    if (!active[key]) { if (on) { active[key] = true; lastAt[key] = Date.now(); fire(false); } }
    else if (off) { active[key] = false; closeToast(key); }
    else if (Date.now() - lastAt[key] > REPEAT_MS) { lastAt[key] = Date.now(); closeToast(key); fire(true); }
  }
  function checkAlerts(s) {
    var L = s && s.live; if (!L) return;
    var S = s.st || {};
    rule('leak', L.leak === 1 || L.leak === true, !(L.leak === 1 || L.leak === true), function (rep) {
      notify('leak', 'crit', 'fa-droplet', 'نشتی آب تشخیص داده شد', 'آب وارد بدنهٔ بویه شده است. فوراً بررسی کنید.', 'LEAK', { sticky: true });
    });
    if (has(L.bat) && L.bat > 1) {
      var low = L.bat < WARN_BATT, vlow = L.bat < WARN_BATT - 0.6;
      rule('batt', low, L.bat > WARN_BATT + 0.25, function () {
        notify('batt', vlow ? 'crit' : 'warn', 'fa-battery-quarter', vlow ? 'ولتاژ باتری بحرانی است' : 'ولتاژ باتری کم است', 'ولتاژ باتری از حد مجاز پایین‌تر آمده؛ بویه به‌زودی خاموش می‌شود.', L.bat.toFixed(2) + ' V', { sticky: vlow });
      });
    } else { active.batt = false; }
    var hot = null, where = '';
    if (has(S.tb) && S.tb > WARN_TEMP) { hot = S.tb; where = 'داخل محفظه'; }
    else if (has(L.temp) && L.temp > WARN_TEMP) { hot = L.temp; where = 'بیرون'; }
    var coolOK = !((has(S.tb) && S.tb > WARN_TEMP - 2) || (has(L.temp) && L.temp > WARN_TEMP - 2));
    rule('temp', hot !== null, coolOK, function () {
      notify('temp', 'warn', 'fa-temperature-high', 'دمای ' + where + ' بالاست', 'دما از ' + fa(WARN_TEMP) + ' درجه گذشته است؛ خنک‌کاری را بررسی کنید.', (hot !== null ? hot : WARN_TEMP).toFixed(1) + '°C', { dur: 16 });
    });
    // تست راحت: SAYRA_TEST_NOTIFY در کنسول
  }

  /* ================================================================= کج شدنِ سه‌بعدی با نشانگر */
  function wireTilt() {
    if (!window.matchMedia || !matchMedia('(hover:hover) and (pointer:fine)').matches) return;
    document.addEventListener('pointermove', function (e) {
      var b = e.target && e.target.closest && e.target.closest('.sx-box'); if (!b || b.classList.contains('sx-map-card')) return;
      var r = b.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      b.style.setProperty('--ry', ((x - .5) * 7).toFixed(2) + 'deg'); b.style.setProperty('--rx', ((.5 - y) * 6).toFixed(2) + 'deg');
      b.style.setProperty('--mx', (x * 100) + '%'); b.style.setProperty('--my', (y * 100) + '%');
    }, { passive: true });
    document.addEventListener('pointerout', function (e) {
      var b = e.target && e.target.closest && e.target.closest('.sx-box'); if (b && !b.contains(e.relatedTarget)) { b.style.setProperty('--rx', '0deg'); b.style.setProperty('--ry', '0deg'); }
    }, { passive: true });
  }

  /* ================================================================= حلقهٔ اصلی */
  var inFlight = false;
  function tick() {
    var sh = $('app-shell');
    if (!window.__esp || inFlight || document.hidden || !sh || sh.offsetParent === null) return;   // فقط بعد از ورود (وگرنه ۴۰۱ نشست را خراب می‌کند)
    inFlight = true;
    window.__esp.state().then(function (s) {
      inFlight = false;
      renderTop(s); renderPlaceholders(s); if (s && !s.noAlerts) checkAlerts(s);
    }, function () { inFlight = false; renderTop(null); });
  }
  function start() {
    buildPills(); renderTop(null); renderPlaceholders(null); watchTicks(); wireTilt();
    window.addEventListener('esp-link', function () { tick(); });
    setInterval(tick, 2000); tick();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });
  }
  var tries = 0, iv = setInterval(function () {
    tries++;
    if ($('badge-gsm') && $('val-bat') && window.__esp) { clearInterval(iv); start(); } else if (tries > 100) clearInterval(iv);
  }, 250);
  window.__sxuTest = { chime: chime, unlock: unlock, notify: notify };
})();
;

/* ==== skin/esp-backend.js ==== */
/* ============================================================================
 *  local-backend.js  —  «سرور محلی ESP32» به‌جای Supabase
 *
 *  داشبورد سایرا برای حرف زدن با سرور فقط از یک شیء به نام `sb` (کلاینت Supabase) استفاده می‌کند.
 *  این فایل همان شیء را می‌سازد، ولی به‌جای اینترنت با خود ESP32 (همین بویه) حرف می‌زند:
 *      ورود             →  POST /api/login        (نام کاربری و رمز در config.h ی بویه)
 *      داده‌ی لحظه‌ای    →  GET  /api/state
 *      تاریخچه          →  GET  /api/history      (ذخیره‌شده در حافظهٔ فلش ESP32)
 *      فرمان‌ها          →  POST /api/cmd          (روشن/خاموش ربات، RS485، نمایشگر، بازه، ماموریت، شماره‌ها)
 *      هشدارها          →  /api/state  و  POST /api/ack
 *      نام/محل/مشخصات   →  GET/POST /api/store
 *  هیچ خط دیگری از برنامه تغییر نکرده است؛ ظاهر، منو، رنگ و فونت همان است.
 * ========================================================================== */
(function () {
  'use strict';

  var TOK_KEY = 'sayra_local_tok';
  var HOST = { id: 'sayra-local-host', username: 'SAYRA', email: 'SAYRA', mobile: '', referral_code: 'LOCAL', host_code: 'LOCAL' };

  var tok = null;
  try { tok = localStorage.getItem(TOK_KEY) || null; } catch (e) {}

  function setTok(t) {
    tok = t || null;
    try { if (tok) localStorage.setItem(TOK_KEY, tok); else localStorage.removeItem(TOK_KEY); } catch (e) {}
  }

  /* ---------------------------------------------------------------- HTTP */
  var linkOk = null;
  function setLink(ok) {
    if (linkOk === ok) return;
    linkOk = ok;
    window.__espReach = ok;
    try { window.dispatchEvent(new CustomEvent('esp-reach', { detail: { ok: ok } })); } catch (e) {}
  }

  function api(path, opt) {
    opt = opt || {};
    var url = path;
    if (tok && path.indexOf('/api/login') !== 0) url += (path.indexOf('?') < 0 ? '?' : '&') + 'k=' + encodeURIComponent(tok);
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, opt.timeout || 9000) : null;
    var init = { method: opt.method || 'GET', cache: 'no-store' };
    if (ctrl) init.signal = ctrl.signal;
    if (opt.form) {
      init.method = 'POST';
      init.headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
      init.body = Object.keys(opt.form).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(opt.form[k]); }).join('&');
    } else if (opt.text !== undefined) {
      init.method = 'POST';
      init.headers = { 'Content-Type': 'text/plain;charset=UTF-8' };
      init.body = opt.text;
    }
    return (window.__ESP_FETCH || fetch)(url, init).then(function (res) {
      if (timer) clearTimeout(timer);
      setLink(true);
      return res.text().then(function (txt) {
        var j = null;
        try { j = txt ? JSON.parse(txt) : null; } catch (e) { j = null; }
        if (res.status === 401 && path.indexOf('/api/login') !== 0) authLost();
        return { ok: res.ok, status: res.status, json: j, text: txt };
      });
    }).catch(function (err) {
      if (timer) clearTimeout(timer);
      setLink(false);
      return { ok: false, status: 0, json: null, text: '', error: err };
    });
  }

  var authLostFired = false;
  function authLost() {
    if (authLostFired) return;
    authLostFired = true;
    setTok(null);
    setTimeout(function () {
      authLostFired = false;
      try { window.dispatchEvent(new Event('esp-auth-lost')); } catch (e) {}
    }, 50);
  }

  function netErr(r) { return { message: r.status === 401 ? 'unauthorized' : (r.status === 0 ? 'ESP32 unreachable' : 'HTTP ' + r.status), status: r.status }; }

  /* ---------------------------------------------------------------- state (دریافت هر ~1.2 ثانیه حداکثر) */
  var st = null, stAt = 0, stP = null;
  function getState(force) {
    if (!force && st && Date.now() - stAt < 1200) return Promise.resolve(st);
    if (stP) return stP;
    stP = api('/api/state?t=' + Math.floor(Date.now() / 1000)).then(function (r) {
      stP = null;
      if (r.ok && r.json) { st = r.json; stAt = Date.now(); window.__espSats = (st.live && st.live.sats) || null; return st; }
      return null;
    });
    return stP;
  }
  /* برای اجزای اضافه (فن، لینک محلی): خواندن وضعیت و ارسال فرمان مستقیم */
  var espApi = {
    state: function (force) { return getState(force); },
    cmd: function (form) { return api('/api/cmd', { form: form }).then(function (r) { stAt = 0; return r; }); }
  };

  /* ---------------------------------------------------------------- store: نام، محل، meta (به‌صورت متن خام روی ESP32) */
  var store = null;
  function getStore() {
    if (store) return Promise.resolve(store);
    return api('/api/store').then(function (r) {
      store = (r.ok && r.json && typeof r.json === 'object') ? r.json : {};
      if (!store.meta || typeof store.meta !== 'object') store.meta = {};
      return store;
    });
  }
  var saveTimer = null;
  function saveStore() {
    if (!store) return Promise.resolve();
    clearTimeout(saveTimer);
    return new Promise(function (resolve) {
      saveTimer = setTimeout(function () {
        api('/api/store', { text: JSON.stringify(store) }).then(function () { resolve(); });
      }, 250);
    });
  }

  /* ---------------------------------------------------------------- تبدیل داده‌ها به ردیف‌های «جدول» */
  function iso(sec) { return new Date(sec * 1000).toISOString(); }
  function has(v) { return v !== undefined && v !== null; }

  function liveRow(s) {
    var L = s && s.live;
    if (!L) return null;
    var ts = L.ts || s.now;
    return {
      id: 'live', buoy_id: s.id, device_ts: iso(ts), created_at: iso(ts),
      lat: has(L.lat) ? L.lat : null, lon: has(L.lon) ? L.lon : null, alt: has(L.alt) ? L.alt : null,
      battery_voltage: has(L.bat) ? L.bat : null, solar_voltage: has(L.solar) ? L.solar : null,
      current_ma: has(L.curr) ? L.curr : null, temp_ext: has(L.temp) ? L.temp : null, hum_int: has(L.hum) ? L.hum : null,
      leak: has(L.leak) ? !!L.leak : null, skt: has(L.skt) ? L.skt : null, op: has(L.op) ? L.op : null,
      gps_fix: L.fix || null, rssi: has(L.rssi) ? L.rssi : null, raw_sms: null, _live: true
    };
  }

  var FIXES = [null, 'NO', '2D', '3D'];
  function expandHistory(j, buoyId) {
    var out = [];
    if (!j || !j.r) return out;
    for (var i = 0; i < j.r.length; i++) {
      var a = j.r[i], t = a[0];
      out.push({
        id: 'h' + t, buoy_id: buoyId, device_ts: iso(t), created_at: iso(t),
        lat: a[1], lon: a[2], alt: a[3], battery_voltage: a[4], solar_voltage: a[5], current_ma: a[6],
        temp_ext: a[7], hum_int: a[8], leak: a[9] === null ? null : !!a[9], gps_fix: FIXES[a[10]] || null,
        rssi: a[11], skt: a[12], op: a[13], raw_sms: null, alert: a[14] || 0
      });
    }
    return out;
  }

  var histCache = { key: '', at: 0, rows: [] };
  function fetchHistory(fromSec, toSec, buoyId) {
    var key = fromSec + '|' + toSec;
    if (histCache.key === key && Date.now() - histCache.at < 15000) return Promise.resolve(histCache.rows);
    return api('/api/history?from=' + fromSec + '&to=' + toSec, { timeout: 30000 }).then(function (r) {
      if (!r.ok) return null;
      var rows = expandHistory(r.json, buoyId);
      histCache = { key: key, at: Date.now(), rows: rows };
      return rows;
    });
  }

  function buoyRow(s, sto) {
    var set = s.set || {};
    var m = Object.assign({}, sto.meta || {});
    var relays = Array.isArray(set.relays) ? set.relays.slice() : [];
    m.intervalSeconds = set.int || 900;
    m.missionOn = !!set.mon;
    if (set.ms > 0) m.missionStart = iso(set.ms); else delete m.missionStart;
    if (set.me > 0) m.missionEnd = iso(set.me); else delete m.missionEnd;
    m.recipients = relays;
    m.mainIdx = 0;
    if (relays.length) m.relayPhone = relays[0];
    m.display = !!set.disp; m.rs485 = !!set.skt; m.robot = !!set.robot;
    var L = s.live || {};
    return {
      id: s.id, owner_id: HOST.id, name: sto.name || 'بویه سایرا', location_name: sto.location_name || '—',
      lat: has(L.lat) ? L.lat : 0, lon: has(L.lon) ? L.lon : 0, meta: m,
      pair_status: 'connected', pair_error: null, relay_phone: relays[0] || null, sim_number: (sto.meta && sto.meta.buoySim) || ''
    };
  }

  function alertRows(s) {
    return (s.alerts || []).map(function (a) {
      return {
        id: 'a' + a.id, kind: a.kind === 'leak' ? 'leak' : 'battery', buoy_id: s.id,
        lat: has(a.lat) ? a.lat : null, lon: has(a.lon) ? a.lon : null, battery_voltage: has(a.bat) ? a.bat : null,
        temp_ext: has(a.temp) ? a.temp : null, hum_int: has(a.hum) ? a.hum : null, rssi: has(a.rssi) ? a.rssi : null,
        device_ts: iso(a.ts), created_at: iso(a.ts), updated_at: iso(a.ts), acked_at: null, owner_id: HOST.id
      };
    });
  }

  /* ---------------------------------------------------------------- سازندهٔ پرس‌وجو (شبیه Supabase) */
  function val(v) { return (typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v)) ? Date.parse(v) : v; }

  function Query(table) {
    this.t = table; this.op = 'select'; this.f = []; this.ord = []; this.lim = null; this.rng = null; this.payload = null; this.one = null;
  }
  Query.prototype.select = function () { return this; };
  ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'is'].forEach(function (op) {
    Query.prototype[op] = function (c, v) { this.f.push([op, c, v]); return this; };
  });
  Query.prototype.order = function (c, o) { this.ord.push([c, !(o && o.ascending === false)]); return this; };
  Query.prototype.limit = function (n) { this.lim = n; return this; };
  Query.prototype.range = function (a, b) { this.rng = [a, b]; return this; };
  Query.prototype.single = function () { this.one = 'single'; return this; };
  Query.prototype.maybeSingle = function () { this.one = 'maybe'; return this; };
  Query.prototype.update = function (p) { this.op = 'update'; this.payload = p; return this; };
  Query.prototype.insert = function (p) { this.op = 'insert'; this.payload = p; return this; };
  Query.prototype.upsert = function (p) { this.op = 'upsert'; this.payload = p; return this; };
  Query.prototype.delete = function () { this.op = 'delete'; return this; };
  Query.prototype.then = function (a, b) { return this.exec().then(a, b); };
  Query.prototype.catch = function (b) { return this.exec().catch(b); };

  Query.prototype.filterRows = function (rows) {
    var f = this.f;
    return rows.filter(function (r) {
      return f.every(function (x) {
        var op = x[0], c = x[1], v = x[2], rv = r[c];
        if (c === 'owner_id') return true;      // در برنامه، مالک ابری با مالک محلی فرق دارد
        switch (op) {
          case 'eq': return rv === v;
          case 'neq': return rv !== v;
          case 'in': return Array.isArray(v) && v.indexOf(rv) >= 0;
          case 'is': return v === null ? (rv === null || rv === undefined) : rv === v;
          case 'gt': return val(rv) > val(v);
          case 'gte': return val(rv) >= val(v);
          case 'lt': return val(rv) < val(v);
          case 'lte': return val(rv) <= val(v);
        }
        return true;
      });
    });
  };

  Query.prototype.finish = function (rows) {
    var self = this;
    rows = this.filterRows(rows);
    if (this.ord.length) {
      rows = rows.slice().sort(function (a, b) {
        for (var i = 0; i < self.ord.length; i++) {
          var c = self.ord[i][0], asc = self.ord[i][1], x = val(a[c]), y = val(b[c]);
          if (x === y) continue;
          if (x === null || x === undefined) return 1;
          if (y === null || y === undefined) return -1;
          return (x < y ? -1 : 1) * (asc ? 1 : -1);
        }
        return 0;
      });
    }
    if (this.rng) rows = rows.slice(this.rng[0], this.rng[1] + 1);
    if (this.lim !== null) rows = rows.slice(0, this.lim);
    if (this.one === 'single') {
      return rows.length ? { data: rows[0], error: null } : { data: null, error: { message: 'Row not found', code: 'PGRST116' } };
    }
    if (this.one === 'maybe') return { data: rows[0] || null, error: null };
    return { data: rows, error: null };
  };

  function filterVal(q, col, ops) {
    for (var i = 0; i < q.f.length; i++) if (q.f[i][1] === col && ops.indexOf(q.f[i][0]) >= 0) return q.f[i][2];
    return undefined;
  }

  Query.prototype.exec = function () {
    var q = this, t = this.t;

    if (q.op === 'update' || q.op === 'upsert' || q.op === 'insert') {
      if (t === 'buoys' && q.op === 'update') {
        return getStore().then(function (sto) {
          var p = q.payload || {};
          if ('name' in p) sto.name = p.name;
          if ('location_name' in p) sto.location_name = p.location_name;
          if (p.meta && typeof p.meta === 'object') sto.meta = Object.assign({}, sto.meta, p.meta);
          return saveStore().then(function () { return { data: null, error: null }; });
        });
      }
      return Promise.resolve({ data: null, error: null });      // telemetry upsert / hosts … : نیازی نیست
    }
    if (q.op === 'delete') return Promise.resolve({ data: null, error: null });

    if (t === 'hosts') return Promise.resolve(q.finish([HOST]));
    if (t === 'guest_sessions') return Promise.resolve(q.finish([]));

    if (t === 'buoys') {
      return Promise.all([getState(), getStore()]).then(function (a) {
        if (!a[0]) return { data: null, error: { message: 'ESP32 unreachable' } };
        return q.finish([buoyRow(a[0], a[1])]);
      });
    }

    if (t === 'buoy_alerts') {
      return getState().then(function (s) { return s ? q.finish(alertRows(s)) : { data: null, error: { message: 'ESP32 unreachable' } }; });
    }

    if (t === 'commands') {
      var id = filterVal(q, 'id', ['eq']);
      return api('/api/cmd?id=' + encodeURIComponent(id)).then(function (r) {
        if (!r.ok || !r.json) return { data: null, error: netErr(r) };
        var s = r.json.st;
        return q.finish([{ id: id, status: s === 'acked' ? 'acked' : (s === 'rejected' ? 'rejected' : 'sent'), error: null }]);
      });
    }

    if (t === 'telemetry') {
      var gte = filterVal(q, 'device_ts', ['gte', 'gt']), lte = filterVal(q, 'device_ts', ['lte', 'lt']);
      return getState().then(function (s) {
        if (!s) return { data: null, error: { message: 'ESP32 unreachable' } };
        var live = liveRow(s);
        var from = gte ? Math.floor(Date.parse(gte) / 1000) : 0;
        var to = lte ? Math.ceil(Date.parse(lte) / 1000) : 4102444800;
        var isLatestQuery = !gte && !lte;
        if (isLatestQuery) return q.finish(live ? [live] : []);       // «آخرین داده» فقط به ردیف زنده نیاز دارد
        return fetchHistory(from, to, s.id).then(function (rows) {
          if (!rows) return { data: null, error: { message: 'history failed' } };
          var all = rows.slice();
          if (live && val(live.device_ts) >= from * 1000 && val(live.device_ts) <= to * 1000) all.push(live);
          return q.finish(all);
        });
      });
    }
    return Promise.resolve({ data: [], error: null });
  };

  /* ---------------------------------------------------------------- فرمان‌ها (برای ESP32 به‌صورت form می‌روند) */
  function buildCmdForm(b) {
    var k = b.kind;
    if (k === 'switch') {
      var key = ['robot', 'rs485', 'display'].filter(function (x) { return x in b; })[0];
      if (!key) return null;
      return { kind: 'switch', key: key, val: b[key] ? 1 : 0 };
    }
    if (k === 'interval') return { kind: 'interval', sec: Math.round(b.seconds) };
    if (k === 'mission') {
      return { kind: 'mission', on: b.on ? 1 : 0, start: Math.floor(Date.parse(b.start) / 1000) || 0, end: Math.floor(Date.parse(b.end) / 1000) || 0 };
    }
    if (k === 'relays') return { kind: 'relays', list: (b.recipients || []).join(';'), main: b.main_idx || 0 };
    return null;
  }

  function invoke(name, opts) {
    var body = (opts && opts.body) || {};
    if (name === 'buoy-command') {
      var form = buildCmdForm(body);
      if (!form) return Promise.resolve({ data: { ok: false, state: 'error' }, error: null });
      return api('/api/cmd', { form: form }).then(function (r) {
        if (!r.ok || !r.json || !r.json.ok) return { data: { ok: false, state: 'error' }, error: null };
        return { data: { ok: true, state: 'queued', command_id: r.json.id }, error: null };
      });
    }
    if (name === 'buoy-pair') return Promise.resolve({ data: { state: 'connected' }, error: null });
    return Promise.resolve({ data: null, error: { message: 'not available in local mode' } });
  }

  function rpc(name) {
    if (name === 'ack_all_buoy_alerts') {
      return api('/api/ack', { form: { a: 1 } }).then(function (r) {
        stAt = 0;
        return { data: null, error: r.ok ? null : netErr(r) };
      });
    }
    if (name === 'get_my_relay_key') return Promise.resolve({ data: '', error: null });
    if (name === 'create_buoy' || name === 'delete_buoy' || name === 'rotate_relay_key')
      return Promise.resolve({ data: null, error: { message: 'در حالت سرور محلی فقط همین بویه مدیریت می‌شود' } });
    return Promise.resolve({ data: null, error: null });
  }

  /* ---------------------------------------------------------------- ورود / نشست */
  var auth = {
    signInWithPassword: function (c) {
      var u = (c && (c.email || c.username)) || '', p = (c && c.password) || '';
      return api('/api/login', { form: { u: u, p: p } }).then(function (r) {
        if (r.ok && r.json && r.json.ok) {
          setTok(r.json.tok);
          return { data: { user: { id: HOST.id }, session: { access_token: r.json.tok, user: { id: HOST.id } } }, error: null };
        }
        var msg = r.status === 429 ? 'too many attempts' : (r.status === 0 ? 'ESP32 unreachable' : 'Invalid login credentials');
        return { data: { user: null, session: null }, error: { message: msg, status: r.status } };
      });
    },
    getSession: function () {
      if (!tok) return Promise.resolve({ data: { session: null }, error: null });
      return api('/api/session').then(function (r) {
        if (r.ok && r.json && r.json.ok) return { data: { session: { access_token: tok, user: { id: HOST.id } } }, error: null };
        return { data: { session: null }, error: null };
      });
    },
    signOut: function () { setTok(null); store = null; st = null; return Promise.resolve({ error: null }); },
    signInWithOtp: function () { return Promise.resolve({ error: { message: 'disabled' } }); },
    verifyOtp: function () { return Promise.resolve({ data: null, error: { message: 'disabled' } }); },
    updateUser: function () { return Promise.resolve({ error: null }); },
    signInAnonymously: function () { return Promise.resolve({ data: null, error: { message: 'disabled' } }); },
    onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; }
  };

  function channel() {
    var ch = { on: function () { return ch; }, subscribe: function () { return ch; }, unsubscribe: function () {} };
    return ch;
  }

  var client = {
    auth: auth,
    from: function (t) { return new Query(t); },
    rpc: rpc,
    functions: { invoke: invoke },
    channel: channel,
    removeChannel: function () {},
    removeAllChannels: function () {}
  };

  window.SayraEspBackend = { client: client, esp: espApi, api: api, setTok: setTok, hasTok: function () { return !!tok; }, reset: function () { st = null; store = null; stAt = 0; } };
})();
;

/* ==== local-supabase.js ==== */
// ============================================================================
//  local-supabase.js — «Supabase محلی»
//
//  همان فراخوانی‌هایی را که داشبورد به Supabase می‌زند (sb.from(...).select()..., sb.rpc, sb.functions.invoke، sb.auth)
//  از روی داده‌های «خود گوشی» پاسخ می‌دهد؛ پس بقیهٔ صفحه بدون هیچ تغییری آفلاین هم کار می‌کند.
//   • روی گوشی اصلی (اپ اندروید): داده از طریق پل بومی (RaykaNative.localApi) می‌آید.
//   • روی گوشی‌های دیگر (مرورگر، با لینک میزبان / مهمان): داده با fetch از سرور محلی گوشی اصلی می‌آید.
//  داده‌ها: بویه‌ها، تلمتری (از پیامک‌ها)، هشدارها، وضعیت فرمان‌ها (GET /api/data).
// ============================================================================
(function (g) {
    'use strict';

    function cmpValues(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

    function makeClient(transport, opts) {
        opts = opts || {};
        var T = { buoys: [], telemetry: [], buoy_alerts: [], commands: [], hosts: [], guest_sessions: [] };
        var st = { loadedAt: 0, ownerId: '', timer: null, busy: null };

        function refresh() {
            if (st.busy) return st.busy;
            st.busy = (async function () {
                try {
                    var r = await transport.call('GET', '/api/data');
                    if (r.status !== 200) return false;
                    var d = JSON.parse(r.body);
                    T.buoys = d.buoys || [];
                    T.telemetry = d.telemetry || [];
                    T.buoy_alerts = d.alerts || [];
                    T.commands = d.commands || [];
                    st.ownerId = d.owner_id || st.ownerId;
                    st.loadedAt = Date.now();
                    try { window.dispatchEvent(new Event('rayka-local-refresh')); } catch (e) {}
                    return true;
                } catch (e) { return false; } finally { st.busy = null; }
            })();
            return st.busy;
        }
        // v2.6: تازه‌کردن سبک فقط وضعیت فرمان‌ها (برای پیگیری سریع ACK)
        async function refreshCommands() {
            try {
                var r = await transport.call('GET', '/api/commands');
                if (r.status !== 200) return false;
                T.commands = JSON.parse(r.body).commands || [];
                return true;
            } catch (e) { return false; }
        }
        async function ensureLoaded() { if (!st.loadedAt) await refresh(); }

        function Query(table) {
            this.table = table; this.op = 'select'; this.filters = []; this.orders = []; this.lim = null; this.rng = null;
            this.mode = 'many'; this.patch = null;
        }
        var P = Query.prototype;
        P.select = function () { return this; };
        P.insert = function () { this.op = 'insert'; return this; };
        P.upsert = function () { this.op = 'upsert'; return this; };
        P.delete = function () { this.op = 'delete'; return this; };
        P.update = function (patch) { this.op = 'update'; this.patch = patch; return this; };
        P.eq = function (c, v) { this.filters.push(function (r) { return r[c] === v; }); this._eq = (this._eq || []).concat([[c, v]]); return this; };
        P.neq = function (c, v) { this.filters.push(function (r) { return r[c] !== v; }); return this; };
        P.in = function (c, a) { this.filters.push(function (r) { return a.indexOf(r[c]) !== -1; }); return this; };
        P.is = function (c, v) { this.filters.push(function (r) { return v === null ? (r[c] === null || r[c] === undefined) : r[c] === v; }); return this; };
        P.not = function (c, o, v) { this.filters.push(function (r) { return !(v === null ? (r[c] === null || r[c] === undefined) : r[c] === v); }); return this; };
        P.lt = function (c, v) { this.filters.push(function (r) { return r[c] < v; }); return this; };
        P.lte = function (c, v) { this.filters.push(function (r) { return r[c] <= v; }); return this; };
        P.gt = function (c, v) { this.filters.push(function (r) { return r[c] > v; }); return this; };
        P.gte = function (c, v) { this.filters.push(function (r) { return r[c] >= v; }); return this; };
        P.order = function (c, o) { this.orders.push({ c: c, asc: !(o && o.ascending === false), nf: o && o.nullsFirst }); return this; };
        P.limit = function (n) { this.lim = n; return this; };
        P.range = function (a, b) { this.rng = [a, b]; return this; };
        P.single = function () { this.mode = 'single'; return this; };
        P.maybeSingle = function () { this.mode = 'maybe'; return this; };
        P.then = function (res, rej) { return this._run().then(res, rej); };

        P._run = async function () {
            var self = this, table = this.table;
            if (!Object.prototype.hasOwnProperty.call(T, table)) return { data: null, error: null };
            await ensureLoaded();
            var rows = T[table];
            var ignoreOwner = (table === 'buoys' || table === 'buoy_alerts' || table === 'commands');   // یک گوشی = یک میزبان؛ owner_id مهم نیست
            var match = function (r) {
                for (var i = 0; i < self.filters.length; i++) { if (!self.filters[i](r)) return false; }
                return true;
            };
            if (ignoreOwner && this._eq) {
                var f = this.filters.slice(); var eqs = this._eq.filter(function (p) { return p[0] === 'owner_id'; });
                if (eqs.length) { this.filters = []; var keep = this._eq.filter(function (p) { return p[0] !== 'owner_id'; }); this._eq = keep; keep.forEach(function (p) { self.filters.push(function (r) { return r[p[0]] === p[1]; }); }); }
                void f;
            }
            if (this.op === 'insert' || this.op === 'upsert' || this.op === 'delete') return { data: null, error: null };   // آفلاین: بی‌اثر
            if (this.op === 'update') {
                if (table !== 'buoys') return { data: null, error: null };
                var hit = rows.filter(match);
                for (var i = 0; i < hit.length; i++) {
                    Object.keys(this.patch || {}).forEach(function (k) { hit[i][k] = self.patch[k]; });
                    try { await transport.call('POST', '/api/buoy-update', JSON.stringify({ id: hit[i].id, patch: this.patch })); } catch (e) { return { data: null, error: { message: String(e) } }; }
                }
                return { data: null, error: null };
            }
            var out = rows.filter(match);
            for (var oi = this.orders.length - 1; oi >= 0; oi--) {          // مرتب‌سازی پایدار: آخرین order اول
                (function (o) {
                    out = out.map(function (r, i) { return [r, i]; }).sort(function (A, B) {
                        var a = A[0][o.c], b = B[0][o.c];
                        var an = (a === null || a === undefined), bn = (b === null || b === undefined);
                        var nullsFirst = (o.nf === undefined || o.nf === null) ? !o.asc : !!o.nf;   // پیش‌فرض Postgres: صعودی nulls آخر، نزولی nulls اول
                        var c;
                        if (an || bn) c = an && bn ? 0 : (an ? (nullsFirst ? -1 : 1) : (nullsFirst ? 1 : -1));
                        else c = cmpValues(a, b) * (o.asc ? 1 : -1);
                        return c || (A[1] - B[1]);
                    }).map(function (p) { return p[0]; });
                })(this.orders[oi]);
            }
            if (this.rng) out = out.slice(this.rng[0], this.rng[1] + 1);
            if (this.lim !== null) out = out.slice(0, this.lim);
            if (this.mode === 'maybe') return { data: out.length ? out[0] : null, error: null };
            if (this.mode === 'single') return out.length ? { data: out[0], error: null } : { data: null, error: { message: 'no rows' } };
            return { data: out, error: null };
        };

        var offlineErr = function () { return { data: null, error: { message: 'offline' } }; };

        var client = {
            from: function (t) { return new Query(t); },
            rpc: async function (name) {
                if (name === 'ack_all_buoy_alerts') {
                    try { await transport.call('POST', '/api/rpc/ack_all_buoy_alerts', '{}'); } catch (e) { return offlineErr(); }
                    T.buoy_alerts = [];
                    return { data: null, error: null };
                }
                return offlineErr();
            },
            functions: {
                invoke: async function (name, o) {
                    if (name !== 'buoy-command') return offlineErr();
                    var r;
                    try { r = await transport.call('POST', '/api/fn/buoy-command', JSON.stringify((o && o.body) || {})); } catch (e) { return offlineErr(); }
                    if (r.status === 200) { refresh(); return { data: JSON.parse(r.body), error: null }; }
                    return { data: null, error: { message: 'HTTP ' + r.status, context: { text: async function () { return r.body; } } } };
                }
            },
            auth: {
                getSession: async function () { return { data: { session: { user: { id: opts.uid || 'local' } } }, error: null }; },
                getUser: async function () { return { data: { user: { id: opts.uid || 'local' } }, error: null }; },
                signOut: async function () { return { error: null }; },
                onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; },
                signInWithPassword: async function () { return { data: {}, error: { message: 'offline' } }; },
                signInAnonymously: async function () { return { data: {}, error: { message: 'offline' } }; },
                signInWithOtp: async function () { return { data: {}, error: { message: 'offline' } }; },
                verifyOtp: async function () { return { data: {}, error: { message: 'offline' } }; },
                signUp: async function () { return { data: {}, error: { message: 'offline' } }; }
            },
            channel: function () { var ch = { on: function () { return ch; }, subscribe: function (cb) { if (cb) { try { cb('SUBSCRIBED'); } catch (e) {} } return ch; }, unsubscribe: function () {} }; return ch; },
            removeChannel: async function () { return 'ok'; },
            refresh: refresh,
            refreshCommands: refreshCommands,
            start: function (ms) { if (st.timer) return; refresh(); st.timer = setInterval(refresh, ms || 1500); },
            stop: function () { if (st.timer) { clearInterval(st.timer); st.timer = null; } },
            ownerId: function () { return st.ownerId; },
            _tables: T
        };
        return client;
    }

    // ---- نقل داده: اپ اندروید (پل بومی)
    function nativeTransport(N) {
        var seq = 0, wait = {};
        g.__raykaLocalResult = function (id, status, body) {
            var w = wait[id]; if (!w) return;
            delete wait[id]; clearTimeout(w.t); w.res({ status: status, body: body });
        };
        return {
            call: function (method, path, body) {
                return new Promise(function (res, rej) {
                    var id = 'r' + (++seq);
                    var msWait = (window.__RAYKA_WEB && path && path.indexOf('buoy-command') > -1) ? 3600000 : 20000;
                    wait[id] = { res: res, t: setTimeout(function () { delete wait[id]; rej(new Error('timeout')); }, msWait) };
                    try { N.localApi(id, method, path, body || ''); } catch (e) { delete wait[id]; rej(e); }
                });
            }
        };
    }

    // ---- نقل داده: مرورگر گوشی دیگر (سرور محلی گوشی اصلی)
    function fetchTransport(token, base) {
        return {
            call: async function (method, path, body) {
                var url = (base || '') + path + (path.indexOf('?') === -1 ? '?' : '&') + 'k=' + encodeURIComponent(token);
                var r = await fetch(url, { method: method, body: body || undefined, headers: body ? { 'Content-Type': 'application/json' } : undefined, cache: 'no-store' });
                return { status: r.status, body: await r.text() };
            }
        };
    }

    g.RaykaLocalSb = { makeClient: makeClient, nativeTransport: nativeTransport, fetchTransport: fetchTransport };
})(window);
;

/* ==== app-shim.js ==== */
// ============================================================================
//  app-shim.js — اتصال داشبورد (PWA) به اپ اندروید و به «حالت آفلاین / میزبان»
//
//  فقط در دو حالت کار می‌کند و در مرورگر/آیفون (PWA معمولی) هیچ کاری نمی‌کند:
//   ۱) داخل اپ اندروید (اپ window.RaykaNative را می‌سازد)
//   ۲) صفحهٔ باز‌شده از «لینک میزبان / مهمان» گوشی اصلی (سرور محلی window.__RAYKA_LOCAL را می‌گذارد)
//  ظاهر صفحه (رنگ، فونت، اندازه، منو، انیمیشن، صدا) و داده‌هایی که به سرور می‌رود/از سرور می‌آید عوض نمی‌شود.
//  تغییرها فقط وقتی اثر می‌کنند که «اینترنت نیست» یا کاربر «حالت آفلاین» را انتخاب کرده باشد.
// ============================================================================
(function () {
    'use strict';
    var N = window.RaykaNative || null;
    var LOCAL = window.__RAYKA_LOCAL || null;
    if (!N && !LOCAL) return;
    var S = window.RaykaLocalSb;
    window.__RAYKA_APP = !!N;

    // ------------------------------------------------------------------ کمکی‌ها
    function $(id) { return document.getElementById(id); }
    function lang() { try { return currentLang(); } catch (e) { return 'fa'; } }
    function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function toast(m, k) { try { sxToast(m, k || 'ok'); } catch (e) {} }
    function authErr(m) { try { showAuthError(m); } catch (e) { toast(m, 'err'); } }
    function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
    function fmt(ms) { try { return formatDateTime(new Date(ms)); } catch (e) { return new Date(ms).toLocaleString(); } }
    function supaUrl() { return (typeof SUPABASE_URL === 'string' && SUPABASE_URL) ? SUPABASE_URL : 'https://gyjynftzwdcfjjgyuetr.supabase.co'; }

    var TX = {
        fa: {
            offlineBanner: 'اینترنت نیست؛ حالت آفلاین فعال شد (اطلاعات ذخیره‌شده و پیامک‌های دریافتی همین گوشی).',
            backOnline: 'اینترنت برگشت؛ دوباره آنلاین شد.',
            signupNeedsNet: 'برای ثبت‌نام جدید باید به اینترنت وصل باشید. اینترنت را وصل کنید و دوباره تلاش کنید.',
            guestNeedsNet: 'ورود مهمان با اینترنت انجام می‌شود. بدون اینترنت از «لینک مهمان» گوشی میزبان استفاده کنید.',
            offNoFile: 'برای اولین ورود به اینترنت نیاز است (هنوز فایل ورود روی این گوشی ذخیره نشده).',
            offBadCred: 'ایمیل یا رمز اشتباه است.',
            hostTitle: 'حالت میزبان (برای گوشی‌های دیگر)', hostSwitch: 'این گوشی سرور محلی شود',
            hostDesc: 'گوشی‌های دیگر که به وای‌فای یا هات‌اسپات همین گوشی وصل می‌شوند، با لینک (یا QR) زیر وارد می‌شوند؛ بدون اینترنت. «میزبان» می‌تواند فرمان بدهد (همین گوشی پیامک درست را به بویه می‌فرستد)؛ «مهمان» فقط می‌بیند.',
            hostLinkHost: 'لینک میزبان', hostLinkGuest: 'لینک مهمان', hostCopy: 'کپی', hostCopied: 'کپی شد',
            hostNoIp: 'ابتدا به وای‌فای وصل شوید یا هات‌اسپات همین گوشی را روشن کنید.', hostAddr: 'آدرس این گوشی',
            hostNewTokens: 'ساخت لینک‌های جدید', hostNewAsk: 'لینک‌های جدید ساخته شود؟ لینک‌ها و QRهای قبلی دیگر کار نمی‌کنند.',
            rsMenu: 'تنظیمات ارسال (SMS)', rsTitle: 'تنظیمات ارسال (SMS)', rsTab1: 'تنظیمات ارسال و سرور', rsTab2: 'پیامک‌ها', rsNumBad: 'شماره معتبر نیست (۱۰ تا ۱۵ رقم)', rsNumDup: 'این شماره قبلاً اضافه شده', rsNumOk: 'شماره اضافه شد',
            rsStatus: 'وضعیت و صف', rsServiceOn: 'سرویس واسط روشن است', rsServiceOff: 'سرویس واسط خاموش است', rsStart: 'روشن کردن', rsStop: 'خاموش کردن',
            rsTotal: 'کل پیامک', rsSynced: 'ارسال‌شده به سرور', rsQueued: 'در صف انتظار', rsFlush: 'ارسال مجدد صف', rsCheck: 'چک فرمان‌های بویه',
            rsSend: 'ارسال و سرورها', rsOnlineSw: 'ارسال پیامک‌ها به سرور اصلی (آنلاین)', rsOfflineSw: 'ارسال به سرور محلی (آفلاین)',
            rsMainUrl: 'آدرس سرور اصلی (دریافت پیامک)', rsLocalUrl: 'آدرس سرور محلی', rsOutMain: 'آدرس فرمان‌های سرور اصلی', rsOutLocal: 'آدرس فرمان‌های محلی',
            rsKeyword: 'کلمهٔ شروع پیامک‌ها', rsKey: 'کلید واسط (خالی = بدون تغییر)', rsSave: 'ذخیره', rsSaved: 'ذخیره شد',
            rsAllowed: 'شماره‌های مجاز (باید خالی بماند)', rsAdd: 'افزودن', rsNumber: 'شماره', rsEmpty: 'هیچ مورد مجازی نیست؛ همهٔ شماره‌ها پذیرفته می‌شوند.',
            rsInbox: 'پیامک‌های دریافتی', rsQueue: 'در صف انتظار (هنوز به سرور نرفته)', rsOutbox: 'پیامک‌های ارسالی به بویه (تاریخچه)',
            rsNone: 'موردی نیست', rsSentOk: 'ارسال شد', rsQueuedBadge: 'در صف', rsFailed: 'ناموفق', rsOnline: 'آنلاین', rsLocalMode: 'محلی',
            rsPerms: 'مجوزها', rsPermSms: 'مجوز پیامک', rsPermNotif: 'مجوز اعلان', rsBattery: 'بدون محدودیت باتری', rsGrant: 'درخواست مجوزها', rsBatBtn: 'تنظیم باتری',
            rsOk: 'فعال', rsNo: 'غیرفعال', rsDiag: 'وضعیت دریافت فرمان', rsStorage: 'محل ذخیره', rsVersion: 'نسخه اپ', rsAt: 'ثانیه پیش'
        },
        en: {
            offlineBanner: 'No internet: offline mode is on (saved data and the SMS received by this phone).',
            backOnline: 'Internet is back; online again.',
            signupNeedsNet: 'A new registration needs the internet. Connect and try again.',
            guestNeedsNet: 'Guest login needs the internet. Without it, use the host phone\'s "guest link".',
            offNoFile: 'The first login needs the internet (no login file is saved on this phone yet).',
            offBadCred: 'Wrong email or password.',
            hostTitle: 'Host mode (for other phones)', hostSwitch: 'Make this phone a local server',
            hostDesc: 'Other phones connected to this phone\'s Wi-Fi or hotspot enter with the link (or QR) below, with no internet. A "host" can give commands (this phone sends the right SMS to the buoy); a "guest" can only watch.',
            hostLinkHost: 'Host link', hostLinkGuest: 'Guest link', hostCopy: 'Copy', hostCopied: 'Copied',
            hostNoIp: 'Connect to Wi-Fi first, or turn on this phone\'s hotspot.', hostAddr: 'This phone\'s address',
            hostNewTokens: 'Create new links', hostNewAsk: 'Create new links? The old links and QR codes will stop working.',
            rsMenu: 'SMS sending settings', rsTitle: 'SMS sending settings', rsTab1: 'Sending & server', rsTab2: 'Messages', rsNumBad: 'Invalid number (10-15 digits)', rsNumDup: 'Number already added', rsNumOk: 'Number added',
            rsStatus: 'Status and queue', rsServiceOn: 'Relay service is running', rsServiceOff: 'Relay service is stopped', rsStart: 'Start', rsStop: 'Stop',
            rsTotal: 'Total SMS', rsSynced: 'Sent to the server', rsQueued: 'Waiting in queue', rsFlush: 'Send the queue again', rsCheck: 'Check buoy commands',
            rsSend: 'Sending and servers', rsOnlineSw: 'Send SMS to the main server (online)', rsOfflineSw: 'Send to the local server (offline)',
            rsMainUrl: 'Main server address (SMS in)', rsLocalUrl: 'Local server address', rsOutMain: 'Main server commands address', rsOutLocal: 'Local commands address',
            rsKeyword: 'SMS starting word', rsKey: 'Relay key (empty = unchanged)', rsSave: 'Save', rsSaved: 'Saved',
            rsAllowed: 'Allowed numbers (should stay empty)', rsAdd: 'Add', rsNumber: 'Number', rsEmpty: 'No restriction; every number is accepted.',
            rsInbox: 'Received SMS', rsQueue: 'Waiting in queue (not on the server yet)', rsOutbox: 'SMS sent to buoys (history)',
            rsNone: 'Nothing', rsSentOk: 'Sent', rsQueuedBadge: 'Queued', rsFailed: 'Failed', rsOnline: 'online', rsLocalMode: 'local',
            rsPerms: 'Permissions', rsPermSms: 'SMS permission', rsPermNotif: 'Notification permission', rsBattery: 'No battery restriction', rsGrant: 'Request permissions', rsBatBtn: 'Battery setting',
            rsOk: 'On', rsNo: 'Off', rsDiag: 'Command fetch status', rsStorage: 'Storage', rsVersion: 'App version', rsAt: 's ago'
        },
        ar: {
            offlineBanner: 'لا يوجد إنترنت: تم تفعيل وضع عدم الاتصال (البيانات المحفوظة والرسائل المستلمة).',
            backOnline: 'عاد الإنترنت؛ أصبحت متصلاً.',
            signupNeedsNet: 'التسجيل الجديد يحتاج إلى الإنترنت. اتصل وحاول مرة أخرى.',
            guestNeedsNet: 'دخول الضيف يحتاج إلى الإنترنت. بدونه استخدم «رابط الضيف» من هاتف المضيف.',
            offNoFile: 'أول دخول يحتاج إلى الإنترنت (لا يوجد ملف دخول محفوظ على هذا الهاتف).',
            offBadCred: 'البريد أو كلمة المرور غير صحيحة.',
            hostTitle: 'وضع المضيف (للهواتف الأخرى)', hostSwitch: 'اجعل هذا الهاتف خادماً محلياً',
            hostDesc: 'الهواتف الأخرى المتصلة بواي فاي أو هوت سبوت هذا الهاتف تدخل بالرابط (أو QR) أدناه دون إنترنت. «المضيف» يستطيع إعطاء الأوامر (يرسل هذا الهاتف الرسالة الصحيحة إلى العوامة)؛ «الضيف» يشاهد فقط.',
            hostLinkHost: 'رابط المضيف', hostLinkGuest: 'رابط الضيف', hostCopy: 'نسخ', hostCopied: 'تم النسخ',
            hostNoIp: 'اتصل بواي فاي أولاً أو شغّل هوت سبوت هذا الهاتف.', hostAddr: 'عنوان هذا الهاتف',
            hostNewTokens: 'إنشاء روابط جديدة', hostNewAsk: 'إنشاء روابط جديدة؟ ستتوقف الروابط ورموز QR القديمة.',
            rsMenu: 'إعدادات الإرسال (SMS)', rsTitle: 'إعدادات الإرسال (SMS)', rsTab1: 'الإرسال والخادم', rsTab2: 'الرسائل', rsNumBad: 'رقم غير صالح (10-15 رقماً)', rsNumDup: 'الرقم مضاف مسبقاً', rsNumOk: 'تمت إضافة الرقم',
            rsStatus: 'الحالة والطابور', rsServiceOn: 'خدمة الوسيط تعمل', rsServiceOff: 'خدمة الوسيط متوقفة', rsStart: 'تشغيل', rsStop: 'إيقاف',
            rsTotal: 'إجمالي الرسائل', rsSynced: 'أُرسلت إلى الخادم', rsQueued: 'في الانتظار', rsFlush: 'إعادة إرسال الطابور', rsCheck: 'فحص أوامر العوامة',
            rsSend: 'الإرسال والخوادم', rsOnlineSw: 'إرسال الرسائل إلى الخادم الرئيسي (متصل)', rsOfflineSw: 'إرسال إلى الخادم المحلي (غير متصل)',
            rsMainUrl: 'عنوان الخادم الرئيسي (استلام الرسائل)', rsLocalUrl: 'عنوان الخادم المحلي', rsOutMain: 'عنوان أوامر الخادم الرئيسي', rsOutLocal: 'عنوان الأوامر المحلي',
            rsKeyword: 'كلمة بداية الرسائل', rsKey: 'مفتاح الوسيط (فارغ = بدون تغيير)', rsSave: 'حفظ', rsSaved: 'تم الحفظ',
            rsAllowed: 'الأرقام المسموحة (يجب أن تبقى فارغة)', rsAdd: 'إضافة', rsNumber: 'رقم', rsEmpty: 'لا قيود؛ كل الأرقام مقبولة.',
            rsInbox: 'الرسائل المستلمة', rsQueue: 'في الانتظار (لم تصل الخادم بعد)', rsOutbox: 'الرسائل المرسلة إلى العوامات (السجل)',
            rsNone: 'لا يوجد', rsSentOk: 'أُرسلت', rsQueuedBadge: 'في الطابور', rsFailed: 'فشلت', rsOnline: 'متصل', rsLocalMode: 'محلي',
            rsPerms: 'الأذونات', rsPermSms: 'إذن الرسائل', rsPermNotif: 'إذن الإشعارات', rsBattery: 'بدون قيود البطارية', rsGrant: 'طلب الأذونات', rsBatBtn: 'إعداد البطارية',
            rsOk: 'مفعّل', rsNo: 'معطّل', rsDiag: 'حالة جلب الأوامر', rsStorage: 'مكان التخزين', rsVersion: 'إصدار التطبيق', rsAt: 'ث مضت'
        }
    };
    function tt(k) { var t = TX[lang()] || TX.fa; return (t[k] !== undefined) ? t[k] : TX.fa[k]; }

    // ---- فایل‌های ماندگار: فایل بومی (امن‌تر) + آینه در localStorage
    function fget(n) { var v = ''; try { if (N) v = N.fileGet(n) || ''; } catch (e) {} if (!v) { try { v = localStorage.getItem('rayka_f_' + n) || ''; } catch (e) {} } return v; }
    function fset(n, v) { try { if (N) N.fileSet(n, v); } catch (e) {} try { localStorage.setItem('rayka_f_' + n, v); } catch (e) {} }
    function fdel(n) { try { if (N) N.fileDelete(n); } catch (e) {} try { localStorage.removeItem('rayka_f_' + n); } catch (e) {} }
    function jget(n) { try { return JSON.parse(fget(n) || 'null'); } catch (e) { return null; } }

    // ====================================================================== ۱) پیکربندی خودکار، آلارم، لرزش، دانلود (فقط اپ اندروید)
    if (N && !window.__RAYKA_WEB) {
        function pushRelayKey() {
            try { if (typeof relayKeyValue === 'string' && relayKeyValue) N.setRelayKey(relayKeyValue, supaUrl()); } catch (e) {}
        }
        if (typeof window.renderRelayKey === 'function') {
            var _render = window.renderRelayKey;
            window.renderRelayKey = function () { var r = _render.apply(this, arguments); pushRelayKey(); return r; };
        }
        // اعلان هشدار با برنامهٔ بسته: در اپ، آلارم بومی جای Web Push را می‌گیرد
        var PUSHTX = {
            fa: { ok: 'فعال است ✓ (آلارم بومی اپ: صدا و لرزش، حتی وقتی برنامه بسته است)', note: 'در این اپ، هشدار نشتی یا باتری کم همان لحظه که پیامک بویه به این گوشی می‌رسد (بدون نیاز به اینترنت) با صدا و لرزش و اعلان اعلام می‌شود و تا زدن «دیدم» ادامه دارد.' },
            en: { ok: 'Enabled ✓ (native app alarm: sound and vibration, even when the app is closed)', note: 'In this app a leak or low-battery alert rings with sound, vibration and a notification the moment the buoy SMS reaches this phone (no internet needed), and keeps going until you press "seen".' },
            ar: { ok: 'مفعّل ✓ (إنذار التطبيق: صوت واهتزاز حتى عند إغلاق التطبيق)', note: 'في هذا التطبيق يرنّ تنبيه التسرب أو البطارية المنخفضة بالصوت والاهتزاز والإشعار لحظة وصول رسالة العوامة إلى هذا الهاتف (دون إنترنت) ويستمر حتى تضغط «تمت المشاهدة».' }
        };
        try { ['fa', 'en', 'ar'].forEach(function (l) { if (translations && translations[l]) translations[l].pushNote = PUSHTX[l].note; }); } catch (e) {}
        window.pushSupported = function () { return true; };
        window.ensurePushSubscription = async function () { return 'ok'; };
        window.refreshPushStatus = async function () { var el = $('push-status'); if (el) { el.innerText = (PUSHTX[lang()] || PUSHTX.fa).ok; el.style.color = '#10b981'; } };
        window.enablePush = async function () { await window.refreshPushStatus(); };
        window.testPush = async function () { try { N.testAlarm(); } catch (e) {} };
        window.removeThisDevicePush = async function () {};
        try {
            navigator.vibrate = function (p) {
                var arr = (Array.isArray(p) ? p : [p]).map(function (x) { return Math.max(0, Number(x) || 0); });
                try { N.vibrate(JSON.stringify(arr)); } catch (e) {}
                return true;
            };
        } catch (e) {}
        var _click = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function () {
            try {
                if (this.hasAttribute('download') && /^blob:/.test(this.href)) {
                    var name = this.getAttribute('download'), url = this.href;
                    fetch(url).then(function (r) { return r.blob(); }).then(function (b) {
                        var fr = new FileReader();
                        fr.onloadend = function () { try { N.saveFile(String(fr.result), name || 'download', b.type || 'application/octet-stream'); } catch (e) {} };
                        fr.readAsDataURL(b);
                    });
                    return;
                }
            } catch (e) {}
            return _click.apply(this, arguments);
        };
    }
    if (typeof window.ackAllAlerts === 'function') {
        var _ack = window.ackAllAlerts;
        window.ackAllAlerts = async function () { var r = await _ack.apply(this, arguments); try { if (N) N.stopAlarm(); } catch (e) {} return r; };
    }

    // ====================================================================== ۲) پس‌زمینهٔ داده: واقعی (Supabase) یا محلی (خود گوشی)
    var realSb = null, localSb = null, backend = 'real', autoOffline = false, netOk = true, failCount = 0, pendingCred = null;

    function ensureLocalSb() {
        if (localSb) return localSb;
        var tr = LOCAL ? S.fetchTransport(LOCAL.k, '') : S.nativeTransport(N);
        var uid = LOCAL ? ('local-' + LOCAL.role) : ((typeof currentUser !== 'undefined' && currentUser && currentUser.uid) || 'local');
        localSb = S.makeClient(tr, { uid: uid });
        return localSb;
    }
    function wrapBuilder(b, onResult) {      // همان پرس‌وجوی خود صفحه را می‌گذارد و فقط نتیجه را برای «آخرین اطلاعات» کپی می‌کند
        return new Proxy(b, {
            get: function (t, p) {
                var v = t[p];
                if (p === 'then') return function (res, rej) { return t.then(function (r) { try { onResult(r); } catch (e) {} return r; }).then(res, rej); };
                if (typeof v === 'function') return function () { var r = v.apply(t, arguments); return (r && typeof r === 'object' && typeof r.then === 'function') ? wrapBuilder(r, onResult) : r; };
                return v;
            }
        });
    }
    function captureFleet(r) {                // فقط ردیف‌های «کامل» بویه‌ها (نه پرس‌وجوی چندستونه‌ی وضعیت جفت‌شدن)
        if (!N || !r || r.error || !Array.isArray(r.data) || !r.data.length) return;
        var f = r.data[0];
        if (f && typeof f === 'object' && ('owner_id' in f) && ('meta' in f) && ('sim_number' in f)) { try { N.fleetSave(JSON.stringify(r.data)); } catch (e) {} }
    }
    function patchReal() {
        try {
            if (!N || typeof sb === 'undefined' || !sb || backend !== 'real' || sb.__raykaPatched) return;
            var orig = sb.from.bind(sb);
            sb.from = function (t) { var b = orig(t); return t === 'buoys' ? wrapBuilder(b, captureFleet) : b; };
            sb.__raykaPatched = true;
        } catch (e) {}
    }
    var espTimer = null, espSig = null, espN = 0;
    function stopEspPoll() { if (espTimer) { clearInterval(espTimer); espTimer = null; } espSig = null; }
    function startEspPoll() {
        stopEspPoll();
        espTimer = setInterval(function () {
            if (backend !== 'esp' || document.hidden) return;
            try { fetchLatestTelemetryForAllBuoys(); } catch (e) {}
            if (!window.SayraEspBackend) return;
            window.SayraEspBackend.esp.state(true).then(async function (st) {
                var sig = JSON.stringify(st && st.set);
                if (espSig !== null && sig !== espSig) {
                    try { if (typeof syncBuoyStatesFromBackend === 'function') await syncBuoyStatesFromBackend(); } catch (e) {}
                    try { window.dispatchEvent(new Event('esp-settings')); } catch (e) {}
                }
                espSig = sig;
            }).catch(function () {});
        }, 1500);
    }
    function useBackend(which) {
        if (which === 'local' || which === 'esp') {
            if (backend === 'real') realSb = sb;
            stopEspPoll();
            if (which === 'esp' && window.SayraEspBackend) {
                if (localSb) localSb.stop();
                sb = window.SayraEspBackend.client; supabaseReady = true; backend = 'esp'; startEspPoll();
            } else {
                sb = ensureLocalSb(); supabaseReady = true; localSb.start(1500); backend = 'local';
            }
        } else {
            stopEspPoll();
            if (realSb) sb = realSb;
            backend = 'real';
            if (localSb) localSb.stop();
            patchReal();
        }
        try { if (window.__setConnMode) window.__setConnMode(backend === 'real' ? 'online' : (backend === 'esp' ? 'esp' : 'sms')); } catch (e) {}
    }
    function syncBackend() {
        if (LOCAL || !N) return;
        var want = appState.connectionMode === 'offline' ? (backend === 'esp' ? 'esp' : 'local') : 'real';
        if (want !== backend || want === 'local') useBackend(want);
    }

    // اتصال به اینترنت واقعاً هست؟ (Wi-Fi بدون اینترنت هم «آفلاین» حساب می‌شود)
    async function probe(ms) {
        try {
            var c = new AbortController(), t = setTimeout(function () { c.abort(); }, ms || 2500);
            await fetch(supaUrl() + '/auth/v1/health', { method: 'GET', mode: 'no-cors', cache: 'no-store', signal: c.signal });
            clearTimeout(t); netOk = true;
        } catch (e) { netOk = false; }
        return netOk;
    }

    // ---- هر بار که صفحه «حالت اتصال» را عوض می‌کند، پس‌زمینهٔ داده هم عوض شود
    if (!LOCAL && typeof window.startTelemetryPipeline === 'function') {
        var _stp = window.startTelemetryPipeline;
        window.startTelemetryPipeline = function () { try { syncBackend(); } catch (e) {} return _stp.apply(this, arguments); };
    }
    // «حالت آفلاین» صفحه: به‌جای آدرس سرور محلی، از داده‌های همین گوشی (پیامک‌های دریافتی) می‌خواند
    function syncLocalBuoysToUi() {
        if (!localSb || !localSb._tables) return;
        var rows = localSb._tables.buoys || [];
        if (typeof window.applyBuoyRowState === 'function') {
            rows.forEach(function (row) { try { window.applyBuoyRowState(row); } catch (e) {} });
        }
    }
    window.addEventListener('rayka-local-refresh', function () {
        if (backend !== 'local') return;
        syncLocalBuoysToUi();
        try { fetchLatestTelemetryForAllBuoys(); } catch (e) {}
        try { if (typeof fetchAlerts === 'function') fetchAlerts(); } catch (e) {}
    });
    window.pollLocalNetworkTelemetry = async function () {
        if (backend === 'esp') {
            try { if (typeof syncBuoyStatesFromBackend === 'function') await syncBuoyStatesFromBackend(); } catch (e) {}
            try { await fetchLatestTelemetryForAllBuoys(); } catch (e) {}
            return;
        }
        if (!localSb) return;
        await localSb.refresh();
        syncLocalBuoysToUi();
        try { await fetchLatestTelemetryForAllBuoys(); } catch (e) {}
    };
    // پیامک جدید رسید (از اپ): فوراً تازه کن، بدون منتظر ماندن برای زمان‌سنج
    window.__raykaOnSms = function () {
        if (backend !== 'local' || !localSb) return;
        localSb.refresh().then(function () {
            syncLocalBuoysToUi();
            try { fetchLatestTelemetryForAllBuoys(); } catch (e) {}
            try { if (typeof fetchAlerts === 'function') fetchAlerts(); } catch (e) {}
        });
    };

    // ---- «آخرین اطلاعات» هر بویه در فایل lastinfo.json (برای بالا آمدن بدون اینترنت)
    var lastInfo = jget('lastinfo.json') || {}, liTimer = null;
    if (typeof window.applyTelemetryToBuoy === 'function') {
        var _apply = window.applyTelemetryToBuoy;
        window.applyTelemetryToBuoy = function (t) {
            var r = _apply.apply(this, arguments);
            try {
                if (t && t.buoy_id) {
                    var _pv = lastInfo[t.buoy_id], _pm = _pv ? (Date.parse(_pv.device_ts) || 0) : 0, _nm = Date.parse(t.device_ts) || 0;
                    if (_pv && _nm && _nm < _pm) return r;           // ردیف قدیمی‌تر از آنچه ذخیره شده است: نادیده بگیر
                    lastInfo[t.buoy_id] = t;
                    if (!liTimer) liTimer = setTimeout(function () { liTimer = null; fset('lastinfo.json', JSON.stringify(lastInfo)); }, 4000);
                }
            } catch (e) {}
            return r;
        };
    }
    async function restoreLastInfo() {
        var li = jget('lastinfo.json'); if (!li) return;
        var real = window.cacheTelemetryLocally;
        window.cacheTelemetryLocally = async function () {};          // دوباره در پایگاه محلی تکرار نشود
        try { for (var id in li) { try { await window.applyTelemetryToBuoy(li[id], { alreadyOnServer: true }); } catch (e) {} } }
        finally { window.cacheTelemetryLocally = real; }
    }

    // ورود آنلاین: اگر آخرین اطلاعات ذخیره‌شده (مثلاً از پیامک آفلاین) از سرور جدیدتر است، همان نشان داده شود و به سرور فرستاده شود
    (function hookEnterApp47() {
        var _e = window.enterApp;
        if (typeof _e !== 'function' || _e.__v47) return;
        window.enterApp = async function () {
            var r = await _e.apply(this, arguments);
            try { if (backend === 'real') { await restoreLastInfo(); } } catch (e) {}
            try { setTimeout(function () { if (window.__raykaWebSms && window.__raykaWebSms.flushUnsynced) window.__raykaWebSms.flushUnsynced(true); }, 1500); } catch (e) {}
            return r;
        };
        window.enterApp.__v47 = true;
    })();

    // ====================================================================== ۳) فایل ورود و ورود آفلاین (فقط اپ)
    var LOGIN = 'login.json';
    function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
    async function hashPass(pass, saltHex) {
        if (!(window.crypto && crypto.subtle)) return '';
        var salt = new Uint8Array((saltHex.match(/../g) || []).map(function (h) { return parseInt(h, 16); }));
        var key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
        return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: 100000 }, key, 256));
    }
    function randHex(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return hex(a); }
    async function saveLogin(user, cred) {
        var old = jget(LOGIN) || {};
        var o = { v: 1, savedAt: Date.now(), loggedOut: false, user: user, email: old.email || '', salt: old.salt || '', hash: old.hash || '' };
        if (cred && cred.email && cred.password) {
            try { var salt = randHex(16); o.email = cred.email; o.salt = salt; o.hash = await hashPass(cred.password, salt); } catch (e) {}
        }
        fset(LOGIN, JSON.stringify(o));
    }
    async function restoreOffline(lf) {
        autoOffline = true; offlineNoNet = true;
        appState.connectionMode = 'offline'; pendingState.connectionMode = 'offline';
        try { applyConnectionModeState('offline'); } catch (e) {}
        useBackend('local');
        currentUser = lf.user;
        await enterApp();
        await restoreLastInfo();
        try { startTelemetryPipeline(); } catch (e) {}
        toast(tt('offlineBanner'), 'ok');
    }
    async function offlineLogin(identifier, pass) {
        var lf = jget(LOGIN);
        if (!lf || !lf.user || !lf.hash) { authErr(tt('offNoFile')); return; }
        var ids = [lf.email, lf.user.email, lf.user.username, lf.user.mobile].filter(Boolean).map(function (x) { return String(x).toLowerCase(); });
        if (ids.indexOf(identifier) === -1) { authErr(tt('offBadCred')); return; }
        var h = ''; try { h = await hashPass(pass, lf.salt); } catch (e) {}
        if (!h || h !== lf.hash) { authErr(tt('offBadCred')); return; }
        try { hideAuthError(); } catch (e) {}
        await restoreOffline(lf);
    }
    async function goOffline(auto, kind) {
        autoOffline = !!auto; offlineNoNet = !netOk;
        // قبل از رفتن به آفلاین، بویه‌های ثبت‌شدهٔ فعلی را فوراً در حافظهٔ محلی ذخیره کن تا هرگز پاک نشوند
        try { if (window.__raykaWebSms && window.__raykaWebSms.snapshotFleet) window.__raykaWebSms.snapshotFleet(); } catch (e) {}
        appState.connectionMode = 'offline'; pendingState.connectionMode = 'offline';
        try { applyConnectionModeState('offline'); } catch (e) {}
        useBackend(kind === 'esp' ? 'esp' : 'local');
        try { if (backend === 'local' && localSb) await localSb.refresh(); } catch (e) {}
        try { await loadFleetFromServer(); } catch (e) {}
        try { await restoreLastInfo(); } catch (e) {}
        try { startTelemetryPipeline(); } catch (e) {}
        toast(tt('offlineBanner'), 'ok');
    }
    async function goOnline() {
        autoOffline = false; offlineNoNet = false;
        appState.connectionMode = 'online'; pendingState.connectionMode = 'online';
        try { applyConnectionModeState('online'); } catch (e) {}
        useBackend('real');
        try { await loadFleetFromServer(); } catch (e) {}
        // ابتدا پیامک‌های ثبت‌شده در حالت آفلاین را به سرور بفرست تا بقیهٔ گوشی‌ها هم ببینند (حداکثر ۸ ثانیه صبر)
        try {
            if (window.__raykaWebSms && typeof window.__raykaWebSms.flushUnsynced === 'function') {
                await Promise.race([window.__raykaWebSms.flushUnsynced(true), new Promise(function (r) { setTimeout(r, 8000); })]);
            }
        } catch (e) {}
        try { startTelemetryPipeline(); } catch (e) {}
        syncDirty();
        try { if (typeof syncPendingTelemetryToServer === 'function') syncPendingTelemetryToServer(); } catch (e) {}
        toast(tt('backOnline'), 'ok');
    }
    async function syncDirty() {            // تغییرهای آفلاین (بعد از ACK بویه) به سرور برسد تا بقیه هم ببینند
        if (!N || backend !== 'real' || !realSb) return;
        var list; try { list = JSON.parse(N.fleetDirty() || '[]'); } catch (e) { return; }
        for (var i = 0; i < list.length; i++) {
            try { var r = await realSb.from('buoys').update(list[i].patch).eq('id', list[i].id); if (!r.error) N.fleetClearDirty(list[i].id); } catch (e) {}
        }
    }
    // هر ۱۵ ثانیه: اینترنت هست؟ نبود ← اعلان آبی «انتقال به آفلاین؟»؛ برگشت (وقتی به‌خاطر قطعی آفلاین شده‌ایم) ← «برگردیم به آنلاین؟»
    var offerAt = { off: 0, on: 0 }, offlineNoNet = false, OFFER_GAP = 10 * 60 * 1000;
    async function netTick() {
        var ok = await probe(2500);
        if (!ok) ok = await probe(2500);                 // یک بار دوباره: لرزش لحظه‌ای وای‌فای، قطعی حساب نشود
        failCount = ok ? 0 : failCount + 1;
        if (!currentUser) return;
        var host = currentUser.role === 'host';
        var offer = window.__raykaOffer || null;
        if (ok) {
            offerAt.off = 0;
            if (autoOffline && backend !== 'esp') { await goOnline(); return; }
            if (backend === 'real') { syncDirty(); return; }
            if (host && offlineNoNet && offer && Date.now() - offerAt.on > OFFER_GAP) { offerAt.on = Date.now(); offer.online(); }
        } else {
            offerAt.on = 0;
            if (backend === 'real' && appState.connectionMode === 'online' && host && offer && Date.now() - offerAt.off > OFFER_GAP) { offerAt.off = Date.now(); offer.offline(); }
        }
    }

    if (N) {
        var _enter = window.enterApp;
        window.enterApp = async function () {
            patchReal();
            var r = await _enter.apply(this, arguments);
            try { if (currentUser) { await saveLogin(JSON.parse(JSON.stringify(currentUser)), pendingCred); pendingCred = null; } } catch (e) {}
            return r;
        };
        var _login = window.hostLoginSubmit;
        if (typeof _login === 'function') {
            window.hostLoginSubmit = async function () {
                var email = (($('hostLoginUsername') && $('hostLoginUsername').value) || '').trim().toLowerCase();
                var pass = $('hostLoginPassword') ? $('hostLoginPassword').value : '';
                if (!(await probe(2500))) return offlineLogin(email, pass);        // بدون اینترنت: ورود با فایل ورود
                pendingCred = { email: email, password: pass };
                return _login.apply(this, arguments);
            };
        }
        // ثبت‌نام جدید (و ورود مهمان با QR) فقط با اینترنت
        var _send = window.sendActivationCode;
        if (typeof _send === 'function') window.sendActivationCode = async function () { if (!(await probe(2500))) { authErr(tt('signupNeedsNet')); return; } return _send.apply(this, arguments); };
        var _guest = window.guestLoginSubmit;
        if (typeof _guest === 'function') window.guestLoginSubmit = async function () { if (!(await probe(2500))) { authErr(tt('guestNeedsNet')); return; } return _guest.apply(this, arguments); };
        var _logout = window.logout;
        if (typeof _logout === 'function') window.logout = async function () { var lf = jget(LOGIN); if (lf) { lf.loggedOut = true; fset(LOGIN, JSON.stringify(lf)); } autoOffline = false; offlineNoNet = false; if (backend === 'esp') useBackend('real'); return _logout.apply(this, arguments); };
    }

    // ====================================================================== ۴) گوشی‌های دیگر: ورود مستقیم با لینک میزبان / مهمان
    async function bootRemote() {
        var ls = ensureLocalSb();
        var ok = await ls.refresh();
        if (!ok) { authErr('اتصال به گوشی میزبان برقرار نشد / Cannot reach the host phone'); return; }
        backend = 'local'; sb = ls; supabaseReady = true; try { window.__setConnMode('sms'); } catch (e) {}
        appState.connectionMode = 'online'; pendingState.connectionMode = 'online';
        var owner = ls.ownerId() || ('local-' + LOCAL.role);
        currentUser = { role: LOCAL.role, uid: owner, username: LOCAL.role === 'host' ? 'میزبان محلی' : 'مهمان محلی', email: '', mobile: '', referralCode: '', hostUid: owner, local: true };
        ls.start(1500);
        window.logout = async function () { location.reload(); };
        await enterApp();
        try { startTelemetryPipeline(); } catch (e) {}
        var guard = setInterval(function () { var a = $('auth-screen'); if (a && a.style.display !== 'none' && currentUser) a.style.display = 'none'; }, 800);
        setTimeout(function () { clearInterval(guard); }, 6000);
    }

    // ====================================================================== ۵) حالت میزبان در «تنظیمات سیستم»: دو لینک + QR (فقط اپ)
    function copyText(txt) {
        try { if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(txt); return; } } catch (e) {}
        var ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); } catch (e) {} document.body.removeChild(ta);
    }
    function qrImg(text) {
        try { var q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createDataURL(4, 3); } catch (e) { return ''; }
    }
    var hostIpIndex = 0;
    function buildHostBlock() {
        if (!N || window.__RAYKA_WEB || $('host-mode-block')) return;
        var inp = $('local-server-url'); var anchor = inp ? (inp.closest('.mt-3') || inp.parentElement) : null;
        if (!anchor) { var sec = $('sec-settings'); anchor = sec ? sec.querySelector('.card') : null; }
        if (!anchor) return;
        var d = document.createElement('div');
        d.id = 'host-mode-block'; d.className = 'mt-3 pt-3 border-top border-secondary';
        d.innerHTML =
            '<label class="form-label fw-bold" id="hm-title"></label>' +
            '<div class="form-check form-switch mb-2"><input class="form-check-input" type="checkbox" id="host-mode-switch"/><label class="form-check-label small" for="host-mode-switch" id="hm-switch"></label></div>' +
            '<p class="locked-note mb-2" id="hm-desc"></p>' +
            '<div id="host-mode-links" style="display:none">' +
            '<div class="small text-muted mb-2"><span id="hm-addr-label"></span>: <select class="form-select form-select-sm d-inline-block w-auto" id="hm-ip"></select></div>' +
            '<div class="row g-3">' +
            '<div class="col-12 col-md-6"><div class="small fw-bold mb-1" id="hm-host-t"></div><div class="input-group input-group-sm mb-2"><input class="form-control" dir="ltr" readonly id="hm-host-url" type="text"/><button class="btn btn-outline-secondary" type="button" id="hm-host-copy"></button></div><img id="hm-host-qr" alt="" style="width:170px;max-width:100%;background:#fff;padding:6px;border-radius:8px"/></div>' +
            '<div class="col-12 col-md-6"><div class="small fw-bold mb-1" id="hm-guest-t"></div><div class="input-group input-group-sm mb-2"><input class="form-control" dir="ltr" readonly id="hm-guest-url" type="text"/><button class="btn btn-outline-secondary" type="button" id="hm-guest-copy"></button></div><img id="hm-guest-qr" alt="" style="width:170px;max-width:100%;background:#fff;padding:6px;border-radius:8px"/></div>' +
            '</div><button class="btn btn-outline-warning btn-sm mt-3" type="button" id="hm-new"></button></div>' +
            '<div class="small text-muted mt-1" id="hm-noip" style="display:none"></div>';
        anchor.insertAdjacentElement('afterend', d);
        $('host-mode-switch').addEventListener('change', function () { try { N.hostSet(this.checked); } catch (e) {} setTimeout(renderHostBlock, 400); });
        $('hm-ip').addEventListener('change', function () { hostIpIndex = this.selectedIndex; renderHostBlock(); });
        $('hm-host-copy').addEventListener('click', function () { copyText($('hm-host-url').value); toast(tt('hostCopied')); });
        $('hm-guest-copy').addEventListener('click', function () { copyText($('hm-guest-url').value); toast(tt('hostCopied')); });
        $('hm-new').addEventListener('click', function () {
            try { sxAsk(tt('hostNewAsk'), function () { try { N.hostNewTokens(); } catch (e) {} renderHostBlock(); }); } catch (e) {}
        });
        renderHostBlock();
        setInterval(renderHostBlock, 5000);            // آدرس با روشن/خاموش‌شدن هات‌اسپات عوض می‌شود
    }
    function renderHostBlock() {
        var b = $('host-mode-block'); if (!b || !N) return;
        var info; try { info = JSON.parse(N.hostInfo()); } catch (e) { return; }
        $('hm-title').innerText = tt('hostTitle'); $('hm-switch').innerText = tt('hostSwitch'); $('hm-desc').innerText = tt('hostDesc');
        $('hm-addr-label').innerText = tt('hostAddr'); $('hm-host-t').innerText = tt('hostLinkHost'); $('hm-guest-t').innerText = tt('hostLinkGuest');
        $('hm-host-copy').innerText = tt('hostCopy'); $('hm-guest-copy').innerText = tt('hostCopy'); $('hm-new').innerText = tt('hostNewTokens');
        var sw = $('host-mode-switch'); if (document.activeElement !== sw) sw.checked = !!info.enabled;
        var links = $('host-mode-links'), noip = $('hm-noip');
        if (!info.enabled) { links.style.display = 'none'; noip.style.display = 'none'; return; }
        var ips = info.addresses || [];
        if (!ips.length || !info.running) { links.style.display = 'none'; noip.style.display = 'block'; noip.innerText = tt('hostNoIp'); return; }
        noip.style.display = 'none'; links.style.display = 'block';
        var sel = $('hm-ip');
        if (sel.options.length !== ips.length || Array.prototype.some.call(sel.options, function (o, i) { return o.value !== ips[i]; })) {
            sel.innerHTML = ips.map(function (ip) { return '<option value="' + esc(ip) + '">' + esc(ip) + '</option>'; }).join('');
        }
        if (hostIpIndex >= ips.length) hostIpIndex = 0;
        sel.selectedIndex = hostIpIndex;
        var base = 'http://' + ips[hostIpIndex] + ':' + info.port + '/app/index.html?k=';
        var hu = base + info.hostToken, gu = base + info.guestToken;
        if ($('hm-host-url').value !== hu) { $('hm-host-url').value = hu; $('hm-host-qr').src = qrImg(hu); }
        if ($('hm-guest-url').value !== gu) { $('hm-guest-url').value = gu; $('hm-guest-qr').src = qrImg(gu); }
    }

    // ====================================================================== ۶) «تنظیمات اپ واسط»: منو و صفحه، زیر تنظیمات سیستم و تنظیمات بویه (فقط اپ)
    var rsTimer = null, rsTab = 0;
    function badge(cls, txt) { return '<span class="badge ' + cls + ' ms-1">' + esc(txt) + '</span>'; }
    function listItem(head, body) {
        return '<div class="small border-bottom border-secondary py-2"><div class="d-flex flex-wrap justify-content-between gap-1">' + head + '</div>' +
            '<div dir="auto" style="word-break:break-word;opacity:.9">' + esc(body) + '</div></div>';
    }
    function buildRelayPage() {
        if (!N || $('sec-relay-settings')) return;
        var sub = $('settings-submenu'), after = $('sec-buoy-settings');
        if (!sub || !after) return;
        // منو: نسخهٔ «تنظیمات بویه» را کپی می‌کنیم تا ظاهر دقیقاً یکی باشد
        var tpl = sub.querySelector('[data-section="buoy-settings"]');
        if (tpl) {
            var li = tpl.cloneNode(true); li.setAttribute('data-section', 'relay-settings'); li.removeAttribute('id');
            li.setAttribute('onclick', "showSection('relay-settings'); return false;");
            var ic = li.querySelector('i'); if (ic) ic.className = 'fa-solid fa-tower-broadcast';
            var tx = li.querySelector('[data-i18n]'); if (tx) { tx.removeAttribute('data-i18n'); tx.id = 'rs-menu-text'; tx.innerText = window.__RAYKA_WEB ? pwt('menu') : tt('rsMenu'); } else li.innerHTML = '<i class="fa-solid fa-tower-broadcast"></i> <span id="rs-menu-text">' + esc(window.__RAYKA_WEB ? pwt('menu') : tt('rsMenu')) + '</span>';
            tpl.insertAdjacentElement('afterend', li);
        }
        var sec = document.createElement('div');
        sec.id = 'sec-relay-settings'; sec.style.display = 'none';
        sec.innerHTML = '<div class="card p-4 mx-auto" style="max-width:650px;"><h4 class="fw-bold mb-4 border-bottom border-secondary pb-2"><i class="fa-solid fa-tower-broadcast me-2 text-warning"></i><span id="rs-title"></span></h4><div id="rs-body"></div></div>';
        after.insertAdjacentElement('afterend', sec);
        sec.addEventListener('click', onRelayClick);
        sec.addEventListener('change', onRelayChange);
    }
    function relayHtml(st, inbox, outbox) {
        var h = '', parts = [];
        var blockT = function (icon, key) { return '<div class="sx-set-title"><span class="sx-set-ico"><i class="fa-solid ' + icon + '"></i></span><span>' + esc(tt(key)) + '</span></div>'; };
        // --- وضعیت و صف
        h += '<div class="sx-set-block">' + blockT('fa-heart-pulse', 'rsStatus');
        h += '<div class="d-flex justify-content-between align-items-center mb-2"><span class="fw-bold" style="color:' + (st.serviceEnabled ? '#10b981' : '#ef4444') + '">' + esc(tt(st.serviceEnabled ? 'rsServiceOn' : 'rsServiceOff')) + '</span>' +
            '<button class="btn btn-sm ' + (st.serviceEnabled ? 'btn-outline-danger' : 'btn-outline-success') + '" data-act="service" data-on="' + (st.serviceEnabled ? 0 : 1) + '">' + esc(tt(st.serviceEnabled ? 'rsStop' : 'rsStart')) + '</button></div>';
        h += '<div class="row g-2 text-center mb-2">' +
            '<div class="col-4"><div class="small text-muted">' + esc(tt('rsTotal')) + '</div><div class="fw-bold fs-5">' + st.total + '</div></div>' +
            '<div class="col-4"><div class="small text-muted">' + esc(tt('rsSynced')) + '</div><div class="fw-bold fs-5 text-success">' + st.synced + '</div></div>' +
            '<div class="col-4"><div class="small text-muted">' + esc(tt('rsQueued')) + '</div><div class="fw-bold fs-5 text-warning">' + st.queued + '</div></div></div>';
        var ago = st.diagAt ? Math.max(0, Math.round((Date.now() - st.diagAt) / 1000)) : null;
        h += '<div class="small text-muted mb-2">' + esc(tt('rsDiag')) + ': <span dir="auto">' + esc(st.diag || '—') + '</span>' + (ago !== null ? ' (' + ago + ' ' + esc(tt('rsAt')) + ')' : '') + '</div>';
        h += '<div class="d-flex flex-wrap gap-2"><button class="btn btn-sm btn-outline-warning" data-act="flush">' + esc(tt('rsFlush')) + '</button><button class="btn btn-sm btn-outline-secondary" data-act="check">' + esc(tt('rsCheck')) + '</button></div></div>';
        // --- ارسال و سرورها
        parts.push(h); h = '';
        h += '<div class="sx-set-block">' + blockT('fa-server', 'rsSend');
        h += '<div class="sx-set-switchrow"><span class="small">' + esc(tt('rsOnlineSw')) + '</span><span class="form-check form-switch"><input class="form-check-input" type="checkbox" id="rs-online"' + (st.onlineEnabled ? ' checked' : '') + '/></span></div>';
        h += '<div class="sx-set-switchrow"><span class="small">' + esc(tt('rsOfflineSw')) + '</span><span class="form-check form-switch"><input class="form-check-input" type="checkbox" id="rs-offline"' + (st.offlineEnabled ? ' checked' : '') + '/></span></div>';
        var fld = function (id, key, val, extra) { return '<div class="sx-set-field mt-2"><label class="form-label small" for="' + id + '">' + esc(tt(key)) + '</label><input class="form-control form-control-sm" dir="ltr" id="' + id + '" type="text" value="' + esc(val) + '"' + (extra || '') + '/></div>'; };
        h += fld('rs-mainurl', 'rsMainUrl', st.mainUrl) + fld('rs-localurl', 'rsLocalUrl', st.localUrl) + fld('rs-outmain', 'rsOutMain', st.outMainUrl) + fld('rs-outlocal', 'rsOutLocal', st.outLocalUrl) + fld('rs-keyword', 'rsKeyword', st.keyword);
        h += '<div class="sx-set-field mt-2"><label class="form-label small" for="rs-key">' + esc(tt('rsKey')) + ' <span class="text-muted" dir="ltr">' + esc(st.keyMasked || '') + '</span></label><input class="form-control form-control-sm" dir="ltr" id="rs-key" type="password" autocomplete="off" value=""/></div>';
        h += '<button class="btn btn-primary btn-sm mt-3" data-act="save">' + esc(tt('rsSave')) + '</button> <span class="small text-success" id="rs-saved" style="display:none">' + esc(tt('rsSaved')) + '</span></div>';
        // --- شماره‌های مجاز
        parts.push(h); h = '';
        h += '<div class="sx-set-block">' + blockT('fa-user-check', 'rsAllowed');
        if (!st.allowed.length) h += '<div class="small text-muted mb-2">' + esc(tt('rsEmpty')) + '</div>';
        st.allowed.forEach(function (n) { h += '<div class="d-flex justify-content-between align-items-center small py-1" dir="ltr"><span>' + esc(n) + '</span><button class="btn btn-sm btn-outline-danger" data-act="delnum" data-n="' + esc(n) + '">×</button></div>'; });
        h += '<div class="input-group input-group-sm mt-2"><input class="form-control" dir="ltr" id="rs-newnum" type="tel" placeholder="' + esc(tt('rsNumber')) + '"/><button class="btn btn-outline-secondary" data-act="addnum">' + esc(tt('rsAdd')) + '</button></div></div>';
        // --- صف انتظار
        parts.push(h); h = '';
        var queued = inbox.filter(function (m) { return !m.syncedMain && !m.syncedLocal; });
        h += '<div class="sx-set-block">' + blockT('fa-hourglass-half', 'rsQueue');
        h += queued.length ? queued.map(function (m) { return listItem('<span dir="ltr">' + esc(m.sender) + '</span><span>' + esc(fmt(m.receivedAt)) + badge('bg-warning text-dark', tt('rsQueuedBadge')) + '</span>', m.body); }).join('') : '<div class="small text-muted">' + esc(tt('rsNone')) + '</div>';
        h += '</div>';
        // --- پیامک‌های دریافتی
        parts.push(h); h = '';
        h += '<div class="sx-set-block">' + blockT('fa-inbox', 'rsInbox');
        h += '<div style="max-height:320px;overflow:auto">' + (inbox.length ? inbox.map(function (m) {
            var sent = m.syncedMain || m.syncedLocal;
            var b = sent ? badge('bg-success', tt('rsSentOk') + (m.syncedLocal && !m.syncedMain ? ' · ' + tt('rsLocalMode') : '')) : badge('bg-warning text-dark', tt('rsQueuedBadge'));
            return listItem('<span dir="ltr">' + esc(m.sender) + '</span><span>' + esc(fmt(m.receivedAt)) + b + '</span>', m.body);
        }).join('') : '<div class="small text-muted">' + esc(tt('rsNone')) + '</div>') + '</div></div>';
        // --- پیامک‌های ارسالی به بویه
        parts.push(h); h = '';
        h += '<div class="sx-set-block">' + blockT('fa-paper-plane', 'rsOutbox');
        h += '<div style="max-height:320px;overflow:auto">' + (outbox.length ? outbox.map(function (m) {
            var b = m.status === 'SENT' ? badge('bg-success', tt('rsSentOk')) : badge('bg-danger', tt('rsFailed'));
            return listItem('<span dir="ltr">' + esc(m.phone) + '</span><span>' + esc(fmt(m.sentAt || m.fetchedAt)) + b + '</span>', m.body);
        }).join('') : '<div class="small text-muted">' + esc(tt('rsNone')) + '</div>') + '</div></div>';
        // --- مجوزها (به تنظیمات سیستم منتقل شد)
        parts.push(h); h = '';
        h += '<div class="small text-muted mt-2">' + esc(tt('rsVersion')) + ': ' + esc(st.version || '') + '<br/>' + esc(tt('rsStorage')) + ': <span dir="ltr">' + esc(st.storage || '') + '</span></div>';
        parts.push(h);
        // parts: 0 وضعیت | 1 ارسال و سرور | 2 شماره‌های مجاز | 3 صف | 4 دریافتی | 5 ارسالی | 6 نسخه
        var PB = window.ProtectedBlurCard;
        var protectedInner = parts[1] + parts[2];                 // «شماره‌های مجاز» داخل همان کادر کدرشده
        var tab1 = parts[0] + (PB ? PB.html('relay-send', protectedInner) : protectedInner) + parts[6];
        var tab2 = parts[3] + parts[4] + parts[5];
        var tabs = '<div class="sx-tabbar"><span class="sx-tab-ind" id="sx-rtab-ind"></span>' +
            '<button type="button" class="sx-systab' + (rsTab === 0 ? ' on' : '') + '" data-rtab="0">' + esc(tt('rsTab1')) + '</button>' +
            '<button type="button" class="sx-systab' + (rsTab === 1 ? ' on' : '') + '" data-rtab="1">' + esc(tt('rsTab2')) + '</button></div>';
        return tabs + '<div class="sx-pane still' + (rsTab === 0 ? ' on' : '') + '">' + tab1 + '</div><div class="sx-pane still' + (rsTab === 1 ? ' on' : '') + '">' + tab2 + '</div>';
    }
    var PWASMS = {
        fa: {
            menu: 'ارسال و شورت‌کات SMS آیفون',
            title: 'پیامک و شورت‌کات آیفون (PWA)',
            tab1: 'شورت‌کات و اتصال پیامک',
            tab2: 'تاریخچهٔ پیامک‌ها',
            scAutoT: 'ساخت / نصب خودکار شورت‌کات در آیفون',
            scAutoD: 'با یک شورت‌کات، آیفون پیامک همهٔ بویه‌ها (۱ تا ۱۰۰+ بویه با سیم‌کارت‌های مختلف) را هم در حالت آفلاین و هم آنلاین تشخیص می‌دهد و مستقیم وارد داشبورد می‌کند.',
            installBtn: 'ساخت / نصب شورت‌کات SAYRA-SMS',
            animBtn: 'فیلم واقعی تنظیم آیفون',
            kwBtn: 'کپی RAYKA: و باز کردن Shortcuts',
            readBtn: 'ثبت پیامک از کلیپ‌بورد',
            fileBtn: 'خواندن فایل پیامک (inbox.txt)',
            icloudLbl: 'لینک iCloud شورت‌کات آماده (اختیاری — برای نصب تک‌لمسی خودکار):',
            icloudPh: 'https://www.icloud.com/shortcuts/...',
            icloudSaved: 'لینک iCloud شورت‌کات ذخیره شد؛ از این به بعد با یک لمس مستقیم نصب می‌شود.',
            icloudBad: 'لینک معتبر نیست (باید با https://www.icloud.com/shortcuts/ شروع شود)',
            scNameLbl: 'نام شورت‌کات در آیفون:',
            scSaved: 'نام شورت‌کات ذخیره شد',
            m1T: 'راه‌اندازی یک‌باره برای ۱ تا ۱۰۰+ بویه (آنلاین و آفلاین)',
            m1S1: 'در اپ Shortcuts ← بخش Automation ← علامت + ← دکمهٔ Automation ← بخش Communication ← گزینهٔ Message.',
            m1S2: 'روی Sender آبیِ سمت چپ (قبل از is) بزنید و به Message تغییر دهید، مقابل contains عبارت RAYKA: را وارد کنید، فلش where را باز کنید تا Automation سبز و Confirm Before Run خاموش باشد.',
            m1S3: 'شورت‌کات SAYRA-SMS را با دکمهٔ آبی بالا بسازید (راهنمای کپی‌دار داخل همان دکمه است). سپس در Search پایین اتوماسیون Run Shortcut را اضافه کنید، SAYRA-SMS را انتخاب کنید، فلش کنارش را باز کنید و Input را روی Message بگذارید و فلش < بالا چپ را بزنید.',
            m1Note: 'بعد از این تنظیم یک‌باره: با اینترنت، هر پیامک بویه خودکار و بدون باز شدن Safari به سرور می‌رود و در داشبورد می‌آید. بدون اینترنت، پیامک در فایل inbox.txt و کلیپ‌بورد ذخیره می‌شود و با یک لمس در همین اپ ثبت می‌شود.',
            scCopy: 'کپی آدرس سرور (برای Get Contents of URL)',
            scCopied: 'آدرس کپی شد',
            resend: 'باز کردن در Messages',
            acked: 'تأیید شد',
            waitAck: 'منتظر ACK',
            rejected: 'رد شد',
            clearBtn: 'پاک کردن تاریخچه',
            cleared: 'تاریخچه پاک شد'
        },
        en: {
            menu: 'iPhone SMS & Shortcut',
            title: 'iPhone SMS & Shortcut (PWA)',
            tab1: 'Shortcut & SMS Link',
            tab2: 'SMS History',
            scAutoT: 'Install / Create iPhone Shortcut',
            scAutoD: 'One universal Shortcut handles SMS from 1 to 100+ buoys (each with its own SIM) in both Offline and Online modes and routes each message to the right buoy.',
            installBtn: 'Create / install SAYRA-SMS Shortcut',
            animBtn: 'Real iPhone guide',
            kwBtn: 'Copy RAYKA: & Shortcuts',
            readBtn: 'Import SMS from clipboard',
            fileBtn: 'Read SMS file (inbox.txt)',
            icloudLbl: 'iCloud Shortcut link (optional — enables 1-tap automatic install):',
            icloudPh: 'https://www.icloud.com/shortcuts/...',
            icloudSaved: 'iCloud Shortcut link saved — 1-tap install is now active.',
            icloudBad: 'Invalid link (must start with https://www.icloud.com/shortcuts/)',
            scNameLbl: 'Shortcut name on iPhone:',
            scSaved: 'Shortcut name saved',
            m1T: 'One-time setup for 1 to 100+ buoys (Offline & Online)',
            m1S1: 'Open Shortcuts -> Automation -> + -> Automation -> Communication -> Message.',
            m1S2: 'Tap blue Sender on the left (before "is") -> change to Message -> enter RAYKA: after "contains" -> expand "where" -> keep Automation ON and Confirm Before Run OFF.',
            m1S3: 'Create the SAYRA-SMS Shortcut with the blue button above (a copy-ready guide opens). Then search Run Shortcut in the automation, select SAYRA-SMS, expand its arrow, set Input to Message and tap < top-left.',
            m1Note: 'After this one-time setup: online, every buoy SMS goes to the server automatically (Safari never opens) and appears on the dashboard. Offline, it is saved to inbox.txt and the clipboard and imported with one tap inside this app.',
            scCopy: 'Copy server address (for Get Contents of URL)',
            scCopied: 'URL copied',
            resend: 'Open in Messages',
            acked: 'Confirmed',
            waitAck: 'Waiting ACK',
            rejected: 'Rejected',
            clearBtn: 'Clear history',
            cleared: 'History cleared'
        },
        ar: {
            menu: 'رسائل واختصار آيفون (SMS)',
            title: 'رسائل واختصار آيفون (PWA)',
            tab1: 'الاختصار وربط الرسائل',
            tab2: 'سجل الرسائل',
            scAutoT: 'إنشاء / تثبيت اختصار آيفون',
            scAutoD: 'اختصار واحد يدعم من ١ إلى ١٠٠+ عوامة بشرائح مختلفة في الوضعين المتصل وغير المتصل ويحدّث كل عوامة تلقائياً.',
            installBtn: 'إنشاء / تثبيت اختصار SAYRA-SMS',
            animBtn: 'شرح حقيقي لشاشة آيفون',
            kwBtn: 'نسخ RAYKA: وفتح Shortcuts',
            readBtn: 'استيراد الرسالة من الحافظة',
            fileBtn: 'قراءة ملف الرسائل (inbox.txt)',
            icloudLbl: 'رابط iCloud للاختصار الجاهز (اختياري — للتثبيت بلمسة واحدة):',
            icloudPh: 'https://www.icloud.com/shortcuts/...',
            icloudSaved: 'تم حفظ رابط iCloud للاختصار.',
            icloudBad: 'الرابط غير صالح (يجب أن يبدأ بـ https://www.icloud.com/shortcuts/)',
            scNameLbl: 'اسم الاختصار في آيفون:',
            scSaved: 'تم حفظ اسم الاختصار',
            m1T: 'إعداد لمرة واحدة لـ ١ إلى ١٠٠+ عوامة (متصل وغير متصل)',
            m1S1: 'افتح Shortcuts ← Automation ← + ← زر Automation ← Communication ← Message.',
            m1S2: 'اضغط Sender الزرقاء يسار is وغيّرها إلى Message، اكتب RAYKA: بعد contains، افتح سهم where وتأكد من تفعيل Automation وإطفاء Confirm Before Run.',
            m1S3: 'أنشئ اختصار SAYRA-SMS بالزر الأزرق أعلاه (يفتح دليل جاهز للنسخ). ثم ابحث عن Run Shortcut واختر SAYRA-SMS وافتح السهم واجعل Input على Message واضغط <.',
            m1Note: 'بعد هذا الإعداد لمرة واحدة: مع الإنترنت تذهب كل رسالة تلقائياً إلى الخادم (دون فتح Safari). بدون إنترنت تُحفظ في inbox.txt والحافظة وتُستورد بلمسة واحدة داخل التطبيق.',
            scCopy: 'نسخ عنوان الخادم (لـ Get Contents of URL)',
            scCopied: 'تم النسخ',
            resend: 'فتح في الرسائل',
            acked: 'تم التأكيد',
            waitAck: 'بانتظار ACK',
            rejected: 'مرفوض',
            clearBtn: 'مسح السجل',
            cleared: 'تم مسح السجل'
        }
    };
    function pwt(k) { var o = PWASMS[lang()] || PWASMS.fa; return o[k] !== undefined ? o[k] : PWASMS.fa[k]; }

    function pwaRelayHtml(inbox, outbox) {
        var ws = window.__raykaWebSms;
        var cmds = ws ? ws.getCommands() : [];
        var scName = ws ? ws.getReadShortcutName() : 'SAYRA-SMS';
        var icloudUrl = ws ? ws.getShortcutInstallUrl() : '';
        var cmdBySeq = {};
        cmds.forEach(function (c) { if (c && c.seq) cmdBySeq[c.seq] = c; });
        var baseUrl = supaUrl() + '/functions/v1/ingest-buoy-sms';
        var blockT = function (icon, txt) { return '<div class="sx-set-title"><span class="sx-set-ico"><i class="fa-solid ' + icon + ' text-info"></i></span><span>' + esc(txt) + '</span></div>'; };

        var tab1 =
            '<div class="sx-set-block">' + blockT('fa-wand-magic-sparkles', pwt('scAutoT')) +
              '<p class="small text-muted mb-3" style="line-height:1.7">' + esc(pwt('scAutoD')) + '</p>' +
              '<button type="button" class="btn btn-primary w-100 mb-2" data-act="web-sc-install"><i class="fa-solid fa-bolt me-2"></i>' + esc(pwt('installBtn')) + '</button>' +
              '<div class="d-grid gap-2 mb-2" style="grid-template-columns:1fr 1fr">' +
                '<button type="button" class="btn btn-outline-warning btn-sm" data-act="web-sc-wizard"><i class="fa-solid fa-film me-1"></i>' + esc(pwt('animBtn')) + '</button>' +
                '<button type="button" class="btn btn-outline-light btn-sm" data-act="web-copy-kw"><i class="fa-regular fa-copy me-1"></i>' + esc(pwt('kwBtn')) + '</button>' +
              '</div>' +
              '<div class="d-grid gap-2 mb-3" style="grid-template-columns:1fr 1fr">' +
                '<button type="button" class="btn btn-outline-info btn-sm" data-act="web-sc-read"><i class="fa-solid fa-play me-1"></i>' + esc(pwt('readBtn')) + '</button>' +
                '<button type="button" class="btn btn-outline-success btn-sm" data-act="web-file-read"><i class="fa-solid fa-file-lines me-1"></i>' + esc(pwt('fileBtn')) + '</button>' +
              '</div>' +
              '<label class="form-label small text-muted mb-1" for="rs-sc-icloud">' + esc(pwt('icloudLbl')) + '</label>' +
              '<div class="input-group input-group-sm mb-2">' +
                '<input class="form-control" dir="ltr" id="rs-sc-icloud" type="url" placeholder="' + esc(pwt('icloudPh')) + '" value="' + esc(icloudUrl) + '"/>' +
                '<button class="btn btn-outline-secondary" type="button" data-act="web-icloud-save">' + esc(tt('rsSave')) + '</button>' +
              '</div>' +
              '<label class="form-label small text-muted mb-1" for="rs-sc-name">' + esc(pwt('scNameLbl')) + '</label>' +
              '<div class="input-group input-group-sm">' +
                '<input class="form-control" dir="ltr" id="rs-sc-name" type="text" value="' + esc(scName) + '"/>' +
                '<button class="btn btn-outline-secondary" type="button" data-act="web-sc-save">' + esc(tt('rsSave')) + '</button>' +
              '</div>' +
            '</div>' +
            '<div class="sx-set-block">' + blockT('fa-tower-broadcast', pwt('m1T')) +
              '<ol class="small mb-2" style="padding-inline-start:18px;line-height:1.75">' +
                '<li>' + esc(pwt('m1S1')) + '</li>' +
                '<li>' + esc(pwt('m1S2')) + '</li>' +
                '<li>' + esc(pwt('m1S3')) + '</li>' +
              '</ol>' +
              '<div class="small p-2 rounded mb-2" dir="ltr" style="background:rgba(148,163,184,.14);word-break:break-all;font-family:monospace">' + esc(baseUrl) + '</div>' +
              '<button type="button" class="btn btn-outline-info btn-sm mb-2" data-act="web-copy-sc" data-u="' + esc(baseUrl) + '"><i class="fa-regular fa-copy me-1"></i>' + esc(pwt('scCopy')) + '</button>' +
              '<p class="small text-muted mb-0" style="line-height:1.6">' + esc(pwt('m1Note')) + '</p>' +
            '</div>';

        var outHtml = outbox.length ? outbox.map(function (m) {
            var c = m.seq ? cmdBySeq[m.seq] : null;
            var st = c ? c.status : 'sent';
            var b = st === 'acked' ? badge('bg-success', pwt('acked')) : (st === 'rejected' ? badge('bg-danger', pwt('rejected')) : badge('bg-warning text-dark', pwt('waitAck')));
            var href = ws ? ws.buildSmsHref(m.phone || '', m.body || '') : '#';
            return '<div class="small border-bottom border-secondary py-2">' +
                '<div class="d-flex flex-wrap justify-content-between gap-1"><span dir="ltr">' + esc(m.phone) + '</span><span>' + esc(fmt(m.sentAt || m.fetchedAt)) + b + '</span></div>' +
                '<div dir="ltr" style="word-break:break-word;opacity:.9;font-family:monospace;font-size:.74rem;margin:3px 0">' + esc(m.body) + '</div>' +
                '<a class="btn btn-outline-info btn-sm py-0 px-2" style="font-size:.7rem" href="' + esc(href) + '"><i class="fa-solid fa-paper-plane me-1"></i>' + esc(pwt('resend')) + '</a>' +
                '</div>';
        }).join('') : '<div class="small text-muted">' + esc(tt('rsNone')) + '</div>';

        var inHtml = inbox.length ? inbox.map(function (m) {
            return listItem('<span dir="ltr">' + esc(m.sender) + '</span><span>' + esc(fmt(m.receivedAt)) + badge('bg-info text-dark', 'SMS') + '</span>', m.body);
        }).join('') : '<div class="small text-muted">' + esc(tt('rsNone')) + '</div>';

        var tab2 =
            '<div class="sx-set-block">' + blockT('fa-paper-plane', tt('rsOutbox')) + '<div style="max-height:280px;overflow:auto">' + outHtml + '</div></div>' +
            '<div class="sx-set-block">' + blockT('fa-inbox', tt('rsInbox')) + '<div style="max-height:280px;overflow:auto">' + inHtml + '</div></div>' +
            '<button type="button" class="btn btn-outline-danger btn-sm" data-act="web-clear"><i class="fa-solid fa-trash me-1"></i>' + esc(pwt('clearBtn')) + '</button>';

        var tabs = '<div class="sx-tabbar"><span class="sx-tab-ind" id="sx-rtab-ind"></span>' +
            '<button type="button" class="sx-systab' + (rsTab === 0 ? ' on' : '') + '" data-rtab="0">' + esc(pwt('tab1')) + '</button>' +
            '<button type="button" class="sx-systab' + (rsTab === 1 ? ' on' : '') + '" data-rtab="1">' + esc(pwt('tab2')) + '</button></div>';
        return tabs + '<div class="sx-pane still' + (rsTab === 0 ? ' on' : '') + '">' + tab1 + '</div><div class="sx-pane still' + (rsTab === 1 ? ' on' : '') + '">' + tab2 + '</div>';
    }

    function renderRelayPage() {
        var sec = $('sec-relay-settings'); if (!sec || sec.style.display === 'none' || !N) return;
        var ae = document.activeElement;
        if (ae && sec.contains(ae) && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA') && ae.type !== 'checkbox') return;
        try {
            var inbox = JSON.parse(N.relayInbox(80)), outbox = JSON.parse(N.relayOutgoing(80));
            var mt = $('rs-menu-text');
            if (window.__RAYKA_WEB) {
                $('rs-title').innerText = pwt('title');
                if (mt) mt.innerText = pwt('menu');
                var topW = sec.scrollTop; $('rs-body').innerHTML = pwaRelayHtml(inbox, outbox); sec.scrollTop = topW;
                moveRInd(true);
                return;
            }
            var st = JSON.parse(N.relayStatus());
            $('rs-title').innerText = tt('rsTitle'); if (mt) mt.innerText = tt('rsMenu');
            var top = sec.scrollTop; $('rs-body').innerHTML = relayHtml(st, inbox, outbox); sec.scrollTop = top;
            if (window.ProtectedBlurCard) window.ProtectedBlurCard.bind($('rs-body')); moveRInd(true);
        } catch (e) {}
    }
    function moveRInd(still) {
        var i = document.getElementById('sx-rtab-ind'), b = document.querySelector('#sec-relay-settings [data-rtab].on'); if (!i || !b) return;
        if (still === true) i.style.transition = 'none';
        i.style.width = b.offsetWidth + 'px'; i.style.transform = 'translateX(' + b.offsetLeft + 'px)';
        if (still === true) { void i.offsetWidth; i.style.transition = ''; }
    }
    function onRelayClick(ev) {
        var tb = ev.target.closest('[data-rtab]');
        if (tb) { rsTab = +tb.getAttribute('data-rtab'); var panes = $('sec-relay-settings').querySelectorAll('.sx-pane'), bt = $('sec-relay-settings').querySelectorAll('[data-rtab]');
            for (var i = 0; i < panes.length; i++) { panes[i].classList.toggle('on', i === rsTab); if (i === rsTab) panes[i].classList.remove('still'); } for (var j = 0; j < bt.length; j++) bt[j].classList.toggle('on', j === rsTab); moveRInd(); return; }
        var b = ev.target.closest('[data-act]'); if (!b || !N) return;
        var act = b.getAttribute('data-act');
        try {
            if (act === 'web-sc-install') { if (window.__raykaWebSms) window.__raykaWebSms.openShortcutInstaller(); return; }
            else if (act === 'web-sc-wizard') { if (window.__raykaWebSms) window.__raykaWebSms.openSetupWizard(); return; }
            else if (act === 'web-copy-kw') { if (window.__raykaWebSms) window.__raykaWebSms.copyKeywordAndOpenShortcuts(); return; }
            else if (act === 'web-icloud-save') {
                var inpI = $('rs-sc-icloud');
                if (window.__raykaWebSms && inpI) {
                    var resI = window.__raykaWebSms.setShortcutInstallUrl(inpI.value);
                    if (resI === null) toast(pwt('icloudBad'), 'err'); else toast(pwt('icloudSaved'), 'ok');
                }
                return;
            }
            else if (act === 'web-sc-read') { if (window.__raykaWebSms) window.__raykaWebSms.readViaShortcut(); return; }
            else if (act === 'web-file-read') { if (window.__raykaWebSms) window.__raykaWebSms.importFromFile(); return; }
            else if (act === 'web-sc-save') {
                var inpS = $('rs-sc-name');
                if (window.__raykaWebSms && inpS) { window.__raykaWebSms.setReadShortcutName(inpS.value); toast(pwt('scSaved'), 'ok'); }
                return;
            }
            else if (act === 'web-copy-sc') { copyText(b.getAttribute('data-u') || ''); toast(pwt('scCopied'), 'ok'); return; }
            else if (act === 'web-clear') { if (window.__raykaWebSms) window.__raykaWebSms.clearHistory(); toast(pwt('cleared'), 'ok'); renderRelayPage(); return; }
            else if (act === 'service') N.relayToggleService(b.getAttribute('data-on') === '1');
            else if (act === 'flush') N.relayFlush();
            else if (act === 'check') N.relayCheckNow();
            else if (act === 'perms') N.relayRequestPermissions();
            else if (act === 'battery') N.relayBatterySettings();
            else if (act === 'delnum') N.relayRemoveNumber(b.getAttribute('data-n'));
            else if (act === 'addnum') {
                var v = ($('rs-newnum').value || '').trim();
                if (v) {
                    var r = N.relayAddNumber(v);                       // "ok" | "invalid" | "dup"
                    if (r === 'ok') { $('rs-newnum').value = ''; toast(tt('rsNumOk')); } else toast(tt(r === 'dup' ? 'rsNumDup' : 'rsNumBad'), 'err');
                }
            }
            else if (act === 'save') {
                var o = { mainUrl: $('rs-mainurl').value, localUrl: $('rs-localurl').value, outMainUrl: $('rs-outmain').value, outLocalUrl: $('rs-outlocal').value, keyword: $('rs-keyword').value, onlineEnabled: $('rs-online').checked, offlineEnabled: $('rs-offline').checked };
                var k = ($('rs-key').value || '').trim(); if (k) o.supabaseKey = k;
                if (N.relaySave(JSON.stringify(o))) { var s = $('rs-saved'); if (s) { s.style.display = 'inline'; setTimeout(function () { s.style.display = 'none'; }, 2000); } }
            }
        } catch (e) {}
        setTimeout(function () { var a = document.activeElement; if (a) a.blur(); renderRelayPage(); }, 500);
    }
    function onRelayChange(ev) {
        if (!N) return;
        var id = ev.target && ev.target.id;
        if (id === 'rs-online') { try { N.relaySave(JSON.stringify({ onlineEnabled: ev.target.checked })); } catch (e) {} }
        if (id === 'rs-offline') { try { N.relaySave(JSON.stringify({ offlineEnabled: ev.target.checked })); } catch (e) {} }
    }
    if (N && typeof window.showSection === 'function') {
        var _show = window.showSection;
        window.showSection = function (section) {
            var isRelay = section === 'relay-settings';
            var host = !!(currentUser && currentUser.role === 'host');
            if (isRelay && host && !$('sec-relay-settings')) buildRelayPage();
            _show.call(this, isRelay && host ? 'relay-settings' : section);   // صفحهٔ ناشناخته: اصلی همه را پنهان می‌کند
            var rs = $('sec-relay-settings');
            if (rs) rs.style.display = (isRelay && host) ? 'block' : 'none';
            if (isRelay && host) {
                var sub = $('settings-submenu'); if (sub) { sub.classList.add('open'); var p = sub.previousElementSibling; if (p) p.classList.add('active'); }
                renderRelayPage();
                if (!rsTimer) rsTimer = setInterval(renderRelayPage, 3000);
            } else if (rsTimer) { clearInterval(rsTimer); rsTimer = null; }
        };
    }

    // ====================================================================== راه‌اندازی
    function start() {
        if (LOCAL) { setTimeout(bootRemote, 900); return; }
        buildHostBlock();
        buildRelayPage();
        (async function () {
            patchReal();
            var online = await probe(2500);
            if (!online && !currentUser) { var lf = jget(LOGIN); if (lf && lf.user && !lf.loggedOut) { try { await restoreOffline(lf); } catch (e) {} } }
            setInterval(netTick, 15000);
            window.addEventListener('online', netTick);
            window.addEventListener('offline', netTick);
        })();
    }
    var shimStarted = false;
    function bootShimOnce() {
        if (shimStarted) return;
        shimStarted = true;
        start();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(bootShimOnce, 120); });
    else setTimeout(bootShimOnce, 120);
    window.addEventListener('load', function () { setTimeout(bootShimOnce, 120); });
    setInterval(function () {
        if (LOCAL) return;
        if (!$('sec-relay-settings')) buildRelayPage();
        var mt = $('rs-menu-text');
        if (mt) { var lbl = window.__RAYKA_WEB ? pwt('menu') : tt('rsMenu'); if (mt.innerText !== lbl) mt.innerText = lbl; }
    }, 1500);

    window.__raykaCore = { useBackend: useBackend, goOffline: goOffline, goOnline: goOnline, probe: probe, backend: function () { return backend; }, netOk: function () { return netOk; }, enterAs: function () { return currentUser; } };
    // برای آزمایش خودکار
    window.__raykaShim = { probe: probe, useBackend: useBackend, jget: jget, tt: tt, hashPass: hashPass, offlineLogin: offlineLogin, restoreOffline: restoreOffline, goOffline: goOffline, goOnline: goOnline, saveLogin: saveLogin, getBackend: function () { return backend; }, relayHtml: relayHtml, bootRemote: bootRemote, captureFleet: captureFleet, wrapBuilder: wrapBuilder };
})();
;

/* ==== app-mode.js ==== */
// ============================================================================
//  app-mode.js — انتخاب نوع آفلاین (نزدیک بویه / دور از بویه) + اعلان «اینترنت نیست»
//
//   • اعلان آبی بالای صفحه (همان اعلان‌های داشبورد، با دو دکمهٔ کوچک «بله / خیر»)
//   • صفحهٔ نیمه‌باز با دو انیمیشن:  نزدیک بویه (وای‌فای خود بویه ← ESP32)  |  دور از بویه (پیامک)
//   • اتصال به ESP32 از راه پل بومی (EspNet)؛ نه Mixed Content دارد نه CORS.
//  فقط داخل اپ اندروید کار می‌کند.
// ============================================================================
(function () {
    'use strict';
    var N = window.RaykaNative || null;
    if (!N || window.__RAYKA_LOCAL) return;
    var C = window.__raykaCore;
    if (!C) return;

    function $(id) { return document.getElementById(id); }
    function lang() { try { return currentLang(); } catch (e) { return 'fa'; } }
    function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function toast(m, k) { try { sxToast(m, k || 'ok'); } catch (e) {} }
    var CFG = window.SAYRA_LOCAL || { ssid: 'SAYRA-Buoy', pass: '', ip: '192.168.4.1' };

    var TX = {
        fa: {
            noNetT: 'اینترنت در دسترس نیست', noNetQ: 'مایل به انتقال به حالت آفلاین هستید؟', yes: 'بله', no: 'خیر',
            backT: 'اینترنت برگشت', backQ: 'به حالت آنلاین برگردیم؟',
            sheetT: 'حالت آفلاین', sheetNoNet: 'اینترنت در دسترس نیست؛ نوع اتصال آفلاین را انتخاب کنید', sheetPick: 'نوع اتصال آفلاین را انتخاب کنید',
            near: 'نزدیک بویه', nearS: 'اتصال مستقیم به وای‌فای بویه · داده‌ی لحظه‌ای و کنترل کامل',
            far: 'دور از بویه', farS: 'خواندن داده از پیامک‌های بویه روی همین گوشی',
            sugg: 'پیشنهاد', nearOk: 'وای‌فای بویه در دسترس است', farHint: 'وای‌فای بویه پیدا نشد',
            checking: 'در حال بررسی…', wifiT: 'به وای‌فای بویه وصل شوید', wifiH: 'وای‌فای گوشی را باز کنید و به شبکهٔ زیر وصل شوید؛ اگر اینترنت ندارد، «نگه داشتن اتصال» را بزنید.',
            ssid: 'نام شبکه', pass: 'رمز', openWifi: 'باز کردن تنظیمات وای‌فای', openEsp: 'باز کردن داشبورد بویه (192.168.4.1)', copyPass: 'کپی رمز وای‌فای', passCopied: 'رمز وای‌فای کپی شد', webWifiH: 'ابتدا از تنظیمات وای‌فای گوشی به شبکهٔ زیر وصل شوید، سپس دکمهٔ «باز کردن داشبورد بویه» را بزنید:', webFarSelfS: 'ارسال فرمان با Messages و خواندن پیامک بویه با دکمهٔ شورت‌کات آیفون (بدون کپی)', recheck: 'بررسی دوباره', waiting: 'منتظر اتصال به بویه…',
            credT: 'ورود به بویه', credH: 'نام کاربری و رمز داشبورد بویه (در config.h بویه تعیین شده):', user: 'نام کاربری', pw: 'رمز', login: 'ورود به بویه',
            badCred: 'نام کاربری یا رمز بویه اشتباه است', lost: 'نشست بویه تمام شد؛ دوباره وارد شوید', noReach: 'ارتباط با بویه برقرار نشد',
            backOnline: 'بازگشت به آنلاین', stillNoNet: 'هنوز اینترنت در دسترس نیست', close: 'بستن',
            farT: 'دور از بویه — گوشی دریافت‌کنندهٔ پیامک', farphone: 'اتصال به گوشی دریافت‌کننده', farphoneS: 'وصل شدن به وای‌فای/هات‌اسپات گوشی‌ای که پیامک بویه را می‌گیرد',
            farself: 'این گوشی دریافت‌کننده است', farselfS: 'سیم‌کارت این گوشی در لیست شماره‌های بویه است',
            hostT: 'اتصال به گوشی دریافت‌کننده', hostH: 'به وای‌فای یا هات‌اسپات همان گوشی وصل شوید. روی آن گوشی «اشتراک میزبان» باید روشن باشد. آدرسی که آن گوشی نشان می‌دهد (یا QR مهمان) را اینجا بنویسید:',
            hostWarn: 'اگر آن گوشی «اشتراک میزبان» را روشن نکرده باشد، اتصال برقرار نمی‌شود.', hostOpen: 'باز کردن', hostBad: 'آدرس معتبر نیست (مثل http://192.168.43.1:8080)', backBtn: 'بازگشت',
            doneEsp: 'به بویه وصل شدید (آفلاین · نزدیک بویه)', doneSms: 'حالت آفلاین فعال شد (پیامک)'
        },
        en: {
            noNetT: 'No internet connection', noNetQ: 'Switch to offline mode?', yes: 'Yes', no: 'No',
            backT: 'Internet is back', backQ: 'Go back to online mode?',
            sheetT: 'Offline mode', sheetNoNet: 'No internet; choose how to work offline', sheetPick: 'Choose how to work offline',
            near: 'Near the buoy', nearS: 'Direct link to the buoy Wi-Fi · live data and full control',
            far: 'Far from the buoy', farS: 'Read the data from the buoy SMS received on this phone',
            sugg: 'Suggested', nearOk: 'Buoy Wi-Fi is available', farHint: 'Buoy Wi-Fi not found',
            checking: 'Checking…', wifiT: 'Join the buoy Wi-Fi', wifiH: 'Open the phone Wi-Fi settings and join the network below. If it has no internet, choose "stay connected".',
            ssid: 'Network', pass: 'Password', openWifi: 'Open Wi-Fi settings', openEsp: 'Open buoy dashboard (192.168.4.1)', copyPass: 'Copy Wi-Fi password', passCopied: 'Wi-Fi password copied', webWifiH: 'First join the Wi-Fi network below in your phone Settings, then tap "Open buoy dashboard":', webFarSelfS: 'Send commands via Messages & read buoy SMS via iPhone Shortcut (no copying)', recheck: 'Check again', waiting: 'Waiting for the buoy…',
            credT: 'Sign in to the buoy', credH: 'Buoy dashboard user name and password (set in the buoy config.h):', user: 'User name', pw: 'Password', login: 'Sign in',
            badCred: 'Wrong buoy user name or password', lost: 'The buoy session ended; sign in again', noReach: 'Cannot reach the buoy',
            backOnline: 'Back to online', stillNoNet: 'Still no internet', close: 'Close',
            farT: 'Far from the buoy — the SMS receiving phone', farphone: 'Connect to the receiving phone', farphoneS: 'Join the Wi-Fi/hotspot of the phone that receives the buoy SMS',
            farself: 'This phone is the receiver', farselfS: 'This phone SIM is in the buoy number list',
            hostT: 'Connect to the receiving phone', hostH: 'Join the Wi-Fi or hotspot of that phone. "Host sharing" must be on there. Type the address it shows (or the guest QR link) here:',
            hostWarn: 'If that phone has not turned on "Host sharing", the connection will fail.', hostOpen: 'Open', hostBad: 'Invalid address (e.g. http://192.168.43.1:8080)', backBtn: 'Back',
            doneEsp: 'Connected to the buoy (offline · near)', doneSms: 'Offline mode is on (SMS)'
        },
        ar: {
            noNetT: 'لا يوجد اتصال بالإنترنت', noNetQ: 'هل تريد الانتقال إلى وضع عدم الاتصال؟', yes: 'نعم', no: 'لا',
            backT: 'عاد الإنترنت', backQ: 'هل نعود إلى وضع الاتصال؟',
            sheetT: 'وضع عدم الاتصال', sheetNoNet: 'لا يوجد إنترنت؛ اختر طريقة العمل دون اتصال', sheetPick: 'اختر طريقة العمل دون اتصال',
            near: 'قرب العوامة', nearS: 'اتصال مباشر بواي فاي العوامة · بيانات لحظية وتحكم كامل',
            far: 'بعيداً عن العوامة', farS: 'قراءة البيانات من رسائل العوامة على هذا الهاتف',
            sugg: 'مقترح', nearOk: 'واي فاي العوامة متاح', farHint: 'لم يتم العثور على واي فاي العوامة',
            checking: 'جارٍ الفحص…', wifiT: 'اتصل بواي فاي العوامة', wifiH: 'افتح إعدادات الواي فاي واتصل بالشبكة أدناه. إن لم يكن فيها إنترنت اختر «البقاء متصلاً».',
            ssid: 'الشبكة', pass: 'كلمة المرور', openWifi: 'فتح إعدادات الواي فاي', openEsp: 'فتح لوحة العوامة (192.168.4.1)', copyPass: 'نسخ كلمة مرور الواي فاي', passCopied: 'تم نسخ كلمة المرور', webWifiH: 'اتصل أولاً بشبكة الواي فاي أدناه من إعدادات الهاتف، ثم اضغط «فتح لوحة العوامة»:', webFarSelfS: 'إرسال الأوامر عبر الرسائل وقراءة رسائل العوامة عبر اختصار آيفون (بدون نسخ)', recheck: 'فحص مرة أخرى', waiting: 'بانتظار العوامة…',
            credT: 'الدخول إلى العوامة', credH: 'اسم المستخدم وكلمة مرور لوحة العوامة (في config.h):', user: 'اسم المستخدم', pw: 'كلمة المرور', login: 'دخول',
            badCred: 'اسم المستخدم أو كلمة المرور خاطئة', lost: 'انتهت جلسة العوامة؛ سجّل الدخول من جديد', noReach: 'تعذّر الوصول إلى العوامة',
            backOnline: 'العودة إلى الاتصال', stillNoNet: 'ما زال الإنترنت غير متاح', close: 'إغلاق',
            farT: 'بعيداً عن العوامة — هاتف استقبال الرسائل', farphone: 'الاتصال بهاتف الاستقبال', farphoneS: 'الاتصال بواي فاي/نقطة اتصال الهاتف الذي يستقبل رسائل العوامة',
            farself: 'هذا الهاتف هو المستقبِل', farselfS: 'شريحة هذا الهاتف ضمن قائمة أرقام العوامة',
            hostT: 'الاتصال بهاتف الاستقبال', hostH: 'اتصل بواي فاي أو نقطة اتصال ذلك الهاتف. يجب تفعيل «مشاركة المضيف» هناك. اكتب العنوان الظاهر (أو رابط الضيف):',
            hostWarn: 'إن لم يفعّل ذلك الهاتف «مشاركة المضيف» فلن يتم الاتصال.', hostOpen: 'فتح', hostBad: 'عنوان غير صالح (مثل http://192.168.43.1:8080)', backBtn: 'رجوع',
            doneEsp: 'تم الاتصال بالعوامة (دون اتصال · قرب)', doneSms: 'تم تفعيل وضع عدم الاتصال (رسائل)'
        }
    };
    function tx(k) { var t = TX[lang()] || TX.fa; return t[k] !== undefined ? t[k] : TX.fa[k]; }

    // ------------------------------------------------------------------ نقل داده به ESP32 (پل بومی)
    var eseq = 0, ewait = {};
    window.__raykaEspResult = function (id, status, body) {
        var w = ewait[id]; if (!w) return;
        delete ewait[id]; clearTimeout(w.t);
        if (!status) { w.rej(new Error('esp unreachable')); return; }
        w.res({ ok: status >= 200 && status < 300, status: status, text: function () { return Promise.resolve(body); } });
    };
    function espCall(method, path, body, ctype, ms) {
        return new Promise(function (res, rej) {
            var id = 'e' + (++eseq);
            ewait[id] = { res: res, rej: rej, t: setTimeout(function () { delete ewait[id]; rej(new Error('timeout')); }, ms || 32000) };
            try { N.espFetch(id, method, path, body || '', ctype || ''); } catch (e) { delete ewait[id]; rej(e); }
        });
    }
    window.__ESP_FETCH = function (url, init) {
        init = init || {};
        var ct = (init.headers && (init.headers['Content-Type'] || init.headers['content-type'])) || '';
        return espCall(init.method || 'GET', url, init.body || '', ct);
    };
    function espPing() {          // هر پاسخی (حتی ۴۰۱) یعنی بویه در دسترس است
        return espCall('GET', '/api/session', '', '', 7000).then(function () { return true; }, function () { return false; });
    }

    // ------------------------------------------------------------------ ظاهر
    var css = document.createElement('style');
    css.textContent = [
        '#sxms{position:fixed;inset:0;z-index:10050;display:none}#sxms.show{display:block}',
        '#sxms .bk{position:absolute;inset:0;background:rgba(2,6,23,.62);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);opacity:0;transition:opacity .3s}',
        '#sxms.open .bk{opacity:1}',
        '#sxms .pn{position:absolute;left:0;right:0;bottom:0;max-height:92vh;overflow:auto;padding:10px 14px calc(env(safe-area-inset-bottom,0px) + 16px);border-radius:26px 26px 0 0;',
          'background:linear-gradient(180deg,rgba(30,41,59,.96),rgba(15,23,42,.98));border:1px solid rgba(148,163,184,.25);border-bottom:0;box-shadow:0 -18px 50px rgba(0,0,0,.55);',
          'transform:translateY(105%);transition:transform .42s cubic-bezier(.2,1.1,.3,1);color:#e2e8f0;direction:rtl;max-width:560px;margin:0 auto}',
        '#sxms.open .pn{transform:none}',
        'html[data-bs-theme=light] #sxms .pn{background:linear-gradient(180deg,#fff,#eef3f9);color:#1e293b;border-color:#b4c2d6}',
        '#sxms .gr{width:44px;height:5px;border-radius:5px;background:rgba(148,163,184,.5);margin:2px auto 10px}',
        '#sxms h5{font-weight:800;font-size:1.05rem;margin:0 0 2px}#sxms .sub{font-size:.76rem;opacity:.75;margin-bottom:12px}',
        '#sxms .gd{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
        '#sxms .cd{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 8px 12px;border-radius:20px;border:1px solid rgba(148,163,184,.28);cursor:pointer;color:inherit;text-align:center;',
          'background:linear-gradient(160deg,rgba(56,189,248,.12),rgba(15,23,42,.35));box-shadow:0 8px 22px rgba(2,6,23,.35),0 1px 0 rgba(255,255,255,.08) inset;transition:transform .2s,border-color .2s}',
        '#sxms .cd:active{transform:scale(.97)}#sxms .cd.sg{border-color:rgba(56,189,248,.8);box-shadow:0 0 0 2px rgba(56,189,248,.25),0 10px 26px rgba(14,165,233,.3)}',
        '#sxms .cd b{font-size:.92rem}#sxms .cd small{font-size:.66rem;opacity:.72;line-height:1.5}',
        '#sxms .sgb{position:absolute;top:-9px;inset-inline-start:10px;background:#0ea5e9;color:#fff;font-size:.6rem;font-weight:800;padding:1px 9px;border-radius:999px;display:none}#sxms .cd.sg .sgb{display:block}',
        '#sxms .an{position:relative;width:100%;height:84px;display:flex;align-items:center;justify-content:space-between;padding:0 12px;font-size:1.55rem;direction:ltr;overflow:hidden;border-radius:14px;background:rgba(2,6,23,.35)}',
        '#sxms .an>i{position:relative;z-index:2}',
        /* نزدیک: امواج وای‌فای بین بویه و گوشی */
        '#sxms .an.near .bu{color:#f59e0b;animation:sxmBob 2.8s ease-in-out infinite}',
        '#sxms .an.near .ph{color:#38bdf8}',
        '#sxms .an.near .wv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) rotate(90deg);font-size:1.5rem;color:#38bdf8;opacity:.25;animation:sxmWave 1.6s ease-in-out infinite}',
        '#sxms .an.near .wv.w2{animation-delay:.3s;margin-left:-18px}#sxms .an.near .wv.w3{animation-delay:.6s;margin-left:18px}',
        '@keyframes sxmWave{0%,100%{opacity:.18}50%{opacity:1}}@keyframes sxmBob{50%{transform:translateY(-5px) rotate(4deg)}}',
        /* دور: پیامک از برج به گوشی می‌رود */
        '#sxms .an.far .tw{color:#a78bfa;animation:sxmBob 3.2s ease-in-out infinite}#sxms .an.far .ph{color:#34d399}',
        '#sxms .an.far .ln{position:absolute;left:46px;right:46px;top:50%;border-top:2px dashed rgba(148,163,184,.4)}',
        '#sxms .an.far .ev{position:absolute;top:50%;left:44px;margin-top:-13px;font-size:1.15rem;color:#fbbf24;z-index:1;animation:sxmFly 2.4s ease-in-out infinite;filter:drop-shadow(0 0 6px rgba(251,191,36,.6))}',
        '@keyframes sxmFly{0%{transform:translateX(0) scale(.6);opacity:0}15%{opacity:1;transform:translateX(6px) scale(1)}85%{opacity:1}100%{transform:translateX(calc(100% + 70px));opacity:0}}',
        '#sxms .st{margin-top:12px;font-size:.78rem;line-height:1.7;border-radius:14px;padding:10px 12px;background:rgba(14,165,233,.1);border:1px solid rgba(14,165,233,.35)}',
        '#sxms .st code{direction:ltr;display:inline-block;background:rgba(148,163,184,.18);padding:0 6px;border-radius:6px}',
        '#sxms .st.err{background:rgba(239,68,68,.1);border-color:rgba(239,68,68,.45)}',
        '#sxms .rw{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}',
        '#sxms .bt{border:0;border-radius:999px;padding:7px 16px;font-weight:700;font-size:.78rem;cursor:pointer;color:#fff;background:linear-gradient(180deg,#38bdf8,#0284c7)}',
        '#sxms .bt.gh{background:rgba(148,163,184,.18);color:inherit;border:1px solid rgba(148,163,184,.4)}#sxms .bt.gr{background:linear-gradient(180deg,#34d399,#059669)}',
        '#sxms .fm{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}#sxms .fm input{direction:ltr;font-size:.85rem}',
        '#sxms .ft{display:flex;gap:8px;justify-content:space-between;align-items:center;margin-top:14px}',
        '#sxms .spin{display:inline-block;width:13px;height:13px;border:2px solid rgba(148,163,184,.4);border-top-color:#38bdf8;border-radius:50%;animation:sxmSpin .8s linear infinite;vertical-align:-2px;margin-inline-end:6px}',
        '@keyframes sxmSpin{to{transform:rotate(360deg)}}',
        /* دور ← گوشی دریافت‌کننده: گوشی ↔ گوشی با موج، یا سیم‌کارت */
        '#sxms .an.fp .p1{color:#38bdf8}#sxms .an.fp .p2{color:#34d399;animation:sxmBob 3s ease-in-out infinite}',
        '#sxms .an.fp .wv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) rotate(90deg);font-size:1.4rem;color:#38bdf8;opacity:.25;animation:sxmWave 1.6s ease-in-out infinite}',
        '#sxms .an.fp .wv.w2{animation-delay:.3s;margin-left:-18px}#sxms .an.fp .wv.w3{animation-delay:.6s;margin-left:18px}',
        '#sxms .an.fs .tw{color:#a78bfa;animation:sxmBob 3.2s ease-in-out infinite}#sxms .an.fs .sm{color:#fbbf24;animation:sxmWave 1.8s ease-in-out infinite}#sxms .an.fs .ph{color:#34d399}',
        '#sxms .vw{animation:sxmIn .45s cubic-bezier(.22,1,.36,1)}@keyframes sxmIn{from{opacity:0;transform:translateX(-18px)}to{opacity:1;transform:none}}',
        '#sxms .ip{direction:ltr;width:100%;margin-top:8px;font-size:.85rem}',
        '@media (prefers-reduced-motion:reduce){#sxms *{animation:none!important}}'
    ].join('');
    document.head.appendChild(css);

    // ------------------------------------------------------------------ صفحهٔ نیمه‌باز
    var sheet = null, st = { reason: '', view: 'pick', msg: '', err: false, reach: null, busy: false, poll: 0 };
    function ensureSheet() {
        if (sheet) return sheet;
        sheet = document.createElement('div'); sheet.id = 'sxms';
        sheet.innerHTML = '<div class="bk"></div><div class="pn" role="dialog"></div>';
        document.body.appendChild(sheet);
        sheet.querySelector('.bk').addEventListener('click', closeSheet);
        sheet.querySelector('.pn').addEventListener('click', onClick);
        return sheet;
    }
    function closeSheet() {
        if (!sheet) return;
        clearInterval(st.poll); st.poll = 0;
        sheet.classList.remove('open');
        setTimeout(function () { sheet.classList.remove('show'); }, 420);
    }
    function savedCred() { try { var o = JSON.parse(N.fileGet('espcred.json') || 'null'); if (o && o.u) return o; } catch (e) {} return null; }
    function render() {
        var pn = ensureSheet().querySelector('.pn');
        var back = C.backend() !== 'real';
        var h = '<div class="gr"></div><h5>' + esc(tx('sheetT')) + '</h5><div class="sub">' + esc(st.reason === 'nonet' ? tx('sheetNoNet') : tx('sheetPick')) + '</div>';
        if (st.view === 'far' || st.view === 'hostlink') {
            h = '<div class="gr"></div><h5>' + esc(tx(st.view === 'far' ? 'farT' : 'hostT')) + '</h5><div class="sub">' + esc(tx('sheetPick')) + '</div><div class="vw">';
            if (st.view === 'far') {
                h += '<div class="gd">' +
                  '<button type="button" class="cd" data-a="farphone"><div class="an fp"><i class="fa-solid fa-mobile-screen-button p1"></i><i class="fa-solid fa-wifi wv"></i><i class="fa-solid fa-wifi wv w2"></i><i class="fa-solid fa-wifi wv w3"></i><i class="fa-solid fa-mobile-screen-button p2"></i></div><b>' + esc(tx('farphone')) + '</b><small>' + esc(tx('farphoneS')) + '</small></button>' +
                  '<button type="button" class="cd" data-a="farself"><div class="an fs"><i class="fa-solid fa-tower-cell tw"></i><i class="fa-solid fa-envelope sm"></i><i class="fa-solid fa-sim-card ph"></i></div><b>' + esc(tx('farself')) + '</b><small>' + esc(tx(window.__RAYKA_WEB ? 'webFarSelfS' : 'farselfS')) + '</small></button></div>';
            } else {
                h += '<div class="st">' + esc(tx('hostH')) + '<input class="form-control form-control-sm ip" id="sxmIp" placeholder="http://192.168.43.1:8080" autocapitalize="none" autocomplete="off">' +
                     '<div class="rw"><button type="button" class="bt gr" data-a="hostopen">' + esc(tx('hostOpen')) + '</button></div></div>' +
                     '<div class="st err">' + esc(st.msg || tx('hostWarn')) + '</div>';
            }
            h += '</div><div class="ft"><button type="button" class="bt gh" data-a="' + (st.view === 'far' ? 'back' : 'far') + '">' + esc(tx('backBtn')) + '</button><button type="button" class="bt gh" data-a="close">' + esc(tx('close')) + '</button></div>';
            pn.innerHTML = h; return;
        }
        var sugNear = st.reach === true, sugFar = st.reach === false;
        h += '<div class="gd">' +
            '<button type="button" class="cd' + (sugNear ? ' sg' : '') + '" data-a="near"><span class="sgb">' + esc(tx('sugg')) + '</span>' +
              '<div class="an near"><i class="fa-solid fa-life-ring bu"></i><i class="fa-solid fa-wifi wv"></i><i class="fa-solid fa-wifi wv w2"></i><i class="fa-solid fa-wifi wv w3"></i><i class="fa-solid fa-mobile-screen-button ph"></i></div>' +
              '<b>' + esc(tx('near')) + '</b><small>' + esc(tx('nearS')) + '</small></button>' +
            '<button type="button" class="cd' + (sugFar ? ' sg' : '') + '" data-a="far"><span class="sgb">' + esc(tx('sugg')) + '</span>' +
              '<div class="an far"><i class="fa-solid fa-tower-cell tw"></i><span class="ln"></span><i class="fa-solid fa-envelope ev"></i><i class="fa-solid fa-mobile-screen-button ph"></i></div>' +
              '<b>' + esc(tx('far')) + '</b><small>' + esc(tx('farS')) + '</small></button></div>';
        if (st.reach === null && st.view === 'pick') h += '<div class="st"><span class="spin"></span>' + esc(tx('checking')) + '</div>';
        else if (st.view === 'pick' && !window.__RAYKA_WEB) h += '<div class="st">' + esc(st.reach ? tx('nearOk') : tx('farHint')) + '</div>';
        if (st.view === 'wifi') {
            var isW = !!window.__RAYKA_WEB;
            h += '<div class="st"><b>' + esc(tx('wifiT')) + '</b><br>' + esc(tx(isW ? 'webWifiH' : 'wifiH')) + '<br>' + esc(tx('ssid')) + ': <code>' + esc(CFG.ssid) + '</code>' +
                 (CFG.pass ? ' &nbsp; ' + esc(tx('pass')) + ': <code>' + esc(CFG.pass) + '</code>' : '') +
                 '<div class="rw">' +
                 (isW
                    ? '<button type="button" class="bt gr" data-a="openesp">' + esc(tx('openEsp')) + '</button>' +
                      (CFG.pass ? '<button type="button" class="bt" data-a="copypass">' + esc(tx('copyPass')) + '</button>' : '')
                    : '<button type="button" class="bt" data-a="wifiset">' + esc(tx('openWifi')) + '</button>') +
                 '<button type="button" class="bt gh" data-a="recheck">' + esc(tx('recheck')) + '</button></div>' +
                 (isW ? '' : '<div style="margin-top:6px;opacity:.8"><span class="spin"></span>' + esc(tx('waiting')) + '</div>') + '</div>';
        }
        if (st.view === 'cred') {
            var c = savedCred() || { u: 'SAYRA', p: CFG.pass || '' };
            h += '<div class="st' + (st.err ? ' err' : '') + '"><b>' + esc(tx('credT')) + '</b><br>' + esc(st.msg || tx('credH')) +
                 '<div class="fm"><input class="form-control form-control-sm" id="sxmU" placeholder="' + esc(tx('user')) + '" value="' + esc(c.u) + '" autocapitalize="none" autocomplete="off">' +
                 '<input class="form-control form-control-sm" id="sxmP" type="password" placeholder="' + esc(tx('pw')) + '" value="' + esc(c.p) + '" autocomplete="off"></div>' +
                 '<div class="rw"><button type="button" class="bt gr" data-a="login">' + esc(tx('login')) + '</button></div></div>';
        }
        if (st.msg && st.view !== 'cred') h += '<div class="st err">' + esc(st.msg) + '</div>';
        h += '<div class="ft">' + (back ? '<button type="button" class="bt gh" data-a="online">' + esc(tx('backOnline')) + '</button>' : '<span></span>') +
             '<button type="button" class="bt gh" data-a="close">' + esc(tx('close')) + '</button></div>';
        pn.innerHTML = h;
    }
    function openSheet(o) {
        o = o || {};
        st.reason = o.reason || ''; st.view = o.view || 'pick'; st.msg = o.msg || ''; st.err = !!o.err; st.reach = null;
        ensureSheet(); render();
        sheet.classList.add('show'); requestAnimationFrame(function () { requestAnimationFrame(function () { sheet.classList.add('open'); }); });
        if (o.pick === 'far') { st.view = 'far'; render(); return; }
        if (o.pick === 'near') { setTimeout(chooseEsp, 350); return; }
        if (st.view === 'pick') { if (window.__RAYKA_WEB) { st.reach = false; render(); } else { espPing().then(function (ok) { st.reach = ok; if (sheet.classList.contains('open') && st.view === 'pick') render(); }); } }
    }
    window.__raykaOpenModeSheet = openSheet;

    function onClick(ev) {
        var b = ev.target.closest('[data-a]'); if (!b) return;
        var a = b.getAttribute('data-a');
        if (a === 'close') closeSheet();
        else if (a === 'far') { st.view = 'far'; st.msg = ''; render(); }
        else if (a === 'back') { st.view = 'pick'; st.msg = ''; render(); }
        else if (a === 'farself') chooseSms();
        else if (a === 'farphone') { st.view = 'hostlink'; st.msg = ''; render(); }
        else if (a === 'hostopen') {
            var u = (($('sxmIp') || {}).value || '').trim(); if (u && !/^https?:\/\//i.test(u)) u = 'http://' + u;
            if (!/^https?:\/\/[^\s]+$/i.test(u)) { st.msg = tx('hostBad'); render(); return; }
            try { N.openUrl(u); } catch (e) {} closeSheet();
        }
        else if (a === 'near') chooseEsp();
        else if (a === 'wifiset') { try { N.openWifiSettings(); } catch (e) {} }
        else if (a === 'openesp') { try { N.openUrl('http://' + (CFG.ip || '192.168.4.1')); } catch (e) {} }
        else if (a === 'copypass') { try { if (navigator.clipboard && CFG.pass) navigator.clipboard.writeText(CFG.pass); toast(tx('passCopied'), 'ok'); } catch (e) {} }
        else if (a === 'recheck') chooseEsp();
        else if (a === 'login') loginEsp($('sxmU').value.trim(), $('sxmP').value);
        else if (a === 'online') backOnline();
    }
    async function chooseSms() {
        closeSheet();
        await C.goOffline(false, 'sms');
        toast(tx('doneSms'), 'ok');
        try { if (window.__raykaWebSms && window.__raykaWebSms.maybeOpenSetupWizardIfPending) setTimeout(function () { window.__raykaWebSms.maybeOpenSetupWizardIfPending(); }, 450); } catch (e) {}
    }
    async function chooseEsp() {
        if (st.busy) return; st.busy = true;
        try {
            st.msg = ''; st.err = false;
            if (window.__RAYKA_WEB && location.protocol === 'https:') {
                // مرورگر آیفون/PWA روی HTTPS اجازهٔ fetch مستقیم به http://192.168.4.1 را نمی‌دهد؛
                // مستقیم صفحهٔ اتصال وای‌فای و دکمهٔ باز کردن داشبورد بویه را نشان بده
                st.view = 'wifi'; st.reach = false; render();
                return;
            }
            st.view = 'pick'; st.reach = null; render();
            var ok = await espPing();
            if (!ok) {
                st.view = 'wifi'; st.reach = false; render();
                clearInterval(st.poll);                                  // هر ۳ ثانیه خودکار دوباره بررسی کن
                st.poll = setInterval(async function () {
                    if (st.view !== 'wifi' || !sheet.classList.contains('open')) { clearInterval(st.poll); st.poll = 0; return; }
                    if (await espPing()) { clearInterval(st.poll); st.poll = 0; st.busy = false; chooseEsp(); }
                }, 3000);
                return;
            }
            var c = savedCred();
            if (c) await loginEsp(c.u, c.p, true); else { st.view = 'cred'; st.reach = true; render(); }
        } finally { st.busy = false; }
    }
    async function loginEsp(u, p, silent) {
        if (!u) return;
        st.view = 'pick'; st.msg = ''; st.reach = true; render();
        window.SayraEspBackend.reset();
        var r;
        try { r = await window.SayraEspBackend.client.auth.signInWithPassword({ email: u, password: p }); } catch (e) { r = { error: { message: 'x' } }; }
        if (r && r.error) {
            var bad = r.error.status === 401 || /invalid/i.test(r.error.message || '');
            st.view = 'cred'; st.err = true; st.msg = bad ? tx('badCred') : tx('noReach'); render();
            if (!bad) { st.view = 'wifi'; render(); }
            return;
        }
        try { N.fileSet('espcred.json', JSON.stringify({ u: u, p: p })); } catch (e) {}
        closeSheet();
        await C.goOffline(false, 'esp');
        toast(tx('doneEsp'), 'ok');
    }
    async function backOnline() {
        if (!(await C.probe(2500))) { st.msg = tx('stillNoNet'); st.err = true; render(); return; }
        closeSheet();
        await C.goOnline();
    }

    // سوییچ «آنلاین/آفلاین» در تنظیمات سیستم: «آفلاین» ← همان صفحهٔ انتخاب نزدیک/دور
    var _prev = window.previewConnectionMode;
    if (typeof _prev === 'function') window.previewConnectionMode = function (mode) {
        if (mode === 'offline' && C.backend() === 'real') { openSheet({ reason: C.netOk() ? '' : 'nonet' }); return; }
        if (mode === 'online' && C.backend() !== 'real') { backOnline(); return; }
        return _prev.apply(this, arguments);
    };

    // نشست بویه (۴۰۱) تمام شد
    window.addEventListener('esp-auth-lost', function () {
        if (C.backend() !== 'esp') return;
        try { var c = savedCred(); if (c) { loginEsp(c.u, c.p, true).then(function () {}); return; } } catch (e) {}
        openSheet({ view: 'cred', msg: tx('lost'), err: true });
    });
    // وضعیت ارتباط با ESP32 (فقط در حالت نزدیک بویه)
    window.addEventListener('esp-reach', function (e) {
        if (C.backend() !== 'esp') return;
        window.__espLink = !!(e.detail && e.detail.ok);
        try { window.dispatchEvent(new Event('esp-link')); } catch (x) {}
    });

    // ------------------------------------------------------------------ اعلان‌های آبی بالای صفحه
    function notify(key, icon, title, text, yesFn) {
        var f = window.__sxuNotify;
        if (typeof f !== 'function') { try { sxAsk(title + ' — ' + text, yesFn); } catch (e) {} return; }
        f(key, 'info', icon, title, text, '', { sticky: true, replace: true, buttons: [{ label: tx('yes'), fn: yesFn }, { label: tx('no'), ghost: true }] });
    }
    window.__raykaOffer = {
        offline: function () { notify('net-off', 'fa-circle-exclamation', tx('noNetT'), tx('noNetQ'), function () { openSheet({ reason: 'nonet' }); }); },
        online: function () { notify('net-on', 'fa-wifi', tx('backT'), tx('backQ'), function () { C.goOnline(); }); }
    };
})();
;

/* ==== app-sys.js ==== */
// ============================================================================
//  app-sys.js — v2.3 (فقط سمت کلاینت؛ هیچ کد Supabase/SQL/Edge Function در این فایل نیست)
//   ۱) موشن سراسری نرم (فنری، شبیه iOS) برای صفحه‌ها، تب‌ها، مودال‌ها، کلیدها و لمس دکمه‌ها
//   ۲) triggerHaptic(): ویبره در اندروید + iOS PWA (روش input[switch])
//   ۳) تنظیمات سیستم در ۳ تب: تنظیمات UI | تنظیمات اتصال | ورود و خروج مهمان
//   ۴) SecurityService (لایهٔ آمادهٔ اتصال به Supabase) + ProtectedBlurCard (کادر کدر با قفل رمز) + مودال رمز/ایمیل
// ============================================================================
(function () {
    'use strict';
    var N = window.RaykaNative || null;
    var RC = window.RAYKA_CFG || {};
    function $(id) { return document.getElementById(id); }
    function lang() { try { return currentLang(); } catch (e) { return 'fa'; } }
    function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
    function toast(m, k) { try { sxToast(m, k || 'ok'); } catch (e) {} }
    function isHost() { try { return !!(currentUser && currentUser.role === 'host'); } catch (e) { return false; } }

    var TX = {
        fa: {
            tUi: 'تنظیمات UI', tConn: 'تنظیمات اتصال', tGuest: 'ورود و خروج مهمان',
            swTitle: 'حالت اتصال', swOff: 'آفلاین', swOn: 'آنلاین', swHint: 'روشن = آفلاین. با روشن کردن، گزینه‌های آفلاین باز می‌شود.',
            shareBtn: 'اشتراک‌گذاری اپ و داشبورد',
            near: 'نزدیک بویه (وای‌فای)', far: 'دور از بویه (پیامک)', saveUrl: 'ذخیره',
            wifiT: 'وای‌فای بویه', wifiD: 'QR را اسکن کنید تا به وای‌فای بویه وصل شوید. برای روشن کردن وای‌فای از دکمهٔ وای‌فای صفحهٔ اول استفاده کنید.',
            permT: 'مجوزها', permSms: 'دسترسی پیامک', permNotif: 'اعلان‌ها', permBat: 'بدون محدودیت باتری', ok: 'داده شده', no: 'داده نشده', grant: 'درخواست مجوزها', batBtn: 'تنظیم باتری',
            secT: 'رمز امنیتی میزبان اصلی', secD: 'رمزی که کادرهای کدرشده (مثل تنظیمات ارسال و سرور) را باز می‌کند.', secChange: 'بازیابی / تغییر رمز با تأیید ایمیل',
            pwSetT: 'تنظیم رمز امنیتی', pwSetD: 'این رمز را در همان روز اول تنظیم کنید. بدون آن، حتی میزبان‌های دیگر نمی‌توانند کادرهای کدرشده را ببینند.',
            pw1: 'رمز جدید', pw2: 'تکرار رمز', pwShort: 'رمز دست‌کم ۴ نویسه باشد', pwDiff: 'دو رمز یکی نیست', save: 'ذخیره', cancel: 'انصراف',
            unlockT: 'رمز امنیتی', unlockD: 'برای دیدن این کادر رمز امنیتی را وارد کنید.', pw: 'رمز', open: 'باز کردن', bad: 'رمز اشتباه است',
            lockTap: 'برای دیدن، لمس کنید', relock: 'قفل مجدد',
            mailT: 'تأیید ایمیل', mailD: 'ایمیل میزبان اصلی را وارد کنید تا کد تأیید فرستاده شود.', email: 'ایمیل', sendCode: 'ارسال کد',
            codeD: 'کد ۶ رقمی ارسال‌شده را وارد کنید.', code: 'کد تأیید', verify: 'تأیید', badCode: 'کد اشتباه است', mailBad: 'ایمیل با ایمیل حساب یکی نیست',
            demo: 'حالت آزمایشی: تأیید ایمیل هنوز به سرور وصل نیست (کد آزمایشی ۰۰۰۰۰۰).', done: 'رمز امنیتی ذخیره شد'
        },
        en: {
            tUi: 'UI settings', tConn: 'Connection', tGuest: 'Guest log',
            swTitle: 'Connection mode', swOff: 'Offline', swOn: 'Online', swHint: 'On = offline. Turning it on opens the offline options.',
            shareBtn: 'Share the app and dashboard',
            near: 'Near the buoy (Wi-Fi)', far: 'Far from the buoy (SMS)', saveUrl: 'Save',
            wifiT: 'Buoy Wi-Fi', wifiD: 'Scan the QR to join the buoy Wi-Fi. To turn the Wi-Fi on, use the Wi-Fi button on the first page.',
            permT: 'Permissions', permSms: 'SMS access', permNotif: 'Notifications', permBat: 'Battery unrestricted', ok: 'Granted', no: 'Not granted', grant: 'Request permissions', batBtn: 'Battery settings',
            secT: 'Main host security password', secD: 'The password that opens blurred cards (e.g. SMS send & server settings).', secChange: 'Recover / change password by e-mail',
            pwSetT: 'Set security password', pwSetD: 'Set it on day one. Without it even other hosts cannot see the blurred cards.',
            pw1: 'New password', pw2: 'Repeat password', pwShort: 'At least 4 characters', pwDiff: 'Passwords differ', save: 'Save', cancel: 'Cancel',
            unlockT: 'Security password', unlockD: 'Enter the security password to view this card.', pw: 'Password', open: 'Unlock', bad: 'Wrong password',
            lockTap: 'Tap to reveal', relock: 'Lock again',
            mailT: 'E-mail verification', mailD: 'Enter the main host e-mail to receive a code.', email: 'E-mail', sendCode: 'Send code',
            codeD: 'Enter the 6-digit code.', code: 'Code', verify: 'Verify', badCode: 'Wrong code', mailBad: 'E-mail does not match the account',
            demo: 'Demo mode: e-mail verification is not connected to the server yet (test code 000000).', done: 'Security password saved'
        },
        ar: {
            tUi: 'إعدادات الواجهة', tConn: 'إعدادات الاتصال', tGuest: 'دخول وخروج الضيوف',
            swTitle: 'وضع الاتصال', swOff: 'دون اتصال', swOn: 'متصل', swHint: 'مفعّل = دون اتصال.',
            shareBtn: 'مشاركة التطبيق ولوحة التحكم',
            near: 'قرب العوامة (واي فاي)', far: 'بعيداً عن العوامة (SMS)', saveUrl: 'حفظ',
            wifiT: 'واي فاي العوامة', wifiD: 'امسح الرمز للاتصال بواي فاي العوامة. لتشغيل الواي فاي استخدم زر الواي فاي في الصفحة الأولى.',
            permT: 'الأذونات', permSms: 'الرسائل', permNotif: 'الإشعارات', permBat: 'بلا قيود البطارية', ok: 'ممنوح', no: 'غير ممنوح', grant: 'طلب الأذونات', batBtn: 'إعدادات البطارية',
            secT: 'كلمة السر الأمنية للمضيف الرئيسي', secD: 'تفتح البطاقات المحجوبة.', secChange: 'استعادة / تغيير كلمة السر بالبريد',
            pwSetT: 'تعيين كلمة السر الأمنية', pwSetD: 'عيّنها في اليوم الأول.',
            pw1: 'كلمة سر جديدة', pw2: 'أعد الكتابة', pwShort: '4 أحرف على الأقل', pwDiff: 'غير متطابقتين', save: 'حفظ', cancel: 'إلغاء',
            unlockT: 'كلمة السر الأمنية', unlockD: 'أدخل كلمة السر لعرض هذه البطاقة.', pw: 'كلمة السر', open: 'فتح', bad: 'كلمة السر خاطئة',
            lockTap: 'المس للعرض', relock: 'قفل',
            mailT: 'تأكيد البريد', mailD: 'أدخل بريد المضيف الرئيسي.', email: 'البريد', sendCode: 'إرسال الرمز',
            codeD: 'أدخل الرمز المكوّن من 6 أرقام.', code: 'الرمز', verify: 'تأكيد', badCode: 'رمز خاطئ', mailBad: 'البريد لا يطابق الحساب',
            demo: 'وضع تجريبي: التأكيد غير متصل بالخادم (000000).', done: 'تم حفظ كلمة السر'
        }
    };
    function tx(k) { return (TX[lang()] || TX.fa)[k]; }

    // ====================================================================== ۱) موشن سراسری
    // خط قرمز: «مصرف بهینه» هرگز transition/animation را حذف نمی‌کند؛ اینجا هم هیچ کلاس reduce-motion اعمال نمی‌شود.
    var css = document.createElement('style');
    css.textContent = [
        ':root{--sx-spring:cubic-bezier(.22,1,.36,1);--sx-soft:cubic-bezier(.32,.72,0,1)}',
        /* تغییر صفحه */
        '@keyframes sxPageIn{from{opacity:0;transform:translate3d(0,16px,0) scale(.985)}to{opacity:1;transform:none}}',
        '#sec-recent-data,#sec-fleet,#sec-buoy-detail,#sec-settings,#sec-buoy-settings,#sec-support,#sec-relay-settings,#sec-anchor{animation:sxPageIn .18s var(--sx-spring) both}',
        /* لمس دکمه‌ها */
        '.btn,.theme-toggle-btn,.sxt-btn,.sx-ctl-row,.sxa-entry,.sx-icon-btn,.sx-conn-tag,.sxf-power,.sxf-seg button,.sxf-levels button,.sx-systab,.sxm-b{transition:transform .14s var(--sx-spring),background-color .14s ease,border-color .14s ease,color .14s ease,opacity .14s ease}',
        '.btn:active,.theme-toggle-btn:active,.sxt-btn:active,.sx-icon-btn:active,.sx-systab:active,.sxm-b:active,.sxf-power:active,.sxf-levels button:active{transform:scale(.965)!important;transition-duration:.07s}',
        '.sx-ctl-row:active{transform:scale(.985)}',
        /* کلیدهای کشویی */
        '.form-check-input{transition:background-position .18s var(--sx-spring),background-color .16s ease,border-color .16s ease}',
        '.form-switch .form-check-input:active{filter:brightness(1.1)}',
        /* مودال بوت‌استرپ و منو */
        '.modal.fade .modal-dialog{transform:translate3d(0,16px,0) scale(.97);opacity:0;transition:transform .2s var(--sx-spring),opacity .16s ease}',
        '.modal.show .modal-dialog{transform:none;opacity:1}',
        '.modal-backdrop.fade{transition:opacity .18s ease}',
        '.offcanvas{transition:transform .22s var(--sx-soft),visibility .22s}',
        /* تم تاریک/روشن */
        'body,.card,.sx-island,.sx-set-block,.form-control,.form-select{transition:background-color .18s ease,border-color .18s ease,color .18s ease}',
        /* تب‌های تنظیمات سیستم */
        '.sx-tabbar{position:relative;display:flex;gap:4px;padding:4px;margin-bottom:16px;border-radius:16px;background:rgba(148,163,184,.12);border:1px solid rgba(148,163,184,.2)}',
        '.sx-systab{position:relative;z-index:1;flex:1 1 0;min-width:0;border:0;background:transparent;color:inherit;opacity:.72;padding:9px 4px;border-radius:12px;font-size:.78rem;font-weight:700;line-height:1.3;cursor:pointer}',
        '.sx-systab.on{opacity:1}',
        '#sys-tabs{display:none!important}',
        '.sx-tab-ind{position:absolute;left:0;z-index:0;top:4px;bottom:4px;border-radius:12px;background:linear-gradient(180deg,#38bdf8,#0284c7);box-shadow:0 4px 12px rgba(2,132,199,.4),0 1px 0 rgba(255,255,255,.35) inset;transition:transform .2s var(--sx-spring),width .2s var(--sx-spring);will-change:transform}',
        '.sx-tabbar .sx-systab.on{color:#fff}',
        '.sx-pane.on.still{animation:none}',
        '.sx-pane{display:none}.sx-pane.on{display:block;animation:sxPaneIn .18s var(--sx-spring) both}',
        '@keyframes sxPaneIn{from{opacity:0;transform:translate3d(var(--sx-dx,18px),0,0)}to{opacity:1;transform:none}}',
        /* سوییچ آفلاین/آنلاین + پنل نرم */
        '.sx-modeblk{border-radius:18px;padding:12px;margin-bottom:16px;border:1px solid rgba(148,163,184,.22);background:rgba(148,163,184,.08)}',
        '.sx-moderow{display:flex;align-items:center;justify-content:space-between;gap:10px}.sx-moderow b{font-size:.95rem}',
        '.sx-seg{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:10px;padding:4px;border-radius:14px;background:rgba(148,163,184,.14)}',
        '.sx-seg button{border:0;border-radius:11px;padding:9px 6px;font-weight:800;font-size:.85rem;background:transparent;color:inherit;opacity:.7;transition:background-color .15s ease,opacity .15s ease,transform .14s var(--sx-spring)}',
        '.sx-seg button:active{transform:scale(.96)}.sx-seg button.on{background:linear-gradient(180deg,#38bdf8,#0284c7);color:#fff;opacity:1;box-shadow:0 4px 12px rgba(14,165,233,.35)}',
        '#host-mode-links,#ref-qr-thumb,#sx-hm-extra{display:none!important}',
        '.sx-fold{display:grid;grid-template-rows:0fr;opacity:0;transition:grid-template-rows .5s var(--sx-spring),opacity .4s ease,margin .5s var(--sx-spring);margin-top:0}',
        '.sx-fold>div{overflow:hidden;min-height:0}',
        '.sx-fold.open{grid-template-rows:1fr;opacity:1;margin-top:12px}',
        '.sx-fold-in{display:flex;flex-direction:column;gap:10px;padding:2px}',
        '.sx-fold-btns{display:flex;gap:8px;flex-wrap:wrap}.sx-fold-btns .btn{flex:1 1 140px}',
        /* وای‌فای */
        '#sx-locallink .sx-ll-act{display:none!important}',
        '.sx-wifi-note{font-size:.74rem;opacity:.78;margin:0 0 8px;line-height:1.7}',
        /* مجوزها / امنیت */
        '.sx-perm-row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 0;font-size:.82rem;border-bottom:1px solid rgba(148,163,184,.14)}',
        '.sx-perm-row:last-of-type{border-bottom:0}',
        /* مصرف بهینه */
        '.sx-opt-row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0;cursor:pointer}',
        '.sx-opt-state{font-weight:800;font-size:.92rem;padding:4px 12px;border-radius:999px;background:rgba(148,163,184,.16);transition:background-color .4s ease,color .4s ease,transform .4s var(--sx-spring)}',
        '.sx-opt-state.on{background:rgba(34,197,94,.2);color:#4ade80;transform:scale(1.04)}',
        '.sx-opt .form-check-input{width:3em;height:1.6em}',
        /* مودال خودمان */
        '.sxm-ov{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(2,6,23,0);transition:background-color .18s ease}',
        '.sxm-ov.in{background:rgba(2,6,23,.66)}',
        '.sxm-box{width:min(94vw,380px);border-radius:22px;padding:18px;color:#e2e8f0;background:linear-gradient(160deg,#16233b,#0f1a2e);border:1px solid rgba(56,189,248,.32);box-shadow:0 20px 48px rgba(2,6,23,.62);opacity:0;transform:translate3d(0,18px,0) scale(.96);transition:transform .2s var(--sx-spring),opacity .16s ease}',
        '.sxm-ov.in .sxm-box{opacity:1;transform:none}',
        'html[data-bs-theme=light] .sxm-box{color:#0f172a;background:linear-gradient(160deg,#fff,#eaf1fa);border-color:#b4c2d6}',
        '.sxm-box h5{font-size:1.02rem;font-weight:800;margin:0 0 6px;display:flex;align-items:center;gap:8px}',
        '.sxm-box p{font-size:.78rem;opacity:.8;line-height:1.8;margin:0 0 10px}',
        '.sxm-box input{width:100%;margin-bottom:8px;direction:ltr;text-align:center;letter-spacing:.12em}',
        '.sxm-err{color:#f87171;font-size:.76rem;min-height:1.1em;margin-bottom:6px}',
        '.sxm-acts{display:flex;gap:8px;justify-content:flex-end;margin-top:6px}',
        '.sxm-b{border:0;border-radius:12px;padding:9px 18px;font-weight:800;font-size:.84rem;cursor:pointer;color:#fff;background:linear-gradient(180deg,#38bdf8,#0284c7);box-shadow:0 6px 16px rgba(2,132,199,.4)}',
        '.sxm-b.sec{background:rgba(148,163,184,.2);box-shadow:none;color:inherit}',
        '.sxm-demo{font-size:.68rem;color:#fbbf24;background:rgba(245,158,11,.12);border-radius:10px;padding:6px 8px;margin-bottom:8px}',
        '.sxm-shake{animation:sxmShake .45s var(--sx-spring)}@keyframes sxmShake{20%{transform:translateX(-8px)}40%{transform:translateX(7px)}60%{transform:translateX(-5px)}80%{transform:translateX(3px)}}',
        /* ProtectedBlurCard */
        '.sx-pbc{position:relative;border-radius:16px}',
        '.sx-pbc-in{transition:filter .6s var(--sx-spring),opacity .6s ease,transform .6s var(--sx-spring)}',
        '.sx-pbc:not(.open) .sx-pbc-in{filter:blur(9px);opacity:.5;pointer-events:none;user-select:none;transform:scale(.985)}',
        '.sx-pbc-lock{position:absolute;inset:0;z-index:3;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;border:0;background:transparent;color:inherit;cursor:pointer;font-weight:800;font-size:.85rem;transition:opacity .45s ease,transform .45s var(--sx-spring)}',
        '.sx-pbc-lock i{font-size:1.5rem;width:54px;height:54px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fbbf24;background:rgba(15,23,42,.75);box-shadow:0 8px 22px rgba(2,6,23,.5),0 0 0 1px rgba(251,191,36,.4) inset}',
        '.sx-pbc.open .sx-pbc-lock{opacity:0;pointer-events:none;transform:scale(1.15)}',
        '.sx-pbc-relock{display:none;font-size:.7rem;margin-top:6px}.sx-pbc.open+.sx-pbc-relock,.sx-pbc.open~.sx-pbc-relock{display:inline-flex}',
        '.sx-pbc.tall:not(.open){max-height:70vh;overflow:hidden}',
        /* v2.4 — اشتراک میزبان: ردیف فشرده، دو QR کوچک کنار هم */
        '#host-mode-block{margin:0 0 12px!important;padding:10px 12px!important;border:1px solid rgba(148,163,184,.22)!important;border-radius:16px;background:rgba(148,163,184,.08)}',
        '#host-mode-block>label#hm-title{display:none}',
        '#host-mode-block .form-switch{display:flex;flex-direction:row-reverse;justify-content:space-between;align-items:center;margin:0!important;padding:0}',
        '#host-mode-block .form-switch .form-check-input{float:none;margin:0;width:2.6em;height:1.4em}',
        '#host-mode-block .form-check-label{font-weight:800;font-size:.9rem!important}',
        '#hm-desc{display:none!important}',
        '#host-mode-links .row{display:grid!important;grid-template-columns:1fr 1fr;gap:10px!important;margin:6px 0 0!important}',
        '#host-mode-links .row>[class*=col]{width:auto;max-width:none;padding:0;display:flex;flex-direction:column;align-items:center;gap:4px}',
        '#host-mode-links .input-group{width:auto!important;margin:0!important}',
        '#host-mode-links .input-group .form-control{display:none!important}',
        '#host-mode-links .input-group .btn{border-radius:999px!important;font-size:.68rem;padding:2px 12px}',
        '#host-mode-links img[id$=-qr]{width:92px!important;height:92px;padding:4px!important;cursor:zoom-in;transition:transform .4s var(--sx-spring)}',
        '#host-mode-links img[id$=-qr]:active{transform:scale(.94)}',
        '#host-mode-links .small.fw-bold{font-size:.72rem!important;margin:0!important}',
        '#hm-new{font-size:.7rem!important;padding:2px 10px!important}',
        /* وای‌فای: مقیاس کوچک */
        '#sx-wifi-block{padding:10px!important}',
        '#sx-wifi-block .sx-set-title{font-size:.85rem}',
        '#sx-wifi-block .sx-ll-card{padding:8px!important;gap:6px!important}',
        '#sx-wifi-block .sx-ll-card>b{font-size:.72rem!important}',
        '#sx-wifi-block .sx-ll-qr{padding:4px!important;cursor:zoom-in}',
        '#sx-wifi-block .sx-ll-qr svg,#sx-wifi-block .sx-ll-qr img{width:92px!important;height:92px!important}',
        '#sx-wifi-block .sx-ll-card code,#sx-wifi-block .sx-ll-card .btn{font-size:.66rem!important}',
        '.sxm-big{display:block;margin:0 auto 8px;background:#fff;padding:10px;border-radius:14px;width:min(78vw,300px);height:auto}',
        '.sxm-big svg{width:100%;height:auto;display:block}'
    ].join('\n');
    document.head.appendChild(css);

    // ====================================================================== ۲) هپتیک (اندروید + iOS PWA)
    var iosLbl = null, lastIosTap = 0;
    function isIOS() { try { return /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); } catch (e) { return false; } }
    function iosTap() {
        // iOS 17.4+: هپتیک سبک با جلوگیری از انتشار کلیک مصنوعی در کل صفحه
        var now = Date.now();
        if (now - lastIosTap < 65) return true;
        lastIosTap = now;
        try {
            if (!iosLbl) {
                iosLbl = document.createElement('label'); iosLbl.setAttribute('aria-hidden', 'true'); iosLbl.setAttribute('data-sx-haptic', '1');
                iosLbl.style.cssText = 'position:fixed;left:-120px;top:-120px;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden';
                var i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1; i.setAttribute('aria-hidden', 'true'); i.setAttribute('data-sx-haptic', '1');
                iosLbl.addEventListener('click', function (ev) { ev.stopPropagation(); }, false);
                i.addEventListener('click', function (ev) { ev.stopPropagation(); }, false);
                iosLbl.appendChild(i); document.body.appendChild(iosLbl);
            }
            iosLbl.click(); return true;
        } catch (e) { return false; }
    }
    window.triggerHaptic = function (pattern) {
        try { if (typeof navigator.vibrate === 'function' && !isIOS()) { navigator.vibrate(pattern || 15); return true; } } catch (e) {}
        if (isIOS()) {
            var n = Array.isArray(pattern) ? Math.min(3, Math.ceil(pattern.length / 2)) : 1;     // الگوهای چندتایی ← چند ضربه
            iosTap(); if (n > 1) setTimeout(iosTap, 90); if (n > 2) setTimeout(iosTap, 190);
            return true;
        }
        return false;                                                                            // iOS قدیمی‌تر یا مرورگر بدون پشتیبانی: بی‌صدا و بدون خطا
    };
    (function hookVib() {
        var t = 0, iv = setInterval(function () {
            t++;
            if (typeof window.vib === 'function' && typeof fx !== 'undefined') {
                window.vib = function (p) { if (fx.vibe) window.triggerHaptic(p); };
                clearInterval(iv);
            } else if (t > 80) clearInterval(iv);
        }, 250);
    })();

    // ====================================================================== ۳) مودال کوچک خودمان (فنری)
    function modal(html, onMount) {
        var ov = document.createElement('div'); ov.className = 'sxm-ov';
        ov.innerHTML = '<div class="sxm-box" role="dialog" aria-modal="true">' + html + '</div>';
        document.body.appendChild(ov);
        requestAnimationFrame(function () { requestAnimationFrame(function () { ov.classList.add('in'); }); });
        var api = {
            el: ov, box: ov.firstChild,
            close: function () { ov.classList.remove('in'); setTimeout(function () { if (ov.parentNode) ov.parentNode.removeChild(ov); }, 480); },
            shake: function () { api.box.classList.remove('sxm-shake'); void api.box.offsetWidth; api.box.classList.add('sxm-shake'); }
        };
        if (onMount) onMount(api);
        return api;
    }

    // ====================================================================== ۴) SecurityService (یکپارچه در سطح اکانت: آنلاین Supabase + کش آفلاین)
    //  رمز امنیتی مخصوص «اکانت میزبان» است (نه هر بویه). روی سرور (جدول hosts) ذخیره می‌شود و در اولین ورود روی هر گوشی
    //  در حافظهٔ آفلاین (localStorage + seclock.json) کش می‌شود تا در تمام گوشی‌ها چه آنلاین و چه آفلاین دقیقاً یکی باشد.
    function rnd(n) { var a = new Uint8Array(n); try { crypto.getRandomValues(a); } catch (e) { for (var i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256); } return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
    // پیاده‌سازی دقیق SHA-256 خالص در جاوااسکریپت: روی HTTPS، HTTP هات‌اسپات (192.168.43.1) و آیفون خروجی ۱۰۰٪ یکسان می‌دهد
    function sha256Hex(str) {
        var bytes = [];
        for (var i = 0; i < str.length; i++) {
            var cp = str.charCodeAt(i);
            if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < str.length) {
                cp = ((cp - 0xd800) << 10) + (str.charCodeAt(++i) - 0xdc00) + 0x10000;
            }
            if (cp < 0x80) bytes.push(cp);
            else if (cp < 0x800) bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
            else if (cp < 0x10000) bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
            else bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
        }
        var bitLen = bytes.length * 8;
        bytes.push(0x80);
        while ((bytes.length % 64) !== 56) bytes.push(0);
        var hi = Math.floor(bitLen / 4294967296), lo = bitLen >>> 0;
        bytes.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255, (lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);
        var K = [
            0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
            0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
            0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
            0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
            0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
            0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
            0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
            0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
        ];
        var H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
        var w = new Array(64);
        for (var o = 0; o < bytes.length; o += 64) {
            for (var j = 0; j < 16; j++) w[j] = ((bytes[o+j*4]<<24)|(bytes[o+j*4+1]<<16)|(bytes[o+j*4+2]<<8)|bytes[o+j*4+3]) >>> 0;
            for (j = 16; j < 64; j++) {
                var x1 = w[j-15], x2 = w[j-2];
                var s0 = ((x1>>>7)|(x1<<25)) ^ ((x1>>>18)|(x1<<14)) ^ (x1>>>3);
                var s1 = ((x2>>>17)|(x2<<15)) ^ ((x2>>>19)|(x2<<13)) ^ (x2>>>10);
                w[j] = (w[j-16] + s0 + w[j-7] + s1) >>> 0;
            }
            var a=H[0],b=H[1],c=H[2],d=H[3],e=H[4],f=H[5],g=H[6],h=H[7];
            for (j = 0; j < 64; j++) {
                var S1 = ((e>>>6)|(e<<26)) ^ ((e>>>11)|(e<<21)) ^ ((e>>>25)|(e<<7));
                var ch = (e & f) ^ ((~e) & g);
                var t1 = (h + S1 + ch + K[j] + w[j]) >>> 0;
                var S0 = ((a>>>2)|(a<<30)) ^ ((a>>>13)|(a<<19)) ^ ((a>>>22)|(a<<10));
                var maj = (a & b) ^ (a & c) ^ (b & c);
                var t2 = (S0 + maj) >>> 0;
                h=g; g=f; f=e; e=(d+t1)>>>0; d=c; c=b; b=a; a=(t1+t2)>>>0;
            }
            H[0]=(H[0]+a)>>>0; H[1]=(H[1]+b)>>>0; H[2]=(H[2]+c)>>>0; H[3]=(H[3]+d)>>>0;
            H[4]=(H[4]+e)>>>0; H[5]=(H[5]+f)>>>0; H[6]=(H[6]+g)>>>0; H[7]=(H[7]+h)>>>0;
        }
        return H.map(function (v) { return ('00000000' + v.toString(16)).slice(-8); }).join('');
    }
    function hash(salt, pw) {
        return Promise.resolve(sha256Hex(String(salt || '') + '|' + String(pw || '')));
    }
    function secUid() {
        try { return (typeof currentUser !== 'undefined' && currentUser && currentUser.uid) ? String(currentUser.uid) : ''; } catch (e) { return ''; }
    }
    function isOnlineRealSb() {
        try {
            if (typeof sb === 'undefined' || !sb || typeof sb.rpc !== 'function') return false;
            if (window.__connMode && window.__connMode !== 'online') return false;
            if (window.__RAYKA_LOCAL) return false;
            if (navigator.onLine === false) return false;
            return true;
        } catch (e) { return false; }
    }
    function readLocalSec() {
        var uid = secUid(), rec = null;
        // ۱) فایل ماندگار بومی/وب (seclock.json)
        try {
            if (N && typeof N.fileGet === 'function') {
                var rawF = N.fileGet('seclock.json');
                if (rawF) {
                    var jf = JSON.parse(rawF);
                    if (jf && jf.hash && (!uid || !jf.uid || jf.uid === uid || /^local-/.test(uid))) rec = jf;
                }
            }
        } catch (e) {}
        // ۲) کلید مختص اکانت در localStorage
        if (!rec && uid) {
            try { var j1 = JSON.parse(ls('sx_sec_acct_' + uid) || 'null'); if (j1 && j1.hash) rec = j1; } catch (e) {}
        }
        // ۳) آخرین کش عمومی (برای ورود آفلاین یا هات‌اسپات محلی با شناسه local-host)
        if (!rec) {
            try { var j2 = JSON.parse(ls('sx_sec_last') || 'null'); if (j2 && j2.hash && (!uid || !j2.uid || j2.uid === uid || /^local-/.test(uid))) rec = j2; } catch (e) {}
        }
        // ۴) سازگاری با کلیدهای قدیمی (قبل از یکپارچه‌سازی)
        if (!rec) {
            var oldH = ls('sx_sec_h'), oldS = ls('sx_sec_s');
            if (oldH && oldS) rec = { uid: uid, salt: oldS, hash: oldH, synced: false };
        }
        return rec;
    }
    function writeLocalSec(salt, h, synced, updatedAt) {
        var uid = secUid();
        var rec = { uid: uid || (readLocalSec() && readLocalSec().uid) || '', salt: salt, hash: h, synced: !!synced, updatedAt: updatedAt || new Date().toISOString() };
        var s = JSON.stringify(rec);
        ls('sx_sec_s', salt); ls('sx_sec_h', h); ls('sx_sec_last', s);
        if (rec.uid) ls('sx_sec_acct_' + rec.uid, s);
        try { if (N && typeof N.fileSet === 'function') N.fileSet('seclock.json', s); } catch (e) {}
        return rec;
    }

    var secServerChecked = false, secSyncBusy = null, secSyncedForUid = '';
    var SS = window.SecurityService = {
        READY: RC.SEC_BACKEND_READY !== false,
        serverChecked: function () { return secServerChecked; },
        has: function () { var r = readLocalSec(); return !!(r && r.hash); },
        syncFromServer: function (force) {
            if (!isHost()) return Promise.resolve({ ok: false });
            var uid = secUid();
            if (!isOnlineRealSb()) { secServerChecked = true; return Promise.resolve({ ok: false, offline: true }); }
            if (secSyncBusy && !force) return secSyncBusy;
            secSyncBusy = Promise.resolve(sb.rpc('get_my_security_lock')).then(function (res) {
                secSyncBusy = null;
                if (!res || res.error) {
                    // اگر تابع SQL هنوز در Supabase اجرا نشده، بدون شکست اجازه بده لوکال کار کند
                    secServerChecked = true;
                    return { ok: false, err: res && res.error };
                }
                var row = Array.isArray(res.data) ? res.data[0] : res.data;
                secServerChecked = true;
                secSyncedForUid = uid;
                if (row && row.has_password && row.salt && row.hash) {
                    // سرور مرجع واحد اکانت است ← فوراً روی همین گوشی هم برای آفلاین کش می‌شود
                    writeLocalSec(row.salt, row.hash, true, row.updated_at);
                    return { ok: true, hasPassword: true, fromServer: true };
                }
                // سرور هنوز رمزی ندارد: اگر این گوشی رمز لوکال سینک‌نشده دارد، به سرور بفرست تا همه یکی شوند
                var loc = readLocalSec();
                if (loc && loc.salt && loc.hash && !loc.synced) {
                    return Promise.resolve(sb.rpc('set_my_security_lock', { p_salt: loc.salt, p_hash: loc.hash })).then(function (sr) {
                        if (!sr || !sr.error) writeLocalSec(loc.salt, loc.hash, true, loc.updatedAt);
                        return { ok: true, hasPassword: true, pushed: true };
                    }, function () { return { ok: true, hasPassword: true }; });
                }
                return { ok: true, hasPassword: false };
            }, function () {
                secSyncBusy = null;
                secServerChecked = true;
                return { ok: false };
            });
            return secSyncBusy;
        },
        setPassword: function (pw) {
            var salt = rnd(16);
            return hash(salt, pw).then(function (h) {
                writeLocalSec(salt, h, false);
                if (!isOnlineRealSb()) return { ok: true, synced: false };
                return Promise.resolve(sb.rpc('set_my_security_lock', { p_salt: salt, p_hash: h })).then(function (res) {
                    if (!res || !res.error) {
                        writeLocalSec(salt, h, true);
                        return { ok: true, synced: true };
                    }
                    return { ok: true, synced: false, error: res.error };
                }, function () { return { ok: true, synced: false }; });
            });
        },
        verify: function (pw) {
            // اگر آنلاین هستیم ابتدا آخرین نسخهٔ رمز اکانت را از سرور تازه کن (در صورت تغییر روی گوشی دیگر)
            var pre = isOnlineRealSb() ? SS.syncFromServer(false) : Promise.resolve();
            return pre.then(function () {
                var loc = readLocalSec();
                if (!loc || !loc.hash) return { ok: false };
                return hash(loc.salt || '', pw).then(function (h) {
                    if (h === loc.hash) return { ok: true };
                    // سازگاری موقت با رمزهای قدیمی که با FNV-1a ذخیره شده بودند
                    if (loc.hash.charAt(0) === 'f') {
                        var s = (loc.salt || '') + '|' + pw, fnv = 2166136261;
                        for (var i = 0; i < s.length; i++) { fnv ^= s.charCodeAt(i); fnv = Math.imul(fnv, 16777619); }
                        if (('f' + (fnv >>> 0).toString(16)) === loc.hash) return { ok: true };
                    }
                    return { ok: false };
                });
            });
        },
        sendEmailCode: function (email) {
            if (!SS.READY) return Promise.resolve({ ok: true, demo: true });
            if (!isOnlineRealSb() || !sb.auth || typeof sb.auth.signInWithOtp !== 'function') {
                return Promise.resolve({ ok: false, offline: true });
            }
            return Promise.resolve(sb.auth.signInWithOtp({ email: email, options: { shouldCreateUser: false } })).then(function (r) {
                if (r && r.error) return { ok: false, error: r.error.message || 'error' };
                return { ok: true, demo: false };
            }, function (e) { return { ok: false, error: String(e) }; });
        },
        confirmEmailCode: function (email, code) {
            if (!SS.READY) return Promise.resolve({ ok: String(code) === '000000' });
            if (!isOnlineRealSb() || !sb.auth || typeof sb.auth.verifyOtp !== 'function') {
                return Promise.resolve({ ok: false, offline: true });
            }
            var clean = String(code || '').replace(/[۰-۹]/g, function (d) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); }).replace(/\s+/g, '');
            return Promise.resolve(sb.auth.verifyOtp({ email: email, token: clean, type: 'email' })).then(function (r) {
                return { ok: !!(r && !r.error && r.data && r.data.user) };
            }, function () { return { ok: false }; });
        }
    };
    window.addEventListener('online', function () { setTimeout(function () { if (isHost()) SS.syncFromServer(true); }, 1500); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && isHost() && isOnlineRealSb()) SS.syncFromServer(false); });

    function pwModal(opts) {                       // تنظیم/تغییر رمز؛ opts.force = بدون دکمهٔ انصراف
        return new Promise(function (resolve) {
            modal('<h5><i class="fa-solid fa-key text-warning"></i>' + esc(tx('pwSetT')) + '</h5><p>' + esc(tx('pwSetD')) + '</p>' +
                '<input class="form-control" type="password" id="sxm-p1" placeholder="' + esc(tx('pw1')) + '" autocomplete="new-password">' +
                '<input class="form-control" type="password" id="sxm-p2" placeholder="' + esc(tx('pw2')) + '" autocomplete="new-password">' +
                '<div class="sxm-err" id="sxm-err"></div><div class="sxm-acts">' + (opts && opts.force ? '' : '<button class="sxm-b sec" type="button" id="sxm-no">' + esc(tx('cancel')) + '</button>') + '<button class="sxm-b" type="button" id="sxm-ok">' + esc(tx('save')) + '</button></div>',
                function (m) {
                    var q = function (i) { return m.box.querySelector(i); };
                    var no = q('#sxm-no'); if (no) no.onclick = function () { m.close(); resolve(false); };
                    q('#sxm-ok').onclick = function () {
                        var a = q('#sxm-p1').value, b = q('#sxm-p2').value;
                        if (a.length < 4) { q('#sxm-err').textContent = tx('pwShort'); m.shake(); return; }
                        if (a !== b) { q('#sxm-err').textContent = tx('pwDiff'); m.shake(); return; }
                        var okBtn = q('#sxm-ok'); okBtn.disabled = true;
                        SS.setPassword(a).then(function () { m.close(); toast(tx('done'), 'ok'); resolve(true); });
                    };
                    setTimeout(function () { try { q('#sxm-p1').focus(); } catch (e) {} }, 350);
                });
        });
    }
    function askPassword() {
        return new Promise(function (resolve) {
            modal('<h5><i class="fa-solid fa-lock text-warning"></i>' + esc(tx('unlockT')) + '</h5><p>' + esc(tx('unlockD')) + '</p>' +
                '<input class="form-control" type="password" id="sxm-p" placeholder="' + esc(tx('pw')) + '" autocomplete="current-password">' +
                '<div class="sxm-err" id="sxm-err"></div><div class="sxm-acts"><button class="sxm-b sec" type="button" id="sxm-no">' + esc(tx('cancel')) + '</button><button class="sxm-b" type="button" id="sxm-ok">' + esc(tx('open')) + '</button></div>',
                function (m) {
                    var q = function (i) { return m.box.querySelector(i); };
                    q('#sxm-no').onclick = function () { m.close(); resolve(false); };
                    var go = function () { SS.verify(q('#sxm-p').value).then(function (r) { if (r.ok) { m.close(); resolve(true); } else { q('#sxm-err').textContent = tx('bad'); m.shake(); q('#sxm-p').select(); } }); };
                    q('#sxm-ok').onclick = go; q('#sxm-p').addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
                    setTimeout(function () { try { q('#sxm-p').focus(); } catch (e) {} }, 350);
                });
        });
    }
    function mailFlow() {                          // بازیابی/تغییر رمز اکانت با تأیید ایمیل واقعی Supabase
        if (SS.READY && !isOnlineRealSb()) {
            toast(lang() === 'en' ? 'Password recovery by email requires internet.' : (lang() === 'ar' ? 'تغيير كلمة السر بالبريد يتطلب الإنترنت.' : 'تغییر رمز امنیتی با تأیید ایمیل فقط در حالت آنلاین ممکن است.'), 'err');
            return;
        }
        var em = ''; try { em = (currentUser && currentUser.email) || ''; } catch (e) {}
        modal('<h5><i class="fa-solid fa-envelope-circle-check text-info"></i><span id="sxm-t">' + esc(tx('mailT')) + '</span></h5><p id="sxm-d">' + esc(tx('mailD')) + '</p>' +
            (SS.READY ? '' : '<div class="sxm-demo">' + esc(tx('demo')) + '</div>') +
            '<input class="form-control" type="email" id="sxm-in" placeholder="' + esc(tx('email')) + '" value="' + esc(em) + '">' +
            '<div class="sxm-err" id="sxm-err"></div><div class="sxm-acts"><button class="sxm-b sec" type="button" id="sxm-no">' + esc(tx('cancel')) + '</button><button class="sxm-b" type="button" id="sxm-ok">' + esc(tx('sendCode')) + '</button></div>',
            function (m) {
                var q = function (i) { return m.box.querySelector(i); }, step = 1, mail = '';
                q('#sxm-no').onclick = function () { m.close(); };
                q('#sxm-ok').onclick = function () {
                    var v = q('#sxm-in').value.trim(); q('#sxm-err').textContent = '';
                    var okBtn = q('#sxm-ok');
                    if (step === 1) {
                        if (!/^\S+@\S+\.\S+$/.test(v) || (em && v.toLowerCase() !== em.toLowerCase())) { q('#sxm-err').textContent = tx('mailBad'); m.shake(); return; }
                        mail = v; okBtn.disabled = true;
                        SS.sendEmailCode(v).then(function (r) {
                            okBtn.disabled = false;
                            if (!r || !r.ok) { q('#sxm-err').textContent = (r && r.error) || tx('mailBad'); m.shake(); return; }
                            step = 2; q('#sxm-d').textContent = tx('codeD'); var i = q('#sxm-in'); i.type = 'text'; i.value = ''; i.placeholder = tx('code'); i.inputMode = 'numeric'; i.maxLength = 10; okBtn.textContent = tx('verify'); i.focus();
                        });
                    } else {
                        okBtn.disabled = true;
                        SS.confirmEmailCode(mail, v).then(function (r) {
                            okBtn.disabled = false;
                            if (r && r.ok) { m.close(); setTimeout(function () { pwModal({}); }, 380); }
                            else { q('#sxm-err').textContent = tx('badCode'); m.shake(); }
                        });
                    }
                };
            });
    }

    // ====================================================================== ۵) ProtectedBlurCard (قابل استفادهٔ مجدد)
    var openUntil = {};
    var PBC = window.ProtectedBlurCard = {
        isOpen: function (id) { return (openUntil[id] || 0) > Date.now(); },
        // HTML کادر؛ محتوای حساس داخل .sx-pbc-in می‌ماند و تا باز نشدن کدر و غیرقابل لمس است
        html: function (id, inner, label) {
            var open = PBC.isOpen(id);
            return '<div class="sx-pbc' + (open ? ' open' : '') + '" data-pbc="' + esc(id) + '"><div class="sx-pbc-in"' + (open ? '' : ' inert aria-hidden="true"') + '>' + inner + '</div>' +
                '<button type="button" class="sx-pbc-lock" data-pbc-unlock="' + esc(id) + '"><i class="fa-solid fa-lock"></i><span>' + esc(label || tx('lockTap')) + '</span></button></div>' +
                '<button type="button" class="btn btn-sm btn-outline-secondary sx-pbc-relock" data-pbc-lock="' + esc(id) + '"><i class="fa-solid fa-lock me-1"></i>' + esc(tx('relock')) + '</button>';
        },
        unlock: function (id) {
            if (PBC.isOpen(id)) return Promise.resolve(true);
            var first = SS.has() ? Promise.resolve(true) : pwModal({ force: false });
            return first.then(function (ok) { if (!ok) return false; return askPassword(); }).then(function (ok) { if (ok) openUntil[id] = Date.now() + (RC.SEC_UNLOCK_MS || 180000); return ok; });
        },
        lock: function (id) { delete openUntil[id]; },
        // عناصر موجود را (با حفظ id و رویدادها) داخل کادر کدر می‌گذارد؛ برای کل یک صفحه/کارت
        wrap: function (el, id, label) {
            if (!el || el.__pbcw) return; el.__pbcw = 1;
            var open = PBC.isOpen(id), box = document.createElement('div'); box.className = 'sx-pbc tall' + (open ? ' open' : ''); box.setAttribute('data-pbc', id);
            var inn = document.createElement('div'); inn.className = 'sx-pbc-in'; if (!open) { inn.setAttribute('inert', ''); inn.setAttribute('aria-hidden', 'true'); }
            while (el.firstChild) inn.appendChild(el.firstChild);
            box.appendChild(inn);
            var b = document.createElement('button'); b.type = 'button'; b.className = 'sx-pbc-lock'; b.setAttribute('data-pbc-unlock', id); b.innerHTML = '<i class="fa-solid fa-lock"></i><span>' + esc(label || tx('lockTap')) + '</span>'; box.appendChild(b);
            var r = document.createElement('button'); r.type = 'button'; r.className = 'btn btn-sm btn-outline-secondary sx-pbc-relock'; r.setAttribute('data-pbc-lock', id); r.innerHTML = '<i class="fa-solid fa-lock me-1"></i>' + esc(tx('relock'));
            el.appendChild(box); el.appendChild(r); PBC.bind(el);
        },
        // یک‌بار روی ریشهٔ صفحه صدا زده شود (event delegation؛ با بازسازی innerHTML هم کار می‌کند)
        bind: function (root) {
            if (root.__pbc) return; root.__pbc = 1;
            root.addEventListener('click', function (e) {
                var u = e.target.closest('[data-pbc-unlock]'), l = e.target.closest('[data-pbc-lock]');
                if (u) {
                    var id = u.getAttribute('data-pbc-unlock');
                    PBC.unlock(id).then(function (ok) {
                        if (!ok) return;
                        [].forEach.call(document.querySelectorAll('[data-pbc="' + id + '"]'), function (box) {
                            box.classList.add('open'); var inn = box.querySelector('.sx-pbc-in'); if (inn) { inn.removeAttribute('inert'); inn.removeAttribute('aria-hidden'); }
                        });
                    });
                } else if (l) {
                    var id2 = l.getAttribute('data-pbc-lock'); PBC.lock(id2);
                    [].forEach.call(document.querySelectorAll('[data-pbc="' + id2 + '"]'), function (b2) { b2.classList.remove('open'); var i2 = b2.querySelector('.sx-pbc-in'); if (i2) { i2.setAttribute('inert', ''); i2.setAttribute('aria-hidden', 'true'); } });
                }
            });
        }
    };
    setInterval(function () {                       // قفل خودکار بعد از پایان مهلت
        Object.keys(openUntil).forEach(function (id) {
            if (openUntil[id] <= Date.now()) { delete openUntil[id]; [].forEach.call(document.querySelectorAll('[data-pbc="' + id + '"]'), function (b) { b.classList.remove('open'); var i = b.querySelector('.sx-pbc-in'); if (i) { i.setAttribute('inert', ''); i.setAttribute('aria-hidden', 'true'); } }); }
        });
    }, 5000);
    // همگام‌سازی یکپارچهٔ رمز امنیتی اکانت با سرور پیش از هرگونه درخواست تنظیم رمز
    var firstAsked = false, initSyncStarted = false;
    setInterval(function () {
        if (!isHost()) return;
        var sh = $('app-shell'); if (!sh || sh.offsetParent === null) return;
        var uid = secUid();
        if (!initSyncStarted || (uid && secSyncedForUid !== uid && isOnlineRealSb())) {
            initSyncStarted = true;
            SS.syncFromServer(true);
            return;
        }
        if (firstAsked || !SS.serverChecked() || SS.has() || document.querySelector('.sxm-ov')) return;
        // فقط وقتی آنلاین هستیم و سرور تأیید کرده این اکانت هنوز رمز امنیتی ندارد، یک بار بپرس
        if (!isOnlineRealSb()) return;
        firstAsked = true;
        pwModal({ force: true });
    }, 2000);

    // ====================================================================== ۶) تنظیمات سیستم: ۳ تب
    var tabIdx = 0, builtTabs = false;
    function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
    function moveTo(pane, node) { if (node && node.parentNode !== pane) pane.appendChild(node); }
    function goTab(i) {
        var bar = $('sx-systabs'); if (!bar) return;
        var dir = i > tabIdx ? 1 : -1; var rtl = document.documentElement.dir === 'rtl';
        var btns = bar.querySelectorAll('.sx-systab'), panes = document.querySelectorAll('.sx-pane');
        for (var k = 0; k < btns.length; k++) btns[k].classList.toggle('on', k === i);
        for (var p = 0; p < panes.length; p++) { var on = p === i; if (on && !panes[p].classList.contains('on')) panes[p].style.setProperty('--sx-dx', (dir * (rtl ? -1 : 1) * 22) + 'px'); panes[p].classList.toggle('on', on); }
        var ind = $('sx-systab-ind'), b = btns[i];
        if (ind && b) { ind.style.width = b.offsetWidth + 'px'; ind.style.transform = 'translateX(' + b.offsetLeft + 'px)'; }
        tabIdx = i;
        try { if (window.__sxOrigSysTab) window.__sxOrigSysTab(i === 2 ? 'guests' : 'general'); } catch (e) {}
        if (i === 2) { var g = $('sys-tab-guests'); if (g) g.style.display = ''; }
    }
    function hmLabel() { return lang() === 'en' ? 'Host sharing' : lang() === 'ar' ? 'مشاركة المضيف' : 'اشتراک میزبان'; }
    function permHtml() {
        if (!N || window.__RAYKA_WEB) return '';
        var st = {}; try { st = JSON.parse(N.relayStatus()); } catch (e) {}
        var row = function (ok, k) { return '<div class="sx-perm-row"><span>' + esc(tx(k)) + '</span><span class="badge ' + (ok ? 'bg-success' : 'bg-danger') + '">' + esc(tx(ok ? 'ok' : 'no')) + '</span></div>'; };
        return '<div class="sx-set-title"><i class="fa-solid fa-shield-halved text-info"></i><span>' + esc(tx('permT')) + '</span></div>' +
            row(st.permSms, 'permSms') + row(st.permNotif, 'permNotif') + row(st.battery, 'permBat') +
            '<div class="d-flex flex-wrap gap-2 mt-2"><button type="button" class="btn btn-sm btn-outline-secondary" data-sxp="perms">' + esc(tx('grant')) + '</button><button type="button" class="btn btn-sm btn-outline-secondary" data-sxp="battery">' + esc(tx('batBtn')) + '</button></div>';
    }
    function buildTabs() {
        var sec = $('sec-settings'), card = sec && sec.querySelector('.card'), gen = $('sys-tab-general');
        if (!card || !gen || $('sx-systabs') || !$('btn-theme-dark') || !$('langSelect') || !$('fxSoundToggle')) return;
        var old = $('sys-tabs'); if (old) old.style.setProperty('display', 'none', 'important');
        var bar = el('div', 'sx-tabbar'); bar.id = 'sx-systabs';
        bar.innerHTML = '<span class="sx-tab-ind" id="sx-systab-ind"></span><button type="button" class="sx-systab on" data-i="0">' + esc(tx('tUi')) + '</button><button type="button" class="sx-systab" data-i="1">' + esc(tx('tConn')) + '</button><button type="button" class="sx-systab" data-i="2" id="sx-systab-g">' + esc(tx('tGuest')) + '</button>';
        var p0 = el('div', 'sx-pane on'), p1 = el('div', 'sx-pane'), p2 = el('div', 'sx-pane'); p0.id = 'sx-pane-ui'; p1.id = 'sx-pane-conn'; p2.id = 'sx-pane-guest';
        var wrap = el('div'); wrap.id = 'sx-syspanes'; wrap.appendChild(p0); wrap.appendChild(p1); wrap.appendChild(p2);
        card.insertBefore(bar, old || gen); card.insertBefore(wrap, gen);
        bar.addEventListener('click', function (e) { var b = e.target.closest('.sx-systab'); if (b) { goTab(+b.getAttribute('data-i')); try { sxFeedback('nav'); } catch (x) {} } });

        // --- تب ۱: تم ← مصرف بهینه ← زبان ← صدا/ویبره ← ذخیره
        moveTo(p0, $('btn-theme-dark').closest('.mb-4'));
        if (window.__sxOptBlock) p0.appendChild(window.__sxOptBlock());
        moveTo(p0, $('langSelect').closest('.mb-4')); moveTo(p0, $('fxSoundToggle').closest('.mb-4'));
        var hint = card.querySelector('[data-i18n="settingsHint"]'); moveTo(p0, hint && hint.closest('p'));
        moveTo(p0, card.querySelector('button[onclick="saveSettings(\'system\')"]')); moveTo(p0, $('settings-save-feedback-sys'));

        // --- تب ۲: سوییچ آفلاین/آنلاین ← کد معرف+QR ← وای‌فای (QR) ← مجوزها ← (میزبان/کلید/وضعیت ابر)
        var modeBlk = $('btn-mode-online').closest('.mb-4');
        var mb = el('div', 'sx-modeblk'); mb.id = 'sx-modeblk';
        mb.innerHTML = '<div class="sx-moderow"><div><b>' + esc(tx('swTitle')) + '</b></div></div>' +
            '<div class="sx-seg" id="sx-mode-seg"><button type="button" data-sxseg="offline"><i class="fa-solid fa-plane-up me-1"></i>' + esc(tx('swOff')) + '</button>' +
            '<button type="button" data-sxseg="online"><i class="fa-solid fa-cloud me-1"></i>' + esc(tx('swOn')) + '</button></div><div id="sx-mode-url" class="mt-2"></div>';
        p1.appendChild(mb);
        if (modeBlk) {
            modeBlk.style.display = 'none';                                              // دکمه‌های اصلی برای کد صفحه می‌مانند
            var u = modeBlk.querySelector('.mt-3'); if (u) { $('sx-mode-url').appendChild(u); u.classList.remove('mt-3'); }
            p1.appendChild(modeBlk);
        }
        mb.querySelector('#sx-mode-seg').addEventListener('click', function (e) {      // آفلاین ← منوی انیمیشنی؛ بستنش حالت قبلی را نگه می‌دارد
            var bt = e.target.closest('[data-sxseg]'); if (!bt) return;
            var want = bt.getAttribute('data-sxseg'), cur = window.__connMode ? (window.__connMode === 'online' ? 'online' : 'offline') : 'online';
            try { window.triggerHaptic && window.triggerHaptic(15); } catch (x) {}
            if (want === 'offline') { if (window.__raykaOpenModeSheet) window.__raykaOpenModeSheet({ source: 'settings', reason: '' }); else previewConnectionMode('offline'); }
            else if (cur !== 'online') previewConnectionMode('online');
        });
        var np = $('sx-mode-url'); if (np && np.firstChild) { var sv = el('button', 'btn btn-sm btn-primary mt-2', esc(tx('saveUrl'))); sv.type = 'button'; sv.onclick = function () { try { saveSettings('system'); } catch (e) {} }; np.appendChild(sv); }
        var hb = $('host-mode-block'); moveTo(p1, hb);
        moveTo(p1, $('referral-code-block'));
        var wf = el('div', 'sx-set-block'); wf.id = 'sx-wifi-block'; wf.innerHTML = '<div class="sx-set-title"><i class="fa-solid fa-wifi text-info"></i><span>' + esc(tx('wifiT')) + '</span></div><p class="sx-wifi-note">' + esc(tx('wifiD')) + '</p><div id="sx-wifi-slot"></div>';
        p1.appendChild(wf);
        if (N && !window.__RAYKA_WEB) { var pb = el('div', 'sx-set-block'); pb.id = 'sx-perm-block'; pb.innerHTML = permHtml(); p1.appendChild(pb); pb.addEventListener('click', function (e) { var b = e.target.closest('[data-sxp]'); if (!b) return; try { if (b.getAttribute('data-sxp') === 'perms') N.relayRequestPermissions(); else N.relayBatterySettings(); } catch (x) {} setTimeout(function () { pb.innerHTML = permHtml(); }, 1500); }); }
        moveTo(p1, $('cloud-sync-block'));      // کلید واسط به «تنظیمات ارسال (SMS)» منتقل شد
        var push = $('push-block');
        if (push) {
            if (window.__RAYKA_WEB) {
                push.classList.remove('mt-4', 'pt-3', 'border-top', 'border-secondary');
                push.classList.add('sx-set-block');
                moveTo(p1, push);
            } else {
                push.style.setProperty('display', 'none', 'important');
            }
        }

        // --- تب ۳: مهمان‌ها + امنیت
        moveTo(p2, $('sys-tab-guests'));
        var sc = el('div', 'sx-set-block'); sc.id = 'sx-sec-block';
        sc.innerHTML = '<div class="sx-set-title"><i class="fa-solid fa-user-shield text-warning"></i><span>' + esc(tx('secT')) + '</span></div><p class="small text-muted mb-2">' + esc(tx('secD')) + '</p><button type="button" class="btn btn-outline-warning btn-sm" id="sx-sec-change"><i class="fa-solid fa-envelope-circle-check me-1"></i>' + esc(tx('secChange')) + '</button>';
        p1.appendChild(sc); sc.querySelector('#sx-sec-change').addEventListener('click', mailFlow);

        // سازگاری با showSysTab اصلی صفحه
        window.__sxOrigSysTab = window.__sxOrigSysTab || window.showSysTab;
        window.showSysTab = function (t) { goTab(t === 'guests' && isHost() ? 2 : 0); };
        builtTabs = true;
        setTimeout(function () { goTab(0); }, 60);
    }
    function lateMounts() {
        var wf = $('sx-wifi-slot'), ll = $('sx-locallink');
        if (wf && ll && ll.parentNode !== wf) { var t = ll.querySelector('.sx-set-title'); if (t) t.style.display = 'none'; var hp = ll.querySelector('p.text-muted.small'); if (hp) hp.style.display = 'none'; ll.classList.remove('sx-set-block'); wf.appendChild(ll); }
        var hs = $('hm-switch'); if (hs && hs.textContent !== hmLabel()) hs.textContent = hmLabel();
        var hb = $('host-mode-block'), p1 = $('sx-pane-conn'); if (hb && p1 && hb.parentNode !== p1) p1.insertBefore(hb, $('referral-code-block') || $('sx-wifi-block'));
        var g = $('sx-systab-g'); if (g) g.style.display = isHost() ? '' : 'none';
        var sc = $('sx-sec-block'); if (sc) sc.style.display = isHost() ? '' : 'none';
        // وضعیت سوییچ آفلاین/آنلاین از حالت واقعی اپ
        var seg = $('sx-mode-seg');
        if (seg) { var offNow = window.__connMode ? window.__connMode !== 'online' : (typeof appState !== 'undefined' && appState.connectionMode === 'offline');
            [].forEach.call(seg.querySelectorAll('button'), function (bt) { bt.classList.toggle('on', (bt.getAttribute('data-sxseg') === 'offline') === offNow); }); }
        // اشتراک‌گذاری: دکمهٔ ویزارد در جای کادرهای میزبان/معرف (در اپ و PWA)
        var shareAnchor = (hb && hb.parentNode) ? hb : ($('referral-code-block') || $('sx-wifi-block'));
        if (!$('sx-share-btn') && window.__raykaShare && shareAnchor && shareAnchor.parentNode) {
            var sb = el('div', 'sx-set-block'); sb.id = 'sx-share-btn';
            sb.innerHTML = '<button type="button" class="btn btn-primary w-100 sx-sharebtn"><i class="fa-solid fa-share-nodes me-2"></i>' + esc(tx('shareBtn')) + '</button>';
            shareAnchor.parentNode.insertBefore(sb, shareAnchor); sb.querySelector('button').onclick = function () { try { window.__raykaShare.open(); } catch (x) {} };
        }
        var mu = $('sx-mode-url'); if (mu && window.__RAYKA_WEB && mu.style.display !== 'none') mu.style.display = 'none';
        var secSet = $('sec-settings');
        if (secSet && secSet.style.display !== 'none') {
            var ind = $('sx-systab-ind'), bar = $('sx-systabs');
            if (ind && bar) {
                var bw = bar.offsetWidth;
                if (bw && (bar.__lastW !== bw || bar.__lastT !== tabIdx)) {
                    bar.__lastW = bw; bar.__lastT = tabIdx;
                    var b = bar.querySelectorAll('.sx-systab')[tabIdx];
                    if (b) { ind.style.transition = 'none'; ind.style.width = b.offsetWidth + 'px'; ind.style.transform = 'translateX(' + b.offsetLeft + 'px)'; ind.offsetWidth; ind.style.transition = ''; }
                }
            }
        }
        var pb = $('sx-perm-block'); if (pb && secSet && secSet.style.display !== 'none' && !pb.__t) { pb.__t = setInterval(function () { if (!document.hidden && $('sec-settings') && $('sec-settings').style.display !== 'none') pb.innerHTML = permHtml(); }, 4500); }
    }
    function extras() {
        // کل «تنظیمات بویه» کدر و با رمز
        var bs = $('sec-buoy-settings'), bc = bs && (bs.querySelector('.card') || bs); if (bc && !bc.__pbcw && bc.children.length > 1) PBC.wrap(bc, 'buoy-settings');
        // کلید اتصال واسط داخل «تنظیمات ارسال (SMS)» (با همان قفل ارسال و سرور)
        var rk = $('relay-key-block'), rs = $('sec-relay-settings');
        if (rk && rs) {
            var w = $('sx-rk-wrap');
            if (!w) { w = el('div'); w.id = 'sx-rk-wrap'; w.style.marginTop = '12px'; var card = rs.querySelector('.card') || rs; card.appendChild(w); w.appendChild(rk); rk.classList.remove('mt-4', 'pt-3', 'border-top', 'border-secondary'); PBC.wrap(w, 'relay-send'); }
            w.style.display = rk.style.display === 'none' ? 'none' : '';
        }
    }
    document.addEventListener('click', function (e) {          // بزرگ‌نمایی QR با لمس
        var t = e.target.closest && e.target.closest('#host-mode-links img[id$=-qr], #sx-wifi-block .sx-ll-qr'); if (!t) return;
        var big = t.tagName === 'IMG' ? '<img class="sxm-big" src="' + esc(t.getAttribute('src')) + '">' : '<div class="sxm-big">' + t.innerHTML + '</div>';
        modal(big + '<div class="sxm-acts"><button class="sxm-b sec" type="button" id="sxm-no">✕</button></div>', function (m) { m.box.querySelector('#sxm-no').onclick = m.close; m.el.addEventListener('click', function (ev) { if (ev.target === m.el) m.close(); }); });
    });
    function tick() { if (document.hidden) return; try { if (!builtTabs) buildTabs(); if (builtTabs) lateMounts(); extras(); } catch (e) {} }
    setInterval(tick, 2200); setTimeout(tick, 300);
})();
;

/* ==== app-ctl.js ==== */
// ============================================================================
//  app-ctl.js — v2.3 (فقط سمت کلاینت)
//   • دکمهٔ وای‌فای صفحهٔ اول در حالت‌های غیر از «نزدیک بویه»: پیامک روشن‌کردن وای‌فای بویه + باز کردن اتصال وای‌فای گوشی
//   • «تنظیمات کامل بویه» (زیر نقشه): ردیف فشردهٔ لنگر | وزنه | ربات + محل استقرار / پارت نامبر / آخرین به‌روزرسانی؛ حذف کادر بزرگ پارت‌نامبر
//   • «تنظیمات بیشتر بویه» (توان مصرفی): فقط فیلد ظرفیت باتری، آن هم فقط بار اول؛ مصرف هر ارسال از RAYKA_CFG.CONSUMPTION_PER_TX_MAH
//   • ویرایش ظرفیت باتری فقط از «تنظیمات بویه»
// ============================================================================
(function () {
    'use strict';
    var N = window.RaykaNative || null;
    var RC = window.RAYKA_CFG || { CONSUMPTION_PER_TX_MAH: 3 };
    function $(id) { return document.getElementById(id); }
    function lang() { try { return currentLang(); } catch (e) { return 'fa'; } }
    function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function toast(m, k) { try { sxToast(m, k || 'ok'); } catch (e) {} }
    function nf(n, d) { var l = lang(); return Number(n).toLocaleString(l === 'en' ? 'en-US' : l === 'ar' ? 'ar' : 'fa-IR', { maximumFractionDigits: d || 0, minimumFractionDigits: d || 0 }); }
    var TX = {
        fa: { anchor: 'لنگر', weight: 'وزنه', robot: 'ربات', place: 'محل استقرار', part: 'پارت نامبر', upd: 'آخرین به‌روزرسانی',
              wifiSms: 'پیامک روشن‌کردن وای‌فای بویه ارسال شد؛ حدود ۳۰ ثانیه بعد به وای‌فای بویه وصل شوید.', wifiOffSms: 'پیامک خاموش‌کردن وای‌فای بویه ارسال شد.', wifiFail: 'پیامک وای‌فای ارسال نشد',
              need: 'ظرفیت لازم تا پایان', cur: 'باتری فعلی', sentN: 'ارسال‌های انجام‌شده', remN: 'ارسال‌های باقی‌مانده', finV: 'ولتاژ نهایی (بعد از آخرین ارسال)', warnT: 'هشدار', thr: 'حدنصاب', ok: 'تا روز آخر کافی است', low: 'تا روز آخر نمی‌رسد', reach: 'رسیدن به حدنصاب:', capQ: 'ظرفیت باتری بویه (mAh) را یک‌بار وارد کنید',
              capT: 'ظرفیت باتری (mAh)', capEdit: 'ویرایش', capSave: 'ثبت', capSaved: 'ظرفیت باتری ذخیره شد', capBad: 'ظرفیت معتبر نیست', capNote: 'فقط از همین‌جا قابل ویرایش است.' },
        en: { anchor: 'Anchor', weight: 'Weight', robot: 'Robot', place: 'Deployment', part: 'Part number', upd: 'Last update',
              wifiSms: 'Wi-Fi activation SMS sent; join the buoy Wi-Fi in about 30 s.', wifiOffSms: 'Wi-Fi turn-off SMS sent.', wifiFail: 'Wi-Fi SMS not sent',
              need: 'Needed to end', cur: 'Battery now', sentN: 'Sends done', remN: 'Sends left', finV: 'Final voltage (after last send)', warnT: 'Warning', thr: 'Threshold', ok: 'Enough until the last day', low: 'Will not last until the last day', reach: 'Reaches threshold:', capQ: 'Enter the buoy battery capacity (mAh) once',
              capT: 'Battery capacity (mAh)', capEdit: 'Edit', capSave: 'Save', capSaved: 'Battery capacity saved', capBad: 'Invalid capacity', capNote: 'Editable only here.' },
        ar: { anchor: 'المرساة', weight: 'الثقل', robot: 'الروبوت', place: 'موقع النشر', part: 'رقم القطعة', upd: 'آخر تحديث',
              wifiSms: 'أُرسلت رسالة تشغيل الواي فاي؛ اتصل بعد نحو 30 ثانية.', wifiOffSms: 'أُرسلت رسالة إيقاف الواي فاي.', wifiFail: 'لم تُرسل رسالة الواي فاي',
              need: 'المطلوب حتى النهاية', cur: 'البطارية الآن', sentN: 'الإرسالات المنجزة', remN: 'الإرسالات المتبقية', finV: 'الجهد النهائي (بعد آخر إرسال)', warnT: 'تحذير', thr: 'الحد الأدنى', ok: 'كافٍ حتى اليوم الأخير', low: 'لن يصل لليوم الأخير', reach: 'الوصول للحد:', capQ: 'أدخل سعة البطارية (mAh) مرة واحدة',
              capT: 'سعة البطارية (mAh)', capEdit: 'تعديل', capSave: 'حفظ', capSaved: 'تم حفظ السعة', capBad: 'سعة غير صالحة', capNote: 'يمكن التعديل من هنا فقط.' }
    };
    function tx(k) { return (TX[lang()] || TX.fa)[k]; }

    var css = document.createElement('style');
    css.textContent = [
        /* ---- تنظیمات کامل بویه ---- */
        '#detail-header>h5{display:none!important}',
        '#txt-part-number-hint{display:none!important}',
        '#detail-header .sxk-row{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:6px!important;flex-wrap:nowrap!important;margin:0 0 10px!important}',
        '#detail-header .sxk-row .sx-spec{min-width:0!important;padding:6px 7px!important;gap:6px!important;border-radius:12px!important;flex-wrap:nowrap!important;flex-direction:row!important;align-items:center!important}',
        '#detail-header .sxk-row .sx-spec>i{font-size:.8rem!important;flex:0 0 auto}',
        '#detail-header .sxk-row .sx-spec-l{font-size:.6rem!important;line-height:1.2;white-space:nowrap}',
        '#detail-header .sxk-row .sx-spec-v{font-size:.78rem!important;font-weight:800;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
        '#detail-header .sxk-row .sx-spec>div{min-width:0}',
        '#detail-header .sxk-info{display:flex;flex-direction:column;gap:5px}',
        '#detail-header .sxk-info>div{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border-radius:10px;background:rgba(148,163,184,.1);font-size:.76rem!important}',
        '#detail-header .sxk-info b{font-weight:800}',
        /* ---- توان مصرفی ---- */
        '.sx-pw2>.row.g-3.mt-1,.sx-pw2>p.text-muted{display:none!important}',
        '.sx-pw2 #pw-controls .row .col-12:nth-child(n+2),.sx-pw2 #pw-controls>.small.text-muted,.sx-pw2 #pw-controls button[onclick="pwResetFull()"]{display:none!important}',
        '.sx-pw2 #pw-controls .row .col-12:first-child{flex:0 0 100%;max-width:100%}',
        '.sxk-pw{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin-top:10px}.sxk-pw>div small{line-height:1.3;min-height:2.2em;display:flex;align-items:center;justify-content:center}.sxk-pw>div span{line-height:1.35;font-size:.6rem}',
        '.sxk-pw>div{padding:8px 8px;border-radius:12px;background:rgba(148,163,184,.1);border:1px solid rgba(148,163,184,.2);display:flex;flex-direction:column;gap:2px;min-width:0;text-align:center}',
        '.sxk-pw small{font-size:.62rem;opacity:.75}.sxk-pw b{font-size:.88rem;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
        '.sxk-pw span{font-size:.64rem;opacity:.75}',
        '.sxk-pw>div.ok{border-color:rgba(52,211,153,.55)}.sxk-pw>div.ok b{color:#34d399}.sxk-pw>div.no{border-color:rgba(239,68,68,.6)}.sxk-pw>div.no b,.sxk-pw>div.no span{color:#f87171;opacity:1}',
        /* ---- بازهٔ ساعت: از | تا کنار هم ---- */
        '.sx-dfilter-row{display:grid!important;grid-template-columns:1fr 1fr;gap:8px}.sx-dfilter-row>.sx-dbuoy,.sx-dfilter-row>.sx-drange{grid-column:1/-1}',
        '.sx-dfilter-row .sx-dtime{min-width:0;width:100%;flex:none}.sx-dfilter-row .sx-dtime input{width:100%;min-width:0}',
        /* ---- کلیدهای کنترل: بعد از روشن شدن نور و آیکون کمی بیشتر ---- */
        '.sx-ctl .sx-ctl-row.on .sxl{filter:brightness(1.1) saturate(1.05)}',
        '.sx-ctl .sx-ctl-row.on .sxl i{filter:drop-shadow(0 0 9px var(--lc)) brightness(1.15)}',
        '.sxk-cap{display:flex;gap:6px;align-items:center;margin-top:8px}.sxk-cap input{flex:1;min-width:0}'
    ].join('\n');
    document.head.appendChild(css);

    // ====================================================================== وای‌فای صفحهٔ اول
    document.addEventListener('click', function (e) {
        var t = e.target && e.target.closest ? e.target.closest('#wifiToggle,label.sx-ctl-row[data-sxl="wifi"]') : null;
        if (!t || window.__connMode === 'esp') return;               // نزدیک بویه: رفتار قبلی (خاموش کردن وای‌فای بویه)
        e.preventDefault(); e.stopImmediatePropagation();
        try { window.triggerHaptic && window.triggerHaptic(30); } catch (x) {}
        if (!window.__esp) return;
        var w = $('wifiToggle');
        var curOn = w ? (e.target === w ? !w.checked : !!w.checked) : false;
        var nextOn = curOn ? 0 : 1;
        window.__esp.cmd({ kind: 'wifi', on: nextOn }).then(function (r) {
            var stt = r && r.json && r.json.state;
            if (stt === 'cancelled' || stt === 'batched') return;
            if (r && r.ok) {
                toast(tx(nextOn ? 'wifiSms' : 'wifiOffSms'), 'ok');
            } else toast(tx('wifiFail'), 'err');
        });
    }, true);
    setInterval(function () {
        if (document.hidden) return;
        var w = $('wifiToggle'); if (!w || !window.__connMode || w.__busy) return;
        var want = window.__connMode === 'esp';
        if (!want) {
            var b = curB();
            if (b && b.meta && typeof b.meta.wifi === 'boolean') want = b.meta.wifi;
        }
        if (w.checked !== want) w.checked = want;
    }, 2000);

    // ====================================================================== «تنظیمات کامل بویه»
    var hdrBusy = false;
    function patchHeader() {
        var h = $('detail-header'); if (!h || hdrBusy || h.querySelector('.sxk-row')) return;
        var specs = h.querySelector('.sx-specs'); if (!specs) return;
        hdrBusy = true;
        try {
            var items = specs.querySelectorAll('.sx-spec'), map = { 'fa-weight-hanging': 'robot', 'fa-ruler-vertical': 'anchor', 'fa-anchor': 'weight' }, ord = { anchor: 1, weight: 2, robot: 3 };
            [].forEach.call(items, function (it) {
                var ic = it.querySelector('i'), key = null;
                if (ic) Object.keys(map).forEach(function (c) { if (ic.classList.contains(c)) key = map[c]; });
                if (!key) return;
                var l = it.querySelector('.sx-spec-l'); if (l) l.textContent = tx(key);
                it.style.order = ord[key];
            });
            specs.classList.add('sxk-row');
            var lines = [].filter.call(h.children, function (c) { return c.classList.contains('text-muted') && c.classList.contains('small'); });
            if (lines.length) {
                var info = document.createElement('div'); info.className = 'sxk-info';
                var labs = [tx('place'), tx('part'), tx('upd')];
                lines.forEach(function (ln, i) {
                    var b = ln.querySelector('b'), d = document.createElement('div');
                    d.innerHTML = '<span>' + esc(labs[i] || '') + '</span><b>' + (b ? b.innerHTML : '') + '</b>';
                    info.appendChild(d); ln.parentNode.removeChild(ln);
                });
                specs.insertAdjacentElement('afterend', info);
            }
        } finally { hdrBusy = false; }
    }
    function watchHeader() {
        var h = $('detail-header'); if (!h || h.__w) return; h.__w = 1;
        new MutationObserver(function () { patchHeader(); }).observe(h, { childList: true });
        patchHeader();
    }

    // ====================================================================== توان مصرفی (حالت‌های غیر ESP)
    function patchPower() {
        if (typeof window.powerParams !== 'function' || window.powerParams.__v23) return;
        var f = function (b) {
            var m = (b && b.meta) || {}, cap = Number(m.powerCapacityMah);
            return { cap: cap > 0 ? cap : 5000, per: Number(RC.CONSUMPTION_PER_TX_MAH) >= 0 ? Number(RC.CONSUMPTION_PER_TX_MAH) : 3, standby: 0, startAt: m.powerStartAt ? new Date(m.powerStartAt).getTime() : null };
        };
        f.__v23 = true; window.powerParams = f;
        var orig = window.renderPowerCard;
        if (typeof orig === 'function') window.renderPowerCard = function () { var r = orig.apply(this, arguments); try { post(); } catch (e) {} return r; };
        window.pwSaveParams = function () {
            if (!(typeof isHostUser === 'function' && isHostUser())) return;
            var b = curB(); if (!b) return;
            var v = parseFloat(String(normDigits($('pw-cap').value)).replace(/[٫,]/g, '.'));
            if (!(v > 0)) { toast(tx('capBad'), 'err'); return; }
            b.meta = Object.assign({}, b.meta, { powerCapacityMah: v }); saveBuoyMeta(b);
            try { pwFormFor = null; } catch (e) {} window.renderPowerCard(); toast(tx('capSaved'), 'ok'); try { sxFeedback('success'); } catch (e) {}
        };
    }
    function curB() { try { return (typeof curDetailBuoy === 'function' && curDetailBuoy()) || buoysFleet.find(function (x) { return x.id === appState.buoyId; }); } catch (e) { return null; } }
    function post() {
        if (window.__connMode === 'esp') return;
        var card = $('pw-card'); if (!card || !$('pw-bar')) return;
        var b = curB(); if (!b) return;
        card.classList.add('sx-pw2');
        var p = window.powerParams(b), mi = buoyMissionInfo(b), now = Date.now();
        var startMs = p.startAt === null ? mi.startMs : p.startAt;
        var r = powerModel(p, mi.intervalSec, startMs, mi.endMs, now);
        var tiles = $('sxk-pw');
        if (!tiles) { tiles = document.createElement('div'); tiles.id = 'sxk-pw'; tiles.className = 'sxk-pw'; var bar = card.querySelector('.sx-pw-bar'); bar.insertAdjacentElement('afterend', tiles); }
        var thr = Number(RC.SAFE_MIN_PCT) >= 0 ? Number(RC.SAFE_MIN_PCT) : 20, vn = Number(RC.NOMINAL_V) > 0 ? Number(RC.NOMINAL_V) : 7.4;
        var need = Number.isFinite(r.needed) ? r.needed : 0, capMah = p.cap > 0 ? p.cap : 5000;
        var finMah = r.remainingMah - need, finPct = Math.max(0, Math.min(100, finMah / capMah * 100)), good = finPct >= thr;
        var real = (b.vbat !== null && b.vbat !== undefined && Number(b.vbat) > 0) ? Number(b.vbat) : null;
        var curV = real !== null ? real : r.estV, curPct = real !== null ? Math.max(0, Math.min(100, (real - 6) / 2.5 * 100)) : r.remainingPct;
        var finV = 6 + 2.5 * finPct / 100, enough = good && r.enough !== false;
        var dep = !r.enough && Number.isFinite(r.maxMore) && mi.intervalSec ? new Date(now + r.maxMore * mi.intervalSec * 1000) : null;
        tiles.classList.toggle('bad', !enough);
        try { var pst = $('pw-status'), tr = translations[lang()]; if (pst && tr) { pst.innerText = enough ? tr.pwEnough : tr.pwNotEnough; pst.className = 'badge ' + (enough ? 'bg-success' : 'bg-danger'); } } catch (e) {}
        function t6(cls, lab, big, sub) { return '<div class="' + cls + '"><small>' + esc(lab) + '</small><b>' + big + '</b><span>' + sub + '</span></div>'; }
        tiles.innerHTML =
            t6('', tx('cur'), nf(curV, 2) + ' V', nf(curPct, 0) + '٪') +
            t6('', tx('sentN'), nf(r.sends), '&nbsp;') +
            t6(enough ? 'ok' : 'no', tx('finV'), nf(finV, 2) + ' V', nf(finPct, 0) + '٪') +
            t6('', tx('remN'), Number.isFinite(r.remSends) ? nf(r.remSends) : '∞', '&nbsp;') +
            t6('', tx('need'), nf(need, 0) + ' mAh', nf(need * vn / 1000, 1) + ' Wh') +
            t6(enough ? 'ok' : 'no', tx('warnT'), '<i class="fa-solid ' + (enough ? 'fa-circle-check' : 'fa-triangle-exclamation') + '"></i>', esc(enough ? tx('ok') : tx('low')) + (dep ? '<br>' + esc(tx('reach')) + ' ' + esc(dep.toLocaleDateString(lang() === 'en' ? 'en-US' : 'fa-IR')) : '') + '<br>' + esc(tx('thr')) + ' ' + nf(thr, 0) + '٪');
        var stored = Number((b.meta || {}).powerCapacityMah) > 0;
        var ctl = $('pw-controls');
        if (ctl) {
            var host = (typeof isHostUser === 'function' && isHostUser());
            ctl.style.display = (!stored && host) ? '' : 'none';
            var lab = ctl.querySelector('label[for=pw-cap]'); if (lab) lab.textContent = tx('capQ');
        }
    }

    // ====================================================================== ویرایش ظرفیت باتری داخل «تنظیمات بویه»
    var capFor = null;
    function mountCap() {
        var sel = $('bsBuoySelect'), grid = sel && sel.closest('.sx-set-block'); if (!grid) return;
        var box = $('sxk-capbox');
        if (!box) {
            box = document.createElement('div'); box.id = 'sxk-capbox'; box.className = 'sx-set-field mt-2';
            box.innerHTML = '<label for="bsBatCap">' + esc(tx('capT')) + '</label><div class="sxk-cap"><input class="form-control form-control-sm" id="bsBatCap" inputmode="decimal" disabled dir="ltr"><button type="button" class="btn btn-sm btn-outline-primary" id="bsBatBtn">' + esc(tx('capEdit')) + '</button></div><small class="text-muted">' + esc(tx('capNote')) + '</small>';
            grid.appendChild(box);
            $('bsBatBtn').addEventListener('click', function () {
                var inp = $('bsBatCap'), btn = this;
                if (inp.disabled) { inp.disabled = false; btn.textContent = tx('capSave'); inp.focus(); return; }
                var b = (buoysFleet || []).find(function (x) { return x.id === $('bsBuoySelect').value; }); if (!b) return;
                var v = parseFloat(String(normDigits(inp.value)).replace(/[٫,]/g, '.'));
                if (!(v > 0)) { toast(tx('capBad'), 'err'); return; }
                b.meta = Object.assign({}, b.meta, { powerCapacityMah: v }); saveBuoyMeta(b);
                inp.disabled = true; btn.textContent = tx('capEdit'); toast(tx('capSaved'), 'ok');
                try { pwFormFor = null; if (window.renderPowerCard) window.renderPowerCard(); } catch (e) {}
            });
        }
        var id = sel.value, inp2 = $('bsBatCap');
        if (id && id !== capFor && inp2 && inp2.disabled) {
            capFor = id; var b2 = (buoysFleet || []).find(function (x) { return x.id === id; });
            var c = b2 && b2.meta && Number(b2.meta.powerCapacityMah); inp2.value = c > 0 ? c : '';
        }
    }

    setInterval(function () { if (document.hidden) return; try { watchHeader(); patchPower(); mountCap(); } catch (e) {} }, 2200);
})();
;

/* ==== app-share.js ==== */
// ============================================================================
//  app-share.js — v2.5 (فقط سمت کلاینت)
//   «اشتراک‌گذاری اپ و داشبورد»: کشوی چندمرحله‌ای با انیمیشن برای هر مرحله
//     ۱) میزبان / مهمان   ۲) آنلاین / آفلاین   ۳) (آفلاین) نزدیک بویه / دور   ۴) (دور) اتصال به گوشی دریافت‌کننده / خودش دریافت‌کننده
//     پایان: QR مخصوص همان مسیر + دکمهٔ کپی. اپ هرگز شماره‌ای را خودکار اضافه نمی‌کند؛ فقط پیام راهنما می‌دهد.
//   __raykaJoin(params): ورودی لینک‌های عمیق rayka://join و https://sayra-buoy.amirsh00.ir (از Kotlin صدا زده می‌شود)
// ============================================================================
(function () {
    'use strict';
    var N = window.RaykaNative || null;
    var RC = window.RAYKA_CFG || {};
    var SITE = String(RC.SITE_URL || 'https://sayra-buoy.amirsh00.ir').replace(/\/+$/, '');
    var LOCAL = window.SAYRA_LOCAL || { ssid: 'SAYRA-Buoy', pass: '', ip: '192.168.4.1' };
    function $(id) { return document.getElementById(id); }
    function lang() { try { return currentLang(); } catch (e) { return 'fa'; } }
    function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function toast(m, k) { try { sxToast(m, k || 'ok'); } catch (e) {} }
    function copy(t) { try { if (navigator.clipboard) { navigator.clipboard.writeText(t); return; } } catch (e) {} var a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (e) {} a.remove(); }
    function user() { try { return currentUser || {}; } catch (e) { return {}; } }

    var TX = {
        fa: {
            title: 'اشتراک‌گذاری اپ و داشبورد', s1: 'برای چه کسی؟', s2: 'اینترنت دارد؟', s3: 'کجاست؟', s4: 'پیامک بویه را چگونه می‌گیرد؟',
            host: 'میزبان', hostS: 'مدیریت کامل بویه', guest: 'مهمان', guestS: 'فقط مشاهده',
            online: 'آنلاین', onlineS: 'از راه اینترنت و سرور', offline: 'آفلاین', offlineS: 'بدون اینترنت',
            near: 'نزدیک بویه', nearS: 'وصل به وای‌فای خود بویه', far: 'دور از بویه', farS: 'پیامک',
            fphone: 'اتصال به گوشی دریافت‌کننده', fphoneS: 'وای‌فای/هات‌اسپات گوشی‌ای که پیامک را می‌گیرد', fself: 'خودش دریافت‌کننده است', fselfS: 'سیم‌کارت خودش در لیست بویه',
            back: 'بازگشت', close: 'بستن', copy: 'کپی', copied: 'کپی شد', next: 'ادامه',
            qrHint: 'این QR را با دوربین گوشی اسکن کنید.',
            onlineN: 'آیفون: در PWA باز می‌شود. اندروید: اگر اپ نصب باشد همان اپ، وگرنه سایت.',
            nearN: 'اول QR وای‌فای بویه را اسکن کنید و وصل شوید، بعد QR دوم (اپ) را. دسترسی نزدیک بویه فقط با اپ اندروید ممکن است؛ آیفون نمی‌تواند مستقیم به بویه وصل شود.',
            wifiQ: 'وای‌فای بویه', appQ: 'اپ / داشبورد',
            hostPhoneN: 'اول شخص باید به وای‌فای یا هات‌اسپات «گوشی دریافت‌کننده» وصل شود، بعد این QR را اسکن کند.',
            hostOff: 'اشتراک میزبان روی این گوشی روشن نیست. اگر می‌خواهید او به گوشی شما وصل شود، اول «اشتراک میزبان» را روشن کنید تا لینک ساخته شود.',
            selfN: 'اپ هرگز شماره‌ای را خودکار اضافه نمی‌کند. شمارهٔ او باید در لیست شماره‌های واسط بویه ثبت شود (توسط میزبانی که کنار بویه است یا میزبان اصلی). متن زیر را برای او بفرستید:',
            guide: 'برای دیدن داده‌های بویه به صورت آفلاین، شمارهٔ موبایل خود را به میزبان بدهید تا در «لیست شماره‌های واسط» بویه ثبت شود (میزبان اصلی یا میزبانی که کنار بویه است). بعد از ثبت، بویه پیامک را برای شما هم می‌فرستد. اگر از میزبان و از بویه دور هستید، فقط همین مسیر ممکن است.',
            farBoth: 'اگر از من و از بویه دور هستید و اینترنت هم ندارید، راهی جز ثبت شمارهٔ شما در لیست واسط نیست؛ همین متن را برای میزبان بفرستید.',
            fnone: 'از همه دور است', fnoneS: 'نه به بویه و نه به گوشی گیرنده دسترسی دارد',
            s5: 'کدام گوشی پیامک بویه را می‌گیرد؟', wthis: 'همین گوشی', wthisS: 'لینک از اشتراک میزبان همین گوشی ساخته می‌شود', wother: 'گوشی دیگر', wotherS: 'گوشی‌ای که الان دست من نیست',
            stepsT: 'مراحل', hmOn: 'روشن کردن اشتراک میزبان', noRef: 'کد معرف شما هنوز ساخته نشده؛ لینک مهمان بدون کد کار نمی‌کند.',
            ios: 'آیفون (PWA): لینک آنلاین، لینک گوشی دریافت‌کننده، وای‌فای بویه (192.168.4.1) و پیامک آفلاین از طریق Messages و شورت‌کات آیفون (بدون کپی) پشتیبانی می‌شود.',
            onS1: 'QR را اسکن کنید', onS2: 'اپ/سایت باز می‌شود', onS3: 'وارد شوید یا ثبت‌نام کنید',
            nrS1: 'QR وای‌فای بویه را اسکن و وصل شوید', nrS2: 'QR دوم (اپ) را اسکن کنید', nrS3: 'نام کاربری و رمز داشبورد بویه را وارد کنید (در config.h بویه)',
            hpS1: 'گوشی دریافت‌کننده: «اشتراک میزبان» را روشن کنید', hpS2: 'گوشی مقابل: به وای‌فای/هات‌اسپات آن گوشی وصل شود', hpS3: 'QR را اسکن کند تا داشبورد باز شود',
            hoS1: 'روی گوشی دریافت‌کننده، همین «اشتراک‌گذاری» را باز کنید', hoS2: 'همان مسیر را تا QR نهایی بروید (گوشی دیگر / همین گوشی)', hoS3: 'QR یا لینک را برای او بفرستید',
            hoN: 'لینک گوشی دیگر از اینجا ساخته نمی‌شود، چون آدرس محلی آن گوشی فقط روی خودش معلوم است. اشتراک میزبان باید روی همان گوشی روشن باشد.',
            sfS1: 'شمارهٔ موبایل شخص را بگیرید', sfS2: 'میزبان اصلی یا میزبانِ کنار بویه آن را در «لیست شماره‌های واسط» ثبت کند', sfS3: 'بویه از این به بعد پیامک را برای او هم می‌فرستد',
            sfSim: 'سیم‌کارت باید روی همان گوشی باشد و اپ مجوز پیامک داشته باشد.',
            nnN: 'در این وضعیت راهی برای دیدن داده نیست مگر اینکه شماره‌اش ثبت شود. این پیام را برای میزبان بفرستید تا شمارهٔ او را در لیست واسط ثبت کند (اپ خودش هیچ شماره‌ای اضافه نمی‌کند).',
            joinOnline: 'کد معرف دریافت شد؛ وارد شوید.', joinNear: 'وای‌فای بویه را وصل کنید.', joinSms: 'حالت آفلاین (پیامک) را انتخاب کنید.'
        },
        en: {
            title: 'Share the app and dashboard', s1: 'Who is it for?', s2: 'Does it have internet?', s3: 'Where is it?', s4: 'How does it get the buoy SMS?',
            host: 'Host', hostS: 'Full buoy control', guest: 'Guest', guestS: 'View only',
            online: 'Online', onlineS: 'Internet and server', offline: 'Offline', offlineS: 'No internet',
            near: 'Near the buoy', nearS: 'Join the buoy Wi-Fi', far: 'Far from the buoy', farS: 'SMS',
            fphone: 'Connect to the receiving phone', fphoneS: 'Wi-Fi/hotspot of the phone receiving the SMS', fself: 'Receives the SMS itself', fselfS: 'Own SIM is in the buoy list',
            back: 'Back', close: 'Close', copy: 'Copy', copied: 'Copied', next: 'Next',
            qrHint: 'Scan this QR with the phone camera.',
            onlineN: 'iPhone opens the PWA. Android opens the installed app, otherwise the website.',
            nearN: 'Scan the buoy Wi-Fi QR first, then the app QR. Near-buoy access works only with the Android app; an iPhone cannot connect to the buoy directly.',
            wifiQ: 'Buoy Wi-Fi', appQ: 'App / dashboard',
            hostPhoneN: 'The person must first join the Wi-Fi or hotspot of the "receiving phone", then scan this QR.',
            hostOff: 'Host sharing is off on this phone. To let them connect to your phone, turn "Host sharing" on first so the link is created.',
            selfN: 'The app never adds numbers automatically. Their number must be added to the buoy relay-number list (by a host near the buoy or the main host). Send them this text:',
            guide: 'To see the buoy data offline, give your mobile number to the host so it is added to the buoy relay-number list (main host or a host near the buoy). After that the buoy also sends the SMS to you. If you are far from the host and the buoy, this is the only way.',
            farBoth: 'If you are far from me and from the buoy with no internet, the only way is adding your number to the relay list; send this text to the host.',
            fnone: 'Far from everything', fnoneS: 'No access to the buoy or to a receiving phone',
            s5: 'Which phone receives the buoy SMS?', wthis: 'This phone', wthisS: 'The link is built from this phone host sharing', wother: 'Another phone', wotherS: 'A phone I do not have right now',
            stepsT: 'Steps', hmOn: 'Turn on host sharing', noRef: 'Your referral code is not created yet; the guest link will not work without it.',
            ios: 'iPhone (PWA): Online, receiving phone link, buoy Wi-Fi (192.168.4.1), and Offline SMS via Messages & Apple Shortcuts (no copying) are supported.',
            onS1: 'Scan the QR', onS2: 'The app/site opens', onS3: 'Sign in or sign up',
            nrS1: 'Scan the buoy Wi-Fi QR and join', nrS2: 'Scan the second (app) QR', nrS3: 'Enter the buoy dashboard user name and password (in the buoy config.h)',
            hpS1: 'Receiving phone: turn "Host sharing" on', hpS2: 'Other phone: join that phone Wi-Fi/hotspot', hpS3: 'Scan the QR to open the dashboard',
            hoS1: 'On the receiving phone, open this same "Share" wizard', hoS2: 'Follow it to the final QR (other phone / this phone)', hoS3: 'Send the QR or link to the person',
            hoN: 'The other phone link cannot be built here, because its local address is only known on that phone. Host sharing must be on there.',
            sfS1: 'Get the person mobile number', sfS2: 'The main host or a host near the buoy adds it to the relay-number list', sfS3: 'From then on the buoy sends the SMS to them too',
            sfSim: 'The SIM must be in that phone and the app needs SMS permission.',
            nnN: 'In this situation there is no way to see data unless their number is registered. Send this message to the host so they add the number to the relay list (the app never adds numbers itself).',
            joinOnline: 'Referral code received; sign in.', joinNear: 'Join the buoy Wi-Fi.', joinSms: 'Choose offline mode (SMS).'
        },
        ar: {
            title: 'مشاركة التطبيق ولوحة التحكم', s1: 'لمن؟', s2: 'هل لديه إنترنت؟', s3: 'أين هو؟', s4: 'كيف يستلم رسائل العوامة؟',
            host: 'مضيف', hostS: 'تحكم كامل', guest: 'ضيف', guestS: 'عرض فقط',
            online: 'متصل', onlineS: 'عبر الإنترنت والخادم', offline: 'دون اتصال', offlineS: 'بلا إنترنت',
            near: 'قرب العوامة', nearS: 'واي فاي العوامة', far: 'بعيداً عن العوامة', farS: 'رسائل SMS',
            fphone: 'الاتصال بهاتف الاستقبال', fphoneS: 'واي فاي/نقطة اتصال هاتف الاستقبال', fself: 'يستقبل الرسائل بنفسه', fselfS: 'شريحته ضمن قائمة العوامة',
            back: 'رجوع', close: 'إغلاق', copy: 'نسخ', copied: 'تم النسخ', next: 'التالي',
            qrHint: 'امسح هذا الرمز بكاميرا الهاتف.',
            onlineN: 'الآيفون يفتح PWA. أندرويد يفتح التطبيق المثبّت وإلا الموقع.',
            nearN: 'امسح رمز واي فاي العوامة أولاً ثم رمز التطبيق. الوصول القريب يعمل مع تطبيق أندرويد فقط.',
            wifiQ: 'واي فاي العوامة', appQ: 'التطبيق / اللوحة',
            hostPhoneN: 'على الشخص أن يتصل أولاً بواي فاي أو نقطة اتصال «هاتف الاستقبال» ثم يمسح هذا الرمز.',
            hostOff: '«مشاركة المضيف» غير مفعّلة على هذا الهاتف. فعّلها أولاً لإنشاء الرابط.',
            selfN: 'التطبيق لا يضيف أي رقم تلقائياً. يجب إضافة رقمه إلى قائمة أرقام العوامة (بواسطة مضيف قرب العوامة أو المضيف الرئيسي). أرسل له هذا النص:',
            guide: 'لعرض بيانات العوامة دون اتصال، أعطِ رقم هاتفك للمضيف ليُضاف إلى قائمة أرقام العوامة. بعدها ترسل العوامة الرسائل إليك أيضاً.',
            farBoth: 'إن كنت بعيداً عني وعن العوامة ولا إنترنت لديك فالحل الوحيد إضافة رقمك إلى القائمة؛ أرسل هذا النص للمضيف.',
            fnone: 'بعيد عن الجميع', fnoneS: 'لا وصول إلى العوامة ولا إلى هاتف الاستقبال',
            s5: 'أي هاتف يستقبل رسائل العوامة؟', wthis: 'هذا الهاتف', wthisS: 'يُبنى الرابط من مشاركة المضيف في هذا الهاتف', wother: 'هاتف آخر', wotherS: 'هاتف ليس معي الآن',
            stepsT: 'الخطوات', hmOn: 'تفعيل مشاركة المضيف', noRef: 'لم يُنشأ رمز الدعوة بعد؛ لن يعمل رابط الضيف بدونه.',
            ios: 'آيفون (PWA): يدعم الاتصال بالإنترنت ورابط هاتف الاستقبال وواي فاي العوامة (192.168.4.1) ورسائل SMS دون اتصال عبر الرسائل واختصار آيفون (بدون نسخ).',
            onS1: 'امسح الرمز', onS2: 'يُفتح التطبيق/الموقع', onS3: 'سجّل الدخول أو أنشئ حساباً',
            nrS1: 'امسح رمز واي فاي العوامة واتصل', nrS2: 'امسح الرمز الثاني (التطبيق)', nrS3: 'أدخل اسم المستخدم وكلمة مرور لوحة العوامة (في config.h)',
            hpS1: 'هاتف الاستقبال: فعّل «مشاركة المضيف»', hpS2: 'الهاتف الآخر: يتصل بواي فاي/نقطة اتصال ذلك الهاتف', hpS3: 'يمسح الرمز لفتح اللوحة',
            hoS1: 'على هاتف الاستقبال افتح معالج «المشاركة» نفسه', hoS2: 'أكمله حتى الرمز النهائي', hoS3: 'أرسل الرمز أو الرابط للشخص',
            hoN: 'لا يمكن بناء رابط الهاتف الآخر هنا لأن عنوانه المحلي معروف على ذلك الهاتف فقط.',
            sfS1: 'احصل على رقم جوال الشخص', sfS2: 'يضيفه المضيف الرئيسي أو مضيف قرب العوامة إلى قائمة الأرقام', sfS3: 'ترسل العوامة الرسائل إليه أيضاً',
            sfSim: 'يجب أن تكون الشريحة في ذلك الهاتف وأن يملك التطبيق إذن الرسائل.',
            nnN: 'لا توجد طريقة لرؤية البيانات إلا بتسجيل رقمه. أرسل هذه الرسالة للمضيف (التطبيق لا يضيف أرقاماً بنفسه).',
            joinOnline: 'تم استلام رمز الدعوة؛ سجّل الدخول.', joinNear: 'اتصل بواي فاي العوامة.', joinSms: 'اختر وضع عدم الاتصال (SMS).'
        }
    };
    function tx(k) { var t = TX[lang()] || TX.fa; return t[k] !== undefined ? t[k] : TX.fa[k]; }

    var css = document.createElement('style');
    css.textContent = [
        '#sxsh{position:fixed;inset:0;z-index:10040;display:none}#sxsh.show{display:block}',
        '#sxsh .bk{position:absolute;inset:0;background:rgba(2,6,23,.62);opacity:0;transition:opacity .3s}#sxsh.open .bk{opacity:1}',
        '#sxsh .pn{position:absolute;left:0;right:0;bottom:0;max-height:92vh;overflow:auto;padding:10px 14px calc(env(safe-area-inset-bottom,0px) + 16px);border-radius:26px 26px 0 0;background:linear-gradient(180deg,rgba(30,41,59,.97),rgba(15,23,42,.99));border:1px solid rgba(148,163,184,.25);border-bottom:0;box-shadow:0 -18px 50px rgba(0,0,0,.55);transform:translateY(105%);transition:transform .42s cubic-bezier(.2,1.1,.3,1);color:#e2e8f0;max-width:560px;margin:0 auto}',
        '#sxsh.open .pn{transform:none}html[data-bs-theme=light] #sxsh .pn{background:linear-gradient(180deg,#fff,#eef3f9);color:#1e293b;border-color:#b4c2d6}',
        '#sxsh .gr{width:44px;height:5px;border-radius:5px;background:rgba(148,163,184,.5);margin:2px auto 10px}',
        '#sxsh h5{font-weight:800;font-size:1.02rem;margin:0 0 2px}#sxsh .sub{font-size:.76rem;opacity:.75;margin-bottom:10px}',
        '#sxsh .dots{display:flex;gap:5px;justify-content:center;margin-bottom:8px}#sxsh .dots i{width:20px;height:4px;border-radius:4px;background:rgba(148,163,184,.3);transition:background .35s,width .35s}#sxsh .dots i.on{background:#38bdf8;width:30px}',
        '#sxsh .vw{animation:sxshIn .45s cubic-bezier(.22,1,.36,1)}@keyframes sxshIn{from{opacity:0;transform:translateX(-22px)}to{opacity:1;transform:none}}',
        '#sxsh .gd{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
        '#sxsh .cd{display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 8px 12px;border-radius:20px;border:1px solid rgba(148,163,184,.28);cursor:pointer;color:inherit;text-align:center;background:linear-gradient(160deg,rgba(56,189,248,.12),rgba(15,23,42,.35));box-shadow:0 8px 22px rgba(2,6,23,.35);transition:transform .25s cubic-bezier(.22,1,.36,1)}',
        '#sxsh .cd:active{transform:scale(.96)}#sxsh .cd b{font-size:.9rem}#sxsh .cd small{font-size:.66rem;opacity:.72;line-height:1.5}',
        '#sxsh .an{position:relative;width:100%;height:76px;display:flex;align-items:center;justify-content:space-around;font-size:1.5rem;direction:ltr;overflow:hidden;border-radius:14px;background:rgba(2,6,23,.35)}',
        '#sxsh .an i{animation:sxshBob 3s ease-in-out infinite}#sxsh .an i:nth-child(2){animation-delay:.5s}#sxsh .an i:nth-child(3){animation-delay:1s}',
        '#sxsh .an .c1{color:#38bdf8}#sxsh .an .c2{color:#34d399}#sxsh .an .c3{color:#fbbf24}#sxsh .an .c4{color:#a78bfa}',
        '#sxsh .an .fl{animation:sxshFly 2.2s ease-in-out infinite;font-size:1.1rem}',
        '@keyframes sxshBob{50%{transform:translateY(-5px)}}@keyframes sxshFly{0%,100%{opacity:.2;transform:translateX(-8px)}50%{opacity:1;transform:translateX(8px)}}',
        '#sxsh .qrs{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin:6px 0}#sxsh .qb{text-align:center;font-size:.72rem}',
        '#sxsh .qb .q{width:176px;height:176px;background:#fff;border-radius:14px;padding:8px;margin:0 auto 4px;animation:sxshPop .55s cubic-bezier(.22,1,.36,1)}#sxsh .qb .q svg{width:100%;height:100%;display:block}',
        '@keyframes sxshPop{from{opacity:0;transform:scale(.7) rotate(-4deg)}to{opacity:1;transform:none}}',
        '#sxsh .st{margin-top:10px;font-size:.76rem;line-height:1.75;border-radius:14px;padding:9px 12px;background:rgba(14,165,233,.1);border:1px solid rgba(14,165,233,.35)}#sxsh .st.warn{background:rgba(245,158,11,.1);border-color:rgba(245,158,11,.5)}',
        '#sxsh .lk{direction:ltr;word-break:break-all;font-size:.7rem;background:rgba(148,163,184,.15);border-radius:10px;padding:6px 8px;margin-top:6px;user-select:all}',
        '#sxsh .rw{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}',
        '#sxsh .bt{border:0;border-radius:999px;padding:7px 16px;font-weight:700;font-size:.78rem;cursor:pointer;color:#fff;background:linear-gradient(180deg,#38bdf8,#0284c7)}#sxsh .bt.gh{background:rgba(148,163,184,.18);color:inherit;border:1px solid rgba(148,163,184,.4)}',
        '#sxsh .ft{display:flex;justify-content:space-between;margin-top:14px}',
        '@media (prefers-reduced-motion:reduce){#sxsh *{animation:none!important}}'
    ].join('');
    document.head.appendChild(css);

    var hist = [], root = null, S = { step: 1, role: '', net: '', where: '', far: '', who: '' };
    function ensure() {
        if (root) return root;
        root = document.createElement('div'); root.id = 'sxsh';
        root.innerHTML = '<div class="bk"></div><div class="pn" role="dialog"></div>';
        document.body.appendChild(root);
        root.querySelector('.bk').addEventListener('click', close);
        root.querySelector('.pn').addEventListener('click', onClick);
        return root;
    }
    function close() { if (!root) return; root.classList.remove('open'); setTimeout(function () { root.classList.remove('show'); }, 420); }
    function open() {
        S = { step: 1, role: '', net: '', where: '', far: '', who: '' }; hist = [];
        ensure(); render(); root.classList.add('show'); requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.add('open'); }); });
    }
    function card(a, icons, t, s) { return '<button type="button" class="cd" data-a="' + a + '"><div class="an">' + icons + '</div><b>' + esc(t) + '</b><small>' + esc(s) + '</small></button>'; }
    function ico(c, i, extra) { return '<i class="fa-solid ' + i + ' ' + c + (extra ? ' ' + extra : '') + '"></i>'; }
    function totalSteps() { return S.net === 'online' ? 2 : (S.where === 'far' ? (S.far === 'phone' ? 5 : 4) : 3); }

    function hostUrl() {
        var el = $(S.role === 'host' ? 'hm-host-url' : 'hm-guest-url');
        return el && el.value ? el.value : '';
    }
    function onlineLink() {
        var u = user(), q = [];
        if (S.role === 'guest') { if (u.mobile) q.push('hm=' + encodeURIComponent(u.mobile)); if (u.referralCode) q.push('ref=' + encodeURIComponent(u.referralCode)); }
        q.push('role=' + S.role);
        return SITE + '/?' + q.join('&');
    }
    function deepLink(m) {
        var u = user(), q = ['m=' + m, 'role=' + S.role];
        if (S.role === 'guest' && u.referralCode) q.push('ref=' + encodeURIComponent(u.referralCode));
        return 'rayka://join?' + q.join('&');
    }
    function qr(t) { try { return window.sayraQR ? window.sayraQR(t, 176) : ''; } catch (e) { return ''; } }
    function qbox(t, label, link) { return '<div class="qb"><div class="q">' + qr(t) + '</div>' + (label ? '<b>' + esc(label) + '</b>' : '') + (link ? '<div class="lk">' + esc(link) + '</div><div class="rw" style="justify-content:center"><button type="button" class="bt gh" data-a="copy" data-t="' + esc(link) + '"><i class="fa-regular fa-copy me-1"></i>' + esc(tx('copy')) + '</button></div>' : '') + '</div>'; }

    function render() {
        var pn = ensure().querySelector('.pn'), n = totalSteps(), h = '<div class="gr"></div><h5>' + esc(tx('title')) + '</h5>';
        h += '<div class="dots">'; for (var i = 1; i <= n; i++) h += '<i class="' + (i <= S.step ? 'on' : '') + '"></i>'; h += '</div><div class="vw" id="sxsh-v">';
        if (S.step === 1) {
            h += '<div class="sub">' + esc(tx('s1')) + '</div><div class="gd">' +
                card('role:host', ico('c3', 'fa-user-shield') + ico('c1', 'fa-life-ring'), tx('host'), tx('hostS')) +
                card('role:guest', ico('c2', 'fa-user') + ico('c1', 'fa-eye'), tx('guest'), tx('guestS')) + '</div>';
        } else if (S.step === 2) {
            h += '<div class="sub">' + esc(tx('s2')) + '</div><div class="gd">' +
                card('net:online', ico('c1', 'fa-mobile-screen-button') + ico('c1', 'fa-wifi fl') + ico('c2', 'fa-cloud'), tx('online'), tx('onlineS')) +
                card('net:offline', ico('c3', 'fa-mobile-screen-button') + ico('c4', 'fa-plane-up') + ico('c3', 'fa-ban'), tx('offline'), tx('offlineS')) + '</div>';
        } else if (S.step === 3 && S.net === 'offline') {
            h += '<div class="sub">' + esc(tx('s3')) + '</div><div class="gd">' +
                card('where:near', ico('c3', 'fa-life-ring') + ico('c1', 'fa-wifi fl') + ico('c1', 'fa-mobile-screen-button'), tx('near'), tx('nearS')) +
                card('where:far', ico('c4', 'fa-tower-cell') + ico('c3', 'fa-envelope fl') + ico('c2', 'fa-mobile-screen-button'), tx('far'), tx('farS')) + '</div>';
        } else if (S.step === 4 && S.net === 'offline' && S.where === 'far') {
            h += '<div class="sub">' + esc(tx('s4')) + '</div><div class="gd">' +
                card('far:phone', ico('c1', 'fa-mobile-screen-button') + ico('c1', 'fa-wifi fl') + ico('c2', 'fa-mobile-screen-button'), tx('fphone'), tx('fphoneS')) +
                card('far:self', ico('c4', 'fa-tower-cell') + ico('c3', 'fa-envelope fl') + ico('c2', 'fa-sim-card'), tx('fself'), tx('fselfS')) +
                card('far:none', ico('c4', 'fa-tower-cell') + ico('c3', 'fa-link-slash fl') + ico('c2', 'fa-mobile-screen-button'), tx('fnone'), tx('fnoneS')) + '</div>';
        } else if (S.step === 5 && S.far === 'phone' && !S.who) {
            h += '<div class="sub">' + esc(tx('s5')) + '</div><div class="gd">' +
                card('who:this', ico('c2', 'fa-mobile-screen-button') + ico('c1', 'fa-wifi fl') + ico('c1', 'fa-user'), tx('wthis'), tx('wthisS')) +
                card('who:other', ico('c3', 'fa-mobile-screen-button') + ico('c4', 'fa-question fl') + ico('c1', 'fa-user'), tx('wother'), tx('wotherS')) + '</div>';
        } else h += final();
        h += '</div><div class="ft">' + (S.step > 1 ? '<button type="button" class="bt gh" data-a="back">' + esc(tx('back')) + '</button>' : '<span></span>') + '<button type="button" class="bt gh" data-a="close">' + esc(tx('close')) + '</button></div>';
        pn.innerHTML = h;
    }
    function steps(l) { var h = '<div class="st"><b>' + esc(tx('stepsT')) + '</b><ol style="margin:4px 0 0;padding-inline-start:18px">'; l.forEach(function (k) { h += '<li>' + esc(tx(k)) + '</li>'; }); return h + '</ol></div>'; }
    function scene(a) { return '<div class="an" style="height:84px;margin-bottom:6px">' + a + '</div>'; }
    function isIos() { return /iPhone|iPad|iPod/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
    function final() {
        var h = '', warnIos = isIos() ? '<div class="st warn">' + esc(tx('ios')) + '</div>' : '';
        if (S.net === 'online') {
            var l = onlineLink(), nr = S.role === 'guest' && !user().referralCode ? '<div class="st warn">' + esc(tx('noRef')) + '</div>' : '';
            return scene(ico('c1', 'fa-mobile-screen-button') + ico('c1', 'fa-wifi fl') + ico('c2', 'fa-cloud') + ico('c3', 'fa-life-ring')) + '<div class="sub">' + esc(tx('qrHint')) + '</div>' +
                '<div class="qrs">' + qbox(l, '', l) + '</div>' + nr + steps(['onS1', 'onS2', 'onS3']) + '<div class="st">' + esc(tx('onlineN')) + '</div>';
        }
        if (S.where === 'near') {
            var w = 'WIFI:T:WPA;S:' + LOCAL.ssid + ';P:' + (LOCAL.pass || '') + ';;', a = deepLink('near');
            return scene(ico('c3', 'fa-life-ring') + ico('c1', 'fa-wifi fl') + ico('c1', 'fa-mobile-screen-button')) + '<div class="sub">' + esc(tx('qrHint')) + '</div>' +
                '<div class="qrs">' + qbox(w, tx('wifiQ'), LOCAL.ssid + (LOCAL.pass ? ' / ' + LOCAL.pass : '')) + qbox(a, tx('appQ'), a) + '</div>' + steps(['nrS1', 'nrS2', 'nrS3']) + '<div class="st warn">' + esc(tx('nearN')) + '</div>' + warnIos;
        }
        if (S.far === 'phone' && S.who === 'other') {
            return scene(ico('c3', 'fa-mobile-screen-button') + ico('c4', 'fa-share-nodes fl') + ico('c2', 'fa-mobile-screen-button')) + steps(['hoS1', 'hoS2', 'hoS3']) + '<div class="st warn">' + esc(tx('hoN')) + '</div>' + warnIos;
        }
        if (S.far === 'phone') {
            var u = hostUrl(), sc = scene(ico('c2', 'fa-mobile-screen-button') + ico('c1', 'fa-wifi fl') + ico('c1', 'fa-mobile-screen-button'));
            if (!u) return sc + '<div class="st warn">' + esc(tx('hostOff')) + '<div class="rw"><button type="button" class="bt" data-a="hmon"><i class="fa-solid fa-power-off me-1"></i>' + esc(tx('hmOn')) + '</button></div></div>' + steps(['hpS1', 'hpS2', 'hpS3']);
            return sc + '<div class="sub">' + esc(tx('qrHint')) + '</div><div class="qrs">' + qbox(u, '', u) + '</div>' + steps(['hpS1', 'hpS2', 'hpS3']) + '<div class="st">' + esc(tx('hostPhoneN')) + '</div>' + warnIos;
        }
        var g = tx('guide');
        if (S.far === 'none') {
            return scene(ico('c4', 'fa-tower-cell') + ico('c3', 'fa-link-slash fl') + ico('c2', 'fa-mobile-screen-button')) + '<div class="st warn">' + esc(tx('nnN')) + '<div class="lk" style="direction:inherit">' + esc(g) + '</div>' +
                '<div class="rw"><button type="button" class="bt gh" data-a="copy" data-t="' + esc(g) + '"><i class="fa-regular fa-copy me-1"></i>' + esc(tx('copy')) + '</button></div></div>' + steps(['sfS1', 'sfS2', 'sfS3']);
        }
        var d = deepLink('sms');
        return scene(ico('c4', 'fa-tower-cell') + ico('c3', 'fa-envelope fl') + ico('c2', 'fa-sim-card')) + '<div class="sub">' + esc(tx('qrHint')) + '</div><div class="qrs">' + qbox(d, tx('appQ'), d) + '</div>' +
            steps(['sfS1', 'sfS2', 'sfS3']) + '<div class="st warn">' + esc(tx('selfN')) + '<div class="lk" style="direction:inherit">' + esc(g) + '</div>' +
            '<div class="rw"><button type="button" class="bt gh" data-a="copy" data-t="' + esc(g) + '"><i class="fa-regular fa-copy me-1"></i>' + esc(tx('copy')) + '</button></div></div>' +
            '<div class="st">' + esc(tx('sfSim')) + '</div>' + warnIos;
    }
    function onClick(ev) {
        var b = ev.target.closest('[data-a]'); if (!b) return;
        var a = b.getAttribute('data-a'), p = a.split(':');
        try { window.triggerHaptic && window.triggerHaptic(15); } catch (e) {}
        if (/^(role|net|where|far|who):/.test(a)) hist.push(JSON.stringify(S));
        if (a === 'close') close();
        else if (a === 'copy') { copy(b.getAttribute('data-t') || ''); toast(tx('copied'), 'ok'); }
        else if (a === 'back') { if (hist.length) { S = JSON.parse(hist.pop()); render(); } }
        else if (p[0] === 'role') { S.role = p[1]; S.step = 2; render(); }
        else if (p[0] === 'net') { S.net = p[1]; S.step = 3; render(); }   // آنلاین: همین مرحله خروجی است
        else if (p[0] === 'where') { S.where = p[1]; S.step = p[1] === 'far' ? 4 : 5; render(); }
        else if (p[0] === 'far') { S.far = p[1]; S.who = ''; S.step = 5; render(); }
        else if (p[0] === 'who') { S.who = p[1]; S.step = 6; render(); }
        else if (a === 'hmon') { var sw = $('host-mode-switch'); try { if (sw && !sw.checked) sw.click(); } catch (e) {} setTimeout(function () { if (root && root.classList.contains('open')) render(); }, 1800); }
    }
    window.__raykaShare = { open: open, close: close };

    // ------------------------------------------------------------------ ورود از لینک (QR)
    window.__raykaJoin = function (o) {
        o = o || {};
        try { if (o.ref) localStorage.setItem('sx_join_ref', String(o.ref)); } catch (e) {}
        var m = o.m || 'online';
        if (m === 'near' && window.__raykaOpenModeSheet) { toast(tx('joinNear'), 'ok'); window.__raykaOpenModeSheet({ source: 'join', pick: 'near' }); }
        else if (m === 'sms' && window.__raykaOpenModeSheet) { toast(tx('joinSms'), 'ok'); window.__raykaOpenModeSheet({ source: 'join', pick: 'far' }); }
        else if (o.ref) toast(tx('joinOnline'), 'ok');
    };
    if (window.__raykaPendingJoin) { try { window.__raykaJoin(window.__raykaPendingJoin); } catch (e) {} }
})();
;
