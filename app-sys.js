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
        '#sec-recent-data,#sec-fleet,#sec-buoy-detail,#sec-settings,#sec-buoy-settings,#sec-support,#sec-relay-settings,#sec-anchor{animation:sxPageIn .42s var(--sx-spring) both}',
        /* لمس دکمه‌ها */
        '.btn,.theme-toggle-btn,.sxt-btn,.sx-ctl-row,.sxa-entry,.sx-icon-btn,.sx-conn-tag,.sxf-power,.sxf-seg button,.sxf-levels button,.sx-systab,.sxm-b{transition:transform .32s var(--sx-spring),box-shadow .32s var(--sx-spring),background-color .32s ease,border-color .32s ease,color .32s ease,opacity .32s ease,filter .32s ease}',
        '.btn:active,.theme-toggle-btn:active,.sxt-btn:active,.sx-icon-btn:active,.sx-systab:active,.sxm-b:active,.sxf-power:active,.sxf-levels button:active{transform:scale(.955)!important;transition-duration:.12s}',
        '.sx-ctl-row:active{transform:scale(.985)}',
        /* کلیدهای کشویی */
        '.form-check-input{transition:background-position .38s var(--sx-spring),background-color .3s ease,border-color .3s ease,box-shadow .3s ease!important}',
        '.form-switch .form-check-input:active{filter:brightness(1.1)}',
        /* مودال بوت‌استرپ و منو */
        '.modal.fade .modal-dialog{transform:translate3d(0,26px,0) scale(.95);opacity:0;transition:transform .44s var(--sx-spring),opacity .3s ease!important}',
        '.modal.show .modal-dialog{transform:none;opacity:1}',
        '.modal-backdrop.fade{transition:opacity .35s ease!important}',
        '.offcanvas{transition:transform .46s var(--sx-soft),visibility .46s!important}',
        /* تم تاریک/روشن */
        'body,.card,.sx-island,.sx-set-block,.form-control,.form-select{transition:background-color .5s ease,border-color .5s ease,color .5s ease}',
        /* تب‌های تنظیمات سیستم */
        '.sx-tabbar{position:relative;display:flex;gap:4px;padding:4px;margin-bottom:16px;border-radius:16px;background:rgba(148,163,184,.12);border:1px solid rgba(148,163,184,.2)}',
        '.sx-systab{position:relative;z-index:1;flex:1 1 0;min-width:0;border:0;background:transparent;color:inherit;opacity:.72;padding:9px 4px;border-radius:12px;font-size:.78rem;font-weight:700;line-height:1.3;cursor:pointer}',
        '.sx-systab.on{opacity:1}',
        '#sys-tabs,#push-block{display:none!important}',
        '.sx-tab-ind{position:absolute;left:0;z-index:0;top:4px;bottom:4px;border-radius:12px;background:linear-gradient(180deg,#38bdf8,#0284c7);box-shadow:0 6px 16px rgba(2,132,199,.45),0 1px 0 rgba(255,255,255,.35) inset;transition:transform .46s var(--sx-spring),width .46s var(--sx-spring);will-change:transform}',
        '.sx-tabbar .sx-systab.on{color:#fff}',
        '.sx-pane.on.still{animation:none}',
        '.sx-pane{display:none}.sx-pane.on{display:block;animation:sxPaneIn .46s var(--sx-spring) both}',
        '@keyframes sxPaneIn{from{opacity:0;transform:translate3d(var(--sx-dx,18px),0,0)}to{opacity:1;transform:none}}',
        /* سوییچ آفلاین/آنلاین + پنل نرم */
        '.sx-modeblk{border-radius:18px;padding:12px;margin-bottom:16px;border:1px solid rgba(148,163,184,.22);background:rgba(148,163,184,.08)}',
        '.sx-moderow{display:flex;align-items:center;justify-content:space-between;gap:10px}.sx-moderow b{font-size:.95rem}',
        '.sx-seg{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:10px;padding:4px;border-radius:14px;background:rgba(148,163,184,.14)}',
        '.sx-seg button{border:0;border-radius:11px;padding:9px 6px;font-weight:800;font-size:.85rem;background:transparent;color:inherit;opacity:.7;transition:background .35s var(--sx-spring),opacity .3s,transform .35s var(--sx-spring)}',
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
        '.sxm-ov{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(2,6,23,0);transition:background-color .4s ease}',
        '.sxm-ov.in{background:rgba(2,6,23,.66)}',
        '.sxm-box{width:min(94vw,380px);border-radius:22px;padding:18px;color:#e2e8f0;background:linear-gradient(160deg,#16233b,#0f1a2e);border:1px solid rgba(56,189,248,.32);box-shadow:0 24px 60px rgba(2,6,23,.65);opacity:0;transform:translate3d(0,34px,0) scale(.94);transition:transform .5s var(--sx-spring),opacity .35s ease}',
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
    var iosLbl = null;
    function isIOS() { try { return /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); } catch (e) { return false; } }
    function iosTap() {
        // iOS 17.4+: لمس یک <label> متصل به <input type=checkbox switch> مخفی، یک ضربهٔ هپتیک سیستمی می‌دهد (فقط داخل یک رویداد لمس کاربر).
        try {
            if (!iosLbl) {
                iosLbl = document.createElement('label'); iosLbl.setAttribute('aria-hidden', 'true');
                iosLbl.style.cssText = 'position:fixed;left:-120px;top:-120px;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden';
                var i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1; i.setAttribute('aria-hidden', 'true');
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

    // ====================================================================== ۴) SecurityService (آمادهٔ اتصال به Supabase)
    //  همهٔ توابع Promise برمی‌گردانند تا بعداً بدنه‌شان با فراخوانی سرور عوض شود؛ امضاها ثابت می‌مانند.
    function rnd(n) { var a = new Uint8Array(n); try { crypto.getRandomValues(a); } catch (e) { for (var i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256); } return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
    function hash(salt, pw) {
        var s = salt + '|' + pw;
        try {
            if (window.crypto && crypto.subtle) {
                return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); });
            }
        } catch (e) {}
        var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
        return Promise.resolve('f' + (h >>> 0).toString(16));
    }
    var SS = window.SecurityService = {
        READY: !!RC.SEC_BACKEND_READY,
        has: function () { return !!ls('sx_sec_h'); },
        setPassword: function (pw) {
            // TODO(Supabase): ذخیرهٔ هش رمز امنیتی میزبان اصلی در سرور (جدول/Edge Function که مرحلهٔ بعد فرستاده می‌شود)
            var salt = rnd(8); return hash(salt, pw).then(function (h) { ls('sx_sec_s', salt); ls('sx_sec_h', h); return { ok: true }; });
        },
        verify: function (pw) {
            // TODO(Supabase): تطبیق با رمز ذخیره‌شده در سرور
            var salt = ls('sx_sec_s') || '', stored = ls('sx_sec_h'); if (!stored) return Promise.resolve({ ok: false });
            return hash(salt, pw).then(function (h) { return { ok: h === stored }; });
        },
        sendEmailCode: function (email) {
            // TODO(Supabase): فراخوانی Edge Function ارسال کد تأیید به ایمیل
            return Promise.resolve({ ok: true, demo: !SS.READY });
        },
        confirmEmailCode: function (email, code) {
            // TODO(Supabase): بررسی کد در سرور. تا آن موقع فقط کد آزمایشی ۰۰۰۰۰۰ پذیرفته می‌شود.
            return Promise.resolve({ ok: !SS.READY ? String(code) === '000000' : false });
        }
    };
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
    function mailFlow() {                          // بازیابی/تغییر رمز با تأیید ایمیل (فقط UI + سرویس آماده)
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
                    if (step === 1) {
                        if (!/^\S+@\S+\.\S+$/.test(v) || (em && v.toLowerCase() !== em.toLowerCase())) { q('#sxm-err').textContent = tx('mailBad'); m.shake(); return; }
                        mail = v; SS.sendEmailCode(v).then(function () {
                            step = 2; q('#sxm-d').textContent = tx('codeD'); var i = q('#sxm-in'); i.type = 'text'; i.value = ''; i.placeholder = tx('code'); i.inputMode = 'numeric'; i.maxLength = 6; q('#sxm-ok').textContent = tx('verify'); i.focus();
                        });
                    } else {
                        SS.confirmEmailCode(mail, v).then(function (r) { if (r.ok) { m.close(); setTimeout(function () { pwModal({}); }, 380); } else { q('#sxm-err').textContent = tx('badCode'); m.shake(); } });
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
    // روز اول (بلافاصله بعد از نصب): میزبان اصلی رمز امنیتی را تنظیم می‌کند
    var firstAsked = false;
    setInterval(function () {
        if (firstAsked || SS.has() || !isHost()) return;
        var sh = $('app-shell'); if (!sh || sh.offsetParent === null || document.querySelector('.sxm-ov')) return;
        firstAsked = true; pwModal({ force: true });
    }, 2500);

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
        var push = $('push-block'); if (push) { push.style.setProperty('display', 'none', 'important'); }       // کادر هشدار قبلی حذف (مجوزها اول نصب گرفته می‌شود)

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
        // اشتراک‌گذاری: دکمهٔ ویزارد در جای کادرهای میزبان/معرف
        if (!$('sx-share-btn') && window.__raykaShare && hb && hb.parentNode) {
            var sb = el('div', 'sx-set-block'); sb.id = 'sx-share-btn';
            sb.innerHTML = '<button type="button" class="btn btn-primary w-100 sx-sharebtn"><i class="fa-solid fa-share-nodes me-2"></i>' + esc(tx('shareBtn')) + '</button>';
            hb.parentNode.insertBefore(sb, hb); sb.querySelector('button').onclick = function () { try { window.__raykaShare.open(); } catch (x) {} };
        }
        var ind = $('sx-systab-ind'), bar = $('sx-systabs');
        if (ind && bar && bar.offsetWidth) { var b = bar.querySelectorAll('.sx-systab')[tabIdx]; if (b && ind.style.width !== b.offsetWidth + 'px') { ind.style.transition = 'none'; ind.style.width = b.offsetWidth + 'px'; ind.style.transform = 'translateX(' + b.offsetLeft + 'px)'; void ind.offsetWidth; ind.style.transition = ''; } }
        var pb = $('sx-perm-block'); if (pb && pb.offsetParent !== null && !pb.__t) { pb.__t = setInterval(function () { if (pb.offsetParent !== null && !document.hidden) pb.innerHTML = permHtml(); }, 4000); }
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
    function tick() { try { if (!builtTabs) buildTabs(); if (builtTabs) lateMounts(); extras(); } catch (e) {} }
    setInterval(tick, 700); setTimeout(tick, 300);
})();
