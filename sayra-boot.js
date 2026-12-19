/* SAYRA Chunked Boot & Lazy Asset Loader (<=38KB per HTTP request) */
(function (root) {
  'use strict';

  var MANIFEST = {
    v: '5.2.4fa99f78',
    libs: 21,
    app: 11,
    imu: 2,
    esp: 1,
    map: 17,
    jsqr: 10,
    xlsx: 30,
    font: 5
  };

  var cache = {};
  var readyPromises = {};
  var bootBarEl = null;

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function setBootStatus(msg, isError) {
    if (!bootBarEl) {
      bootBarEl = document.getElementById('sayraBootStatus');
      if (!bootBarEl && document.body) {
        bootBarEl = document.createElement('div');
        bootBarEl.id = 'sayraBootStatus';
        bootBarEl.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:9999;padding:8px 14px;border-radius:12px;font-size:12px;font-family:Tahoma,system-ui,sans-serif;direction:rtl;background:rgba(4,24,36,.92);color:#7ce7f5;border:1px solid rgba(56,217,245,.35);backdrop-filter:blur(10px);box-shadow:0 8px 24px rgba(0,0,0,.35);max-width:92vw;text-align:center;transition:opacity .25s';
        document.body.appendChild(bootBarEl);
      }
    }
    if (!bootBarEl) return;
    if (!msg) {
      bootBarEl.style.opacity = '0';
      setTimeout(function () { if (bootBarEl && bootBarEl.parentNode) bootBarEl.parentNode.removeChild(bootBarEl); }, 300);
      return;
    }
    bootBarEl.style.color = isError ? '#ff8b94' : '#7ce7f5';
    bootBarEl.style.borderColor = isError ? 'rgba(255,95,109,.45)' : 'rgba(56,217,245,.35)';
    bootBarEl.textContent = msg;
  }

  function fetchTextWithRetry(url, tries, timeoutMs) {
    var attempts = tries || 3;
    var limit = timeoutMs || 4500;
    var isOff = typeof navigator !== 'undefined' && navigator.onLine === false;
    function run(attempt) {
      var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, limit) : null;
      var opts = { credentials: 'same-origin', signal: ctrl ? ctrl.signal : undefined };
      if (isOff || attempt >= 1) opts.cache = 'force-cache';
      return fetch(url, opts).then(function (res) {
        if (timer) clearTimeout(timer);
        if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + url);
        return res.text();
      }).catch(function (err) {
        if (timer) clearTimeout(timer);
        if (attempt + 1 < attempts) {
          return new Promise(function (resolve) {
            setTimeout(resolve, isOff ? 60 : 200 * (attempt + 1));
          }).then(function () { return run(attempt + 1); });
        }
        throw err;
      });
    }
    return run(0);
  }

  function fetchChunksText(key, concurrency) {
    var count = MANIFEST[key];
    if (!count) return Promise.reject(new Error('Unknown bundle: ' + key));
    var out = new Array(count);
    var nextIdx = 0;
    var workers = [];
    var limit = Math.min(concurrency || 4, count);
    function worker() {
      if (nextIdx >= count) return Promise.resolve();
      var idx = nextIdx++;
      var url = 'chunks/' + key + '.' + pad2(idx) + '.txt?v=' + MANIFEST.v;
      return fetchTextWithRetry(url, 4, 8500).then(function (txt) {
        out[idx] = txt;
        return worker();
      });
    }
    for (var w = 0; w < limit; w++) workers.push(worker());
    return Promise.all(workers).then(function () { return out.join(''); });
  }

  function execScript(code, label) {
    var s = document.createElement('script');
    s.setAttribute('data-cfasync', 'false');
    s.textContent = code + '\n//# sourceURL=' + label;
    document.head.appendChild(s);
  }

  function loadFontBundle() {
    if (typeof FontFace !== 'function' || !document.fonts) return Promise.resolve();
    return fetchChunksText('font', 3).then(function (b64) {
      var bin = atob(b64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var face = new FontFace('Vazirmatn', bytes.buffer, { weight: '100 900', display: 'swap' });
      return face.load().then(function (loaded) {
        document.fonts.add(loaded);
      });
    });
  }

  root.__sayraEnsure = function (key) {
    if (key === 'jsqr' && typeof root.jsQR === 'function') return Promise.resolve();
    if (key === 'xlsx' && typeof root.XLSX !== 'undefined') return Promise.resolve();
    if (key === 'map' && typeof root.SAYRA_MAP !== 'undefined') return Promise.resolve();
    if (cache[key]) return cache[key];
    var p;
    if (key === 'font') {
      p = loadFontBundle().catch(function () {});
    } else if (key === 'map' || key === 'jsqr' || key === 'xlsx') {
      p = fetchChunksText(key, 4).then(function (code) {
        execScript(code, key + '.bundle.js');
      });
    } else {
      p = Promise.reject(new Error('Unsupported lazy bundle: ' + key));
    }
    cache[key] = p.catch(function (err) {
      delete cache[key];
      throw err;
    });
    return cache[key];
  };

  root.__sayraBoot = function () {
    if (readyPromises.boot) return readyPromises.boot;
    var showTimer = setTimeout(function () {
      setBootStatus('در حال بارگذاری سامانه سایرا...', false);
    }, 350);

    var pLibs = fetchChunksText('libs', 4);
    var pQr   = fetchTextWithRetry('skin/qr.js?v=' + MANIFEST.v, 3, 4500);
    var pImu  = fetchChunksText('imu', 2);
    var pSync = fetchTextWithRetry('sayra-sync.js?v=' + MANIFEST.v, 3, 4500);
    var pEsp  = fetchChunksText('esp', 1);
    var pApp  = fetchChunksText('app', 4);

    readyPromises.boot = Promise.all([pLibs, pQr, pImu, pSync, pEsp, pApp]).then(function (parts) {
      clearTimeout(showTimer);
      execScript(parts[0], 'libs.bundle.js');
      execScript(parts[1], 'skin/qr.js');
      execScript(parts[2], 'skin/imu-horizon.js');
      execScript(parts[3], 'sayra-sync.js');
      execScript(parts[4], 'skin/esp-backend.js');
      execScript(parts[5], 'sayra-app.js');
      root.__sayraReady = true;
      setBootStatus('', false);
      setTimeout(function () {
        root.__sayraEnsure('font');
        root.__sayraEnsure('map').catch(function () {});
      }, 250);
      setTimeout(function () {
        if (navigator.onLine !== false) {
          root.__sayraEnsure('jsqr').catch(function () {});
          root.__sayraEnsure('xlsx').catch(function () {});
        }
      }, 1800);
    }).catch(function (err) {
      clearTimeout(showTimer);
      setBootStatus('خطا در دریافت فایل‌های برنامه — صفحه را رفرش کنید (' + (err && err.message ? err.message : 'network') + ')', true);
      throw err;
    });
    return readyPromises.boot;
  };

  root.__sayraBoot();
})(window);
