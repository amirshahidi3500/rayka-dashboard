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
            ssid: 'نام شبکه', pass: 'رمز', openWifi: 'باز کردن تنظیمات وای‌فای', recheck: 'بررسی دوباره', waiting: 'منتظر اتصال به بویه…',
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
            ssid: 'Network', pass: 'Password', openWifi: 'Open Wi-Fi settings', recheck: 'Check again', waiting: 'Waiting for the buoy…',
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
            ssid: 'الشبكة', pass: 'كلمة المرور', openWifi: 'فتح إعدادات الواي فاي', recheck: 'فحص مرة أخرى', waiting: 'بانتظار العوامة…',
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
                  '<button type="button" class="cd" data-a="farself"><div class="an fs"><i class="fa-solid fa-tower-cell tw"></i><i class="fa-solid fa-envelope sm"></i><i class="fa-solid fa-sim-card ph"></i></div><b>' + esc(tx('farself')) + '</b><small>' + esc(tx('farselfS')) + '</small></button></div>';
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
        else if (st.view === 'pick') h += '<div class="st">' + esc(st.reach ? tx('nearOk') : tx('farHint')) + '</div>';
        if (st.view === 'wifi') {
            h += '<div class="st"><b>' + esc(tx('wifiT')) + '</b><br>' + esc(tx('wifiH')) + '<br>' + esc(tx('ssid')) + ': <code>' + esc(CFG.ssid) + '</code>' +
                 (CFG.pass ? ' &nbsp; ' + esc(tx('pass')) + ': <code>' + esc(CFG.pass) + '</code>' : '') +
                 '<div class="rw"><button type="button" class="bt" data-a="wifiset">' + esc(tx('openWifi')) + '</button><button type="button" class="bt gh" data-a="recheck">' + esc(tx('recheck')) + '</button></div>' +
                 '<div style="margin-top:6px;opacity:.8"><span class="spin"></span>' + esc(tx('waiting')) + '</div></div>';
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
        if (st.view === 'pick') espPing().then(function (ok) { st.reach = ok; if (sheet.classList.contains('open') && st.view === 'pick') render(); });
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
        else if (a === 'recheck') chooseEsp();
        else if (a === 'login') loginEsp($('sxmU').value.trim(), $('sxmP').value);
        else if (a === 'online') backOnline();
    }
    async function chooseSms() {
        closeSheet();
        await C.goOffline(false, 'sms');
        toast(tx('doneSms'), 'ok');
    }
    async function chooseEsp() {
        if (st.busy) return; st.busy = true;
        try {
            st.msg = ''; st.err = false; st.view = 'pick'; st.reach = null; render();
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
