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
  function col(el, d) { try { return el ? getComputedStyle(el).color : d; } catch (e) { return d; } }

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
    W.batico = add($('battery-icon'), '<span class="sxc-batico"><i></i></span>', 'sxc-batw');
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
  function upd() {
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
      if (W.drop) { var lk = $('val-leak-status'); var bad = lk && /(text-danger|status-bad|status-err|danger)/.test(lk.className) || (lk && getComputedStyle(lk).color.replace(/\s/g, '').indexOf('239,68,68') > -1); W.drop.classList.toggle('bad', !!bad); W.drop.style.setProperty('--c', bad ? '#ef4444' : col($('leak-icon'), '#38bdf8')); }
      // دما: ارتفاع جیوه
      [[W.th, 'val-temp-in']].forEach(function (x) { if (!x[0]) return; var t = num($(x[1])); var i = x[0].querySelector('.sxc-th i'); i.style.height = isNaN(t) ? '8%' : Math.max(8, Math.min(100, (t + 5) / 60 * 100)) + '%'; });
    } catch (e) {}
  }
  // متن‌هایی که برنامه مدام دوباره می‌نویسد: همان لحظه اصلاح می‌شوند
  function fixTexts() { try { upd(); var cb = $('txt-current-buoy-display'); if (cb) { var nt = cb.textContent.replace(/بویه فعال\s*:/, 'بویه :').replace(/\s*[\(（][^\)）]*[\)）]\s*$/, '').replace(/Active buoy\s*:/i, 'Buoy :'); if (nt !== cb.textContent) cb.textContent = nt; } var sp = $('val-speed'); if (sp && /null|NaN|undefined/i.test(sp.textContent)) sp.textContent = '—'; } catch (e) {} }
  var mo = new MutationObserver(fixTexts), tries = 0;
  var iv = setInterval(function () { tries++; var ids = ['txt-current-buoy-display', 'txt-temp-in', 'txt-rh-in', 'txt-temp-out', 'val-speed']; if ($('val-speed') && $('txt-current-buoy-display')) { ids.forEach(function (i) { if ($(i)) mo.observe($(i), { childList: true, characterData: true, subtree: true }); }); clearInterval(iv); } else if (tries > 100) clearInterval(iv); }, 300);
  setInterval(upd, 600); upd();
})();
