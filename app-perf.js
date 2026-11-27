// ============================================================================
//  app-perf.js — بهینه‌سازی برای گوشی‌های ضعیف
//   ۱) ««مصرف بهینه»: کنار تم تاریک/روشن در تنظیمات سیستم؛ blur شیشه‌ای، انیمیشن‌های بی‌پایان و سایه‌های سنگین را خاموش می‌کند.
//      پیش‌فرض: روی گوشی ضعیف (حافظه ≤ ۳ گیگ یا ≤ ۴ هسته) خودکار روشن است؛ هر کاربر می‌تواند دستی عوضش کند.
//   ۲) رندر تنبل (همهٔ حالت‌ها): کادرهایی که در صفحه دیده نمی‌شوند نه استایل می‌گیرند، نه چیده می‌شوند، نه نقاشی؛
//      با اسکرول به آن‌ها (تازه) رندر می‌شوند. انیمیشنِ بیرونِ صفحه یا وقتی اپ در پس‌زمینه است متوقف می‌شود.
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
        fa: { t: 'بهینه‌سازی مصرف', d: 'مصرف بهینه همهٔ انیمیشن‌ها، شیشه‌ای/blur و سایه‌های سنگین را خاموش می‌کند تا لگ کم شود؛ فقط انیمیشن‌های آفلاین (انتخاب نزدیک/دور) می‌مانند.', on: 'مصرف بهینه', off: 'مصرف عادی' },
        en: { t: 'Power optimisation', d: 'Optimised mode turns off all animations, glass blur and heavy shadows to cut lag; only the offline animations (near/far picker) are kept.', on: 'Optimised', off: 'Normal' },
        ar: { t: 'تحسين الاستهلاك', d: 'الوضع المحسّن يوقف كل الحركات والزجاج والظلال لتقليل البطء؛ وتبقى حركات الوضع غير المتصل فقط.', on: 'مُحسَّن', off: 'عادي' }
    };
    function tx(k) { return (TX[lang()] || TX.fa)[k]; }

    // v2.4: «مصرف بهینه» = همه‌چیز سبک؛ فقط انیمیشن‌های آفلاین (شیت انتخاب نزدیک/دور، #sxms) می‌مانند.
    var K = 'body.sx-lite>:not(#sxms)';
    var css = document.createElement('style');
    css.textContent = [
        '.sx-cv{content-visibility:auto;contain-intrinsic-size:auto 240px}',
        '.sx-off,.sx-off *,.sx-off *::before,.sx-off *::after{animation-play-state:paused!important}',
        'html.sx-hid *,html.sx-hid *::before,html.sx-hid *::after{animation-play-state:paused!important}',
        'body.sx-lite *,body.sx-lite *::before,body.sx-lite *::after{-webkit-backdrop-filter:none!important;backdrop-filter:none!important;text-shadow:none!important}',
        K + ',' + K + ' *:not(.spinner-border):not(.spinner-grow),' + K + ' *::before,' + K + ' *::after{animation:none!important;transition:none!important;filter:none!important}',
        'body.sx-lite .card,body.sx-lite .sx-box,body.sx-lite .sx-set-block,body.sx-lite .sxu-t,body.sx-lite .sx-island{box-shadow:none!important}',
        'body.sx-lite .sx-island,body.sx-lite .offcanvas,body.sx-lite #sxms .pn{background-color:rgba(15,23,42,.97)!important}',
        'html[data-bs-theme=light] body.sx-lite .sx-island,html[data-bs-theme=light] body.sx-lite .offcanvas{background-color:rgba(255,255,255,.98)!important}',
        'body.sx-lite .sx-pbc:not(.open) .sx-pbc-in{filter:none!important;opacity:.12}',
        'body.sx-lite .sx-pane.on{animation:none!important}'
    ].join('\n');
    document.head.appendChild(css);

    function apply() {
        var lite = isLite();
        document.body.classList.toggle('sx-lite', lite);
        var sw = $('sx-opt-sw'); if (sw) sw.checked = lite;
        var l = $('sx-opt-state'); if (l) { l.textContent = lite ? tx('on') : tx('off'); l.classList.toggle('on', lite); }
        var t = $('sx-opt-title'); if (t) t.textContent = tx('t');
        var d = $('sx-opt-desc'); if (d) d.textContent = tx('d');
    }
    // کادر کلید «مصرف عادی ⇄ مصرف بهینه» (در تب «تنظیمات UI» جا زده می‌شود)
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

    // ---------------------------------------------------------------- رندر تنبل
    var seen = typeof WeakSet === 'function' ? new WeakSet() : null, io = null;
    if ('IntersectionObserver' in window) {
        io = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle('sx-off', !e.isIntersecting); }); }, { rootMargin: '300px 0px' });
    }
    function markCards() {
        var cards = document.querySelectorAll('.card');
        for (var i = 0; i < cards.length; i++) {
            var c = cards[i];
            if (seen && seen.has(c)) continue;
            if (seen) seen.add(c);
            if (io) io.observe(c);
            // کادر بالای صفحه، نقشه و نمودار همیشه رندر می‌مانند (اندازه‌گیری آن‌ها هنگام ساخت لازم است)
            if (c.classList.contains('sx-box') || c.closest('.sx-box') || c.querySelector('.leaflet-container,canvas,#gpsMap,#detailMap,.sx-fan,.sx-ctl')) continue;
            c.classList.add('sx-cv');
        }
    }
    document.addEventListener('visibilitychange', function () { document.documentElement.classList.toggle('sx-hid', document.hidden); });

    function boot() {
        apply(); markCards();
        setInterval(function () { markCards(); if ($('sx-opt-sw')) apply(); }, 2500);
    }
    if (document.body) boot(); else window.addEventListener('DOMContentLoaded', boot);
})();
