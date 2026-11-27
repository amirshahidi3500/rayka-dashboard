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
