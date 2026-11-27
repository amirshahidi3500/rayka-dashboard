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
              wifiSms: 'پیامک روشن‌کردن وای‌فای بویه ارسال شد؛ حدود ۳۰ ثانیه بعد به وای‌فای بویه وصل شوید.', wifiFail: 'پیامک وای‌فای ارسال نشد',
              need: 'ظرفیت لازم تا پایان', cur: 'باتری فعلی', sentN: 'ارسال‌های انجام‌شده', remN: 'ارسال‌های باقی‌مانده', finV: 'ولتاژ نهایی (بعد از آخرین ارسال)', warnT: 'هشدار', thr: 'حدنصاب', ok: 'تا روز آخر کافی است', low: 'تا روز آخر نمی‌رسد', reach: 'رسیدن به حدنصاب:', capQ: 'ظرفیت باتری بویه (mAh) را یک‌بار وارد کنید',
              capT: 'ظرفیت باتری (mAh)', capEdit: 'ویرایش', capSave: 'ثبت', capSaved: 'ظرفیت باتری ذخیره شد', capBad: 'ظرفیت معتبر نیست', capNote: 'فقط از همین‌جا قابل ویرایش است.' },
        en: { anchor: 'Anchor', weight: 'Weight', robot: 'Robot', place: 'Deployment', part: 'Part number', upd: 'Last update',
              wifiSms: 'Wi-Fi activation SMS sent; join the buoy Wi-Fi in about 30 s.', wifiFail: 'Wi-Fi SMS not sent',
              need: 'Needed to end', cur: 'Battery now', sentN: 'Sends done', remN: 'Sends left', finV: 'Final voltage (after last send)', warnT: 'Warning', thr: 'Threshold', ok: 'Enough until the last day', low: 'Will not last until the last day', reach: 'Reaches threshold:', capQ: 'Enter the buoy battery capacity (mAh) once',
              capT: 'Battery capacity (mAh)', capEdit: 'Edit', capSave: 'Save', capSaved: 'Battery capacity saved', capBad: 'Invalid capacity', capNote: 'Editable only here.' },
        ar: { anchor: 'المرساة', weight: 'الثقل', robot: 'الروبوت', place: 'موقع النشر', part: 'رقم القطعة', upd: 'آخر تحديث',
              wifiSms: 'أُرسلت رسالة تشغيل الواي فاي؛ اتصل بعد نحو 30 ثانية.', wifiFail: 'لم تُرسل رسالة الواي فاي',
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
        window.__esp.cmd({ kind: 'wifi', on: 1 }).then(function (r) {
            if (r && r.ok) {
                toast(tx('wifiSms'), 'ok');
            } else toast(tx('wifiFail'), 'err');
        });
    }, true);
    setInterval(function () { var w = $('wifiToggle'); if (w && window.__connMode && w.checked !== (window.__connMode === 'esp') && !w.__busy) w.checked = window.__connMode === 'esp'; }, 1000);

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

    setInterval(function () { try { watchHeader(); patchPower(); mountCap(); } catch (e) {} }, 800);
})();
