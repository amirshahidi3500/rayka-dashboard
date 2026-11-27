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
  var last = {};
  function sync() {
    decorate();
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

  function boot() {
    fastWait();
    var tries = 0, iv = setInterval(function () {
      tries++;
      if ($('sec-recent-data') && $('robotPowerSwitch') && window.__esp) {
        mountTelem(); mountAnchor(); sync(); setInterval(sync, 250);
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
