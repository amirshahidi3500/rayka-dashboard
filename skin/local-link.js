/* local-link.js — بلوک «لینک سرور محلی» با QR در تنظیمات بویه.
 * در برنامهٔ آفلاین (روی ESP32) و در برنامهٔ آنلاین هر دو کار می‌کند. نیاز: qr.js و local-config.js */
(function () {
  'use strict';
  var C = window.SAYRA_LOCAL || { ssid: 'SAYRA-Buoy', pass: '', host: 'sayra.local', ip: '192.168.4.1' };
  var L = {
    fa: { title: 'لینک سرور محلی (آفلاین)', hint: 'وای‌فای بویه را با پیامک زیر روشن کنید، به آن وصل شوید و در اپ «آفلاین ← نزدیک بویه» را بزنید.',
      wifi: 'اتصال به وای‌فای بویه', open: 'باز کردن داشبورد محلی', ssid: 'نام وای‌فای', pass: 'رمز', link: 'لینک', copy: 'کپی', copied: 'کپی شد',
      scanWifi: 'QR را با دوربین گوشی اسکن کنید تا به وای‌فای بویه وصل شوید', scanLink: 'پس از اتصال، این QR یا لینک را باز کنید',
      actTitle: 'روشن کردن وای‌فای بویه با پیامک', actHint: 'وای‌فای بویه فقط وقتی پیامک فعال‌ساز برسد روشن می‌شود. شمارهٔ سیم‌کارت بویه و کد فعال‌ساز را بنویسید:',
      sim: 'شمارهٔ سیم‌کارت بویه', code: 'کد فعال‌ساز', min: 'مدت روشن ماندن (دقیقه)', send: 'ارسال پیامک فعال‌سازی', off: 'پیامک خاموش‌کردن وای‌فای',
      needs: 'شماره و کد را وارد کنید', smsQr: 'یا این QR را با گوشی دیگری اسکن کنید تا پیامک آماده باز شود', same: 'بویه پس از دریافت پیامک جواب می‌دهد: وای‌فای روشن می‌شود و ظرف حدود ۳۰ ثانیه می‌توانید وصل شوید.' },
    en: { title: 'Local server link (offline)', hint: 'Turn the buoy Wi-Fi on with the SMS below, join it, then choose Offline > Near the buoy in the app.',
      wifi: 'Join the buoy Wi-Fi', open: 'Open the local dashboard', ssid: 'Wi-Fi name', pass: 'Password', link: 'Link', copy: 'Copy', copied: 'Copied',
      scanWifi: 'Scan with the phone camera to join the buoy Wi-Fi', scanLink: 'After joining, open this QR or link',
      actTitle: 'Turn on the buoy Wi-Fi by SMS', actHint: 'The buoy Wi-Fi starts only when the activation SMS arrives. Enter the buoy SIM number and the activation code:',
      sim: 'Buoy SIM number', code: 'Activation code', min: 'Stay on for (minutes)', send: 'Send activation SMS', off: 'SMS to turn Wi-Fi off',
      needs: 'Enter the number and the code', smsQr: 'or scan this QR with another phone to open the ready SMS', same: 'The buoy answers after the SMS: Wi-Fi turns on and you can join within about 30 seconds.' },
    ar: { title: 'رابط الخادم المحلي (دون اتصال)', hint: 'شغّل واي فاي العوامة بالرسالة أدناه، وتصل به، ثم اختر «دون اتصال ← قرب العوامة» في التطبيق.',
      wifi: 'الاتصال بواي فاي العوامة', open: 'فتح اللوحة المحلية', ssid: 'اسم الشبكة', pass: 'كلمة المرور', link: 'الرابط', copy: 'نسخ', copied: 'تم النسخ',
      scanWifi: 'امسح الرمز بكاميرا الهاتف للاتصال بواي فاي العوامة', scanLink: 'بعد الاتصال افتح هذا الرمز أو الرابط',
      actTitle: 'تشغيل واي فاي العوامة برسالة SMS', actHint: 'يعمل واي فاي العوامة فقط عند وصول رسالة التفعيل. أدخل رقم شريحة العوامة ورمز التفعيل:',
      sim: 'رقم شريحة العوامة', code: 'رمز التفعيل', min: 'مدة التشغيل (دقيقة)', send: 'إرسال رسالة التفعيل', off: 'رسالة إيقاف الواي فاي',
      needs: 'أدخل الرقم والرمز', smsQr: 'أو امسح الرمز بهاتف آخر لفتح الرسالة الجاهزة', same: 'ترد العوامة بعد الرسالة: يعمل الواي فاي ويمكنك الاتصال خلال نحو ٣٠ ثانية.' }
  };
  var CPY = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15"/></svg>';
  function lang() { try { return L[currentLang()] || L.fa; } catch (e) { return L.fa; } }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k) || ''; localStorage.setItem(k, v); } catch (e) { return ''; } }
  function qr(t, px) { try { return window.sayraQR(t, px); } catch (e) { return ''; } }

  var WIFI = 'WIFI:T:' + (C.pass ? 'WPA' : 'nopass') + ';S:' + C.ssid + ';' + (C.pass ? 'P:' + C.pass + ';' : '') + ';';
  var URL = 'http://' + C.ip + '/';
  var isLocal = false;                                   // داخل برنامهٔ ESP32 هستیم؟

  function full(text, cap) {
    var o = document.createElement('div'); o.className = 'sx-ll-full';
    o.innerHTML = '<div class="sx-ll-fbox"><div class="sx-ll-fcap"></div>' + qr(text, 600) + '<div class="sx-ll-fhint">✕</div></div>';
    o.querySelector('.sx-ll-fcap').textContent = cap || '';
    o.addEventListener('click', function () { o.remove(); });
    document.body.appendChild(o);
  }
  function smsHref(num, code, min) {
    var body = 'RAYKA:DASH,CODE=' + code + (min === 0 ? ',MIN=0' : ',MIN=' + min);
    return { href: 'sms:' + num + '?body=' + encodeURIComponent(body), body: body };
  }

  function build() {
    var t = lang(), box = document.createElement('div');
    box.className = 'sx-set-block'; box.id = 'sx-locallink';
    box.innerHTML =
      '<div class="sx-set-title"><i class="fa-solid fa-wifi text-info"></i><span>' + esc(t.title) + '</span></div>' +
      '<p class="text-muted small mb-2">' + esc(t.hint) + '</p>' +
      '<div class="sx-ll-grid">' +
        '<div class="sx-ll-card"><b>' + esc(t.wifi) + '</b><div class="sx-ll-qr">' + qr(WIFI, 150) + '</div>' +
          '<div class="sx-ll-row"><span>' + esc(t.ssid) + '</span><code dir="ltr">' + esc(C.ssid) + '</code></div>' +
          (C.pass ? '<div class="sx-ll-row"><span>' + esc(t.pass) + '</span><code dir="ltr">' + esc(C.pass) + '</code><button type="button" class="sx-ll-copy" title="' + esc(t.copy) + '" data-copy="' + esc(C.pass) + '">' + CPY + '</button></div>' : '') +
          '<div class="text-muted small">' + esc(t.scanWifi) + '</div></div>' +
      '</div>' +
      (isLocal ? '' :
      '<div class="sx-ll-act"><b>' + esc(t.actTitle) + '</b><p class="text-muted small mb-2">' + esc(t.actHint) + '</p>' +
        '<div class="sx-set-grid">' +
          '<div class="sx-set-field"><label>' + esc(t.sim) + '</label><input class="form-control form-control-sm" dir="ltr" inputmode="tel" id="sxllSim"></div>' +
          '<div class="sx-set-field"><label>' + esc(t.code) + '</label><input class="form-control form-control-sm" dir="ltr" id="sxllCode" autocomplete="off"></div>' +
          '<div class="sx-set-field"><label>' + esc(t.min) + '</label><input class="form-control form-control-sm" dir="ltr" inputmode="numeric" id="sxllMin" value="60"></div>' +
        '</div>' +
        '<div class="d-flex gap-2 flex-wrap mt-2"><a class="btn btn-sm btn-primary" id="sxllOn"><i class="fa-solid fa-tower-cell me-1"></i>' + esc(t.send) + '</a>' +
        '<a class="btn btn-sm btn-outline-danger" id="sxllOff">' + esc(t.off) + '</a></div>' +
        '<div class="text-muted small mt-2" id="sxllMsg">' + esc(t.same) + '</div>' +
        '<div class="sx-ll-qr mt-2" id="sxllQr" title="⤢"></div><div class="text-muted small">' + esc(t.smsQr) + '</div></div>');
    box.addEventListener('click', function (e) {
      var qb = e.target.closest('.sx-ll-qr');
      if (qb) { full(qb.getAttribute('data-full') === 'wifi' ? WIFI : (qb.getAttribute('data-full') === 'url' ? URL : qb.getAttribute('data-raw')), qb.getAttribute('data-cap') || qb.parentNode.querySelector('b').textContent); return; }
      var b = e.target.closest('.sx-ll-copy'); if (!b) return;
      var v = b.getAttribute('data-copy');
      try { navigator.clipboard.writeText(v); } catch (x) { var ta = document.createElement('textarea'); ta.value = v; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (y) {} ta.remove(); }
      b.classList.add('ok'); setTimeout(function () { b.classList.remove('ok'); }, 1200);
    });
    return box;
  }

  function wireSms(box) {
    var sim = box.querySelector('#sxllSim'), code = box.querySelector('#sxllCode'), min = box.querySelector('#sxllMin');
    if (!sim) return;
    sim.value = ls('sx_ll_sim'); code.value = ls('sx_ll_code');
    function upd() {
      var t = lang(), n = (sim.value || '').replace(/[^\d+]/g, ''), c = (code.value || '').trim(), m = Math.max(1, Math.min(1440, parseInt(min.value, 10) || 60));
      ls('sx_ll_sim', sim.value); ls('sx_ll_code', code.value);
      var on = box.querySelector('#sxllOn'), off = box.querySelector('#sxllOff'), q = box.querySelector('#sxllQr');
      if (!n || !c) { on.removeAttribute('href'); off.removeAttribute('href'); q.innerHTML = ''; box.querySelector('#sxllMsg').textContent = t.needs; return; }
      var a = smsHref(n, c, m), b = smsHref(n, c, 0);
      on.href = a.href; off.href = b.href; q.innerHTML = qr(a.href, 120); q.setAttribute('data-raw', a.href); q.setAttribute('data-cap', lang().actTitle);
      box.querySelector('#sxllMsg').textContent = t.same;
    }
    [sim, code, min].forEach(function (e) { e.addEventListener('input', upd); }); upd();
  }

  function mount() {
    var host = document.getElementById('sys-tab-general') || document.querySelector('#sec-settings .card');
    if (!host || document.getElementById('sx-locallink')) return;
    var box = build();
    box.classList.add('mb-4');
    host.appendChild(box);                                  // تنظیمات سیستم (نه تنظیمات بویه)
    wireSms(box);
  }
  var css = document.createElement('style');
  css.textContent =
    '.sx-ll-grid{display:grid;grid-template-columns:1fr;gap:8px;max-width:340px;margin-inline:auto}' +
    '.sx-ll-card{border:1px solid rgba(56,189,248,.28);background:linear-gradient(160deg,rgba(56,189,248,.08),rgba(15,23,42,.35));border-radius:14px;padding:8px 6px;display:flex;flex-direction:column;gap:5px;align-items:center;text-align:center;min-width:0}' +
    '.sx-ll-card>b{font-size:.74rem}.sx-ll-card .text-muted{font-size:.62rem!important;line-height:1.35}' +
    '.sx-ll-qr{background:#fff;border-radius:10px;padding:4px;line-height:0;display:inline-block;cursor:zoom-in;transition:transform .15s}.sx-ll-qr:hover{transform:scale(1.04)}.sx-ll-qr svg{width:100%;max-width:116px;height:auto}' +
    '.sx-ll-row{display:flex;align-items:center;gap:5px;flex-wrap:wrap;justify-content:center;font-size:.7rem;min-width:0;max-width:100%}.sx-ll-row code{background:rgba(148,163,184,.15);padding:1px 5px;border-radius:6px;word-break:break-all;font-size:.68rem}' +
    '.sx-ll-copy{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9px;border:1px solid rgba(148,163,184,.45);background:rgba(30,41,59,.9);color:#cbd5e1;padding:0;cursor:pointer;transition:.15s}.sx-ll-copy:hover{border-color:#38bdf8;color:#38bdf8}.sx-ll-copy.ok{background:#16a34a;border-color:#16a34a;color:#fff}' +
    '.sx-ll-full{position:fixed;inset:0;z-index:99999;background:rgba(2,6,23,.92);display:flex;align-items:center;justify-content:center;cursor:zoom-out;animation:sxllin .18s ease}@keyframes sxllin{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}' +
    '.sx-ll-fbox{background:#fff;border-radius:18px;padding:14px;width:min(92vw,88vh,560px);text-align:center;line-height:0}.sx-ll-fbox svg{width:100%;height:auto}.sx-ll-fcap{color:#0f172a;font-weight:700;font-size:1rem;line-height:1.6;margin-bottom:6px}.sx-ll-fhint{color:#64748b;font-size:1rem;line-height:1.6;margin-top:4px}' +
    '.sx-ll-act{margin-top:12px;border-top:1px solid rgba(148,163,184,.2);padding-top:10px}';
  document.head.appendChild(css);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
