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
