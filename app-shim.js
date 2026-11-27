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

    // ====================================================================== ۱) پیکربندی خودکار، آلارم، لرزش، دانلود (فقط اپ)
    if (N) {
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
            if (++espN % 3 !== 0 || !window.SayraEspBackend) return;       // هر ~۷ ثانیه: اگر تنظیمات روی خود بویه عوض شد، لیست را تازه کن
            window.SayraEspBackend.esp.state(true).then(async function (st) {
                var sig = JSON.stringify(st && st.set);
                if (espSig !== null && sig !== espSig) {
                    var sel = appState.buoyId;
                    try { await loadFleetFromServer(); appState.buoyId = sel; } catch (e) {}
                    try { window.dispatchEvent(new Event('esp-settings')); } catch (e) {}
                }
                espSig = sig;
            }).catch(function () {});
        }, 2400);
    }
    function useBackend(which) {
        if (which === 'local' || which === 'esp') {
            if (backend === 'real') realSb = sb;
            stopEspPoll();
            if (which === 'esp' && window.SayraEspBackend) {
                if (localSb) localSb.stop();
                sb = window.SayraEspBackend.client; supabaseReady = true; backend = 'esp'; startEspPoll();
            } else {
                sb = ensureLocalSb(); supabaseReady = true; localSb.start(3000); backend = 'local';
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
    window.pollLocalNetworkTelemetry = async function () {
        if (backend === 'esp') { try { await fetchLatestTelemetryForAllBuoys(); } catch (e) {} return; }
        if (!localSb) return;
        await localSb.refresh();
        try { await fetchLatestTelemetryForAllBuoys(); } catch (e) {}
    };
    // پیامک جدید رسید (از اپ): فوراً تازه کن، بدون منتظر ماندن برای زمان‌سنج
    window.__raykaOnSms = function () {
        if (backend !== 'local' || !localSb) return;
        localSb.refresh().then(function () {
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
        appState.connectionMode = 'offline'; pendingState.connectionMode = 'offline';
        try { applyConnectionModeState('offline'); } catch (e) {}
        useBackend(kind === 'esp' ? 'esp' : 'local');
        try { await loadFleetFromServer(); } catch (e) {}
        try { startTelemetryPipeline(); } catch (e) {}
        toast(tt('offlineBanner'), 'ok');
    }
    async function goOnline() {
        autoOffline = false; offlineNoNet = false;
        appState.connectionMode = 'online'; pendingState.connectionMode = 'online';
        try { applyConnectionModeState('online'); } catch (e) {}
        useBackend('real');
        try { await loadFleetFromServer(); } catch (e) {}
        try { startTelemetryPipeline(); } catch (e) {}
        syncDirty();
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
        ls.start(3000);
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
        if (!N || $('host-mode-block')) return;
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
        if (!N || window.__RAYKA_WEB || $('sec-relay-settings')) return;
        var sub = $('settings-submenu'), after = $('sec-buoy-settings');
        if (!sub || !after) return;
        // منو: نسخهٔ «تنظیمات بویه» را کپی می‌کنیم تا ظاهر دقیقاً یکی باشد
        var tpl = sub.querySelector('[data-section="buoy-settings"]');
        if (tpl) {
            var li = tpl.cloneNode(true); li.setAttribute('data-section', 'relay-settings'); li.removeAttribute('id');
            li.setAttribute('onclick', "showSection('relay-settings')");
            var ic = li.querySelector('i'); if (ic) ic.className = 'fa-solid fa-tower-broadcast';
            var tx = li.querySelector('[data-i18n]'); if (tx) { tx.removeAttribute('data-i18n'); tx.id = 'rs-menu-text'; tx.innerText = tt('rsMenu'); } else li.innerHTML = '<i class="fa-solid fa-tower-broadcast"></i> <span id="rs-menu-text">' + esc(tt('rsMenu')) + '</span>';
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
    function renderRelayPage() {
        var sec = $('sec-relay-settings'); if (!sec || sec.style.display === 'none' || !N) return;
        // وقتی کاربر در حال نوشتن در یکی از فیلدهاست، صفحه را دوباره نمی‌سازیم
        var ae = document.activeElement; if (ae && sec.contains(ae) && (ae.tagName === 'INPUT') && ae.type !== 'checkbox') return;
        try {
            var st = JSON.parse(N.relayStatus()), inbox = JSON.parse(N.relayInbox(80)), outbox = JSON.parse(N.relayOutgoing(80));
            $('rs-title').innerText = tt('rsTitle'); var mt = $('rs-menu-text'); if (mt) mt.innerText = tt('rsMenu');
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
            if (act === 'service') N.relayToggleService(b.getAttribute('data-on') === '1');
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
    if (document.readyState === 'complete') setTimeout(start, 400);
    else window.addEventListener('load', function () { setTimeout(start, 400); });

    window.__raykaCore = { useBackend: useBackend, goOffline: goOffline, goOnline: goOnline, probe: probe, backend: function () { return backend; }, netOk: function () { return netOk; }, enterAs: function () { return currentUser; } };
    // برای آزمایش خودکار
    window.__raykaShim = { probe: probe, useBackend: useBackend, jget: jget, tt: tt, hashPass: hashPass, offlineLogin: offlineLogin, restoreOffline: restoreOffline, goOffline: goOffline, goOnline: goOnline, saveLogin: saveLogin, getBackend: function () { return backend; }, relayHtml: relayHtml, bootRemote: bootRemote, captureFleet: captureFleet, wrapBuilder: wrapBuilder };
})();
