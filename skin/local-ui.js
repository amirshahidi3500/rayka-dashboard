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
    var bv = parseFloat(String(($('val-bat') || {}).textContent || '').replace(/[^\d.]/g, ''));
    var bat = statusNow.core !== 'ok' ? statusNow.core : (bv > 0 ? 'ok' : 'bad');
    [['val-gsm-status', statusNow.gsm], ['val-gps-status', statusNow.gps], ['val-bat-status', bat]].forEach(function (x) {
      var e = $(x[0]); if (!e) return; var t = CT[x[1]] || CT.unk;
      if (e.textContent !== t[0]) e.textContent = t[0];
      if (e.style.color !== t[1]) e.style.color = t[1];
    });
  }
  setInterval(applyCards, 700);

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
    setTimeout(function () { el.classList.add('open'); chime(level); }, 520);
    try { if (navigator.vibrate) navigator.vibrate(level === 'crit' ? [180, 90, 180, 90, 320] : [120, 60, 120]); } catch (e) {}
    if (!opt.sticky) rec.timer = setTimeout(function () { closeToast(key); }, ((opt.dur || 14) + 0.9) * 1000);
  }
  window.__sxuNotify = notify;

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
