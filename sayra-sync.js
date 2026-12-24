/* SAYRA Backend Sync, Telemetry, Offline SMS, Receiver Hotspot & Security Engine (v5.0) */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://gyjynftzwdcfjjgyuetr.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd5anluZnR6d2RjZmpqZ3l1ZXRyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkzNzgyODAsImV4cCI6MjEwNDk1NDI4MH0.OWZSraPCyxj_hs1ddaHP9RA9D9CppT8jnFcKNGUaio8';
  var VAPID_PUBLIC_KEY = 'BD2ceeGn4NSfkguiP1RjUASnl3IjqYGL-GJADw2Fb5H72-gU79ntbyMr1ytKGdQ-_6vUbpqsn6cbrcMBejskV0A';
  var IOS_SHORTCUT_URL = 'https://www.icloud.com/shortcuts/236fa3bf8cee4aaab1e27d4e4195ee7f';

  // Two-cell Li-ion marine buoy scale: 100% = 8.0V, 0% = 6.0V, warning zone = 5.8V..6.0V, ESP32 shuts off < 5.8V
  var BAT_EMPTY_V = 6.0;
  var BAT_FULL_V = 8.0;
  var BAT_WARN_V = 6.0;
  var BAT_CUTOFF_V = 5.8;
  var FUTURE_TOLERANCE_MS = 10 * 60 * 1000;

  var KEYS = {
    CACHE: 'sayra_offline_cache_v5',
    INBOX: 'rayka_web_inbox_v1',
    OUTBOX: 'rayka_web_outbox_v1',
    DIRTY: 'rayka_dirty_v2',
    CMD_Q: 'rayka_offline_cmds_v1',
    OFF_ACK: 'rayka_offline_ack_at',
    LOGIN_OFF: 'rayka_offline_login_v2',
    VAULT_HOSTS: 'sayra_vault_hosts_v1',
    GUEST_OFF: 'rayka_offline_guest_v1',
    RELAY_KEY: 'sayra_relay_key_v1',
    LOCAL_URL: 'rayka_local_server_url',
    SC_NAME: 'sayra_read_shortcut_name',
    SC_URL: 'sayra_shortcut_icloud_url',
    META_PFX: 'rayka_meta_'
  };

  var IDB_NAME = 'rayka-telemetry-cache';
  var IDB_STORE = 'telemetry';
  var IDB_KV = 'kv_mirror';
  var IDB_VKEYS = 'vault_keys';

  var sb = null;
  var supabaseReady = false;
  var realtimeChannel = null;
  var alertChannel = null;
  var cmdChannel = null;
  var hostChannel = null;
  var syncBusy = false;

  try {
    if (window.supabase && typeof window.supabase.createClient === 'function') {
      sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
      });
      supabaseReady = !!sb;
    }
  } catch (e) {
    console.warn('Supabase init failed:', e);
  }

  /* ---------------- Utilities ---------------- */
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function jsonParse(s, fb) { try { var x = JSON.parse(s); return x == null ? fb : x; } catch (e) { return fb; } }

  function normDigits(s) {
    return String(s == null ? '' : s)
      .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); })
      .replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); });
  }

  function cleanPhone(s) {
    var d = normDigits(s).replace(/[^\d+]/g, '');
    if (d.indexOf('+98') === 0) d = '0' + d.slice(3);
    else if (d.indexOf('0098') === 0) d = '0' + d.slice(4);
    else if (d.indexOf('98') === 0 && d.length >= 12) d = '0' + d.slice(2);
    return d;
  }

  function normPhone10(raw) {
    var d = normDigits(raw || '').replace(/\D/g, '');
    if (d.indexOf('98') === 0 && d.length > 10) d = '0' + d.slice(2);
    d = d.replace(/^0+/, '');
    return d.length > 10 ? d.slice(-10) : d;
  }

  function samePhone(a, b) {
    var na = normPhone10(a), nb = normPhone10(b);
    if (na && nb) return na === nb;
    var ca = cleanPhone(a), cb = cleanPhone(b);
    return !!(ca && cb && ca === cb);
  }

  function randomHex(n) {
    var a = new Uint8Array(n || 8);
    try { crypto.getRandomValues(a); } catch (e) { for (var i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256); }
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }

  function newSeq() {
    var chars = '0123456789ABCDEFGHJKMNPQRSTUVWXYZ';
    var a = new Uint8Array(5), out = '';
    try { crypto.getRandomValues(a); } catch (e) { for (var i = 0; i < 5; i++) a[i] = Math.floor(Math.random() * 256); }
    for (var j = 0; j < 5; j++) out += chars[a[j] % chars.length];
    return out;
  }

  function isIOS() {
    try {
      return /iP(hone|ad|od)/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    } catch (e) { return false; }
  }

  /* Pure-JS SHA-256 (works identically on HTTPS, HTTP local hotspot, and iOS PWA) */
  function sha256Hex(str) {
    var bytes = [], i, cp;
    var s = String(str == null ? '' : str);
    for (i = 0; i < s.length; i++) {
      cp = s.charCodeAt(i);
      if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < s.length) cp = ((cp - 0xd800) << 10) + (s.charCodeAt(++i) - 0xdc00) + 0x10000;
      if (cp < 0x80) bytes.push(cp);
      else if (cp < 0x800) bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
      else if (cp < 0x10000) bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      else bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    }
    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) bytes.push(0);
    var hi = Math.floor(bitLen / 4294967296), lo = bitLen >>> 0;
    bytes.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255, (lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);
    var K = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ];
    var H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    var w = new Array(64);
    for (var o = 0; o < bytes.length; o += 64) {
      var j;
      for (j = 0; j < 16; j++) w[j] = ((bytes[o+j*4]<<24)|(bytes[o+j*4+1]<<16)|(bytes[o+j*4+2]<<8)|bytes[o+j*4+3]) >>> 0;
      for (j = 16; j < 64; j++) {
        var x1 = w[j-15], x2 = w[j-2];
        var s0 = ((x1>>>7)|(x1<<25)) ^ ((x1>>>18)|(x1<<14)) ^ (x1>>>3);
        var s1 = ((x2>>>17)|(x2<<15)) ^ ((x2>>>19)|(x2<<13)) ^ (x2>>>10);
        w[j] = (w[j-16] + s0 + w[j-7] + s1) >>> 0;
      }
      var a=H[0],b=H[1],c=H[2],d=H[3],e=H[4],f=H[5],g=H[6],h=H[7];
      for (j = 0; j < 64; j++) {
        var S1 = ((e>>>6)|(e<<26)) ^ ((e>>>11)|(e<<21)) ^ ((e>>>25)|(e<<7));
        var ch = (e & f) ^ ((~e) & g);
        var t1 = (h + S1 + ch + K[j] + w[j]) >>> 0;
        var S0 = ((a>>>2)|(a<<30)) ^ ((a>>>13)|(a<<19)) ^ ((a>>>22)|(a<<10));
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) >>> 0;
        h=g; g=f; f=e; e=(d+t1)>>>0; d=c; c=b; b=a; a=(t1+t2)>>>0;
      }
      H[0]=(H[0]+a)>>>0; H[1]=(H[1]+b)>>>0; H[2]=(H[2]+c)>>>0; H[3]=(H[3]+d)>>>0;
      H[4]=(H[4]+e)>>>0; H[5]=(H[5]+f)>>>0; H[6]=(H[6]+g)>>>0; H[7]=(H[7]+h)>>>0;
    }
    return H.map(function (v) { return ('00000000' + v.toString(16)).slice(-8); }).join('');
  }

  /* ---------------- Battery Helpers (6.0V - 8.0V, 5.8-6.0V Alert, <5.8V Cutoff) ---------------- */
  function estimateSocFromVoltage(v) {
    if (v === null || v === undefined || !isFinite(Number(v)) || Number(v) <= 0) return null;
    var pct = ((Number(v) - BAT_EMPTY_V) / (BAT_FULL_V - BAT_EMPTY_V)) * 100;
    return Math.max(0, Math.min(100, Math.round(pct)));
  }

  function batAlertTier(v) {
    if (v === null || v === undefined || !isFinite(Number(v)) || Number(v) <= 0) return 'none';
    var n = Number(v);
    if (n < BAT_CUTOFF_V) return 'cutoff';
    if (n <= BAT_WARN_V) return 'low';
    return 'ok';
  }

  /* ---------------- Offline Host & Guest Login Cache + Cloud Health Probe ---------------- */
  function checkCloudReachable(timeoutMs) {
    if (navigator.onLine === false) return Promise.resolve(false);
    var ms = timeoutMs || 3500;
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, ms) : null;
    return fetch(SUPABASE_URL + '/auth/v1/health', {
      cache: 'no-store',
      headers: { apikey: SUPABASE_ANON_KEY },
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (r) {
      if (timer) clearTimeout(timer);
      return r.ok || r.status < 500;
    }).catch(function () {
      if (timer) clearTimeout(timer);
      return false;
    });
  }

  function idbKvSet(k, valStr) {
    return openTelemetryDB().then(function (db) {
      if (!db.objectStoreNames.contains(IDB_KV)) return;
      return new Promise(function (resolve) {
        var tx = db.transaction(IDB_KV, 'readwrite');
        tx.objectStore(IDB_KV).put({ k: k, v: String(valStr || '') });
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
    }).catch(function () {});
  }

  function idbKvGet(k) {
    return openTelemetryDB().then(function (db) {
      if (!db.objectStoreNames.contains(IDB_KV)) return null;
      return new Promise(function (resolve) {
        var req = db.transaction(IDB_KV, 'readonly').objectStore(IDB_KV).get(k);
        req.onsuccess = function () { resolve(req.result ? req.result.v : null); };
        req.onerror = function () { resolve(null); };
      });
    }).catch(function () { return null; });
  }

  function saveOfflineLogin(user, plainPassword, rememberCred) {
    if (!user || user.role !== 'host' || !user.email || !plainPassword) return;
    var em = String(user.email).trim().toLowerCase();
    var salt = randomHex(16);
    var hash = sha256Hex(salt + '|' + String(plainPassword));
    var raw = JSON.stringify({
      uid: user.uid,
      username: user.username || '',
      email: em,
      mobile: user.mobile || '',
      referralCode: user.referralCode || '',
      salt: salt,
      hash: hash,
      savedAt: Date.now()
    });
    lsSet(KEYS.LOGIN_OFF, raw);
    idbKvSet(KEYS.LOGIN_OFF, raw);
    try { if (window.RaykaNative && window.RaykaNative.fileSet) window.RaykaNative.fileSet('login.json', raw); } catch (e) {}

    if (rememberCred !== false) {
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) {}
      try {
        if (window.PasswordCredential && navigator.credentials && navigator.credentials.store) {
          navigator.credentials.store(new window.PasswordCredential({
            id: em,
            name: user.username || em,
            password: String(plainPassword)
          })).catch(function () {});
        }
      } catch (e) {}
      return saveHostVaultEntry(em, String(plainPassword), {
        username: user.username || '', uid: user.uid, mobile: user.mobile || '',
        referralCode: user.referralCode || '', salt: salt, hash: hash
      });
    }
    return Promise.resolve(false);
  }

  /* ---------------- WebCrypto AES-GCM Persistent Host Credential Vault (iPhone PWA + Web) ---------------- */
  function bytesToB64(u8) {
    var bin = '';
    for (var i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
    return btoa(bin);
  }
  function b64ToBytes(b64) {
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function bytesToB64u(u8) {
    return bytesToB64(u8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function uint8ToArrBuf(u8) { return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength); }
  function randBytes(n) {
    var a = new Uint8Array(n || 32);
    try { window.crypto.getRandomValues(a); } catch (e) {}
    return a;
  }
  function sha256Utf8Bytes(str) {
    var hex = sha256Hex(str), out = new Uint8Array(hex.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return out;
  }
  function getOrCreateVaultAesKey() {
    if (!window.crypto || !window.crypto.subtle) return Promise.resolve(null);
    return openTelemetryDB().then(function (db) {
      if (!db.objectStoreNames.contains(IDB_VKEYS)) return null;
      return new Promise(function (resolve) {
        var req = db.transaction(IDB_VKEYS, 'readonly').objectStore(IDB_VKEYS).get('host_aes_v1');
        req.onsuccess = function () { resolve(req.result ? req.result.key : null); };
        req.onerror = function () { resolve(null); };
      }).then(function (existing) {
        if (existing) return existing;
        return window.crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']).then(function (key) {
          return new Promise(function (resolve) {
            var tx = db.transaction(IDB_VKEYS, 'readwrite');
            tx.objectStore(IDB_VKEYS).put({ k: 'host_aes_v1', key: key });
            tx.oncomplete = function () { resolve(key); };
            tx.onerror = function () { resolve(key); };
          });
        });
      });
    }).catch(function () { return null; });
  }
  function readVaultList() {
    var list = jsonParse(lsGet(KEYS.VAULT_HOSTS), null);
    if (!Array.isArray(list) && window.RaykaNative && window.RaykaNative.fileGet) {
      try { list = jsonParse(window.RaykaNative.fileGet('credvault.json'), null); } catch (e) {}
    }
    return Array.isArray(list) ? list : [];
  }
  function writeVaultList(list) {
    var raw = JSON.stringify((list || []).slice(0, 6));
    lsSet(KEYS.VAULT_HOSTS, raw);
    idbKvSet(KEYS.VAULT_HOSTS, raw);
    try { if (window.RaykaNative && window.RaykaNative.fileSet) window.RaykaNative.fileSet('credvault.json', raw); } catch (e) {}
  }
  function saveHostVaultEntry(email, plainPass, meta) {
    var em = String(email || '').trim().toLowerCase();
    if (!em) return Promise.resolve(false);
    var m = typeof meta === 'string' ? { username: meta } : (meta || {});
    var existing = readVaultList().find(function (x) { return x && x.email === em; }) || {};
    var baseEntry = {
      email: em,
      username: m.username || existing.username || '',
      uid: m.uid || existing.uid || '',
      mobile: m.mobile || existing.mobile || '',
      referralCode: m.referralCode || existing.referralCode || '',
      salt: m.salt || existing.salt || '',
      hash: m.hash || existing.hash || '',
      webauthnId: m.webauthnId || existing.webauthnId || '',
      iv: existing.iv || '',
      ct: existing.ct || '',
      savedAt: Date.now()
    };
    var syncList = readVaultList().filter(function (x) { return x && x.email !== em; });
    syncList.unshift(baseEntry);
    writeVaultList(syncList);

    return getOrCreateVaultAesKey().then(function (aesKey) {
      if (!aesKey || !plainPass) return false;
      var iv = new Uint8Array(12);
      window.crypto.getRandomValues(iv);
      var pt = new TextEncoder().encode(String(plainPass));
      return window.crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, aesKey, pt).then(function (buf) {
        var encList = readVaultList().filter(function (x) { return x && x.email !== em; });
        encList.unshift(Object.assign({}, baseEntry, {
          iv: bytesToB64(iv),
          ct: bytesToB64(new Uint8Array(buf)),
          savedAt: Date.now()
        }));
        writeVaultList(encList);
        return true;
      });
    }).catch(function () { return false; });
  }
  function listSavedHostAccounts() {
    return readVaultList().filter(function (x) { return x && x.email; }).map(function (x) {
      return { email: x.email, username: x.username || '', hasPwd: !!(x.iv && x.ct), savedAt: x.savedAt || 0 };
    });
  }
  /* ---------------- Device Screen-Lock Verification (FaceID / TouchID / Android Keyguard / Biometrics) ---------------- */
  var androidBioWait = {};
  var androidBioSeq = 0;
  window.__raykaBioResult = function (reqId, ok, err) {
    var w = androidBioWait[reqId];
    if (!w) return;
    delete androidBioWait[reqId];
    clearTimeout(w.t);
    w.res({ ok: !!ok, reason: err || (ok ? 'ok' : 'cancelled') });
  };
  function authenticateAndroidDeviceLock(title, subtitle) {
    var N = window.RaykaNative;
    if (!N || typeof N.authenticateDevice !== 'function') return Promise.resolve(null);
    return new Promise(function (resolve) {
      var id = 'b' + (++androidBioSeq);
      androidBioWait[id] = {
        res: resolve,
        t: setTimeout(function () { delete androidBioWait[id]; resolve({ ok: false, reason: 'timeout' }); }, 65000)
      };
      try {
        N.authenticateDevice(id, String(title || 'SAYRA'), String(subtitle || ''));
      } catch (e) {
        delete androidBioWait[id];
        clearTimeout(androidBioWait[id] && androidBioWait[id].t);
        resolve({ ok: false, reason: 'bridge_error' });
      }
    });
  }

  function updateVaultWebauthnId(em, credId) {
    var list = readVaultList();
    var idx = list.findIndex(function (x) { return x && x.email === em; });
    if (idx < 0) return;
    list[idx] = Object.assign({}, list[idx], { webauthnId: credId || '' });
    writeVaultList(list);
  }

  function verifyDeviceLockForHost(email, item, labels) {
    labels = labels || {};
    if (window.RaykaNative && typeof window.RaykaNative.authenticateDevice === 'function') {
      return authenticateAndroidDeviceLock(labels.title || 'تأیید قفل گوشی · سایرا', labels.subtitle || email);
    }
    if (!window.isSecureContext || !window.PublicKeyCredential || !navigator.credentials || typeof navigator.credentials.get !== 'function') {
      return Promise.resolve({ ok: false, reason: 'unsupported' });
    }
    var rpId = location.hostname;
    if (!rpId) return Promise.resolve({ ok: false, reason: 'unsupported' });

    var tryEnroll = function () {
      return window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().then(function (avail) {
        if (!avail || typeof navigator.credentials.create !== 'function') {
          return { ok: false, reason: 'unsupported' };
        }
        return navigator.credentials.create({
          publicKey: {
            challenge: randBytes(32),
            rp: { name: 'SAYRA Marine Buoy Control', id: rpId },
            user: { id: sha256Utf8Bytes(email), name: email, displayName: (item && item.username) || email },
            pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
            authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' },
            timeout: 60000
          }
        }).then(function (cred) {
          if (!cred || !cred.rawId) return { ok: false, reason: 'cancelled' };
          updateVaultWebauthnId(email, bytesToB64u(new Uint8Array(cred.rawId)));
          return { ok: true, method: 'webauthn_enrolled' };
        }).catch(function (err) {
          var nm = String(err && err.name || '');
          return { ok: false, reason: (nm === 'NotAllowedError' || nm === 'AbortError') ? 'cancelled' : 'unsupported' };
        });
      }).catch(function () { return { ok: false, reason: 'unsupported' }; });
    };

    if (item && item.webauthnId) {
      return navigator.credentials.get({
        publicKey: {
          challenge: randBytes(32),
          rpId: rpId,
          allowCredentials: [{ id: b64ToBytes(item.webauthnId.replace(/-/g, '+').replace(/_/g, '/')), type: 'public-key', transports: ['internal'] }],
          userVerification: 'required',
          timeout: 60000
        }
      }).then(function (assertion) {
        return assertion ? { ok: true, method: 'webauthn_get' } : { ok: false, reason: 'cancelled' };
      }).catch(function (err) {
        var nm = String(err && err.name || '');
        if (nm === 'InvalidStateError' || nm === 'NotFoundError') {
          updateVaultWebauthnId(email, '');
          return tryEnroll();
        }
        return { ok: false, reason: (nm === 'NotAllowedError' || nm === 'AbortError') ? 'cancelled' : 'error' };
      });
    }
    return tryEnroll();
  }

  function unlockSavedHostPassword(email, labels) {
    var em = String(email || '').trim().toLowerCase();
    var item = readVaultList().find(function (x) { return x && x.email === em; });
    if (!item || !item.iv || !item.ct) return Promise.resolve({ ok: false, email: em, reason: 'not_found' });
    return verifyDeviceLockForHost(em, item, labels).then(function (v) {
      if (!v || !v.ok) return { ok: false, email: em, reason: (v && v.reason) || 'locked' };
      return getOrCreateVaultAesKey().then(function (aesKey) {
        if (!aesKey) return { ok: false, email: em, reason: 'no_key' };
        return window.crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(item.iv) }, aesKey, b64ToBytes(item.ct)).then(function (buf) {
          return { ok: true, email: em, password: new TextDecoder().decode(buf), username: item.username || '' };
        });
      });
    }).catch(function () { return { ok: false, email: em, reason: 'error' }; });
  }
  function removeSavedHostAccount(email) {
    var em = String(email || '').trim().toLowerCase();
    var list = readVaultList().filter(function (x) { return x && x.email !== em; });
    writeVaultList(list);
  }
  function getOfflineHost() {
    var rec = jsonParse(lsGet(KEYS.LOGIN_OFF), null);
    if ((!rec || !rec.uid) && window.RaykaNative && window.RaykaNative.fileGet) {
      try { rec = jsonParse(window.RaykaNative.fileGet('login.json'), null); } catch (e) {}
    }
    return (rec && rec.uid && rec.email) ? rec : null;
  }
  function getSavedGuestProfile() {
    var rec = jsonParse(lsGet(KEYS.GUEST_OFF), null);
    return (rec && rec.referralCode) ? rec : null;
  }
  function getOfflineGuest() {
    var rec = getSavedGuestProfile();
    if (!rec) return null;
    return {
      uid: rec.uid || rec.hostId || 'offline-guest',
      hostUid: rec.hostUid || rec.hostId || '',
      guestName: rec.guestName || 'Guest',
      hostMobile: rec.mobile || rec.hostMobile || '',
      referral: rec.referralCode || rec.referral || ''
    };
  }

  function tryOfflineLogin(email, plainPassword) {
    var em = String(email || '').trim().toLowerCase();
    var rec = jsonParse(lsGet(KEYS.LOGIN_OFF), null);
    if ((!rec || !rec.hash) && window.RaykaNative && window.RaykaNative.fileGet) {
      try { rec = jsonParse(window.RaykaNative.fileGet('login.json'), null); } catch (e) {}
    }
    var matched = (rec && rec.email === em && rec.salt && rec.hash) ? rec : readVaultList().find(function (x) {
      return x && x.email === em && x.salt && x.hash;
    });
    if (!matched) {
      var anyCached = (rec && rec.salt && rec.hash) || readVaultList().some(function (x) { return x && x.salt && x.hash; });
      return { ok: false, reason: anyCached ? 'bad_creds' : 'no_cache' };
    }
    if (sha256Hex(matched.salt + '|' + String(plainPassword || '')) !== matched.hash) return { ok: false, reason: 'bad_creds' };
    return {
      ok: true,
      user: {
        role: 'host',
        uid: matched.uid,
        username: matched.username,
        email: matched.email,
        mobile: matched.mobile,
        referralCode: matched.referralCode,
        offlineRestored: true
      }
    };
  }

  function saveOfflineGuest(hostMobile, referralCode, guestName, hostId) {
    var obj = (hostMobile && typeof hostMobile === 'object') ? hostMobile : {
      hostMobile: hostMobile, referral: referralCode, guestName: guestName, hostUid: hostId
    };
    var mob = cleanPhone(obj.mobile || obj.hostMobile || '');
    var ref = String(obj.referralCode || obj.referral || '').trim().toUpperCase();
    var gName = String(obj.guestName || 'Guest').trim() || 'Guest';
    var hUid = obj.hostUid || obj.hostId || '';
    var raw = JSON.stringify({
      uid: obj.uid || hUid || 'offline-guest',
      hostId: hUid,
      hostUid: hUid,
      mobile: mob,
      hostMobile: mob,
      referralCode: ref,
      referral: ref,
      guestName: gName,
      savedAt: Date.now()
    });
    lsSet(KEYS.GUEST_OFF, raw);
    idbKvSet(KEYS.GUEST_OFF, raw);
  }

  function tryOfflineGuest(hostMobile, referralCode, guestName) {
    var rec = jsonParse(lsGet(KEYS.GUEST_OFF), null);
    if (!rec || !rec.referralCode) return { ok: false };
    var mIn = normPhone10(hostMobile || ''), mSaved = normPhone10(rec.mobile || rec.hostMobile || '');
    var rIn = String(referralCode || '').trim().toUpperCase();
    if (mIn && mSaved && mIn !== mSaved) return { ok: false };
    if (!rIn || rec.referralCode !== rIn) return { ok: false };
    var gName = String(guestName || rec.guestName || 'Guest').trim();
    return {
      ok: true,
      user: {
        role: 'guest',
        uid: rec.uid || rec.hostId || 'offline-guest',
        hostUid: rec.hostUid || rec.hostId || '',
        username: gName,
        name: gName,
        mobile: rec.mobile || rec.hostMobile || '',
        referralCode: rec.referralCode,
        offlineRestored: true
      }
    };
  }

  function hydrateOfflineCachesFromIdb() {
    var keysToRestore = [KEYS.LOGIN_OFF, KEYS.VAULT_HOSTS, KEYS.GUEST_OFF, KEYS.CACHE, 'sx_sec_last'];
    return Promise.all(keysToRestore.map(function (k) {
      if (lsGet(k)) return Promise.resolve();
      return idbKvGet(k).then(function (v) { if (v) lsSet(k, v); });
    })).catch(function () {});
  }

  /* ---------------- IndexedDB Telemetry Cache ---------------- */
  function openTelemetryDB() {
    return new Promise(function (resolve, reject) {
      try {
        var req = indexedDB.open(IDB_NAME, 3);
        req.onupgradeneeded = function () {
          var db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            var st = db.createObjectStore(IDB_STORE, { keyPath: 'local_id', autoIncrement: true });
            st.createIndex('by_buoy', 'buoy_id');
            st.createIndex('by_synced', 'synced');
          }
          if (!db.objectStoreNames.contains(IDB_KV)) {
            db.createObjectStore(IDB_KV, { keyPath: 'k' });
          }
          if (!db.objectStoreNames.contains(IDB_VKEYS)) {
            db.createObjectStore(IDB_VKEYS, { keyPath: 'k' });
          }
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      } catch (e) { reject(e); }
    });
  }

  function encryptRecordPayload(aesKey, obj) {
    if (!aesKey || !window.crypto || !window.crypto.subtle) return Promise.resolve(null);
    var iv = randBytes(12);
    var pt = new TextEncoder().encode(JSON.stringify(obj));
    return window.crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, aesKey, pt).then(function (buf) {
      return { iv: bytesToB64(iv), ct: bytesToB64(new Uint8Array(buf)) };
    }).catch(function () { return null; });
  }

  function decryptRecordRow(aesKey, row) {
    if (!row) return Promise.resolve(null);
    if (!row.enc || !row.iv || !row.ct) return Promise.resolve(row);
    if (!aesKey || !window.crypto || !window.crypto.subtle) return Promise.resolve(null);
    return window.crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(row.iv) }, aesKey, b64ToBytes(row.ct)).then(function (buf) {
      var parsed = JSON.parse(new TextDecoder().decode(buf));
      return Object.assign({}, parsed, { local_id: row.local_id, synced: !!row.synced, cached_at: row.cached_at });
    }).catch(function () { return null; });
  }

  function buildIdbEntry(record, synced, encBox) {
    var ts = record.device_ts || record.created_at || new Date().toISOString();
    if (encBox && encBox.iv && encBox.ct) {
      return {
        buoy_id: record.buoy_id,
        device_ts: ts,
        synced: !!synced,
        cached_at: new Date().toISOString(),
        enc: 1,
        iv: encBox.iv,
        ct: encBox.ct
      };
    }
    return Object.assign({}, record, { device_ts: ts, synced: !!synced, cached_at: new Date().toISOString() });
  }

  function cacheTelemetryBatchLocally(records, synced) {
    var list = (Array.isArray(records) ? records : []).filter(function (r) { return r && r.buoy_id; });
    if (!list.length) return Promise.resolve();
    return getOrCreateVaultAesKey().then(function (aesKey) {
      return Promise.all(list.map(function (r) {
        return encryptRecordPayload(aesKey, r).then(function (encBox) {
          return { raw: r, entry: buildIdbEntry(r, synced, encBox) };
        });
      }));
    }).then(function (prepared) {
      return openTelemetryDB().then(function (db) {
        var byBuoy = {};
        prepared.forEach(function (it) {
          var bid = it.raw.buoy_id;
          if (!byBuoy[bid]) byBuoy[bid] = [];
          byBuoy[bid].push(it);
        });
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(IDB_STORE, 'readwrite');
          var st = tx.objectStore(IDB_STORE);
          var idx = st.index('by_buoy');
          Object.keys(byBuoy).forEach(function (bid) {
            var req = idx.getAll(bid);
            req.onsuccess = function () {
              var existingRows = req.result || [];
              var mapTs = {};
              existingRows.forEach(function (ex) { mapTs[String(ex.device_ts || '')] = ex; });
              byBuoy[bid].forEach(function (it) {
                var ts = String(it.entry.device_ts || '');
                var ex = mapTs[ts];
                if (ex) {
                  if (synced && !ex.synced) { ex.synced = true; st.put(ex); }
                } else {
                  mapTs[ts] = it.entry;
                  st.add(it.entry);
                }
              });
            };
          });
          tx.oncomplete = function () { resolve(); };
          tx.onerror = function () { reject(tx.error); };
        });
      });
    }).catch(function () {});
  }

  function cacheTelemetryLocally(record, synced) {
    if (!record || !record.buoy_id) return Promise.resolve();
    return cacheTelemetryBatchLocally([record], synced);
  }

  function getBuoyHistoryFromCache(buoyId, fromIso, toIso) {
    return Promise.all([openTelemetryDB(), getOrCreateVaultAesKey()]).then(function (res) {
      var db = res[0], aesKey = res[1];
      return new Promise(function (resolve, reject) {
        var req = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).index('by_buoy').getAll(buoyId);
        req.onsuccess = function () {
          var filtered = (req.result || []).filter(function (r) {
            var ts = r.device_ts || r.cached_at;
            if (fromIso && ts < fromIso) return false;
            if (toIso && ts > toIso) return false;
            return true;
          });
          Promise.all(filtered.map(function (r) { return decryptRecordRow(aesKey, r); })).then(function (dec) {
            var rows = dec.filter(Boolean);
            rows.sort(function (a, b) { return String(a.device_ts || a.cached_at).localeCompare(String(b.device_ts || b.cached_at)); });
            resolve(rows);
          });
        };
        req.onerror = function () { reject(req.error); };
      });
    }).catch(function () { return []; });
  }

  function getUnsyncedTelemetry() {
    return Promise.all([openTelemetryDB(), getOrCreateVaultAesKey()]).then(function (res) {
      var db = res[0], aesKey = res[1];
      return new Promise(function (resolve, reject) {
        var req = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).getAll();
        req.onsuccess = function () {
          var raw = (req.result || []).filter(function (r) { return !r.synced; });
          Promise.all(raw.map(function (r) { return decryptRecordRow(aesKey, r); })).then(function (dec) {
            resolve(dec.filter(Boolean));
          });
        };
        req.onerror = function () { reject(req.error); };
      });
    }).catch(function () { return []; });
  }

  function markTelemetrySynced(localId) {
    return openTelemetryDB().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(IDB_STORE, 'readwrite');
        var st = tx.objectStore(IDB_STORE);
        var gr = st.get(localId);
        gr.onsuccess = function () { if (gr.result) { gr.result.synced = true; st.put(gr.result); } resolve(); };
        gr.onerror = function () { resolve(); };
      });
    }).catch(function () {});
  }

  function purgeBuoyIdb(buoyId) {
    return openTelemetryDB().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(IDB_STORE, 'readwrite');
        var idx = tx.objectStore(IDB_STORE).index('by_buoy');
        var cr = idx.openCursor(IDBKeyRange.only(buoyId));
        cr.onsuccess = function () { var c = cr.result; if (c) { c.delete(); c.continue(); } };
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
    }).catch(function () {});
  }

  /* ---------------- SMS Parser (RAYKA / RAIKA) & ID Normalization ---------------- */
  function resolveBuoyId(rawId, fleet) {
    var clean = normDigits(String(rawId || '')).trim().toUpperCase().replace(/^RAIKA-/i, 'RAYKA-');
    if (!clean) return fleet && fleet[0] ? fleet[0].id : '';
    var list = Array.isArray(fleet) ? fleet : [];
    var exact = list.find(function (b) { return b && b.id && b.id.toUpperCase() === clean; });
    if (exact) return exact.id;
    var mFull = clean.match(/^RAYKA-(\d+)-([A-Z0-9]+)$/);
    if (mFull) {
      var fullHost = mFull[1], fullPart = mFull[2];
      var fullPartNum = /^\d+$/.test(fullPart) ? parseInt(fullPart, 10) : NaN;
      var sameHostMatch = list.find(function (b) {
        var up = b && b.id ? b.id.toUpperCase() : '';
        var bm = up.match(/^RAYKA-(\d+)-([A-Z0-9]+)$/);
        if (!bm || bm[1] !== fullHost) return false;
        if (bm[2] === fullPart) return true;
        return isFinite(fullPartNum) && /^\d+$/.test(bm[2]) && parseInt(bm[2], 10) === fullPartNum;
      });
      return sameHostMatch ? sameHostMatch.id : clean;
    }
    var suffix = clean.replace(/^RAYKA-/i, '');
    var sufNum = /^\d+$/.test(suffix) ? parseInt(suffix, 10) : NaN;
    var bySuffix = list.find(function (b) {
      var up = b && b.id ? b.id.toUpperCase() : '';
      if (!up) return false;
      if (up === 'RAYKA-' + suffix || up.endsWith('-' + suffix) || up.endsWith('-' + suffix.padStart(2, '0')) || up.endsWith('-' + suffix.padStart(3, '0'))) return true;
      if (b.part && b.part.toUpperCase() === suffix) return true;
      if (isFinite(sufNum)) {
        var tail = up.match(/-(\d+)$/);
        if (tail && parseInt(tail[1], 10) === sufNum) return true;
      }
      return false;
    });
    if (bySuffix) return bySuffix.id;
    return clean.indexOf('RAYKA-') === 0 ? clean : 'RAYKA-' + clean.padStart(2, '0');
  }

  function uploadBodyWithFullId(raw, fullId) {
    var s = String(raw || '').trim();
    if (!fullId) return s;
    if (/([,:;\s]ID=)[^,\s]+/i.test(s)) return s.replace(/([,:;\s]ID=)[^,\s]+/i, '$1' + fullId);
    return s;
  }

  function parseShortUtcTs(rawTs) {
    var d = normDigits(String(rawTs || '')).trim();
    if (!/^\d{10}$/.test(d) && !/^\d{12}$/.test(d)) return null;
    var sec = d.length === 12 ? parseInt(d.slice(10, 12), 10) : 0;
    var cand = Date.UTC(
      2000 + parseInt(d.slice(0, 2), 10),
      parseInt(d.slice(2, 4), 10) - 1,
      parseInt(d.slice(4, 6), 10),
      parseInt(d.slice(6, 8), 10),
      parseInt(d.slice(8, 10), 10),
      sec
    );
    return isNaN(cand) ? null : cand;
  }

  function cleanSmsVal(s) {
    return stripBidiMarks(String(s == null ? '' : s)).replace(/[,;\r\n=]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function fmtShortUtcTs12(ms) {
    var d = new Date(ms || Date.now());
    var p2 = function (n) { return String(n).padStart(2, '0'); };
    return String(d.getUTCFullYear()).slice(-2) + p2(d.getUTCMonth() + 1) + p2(d.getUTCDate()) + p2(d.getUTCHours()) + p2(d.getUTCMinutes()) + p2(d.getUTCSeconds());
  }

  function buildFleetSyncSms(op, buoy, nowMs) {
    var bid = buoy && buoy.id ? String(buoy.id).trim().toUpperCase() : '';
    if (!bid) return '';
    var t = nowMs || Date.now();
    var cleanOp = String(op || 'ADD').toUpperCase() === 'DEL' ? 'DEL' : 'ADD';
    var parts = ['RAYKA:FLEET', 'OP=' + cleanOp, 'ID=' + bid];
    if (cleanOp === 'ADD') {
      var nm = cleanSmsVal(buoy.name || '');
      var lc = cleanSmsVal(buoy.loc || '');
      var sim = cleanPhone(buoy.sim || '');
      var rels = Array.isArray(buoy.recipients) ? buoy.recipients.map(cleanPhone).filter(function (x) { return /^\+?\d{10,15}$/.test(x); }) : [];
      if (nm) parts.push('NAME=' + nm);
      if (lc) parts.push('LOC=' + lc);
      if (sim) parts.push('SIM=' + sim);
      if (rels.length) parts.push('REL=' + rels.join(';'));
    }
    parts.push('TS=' + fmtShortUtcTs12(t));
    parts.push('TSMS=' + Math.round(t));
    return parts.join(',');
  }

  function stripBidiMarks(raw) {
    return String(raw || '').replace(/[\uFEFF\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '').trim();
  }

  function parseRaykaSms(raw, fleet, receivedAtMs) {
    if (!raw || typeof raw !== 'string') return null;
    var cleaned = stripBidiMarks(raw);
    var mStart = cleaned.match(/RA[IY]KA:/i);
    var trimmed = mStart ? cleaned.slice(mStart.index).trim() : '';
    if (!trimmed || !/^RA[IY]KA:/i.test(trimmed)) return null;
    var body = trimmed.replace(/^RA[IY]KA:/i, '');
    var parts = body.split(',');
    var verb = String(parts[0] || '').trim().toUpperCase();
    var isCmdVerb = (verb === 'SET' || verb === 'PAIR' || verb === 'DASH' || verb === 'WIFI');
    var kv = {};
    parts.forEach(function (part) {
      var i = part.indexOf('=');
      if (i === -1) return;
      kv[part.slice(0, i).trim().toUpperCase()] = part.slice(i + 1).trim();
    });
    if (isCmdVerb && !kv.ACK && !kv.NACK && !kv.PAIR && !kv.DASH) return null;

    var num = function (s) {
      if (s === undefined || s === '') return null;
      var v = parseFloat(normDigits(String(s)).replace(/[^\d.\-]/g, ''));
      return isFinite(v) ? v : null;
    };
    var boolFlag = function (s) {
      if (s === undefined || s === null || s === '') return null;
      var v = normDigits(String(s)).trim().toLowerCase();
      if (v === '1' || v === 'true') return true;
      if (v === '0' || v === 'false') return false;
      return null;
    };

    var rxMs = receivedAtMs || Date.now();
    var tsMs = rxMs;
    if (kv.TSMS) {
      var candMs = num(kv.TSMS);
      if (candMs !== null && candMs > 1700000000000 && candMs <= rxMs + FUTURE_TOLERANCE_MS) tsMs = Math.round(candMs);
    } else if (kv.TS) {
      var cand = parseShortUtcTs(kv.TS);
      if (cand !== null && cand <= rxMs + FUTURE_TOLERANCE_MS) tsMs = cand;
    }

    var isFleetVerb = (verb === 'FLEET');
    var fleetOpRaw = isFleetVerb ? String(kv.OP || '').trim().toUpperCase() : '';
    var fleetOp = (fleetOpRaw === 'DEL' || fleetOpRaw === 'DELETE' || fleetOpRaw === 'REMOVE') ? 'DEL' : ((fleetOpRaw === 'ADD' || fleetOpRaw === 'UPSERT') ? 'ADD' : '');
    var resolvedId = resolveBuoyId(kv.ID, fleet);
    var relField = kv.REL !== undefined ? kv.REL : kv.RELAYS;
    var fleetRel = isFleetVerb && relField !== undefined ? String(relField).split(';').map(function (x) {
      return cleanPhone(x);
    }).filter(function (x) { return /^\+?\d{10,15}$/.test(x); }) : null;
    var fleetBuoy = (isFleetVerb && fleetOp && resolvedId) ? {
      id: resolvedId,
      op: fleetOp,
      name: kv.NAME ? String(kv.NAME).trim() : '',
      loc: kv.LOC ? String(kv.LOC).trim() : '',
      sim: kv.SIM ? cleanPhone(kv.SIM) : '',
      recipients: fleetRel,
      tsMs: tsMs
    } : null;

    var lat = num(kv.LAT), lon = num(kv.LON), bat = num(kv.BAT !== undefined ? kv.BAT : kv.VBAT);
    var roll = num(kv.ROLL !== undefined ? kv.ROLL : (kv.ROL !== undefined ? kv.ROL : kv.R));
    var pitch = num(kv.PITCH !== undefined ? kv.PITCH : (kv.PIT !== undefined ? kv.PIT : kv.P));
    var yaw = num(kv.YAW !== undefined ? kv.YAW : (kv.HDG !== undefined ? kv.HDG : kv.HEADING));
    if (kv.ATT && (roll === null || pitch === null || yaw === null)) {
      var attParts = String(kv.ATT).split(/[\/;|]/);
      if (roll === null && attParts[0] !== undefined) roll = num(attParts[0]);
      if (pitch === null && attParts[1] !== undefined) pitch = num(attParts[1]);
      if (yaw === null && attParts[2] !== undefined) yaw = num(attParts[2]);
    }
    var tempIn = num(kv.TEMP_IN !== undefined ? kv.TEMP_IN : (kv.TEMP_INT !== undefined ? kv.TEMP_INT : (kv.TEMPIN !== undefined ? kv.TEMPIN : kv.TIN)));
    var tempExt = num(kv.TEMP_EXT !== undefined ? kv.TEMP_EXT : kv.TOUT);
    var humInt = num(kv.HUM_INT !== undefined ? kv.HUM_INT : kv.RH);
    var solarV = num(kv.SOLAR);
    var currMa = num(kv.CURR);
    var leakVal = boolFlag(kv.LEAK);
    var rssiVal = num(kv.RSSI);
    var sat = kv.SAT !== undefined ? num(kv.SAT) : (kv.SATS !== undefined ? num(kv.SATS) : (kv.NSAT !== undefined ? num(kv.NSAT) : null));
    var ack = (kv.ACK || '').trim().toUpperCase();
    var nack = (kv.NACK || '').trim().toUpperCase();
    var pair = (kv.PAIR || '').trim().toUpperCase();
    var dash = (kv.DASH || '').trim().toUpperCase();
    var alert = (kv.ALERT || '').trim().toUpperCase();
    var sts = kv.STS === '1';

    var hasSensorReading = !isFleetVerb && (
      lat !== null || bat !== null || tempExt !== null || tempIn !== null ||
      humInt !== null || solarV !== null || currMa !== null || leakVal !== null ||
      roll !== null || pitch !== null || yaw !== null
    );
    var isSyncOnly = (!isFleetVerb && sts && !hasSensorReading);
    var hasTelemetry = (!isFleetVerb && (hasSensorReading || rssiVal !== null));

    var wifiFlag = boolFlag(kv.WIFI);
    if (dash === 'ON') wifiFlag = true;
    else if (dash === 'OFF') wifiFlag = false;

    var hasStateKv = !isFleetVerb && (
      sts || wifiFlag !== null || kv.DISP !== undefined || kv.SKT !== undefined ||
      kv.ROBOT !== undefined || kv.MISSION !== undefined || kv.MON !== undefined || kv.OP !== undefined ||
      kv.FANM !== undefined || kv.FAN !== undefined || kv.CYC !== undefined ||
      kv.NEXT !== undefined || kv.START !== undefined || kv.END !== undefined ||
      kv.RELAYS !== undefined || kv.INT !== undefined || kv.INTERVAL !== undefined
    );

    var nextSec = num(kv.NEXT);
    var nextSendMs = (nextSec !== null && nextSec > 1700000000) ? Math.round(nextSec) * 1000 : null;

    var metaPatch = {};
    if (hasTelemetry || alert || dash === 'ON' || dash === 'OFF' || (!isCmdVerb && hasStateKv)) {
      var dispFlag = boolFlag(kv.DISP);
      var sktFlag = boolFlag(kv.SKT);
      var robotFlag = boolFlag(kv.ROBOT);
      var misFlag = boolFlag(kv.MISSION !== undefined ? kv.MISSION : kv.MON);
      var intNum = num(kv.INT !== undefined ? kv.INT : kv.INTERVAL);
      if (dispFlag !== null) metaPatch.display = dispFlag;
      if (sktFlag !== null) metaPatch.rs485 = sktFlag;
      if (robotFlag !== null) metaPatch.robot = robotFlag;
      if (wifiFlag !== null) {
        metaPatch.wifi = wifiFlag;
        metaPatch.wifiOn = wifiFlag;
      }
      if (misFlag !== null) metaPatch.missionOn = misFlag;
      if (kv.START) {
        var msS = parseShortUtcTs(kv.START);
        if (msS !== null) metaPatch.missionStart = new Date(msS).toISOString();
      }
      if (kv.END) {
        var msE = parseShortUtcTs(kv.END);
        if (msE !== null) metaPatch.missionEnd = new Date(msE).toISOString();
      }
      if (intNum !== null && intNum >= 30 && intNum <= 604800) metaPatch.intervalSeconds = Math.round(intNum);
      if (kv.OP !== undefined) metaPatch.powerOn = normDigits(String(kv.OP)).trim() !== '0';
      var cycNum = num(kv.CYC !== undefined ? kv.CYC : kv.CYCLES);
      if (cycNum !== null && cycNum >= 0) metaPatch.batCycles = Math.round(cycNum);
      if (nextSendMs !== null) {
        metaPatch.nextSendMs = nextSendMs;
        metaPatch.nextSendAt = new Date(nextSendMs).toISOString();
      }
      if (hasSensorReading && !alert && !sts) {
        metaPatch.lastSentMs = tsMs;
        metaPatch.lastSentAt = new Date(tsMs).toISOString();
      }
      if (kv.RELAYS) {
        var relList = String(kv.RELAYS).split(';').map(function (x) {
          return normDigits(String(x)).replace(/[^\d+]/g, '');
        }).filter(function (x) { return /^\+?\d{10,15}$/.test(x); });
        if (relList.length) {
          metaPatch.recipients = relList;
          metaPatch.mainIdx = 0;
          metaPatch.relayPhone = relList[0];
        }
      }
      var fanPatch = {};
      if (kv.FAN !== undefined) {
        var fp = String(kv.FAN).split(':');
        if (fp[0] !== undefined && num(fp[0]) !== null) fanPatch.m = Math.round(num(fp[0]));
        if (fp[1] !== undefined && num(fp[1]) !== null) fanPatch.a = Math.round(num(fp[1]));
        if (fp[2] !== undefined && num(fp[2]) !== null) fanPatch.p = Math.round(num(fp[2]));
        if (fp[3] !== undefined && num(fp[3]) !== null) fanPatch.l = Math.round(num(fp[3]));
        if (fp[4] !== undefined && num(fp[4]) !== null) fanPatch.on = Math.round(num(fp[4]));
      }
      if (kv.FANM !== undefined && num(kv.FANM) !== null) fanPatch.m = Math.round(num(kv.FANM));
      if (kv.FANA !== undefined && num(kv.FANA) !== null) fanPatch.a = Math.round(num(kv.FANA));
      if (kv.FANP !== undefined && num(kv.FANP) !== null) fanPatch.p = Math.round(num(kv.FANP));
      if (kv.FANL !== undefined && num(kv.FANL) !== null) fanPatch.l = Math.round(num(kv.FANL));
      if (kv.FANON !== undefined && num(kv.FANON) !== null) fanPatch.on = Math.round(num(kv.FANON));
      if (Object.keys(fanPatch).length) metaPatch.fan = fanPatch;
    }

    var telemetry = hasTelemetry ? {
      buoy_id: resolvedId,
      lat: lat,
      lon: lon,
      alt: num(kv.ALT),
      battery_voltage: bat,
      solar_voltage: solarV,
      current_ma: currMa,
      temp_ext: tempExt,
      temp_in: tempIn,
      hum_int: humInt,
      leak: leakVal,
      skt: kv.SKT !== undefined ? parseInt(normDigits(kv.SKT), 10) : null,
      op: kv.OP !== undefined ? parseInt(normDigits(kv.OP), 10) : null,
      gps_fix: kv.GPS_FIX || null,
      sat: sat,
      rssi: rssiVal,
      roll: roll,
      pitch: pitch,
      yaw: yaw,
      device_ts: new Date(tsMs).toISOString(),
      raw_sms: uploadBodyWithFullId(trimmed, resolvedId),
      source: 'pwa_sms',
      next_send_ms: nextSendMs,
      _isSyncOnly: isSyncOnly
    } : null;

    var alerts = [];
    if (alert === 'LEAK' || (telemetry && telemetry.leak === true)) alerts.push('leak');
    if (['BATT', 'BATTERY', 'LOWBAT', 'LOW_BAT'].indexOf(alert) >= 0 || (bat !== null && bat > 0 && bat <= BAT_WARN_V)) alerts.push('battery');

    return {
      raw: trimmed,
      uploadBody: uploadBodyWithFullId(trimmed, resolvedId),
      buoyId: resolvedId,
      ack: ack,
      nack: nack,
      pair: pair,
      dash: dash,
      sts: sts,
      alert: alert,
      alerts: alerts,
      batTier: batAlertTier(bat),
      tsMs: tsMs,
      nextSendMs: nextSendMs,
      fleetOp: fleetOp,
      fleetBuoy: fleetBuoy,
      telemetry: telemetry,
      metaPatch: metaPatch
    };
  }

  function parseSetCommandPatch(cmdText) {
    var cleaned = stripBidiMarks(cmdText);
    var mStart = cleaned.match(/RA[IY]KA:/i);
    var trimmed = mStart ? cleaned.slice(mStart.index).trim() : '';
    var mp = {};
    if (!trimmed) return mp;
    var parts = trimmed.replace(/^RA[IY]KA:/i, '').split(',');
    var verb = String(parts[0] || '').trim().toUpperCase();
    var kv = {};
    var pos = [];
    parts.forEach(function (part, idx) {
      var eq = part.indexOf('=');
      if (eq === -1) {
        if (idx > 0 && part.trim()) pos.push(part.trim());
        return;
      }
      kv[part.slice(0, eq).trim().toUpperCase()] = part.slice(eq + 1).trim();
    });
    var num = function (s) {
      if (s === undefined || s === '') return null;
      var v = parseFloat(normDigits(String(s)).replace(/[^\d.\-]/g, ''));
      return isFinite(v) ? v : null;
    };
    var boolFlag = function (s) {
      if (s === undefined || s === null || s === '') return null;
      var v = normDigits(String(s)).trim().toLowerCase();
      if (v === '1' || v === 'true') return true;
      if (v === '0' || v === 'false') return false;
      return null;
    };

    if (verb === 'WIFI') {
      var act = String(pos[0] || '').trim().toUpperCase();
      if (act === 'ON') { mp.wifi = true; mp.wifiOn = true; }
      else if (act === 'OFF') { mp.wifi = false; mp.wifiOn = false; }
    } else if (verb === 'DASH') {
      var dMin = num(kv.MIN);
      var dashOn = (dMin === null || dMin > 0);
      mp.wifi = dashOn;
      mp.wifiOn = dashOn;
    }

    var wifiV = boolFlag(kv.WIFI);
    if (wifiV !== null) { mp.wifi = wifiV; mp.wifiOn = wifiV; }
    var dispV = boolFlag(kv.DISP);
    if (dispV !== null) mp.display = dispV;
    var sktV = boolFlag(kv.SKT);
    if (sktV !== null) mp.rs485 = sktV;
    var robotV = boolFlag(kv.ROBOT);
    if (robotV !== null) mp.robot = robotV;
    var misV = boolFlag(kv.MISSION);
    if (misV !== null) mp.missionOn = misV;

    var stMs = kv.START ? parseShortUtcTs(kv.START) : null;
    if (stMs !== null) mp.missionStart = new Date(stMs).toISOString();
    var enMs = kv.END ? parseShortUtcTs(kv.END) : null;
    if (enMs !== null) mp.missionEnd = new Date(enMs).toISOString();

    var iv = num(kv.INT !== undefined ? kv.INT : kv.INTERVAL);
    if (iv !== null && iv >= 30 && iv <= 604800) mp.intervalSeconds = Math.round(iv);

    var cyc = num(kv.CYC !== undefined ? kv.CYC : kv.CYCLES);
    if (cyc !== null && cyc >= 0) mp.batCycles = Math.round(cyc);

    if (kv.RELAYS) {
      var rels = String(kv.RELAYS).split(';').map(function (s) { return cleanPhone(s); }).filter(function (s) { return /^\+?\d{10,15}$/.test(s); });
      if (rels.length) {
        mp.recipients = rels;
        mp.mainIdx = 0;
        mp.relayPhone = rels[0];
      }
    }

    var fanObj = {};
    if (kv.FAN) {
      var fp = String(kv.FAN).split(':');
      if (fp[0] !== undefined && num(fp[0]) !== null) fanObj.m = Math.round(num(fp[0]));
      if (fp[1] !== undefined && num(fp[1]) !== null) fanObj.a = Math.round(num(fp[1]));
      if (fp[2] !== undefined && num(fp[2]) !== null) fanObj.p = Math.round(num(fp[2]));
      if (fp[3] !== undefined && num(fp[3]) !== null) fanObj.l = Math.round(num(fp[3]));
      if (fp[4] !== undefined && num(fp[4]) !== null) fanObj.on = Math.round(num(fp[4]));
    }
    if (kv.FANM !== undefined && num(kv.FANM) !== null) fanObj.m = Math.round(num(kv.FANM));
    if (kv.FANA !== undefined && num(kv.FANA) !== null) fanObj.a = Math.round(num(kv.FANA));
    if (kv.FANP !== undefined && num(kv.FANP) !== null) fanObj.p = Math.round(num(kv.FANP));
    if (kv.FANL !== undefined && num(kv.FANL) !== null) fanObj.l = Math.round(num(kv.FANL));
    if (kv.FANON !== undefined && num(kv.FANON) !== null) fanObj.on = Math.round(num(kv.FANON));
    if (Object.keys(fanObj).length) mp.fan = fanObj;

    return mp;
  }

  /* ---------------- SMS Inbox / Outbox Persistence & Upload ---------------- */
  function getInbox() { return jsonParse(lsGet(KEYS.INBOX), []); }
  function saveInbox(arr) { lsSet(KEYS.INBOX, JSON.stringify((arr || []).slice(0, 1000))); }
  function getOutbox() { return jsonParse(lsGet(KEYS.OUTBOX), []); }
  function saveOutbox(arr) { lsSet(KEYS.OUTBOX, JSON.stringify((arr || []).slice(0, 300))); }

  function addOutboxRecord(rec) {
    var list = getOutbox();
    list.unshift(Object.assign({ ts: Date.now(), status: 'wait' }, rec));
    saveOutbox(list);
    return list;
  }

  function updateOutboxAck(seq, ok, buoyId) {
    var s = String(seq || '').trim().toUpperCase();
    if (!s) return;
    var list = getOutbox(), changed = false;
    list.forEach(function (item) {
      var iSeq = String(item.seq || '').trim().toUpperCase();
      var aSeq = String(item.altSeq || '').trim().toUpperCase();
      if ((iSeq === s || aSeq === s) && (!buoyId || !item.buoyId || item.buoyId === buoyId)) {
        item.status = ok ? 'acked' : 'rejected';
        changed = true;
      }
    });
    if (changed) saveOutbox(list);
  }

  function getRelayKeyCached() { return lsGet(KEYS.RELAY_KEY) || ''; }
  function setRelayKeyCached(k) { if (k) lsSet(KEYS.RELAY_KEY, k); }

  function postSmsToIngest(smsBody, sender, explicitKey) {
    var key = explicitKey || getRelayKeyCached();
    if (!key) return Promise.resolve({ ok: false, reason: 'no_relay_key' });
    return fetch(SUPABASE_URL + '/functions/v1/ingest-buoy-sms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Relay-Key': key },
      body: JSON.stringify({ sms: smsBody, sender: sender || '' })
    }).then(function (r) {
      return { ok: r.ok || r.status === 202, fatal: r.status === 400 || r.status === 401, status: r.status };
    }).catch(function (e) {
      return { ok: false, network: true, error: String(e && e.message || e) };
    });
  }

  /* ---------------- Snapshot Cache (Instant Boot + Offline Persistence) ---------------- */
  function saveOfflineSnapshot(snapshot) {
    if (!snapshot) return;
    var raw = JSON.stringify(Object.assign({}, snapshot, { savedAt: Date.now() }));
    lsSet(KEYS.CACHE, raw);
    idbKvSet(KEYS.CACHE, raw);
  }
  function loadOfflineSnapshot() {
    return jsonParse(lsGet(KEYS.CACHE), { buoys: [], alerts: [], guests: [], savedAt: 0 });
  }

  /* ---------------- Offline Command / Op Queue ---------------- */
  function getOfflineCmdQueue() { return jsonParse(lsGet(KEYS.CMD_Q), []); }
  function saveOfflineCmdQueue(q) { lsSet(KEYS.CMD_Q, JSON.stringify((q || []).slice(0, 100))); }
  function enqueueOfflineCommand(op) {
    var q = getOfflineCmdQueue();
    q.push(Object.assign({ qid: randomHex(8), createdAt: Date.now() }, op));
    saveOfflineCmdQueue(q);
    return q.length;
  }
  function flushOfflineCommands() {
    if (!sb || !supabaseReady || navigator.onLine === false) return Promise.resolve({ flushed: 0 });
    var q = getOfflineCmdQueue();
    if (!q.length) return Promise.resolve({ flushed: 0 });
    var rem = [], flushed = 0, i = 0;
    function step() {
      if (i >= q.length) {
        saveOfflineCmdQueue(rem);
        return Promise.resolve({ flushed: flushed });
      }
      var item = q[i++];
      if (item.opType === 'create_buoy' && item.rpcParams) {
        return Promise.resolve(sb.rpc('create_buoy', item.rpcParams)).then(function (r) {
          if (!r.error) flushed++;
          else rem.push(item);
          return step();
        }).catch(function () { rem.push(item); return step(); });
      }
      if (item.opType === 'delete_buoy' && item.id) {
        return Promise.resolve(sb.rpc('delete_buoy', { p_id: item.id })).then(function (r) {
          if (!r.error) flushed++;
          else rem.push(item);
          return step();
        }).catch(function () { rem.push(item); return step(); });
      }
      if (item.opType === 'buoy_command' && item.body) {
        return Promise.resolve(sb.functions.invoke('buoy-command', { body: item.body })).then(function (r) {
          if (!r.error) flushed++;
          else rem.push(item);
          return step();
        }).catch(function () { rem.push(item); return step(); });
      }
      flushed++;
      return step();
    }
    return step();
  }

  /* ---------------- Bidirectional Dirty Queue (Last-Write-Wins) ---------------- */
  function getDirtyMap() { return jsonParse(lsGet(KEYS.DIRTY), {}); }
  function saveDirtyMap(m) { lsSet(KEYS.DIRTY, JSON.stringify(m || {})); }

  function markBuoyDirty(buoyId, colPatch, metaPatch) {
    if (!buoyId) return;
    var map = getDirtyMap();
    var prev = map[buoyId] || { col: {}, meta: {}, updatedAt: 0 };
    var now = Date.now();
    map[buoyId] = {
      col: Object.assign({}, prev.col || {}, colPatch || {}),
      meta: Object.assign({}, prev.meta || {}, metaPatch || {}, { _metaTs: now }),
      updatedAt: now
    };
    saveDirtyMap(map);
  }

  function markOfflineAck() { lsSet(KEYS.OFF_ACK, String(Date.now())); }

  function pushDirtyToServer() {
    if (!sb || !supabaseReady || navigator.onLine === false) return Promise.resolve({ pushed: 0 });
    var map = getDirtyMap();
    var ids = Object.keys(map);
    if (!ids.length) return Promise.resolve({ pushed: 0 });

    return Promise.all(ids.map(function (bid) {
      var entry = map[bid];
      if (!entry) return Promise.resolve();
      return sb.from('buoys').select('id, name, location_name, meta').eq('id', bid).maybeSingle()
        .then(function (res) {
          if (res.error || !res.data) {
            if (res.error && res.error.code === 'PGRST116') delete map[bid];
            return;
          }
          var sRow = res.data;
          var sMeta = (sRow.meta && typeof sRow.meta === 'object') ? sRow.meta : {};
          var sTs = Number(sMeta._metaTs || (sMeta.updatedAt ? Date.parse(sMeta.updatedAt) : 0) || 0);
          // Last-Write-Wins: push local edits only if local timestamp >= server timestamp
          if (sTs > (entry.updatedAt || 0) + 1500) {
            delete map[bid];
            return;
          }
          var mergedMeta = Object.assign({}, sMeta, entry.meta || {}, { _metaTs: entry.updatedAt });
          var upd = Object.assign({}, entry.col || {}, { meta: mergedMeta });
          return sb.from('buoys').update(upd).eq('id', bid).then(function (ur) {
            if (!ur.error) delete map[bid];
          });
        })
        .catch(function () {});
    })).then(function () {
      saveDirtyMap(map);
      return { remaining: Object.keys(map).length };
    });
  }

  function ensureRelayKey(role) {
    if (role !== 'host' || !sb || !supabaseReady || navigator.onLine === false) return Promise.resolve(getRelayKeyCached());
    return sb.rpc('get_my_relay_key').then(function (r) {
      if (r && !r.error && typeof r.data === 'string' && r.data) {
        setRelayKeyCached(r.data);
        return r.data;
      }
      return getRelayKeyCached();
    }).catch(function () { return getRelayKeyCached(); });
  }

  function flushOfflineAck() {
    var ackAt = lsGet(KEYS.OFF_ACK);
    if (!ackAt || !sb || !supabaseReady || navigator.onLine === false) return Promise.resolve(false);
    return sb.rpc('ack_all_buoy_alerts').then(function (r) {
      if (!r.error) { lsDel(KEYS.OFF_ACK); return true; }
      return false;
    }).catch(function () { return false; });
  }

  function flushInboxSms(explicitKey) {
    if (navigator.onLine === false) return Promise.resolve({ flushed: 0 });
    var inbox = getInbox();
    var pending = inbox.filter(function (m) { return !m.syncedMain; });
    if (!pending.length) return Promise.resolve({ flushed: 0 });
    // Oldest first so server applies patches and alerts in chronological order
    var ordered = pending.slice().sort(function (a, b) { return (a.tsMs || 0) - (b.tsMs || 0); });
    var idx = 0, flushed = 0;

    function next() {
      if (idx >= ordered.length) {
        saveInbox(inbox);
        return Promise.resolve({ flushed: flushed });
      }
      var item = ordered[idx++];
      var body = item.uploadBody || item.body;
      if (/^RA[IY]KA:FLEET\b/i.test(String(body || '').trim())) {
        item.syncedMain = true;
        flushed++;
        return next();
      }
      return postSmsToIngest(body, item.sender, explicitKey).then(function (res) {
        if (res.ok || res.status === 400) {
          item.syncedMain = true;
          flushed++;
          return next();
        }
        saveInbox(inbox);
        return { flushed: flushed, paused: true };
      });
    }
    return next();
  }

  function flushIdbTelemetry(explicitKey) {
    if (navigator.onLine === false) return Promise.resolve({ flushed: 0 });
    return getUnsyncedTelemetry().then(function (rows) {
      if (!rows.length) return { flushed: 0 };
      var inboxBodies = {};
      getInbox().forEach(function (m) {
        inboxBodies[m.body] = m;
        if (m.uploadBody) inboxBodies[m.uploadBody] = m;
      });
      rows.sort(function (a, b) { return String(a.device_ts || '').localeCompare(String(b.device_ts || '')); });
      var i = 0, flushed = 0;
      function step() {
        if (i >= Math.min(rows.length, 150)) return Promise.resolve({ flushed: flushed });
        var rec = rows[i++];
        if (!rec.raw_sms) return step();
        var m = inboxBodies[rec.raw_sms];
        if (m && m.syncedMain) return markTelemetrySynced(rec.local_id).then(step);
        return postSmsToIngest(rec.raw_sms, '', explicitKey).then(function (res) {
          if (res.ok || res.status === 400) {
            flushed++;
            return markTelemetrySynced(rec.local_id).then(step);
          }
          return { flushed: flushed, paused: true };
        });
      }
      return step();
    });
  }

  function syncAllToCloud(opts) {
    opts = opts || {};
    if (syncBusy || !sb || !supabaseReady || navigator.onLine === false) return Promise.resolve({ ok: false, skipped: true });
    if (opts.connMode && opts.connMode !== 'online' && !opts.force) return Promise.resolve({ ok: false, offlineMode: true });
    syncBusy = true;
    var role = opts.role || 'host';
    return ensureRelayKey(role).then(function (key) {
      return flushInboxSms(key)
        .then(function () { return flushIdbTelemetry(key); })
        .then(function () { return role === 'host' ? flushOfflineAck() : false; })
        .then(function () { return role === 'host' ? pushDirtyToServer() : { pushed: 0 }; })
        .then(function () { return role === 'host' ? flushOfflineCommands() : { flushed: 0 }; })
        .then(function () { return role === 'host' ? SecurityService.syncFromServer(false, opts.uid) : null; });
    }).then(function () {
      syncBusy = false;
      return { ok: true };
    }).catch(function (e) {
      syncBusy = false;
      return { ok: false, error: String(e && e.message || e) };
    });
  }

  /* ---------------- SecurityService (SHA-256 + Supabase hosts lock + Offline + Password separation) ---------------- */
  function readLocalSec(uid) {
    var rec = null;
    if (uid) rec = jsonParse(lsGet('sx_sec_acct_' + uid), null);
    if (!rec || !rec.hash) {
      var last = jsonParse(lsGet('sx_sec_last'), null);
      if ((!last || !last.hash) && window.RaykaNative && window.RaykaNative.fileGet) {
        try { last = jsonParse(window.RaykaNative.fileGet('seclock.json'), null); } catch (e) {}
      }
      if (last && last.hash && (!uid || !last.uid || last.uid === uid || /^(local-|offline-)/.test(uid))) rec = last;
    }
    return rec;
  }

  function writeLocalSec(uid, salt, hash, synced, updatedAt) {
    var rec = { uid: uid || '', salt: salt, hash: hash, synced: !!synced, updatedAt: updatedAt || new Date().toISOString() };
    var raw = JSON.stringify(rec);
    lsSet('sx_sec_last', raw);
    idbKvSet('sx_sec_last', raw);
    if (uid) { lsSet('sx_sec_acct_' + uid, raw); idbKvSet('sx_sec_acct_' + uid, raw); }
    try { if (window.RaykaNative && window.RaykaNative.fileSet) window.RaykaNative.fileSet('seclock.json', raw); } catch (e) {}
    return rec;
  }

  function pinCandidates(pw) {
    var raw = String(pw == null ? '' : pw);
    var norm = normDigits(raw);
    var out = [raw];
    if (norm !== raw) out.push(norm);
    var tr = raw.trim();
    if (out.indexOf(tr) < 0) out.push(tr);
    var trn = norm.trim();
    if (out.indexOf(trn) < 0) out.push(trn);
    return out;
  }

  var SecurityService = {
    has: function (uid) {
      var r = readLocalSec(uid);
      return !!(r && r.hash);
    },
    syncFromServer: function (force, uid) {
      if (!sb || !supabaseReady || navigator.onLine === false) return Promise.resolve({ ok: false, offline: true });
      return Promise.resolve(sb.rpc('get_my_security_lock')).then(function (res) {
        if (!res || res.error) return { ok: false, error: res && res.error };
        var row = Array.isArray(res.data) ? res.data[0] : res.data;
        if (row && row.has_password && row.salt && row.hash) {
          writeLocalSec(uid, row.salt, row.hash, true, row.updated_at);
          return { ok: true, hasPassword: true, fromServer: true };
        }
        var loc = readLocalSec(uid);
        if (loc && loc.salt && loc.hash && !loc.synced) {
          return Promise.resolve(sb.rpc('set_my_security_lock', { p_salt: loc.salt, p_hash: loc.hash })).then(function (sr) {
            if (!sr.error) writeLocalSec(uid, loc.salt, loc.hash, true, loc.updatedAt);
            return { ok: true, hasPassword: true, pushed: true };
          });
        }
        return { ok: true, hasPassword: false };
      }).catch(function () { return { ok: false }; });
    },
    setPassword: function (pw, uid) {
      var clean = String(pw == null ? '' : pw).trim();
      var salt = randomHex(16);
      var hash = sha256Hex(salt + '|' + clean);
      writeLocalSec(uid, salt, hash, false);
      if (!sb || !supabaseReady || navigator.onLine === false) return Promise.resolve({ ok: true, synced: false });
      return Promise.resolve(sb.rpc('set_my_security_lock', { p_salt: salt, p_hash: hash })).then(function (res) {
        if (!res.error) { writeLocalSec(uid, salt, hash, true); return { ok: true, synced: true }; }
        return { ok: true, synced: false, error: res.error };
      }).catch(function () { return { ok: true, synced: false }; });
    },
    verify: function (pw, uid) {
      var checkLocal = function () {
        var loc = readLocalSec(uid);
        if (!loc || !loc.hash) return { ok: false, missing: true };
        var cands = pinCandidates(pw);
        for (var i = 0; i < cands.length; i++) {
          if (sha256Hex((loc.salt || '') + '|' + cands[i]) === loc.hash) return { ok: true };
        }
        return { ok: false };
      };
      var r1 = checkLocal();
      if (r1.ok) return Promise.resolve(r1);
      if (sb && supabaseReady && navigator.onLine !== false) {
        return SecurityService.syncFromServer(true, uid).then(function (sr) {
          var r2 = checkLocal();
          if (r2.ok) return r2;
          return (sr && sr.hasPassword === false && r2.missing) ? { ok: false, missing: true } : { ok: false };
        }).catch(function () { return r1; });
      }
      return Promise.resolve(r1);
    },
    sendEmailOtp: function (email) {
      if (!sb || !supabaseReady || navigator.onLine === false) return Promise.resolve({ ok: false, offline: true });
      return sb.auth.signInWithOtp({ email: String(email || '').trim().toLowerCase(), options: { shouldCreateUser: false } })
        .then(function (r) {
          if (!r.error) return { ok: true };
          var msg = String(r.error.message || '');
          var st = r.error.status || 0;
          var smtp = st >= 500 || /535|smtp|badcredentials|unexpected_failure|sending.*email/i.test(msg);
          var rateLimit = st === 429 || /rate|seconds/i.test(msg);
          return { ok: false, smtp: smtp, rateLimit: rateLimit, status: st, error: msg };
        }).catch(function (e) {
          return { ok: false, error: String(e && e.message || e) };
        });
    },
    confirmEmailOtpAndSetPin: function (email, token, newPin, uid) {
      if (!sb || !supabaseReady || navigator.onLine === false) return Promise.resolve({ ok: false, offline: true });
      return sb.auth.verifyOtp({ email: String(email || '').trim().toLowerCase(), token: String(token || '').trim(), type: 'email' })
        .then(function (res) {
          if (res.error || !res.data || !res.data.user) return { ok: false, error: res.error ? res.error.message : 'invalid_code' };
          return SecurityService.setPassword(newPin, res.data.user.id || uid);
        });
    },
    verifyLoginPassword: function (email, loginPass, uid) {
      var em = String(email || '').trim().toLowerCase();
      var pw = String(loginPass || '');
      if (!em || !pw) return Promise.resolve({ ok: false });
      if (!sb || !supabaseReady || navigator.onLine === false) {
        var off = tryOfflineLogin(em, pw);
        return Promise.resolve({ ok: !!(off && off.ok), offline: true });
      }
      return sb.auth.signInWithPassword({ email: em, password: pw }).then(function (res) {
        if (!res.error && res.data && res.data.user) {
          return { ok: true, uid: res.data.user.id || uid };
        }
        return { ok: false, error: res.error && res.error.message };
      }).catch(function () {
        var off2 = tryOfflineLogin(em, pw);
        return { ok: !!(off2 && off2.ok), offline: true };
      });
    },
    changeLoginPassword: function (oldPass, newPass, userObj) {
      var em = String((userObj && userObj.email) || '').trim().toLowerCase();
      if (!sb || !supabaseReady || navigator.onLine === false) return Promise.resolve({ ok: false, offline: true });
      if (!em || !oldPass || !newPass || newPass.length < 6) return Promise.resolve({ ok: false, badParams: true });
      return SecurityService.verifyLoginPassword(em, oldPass, userObj && userObj.uid).then(function (vr) {
        if (!vr.ok) return { ok: false, wrongCurrent: true };
        return sb.auth.updateUser({ password: newPass }).then(function (ur) {
          var samePw = ur.error && (ur.error.code === 'same_password' || /different from the old/i.test(ur.error.message || ''));
          if (ur.error && !samePw) return { ok: false, error: ur.error.message };
          if (userObj) saveOfflineLogin(userObj, newPass);
          return { ok: true };
        });
      });
    }
  };

  /* ---------------- Local Receiver Hotspot & Near ESP32 Transport ---------------- */
  function localToken() {
    try {
      var u = new URLSearchParams(location.search || '');
      return u.get('k') || (window.__RAYKA_LOCAL && (window.__RAYKA_LOCAL.k || window.__RAYKA_LOCAL.token)) || '';
    } catch (e) { return ''; }
  }

  function normalizeReceiverBase(url) {
    var u = String(url || lsGet(KEYS.LOCAL_URL) || '').trim();
    if (!u) return '';
    return u.replace(/\/api\/data\/?$/i, '').replace(/\/+$/, '');
  }

  function receiverHeaders() {
    var h = { 'Content-Type': 'application/json' };
    var k = localToken();
    if (k) h['X-Local-Token'] = k;
    return h;
  }

  function pollReceiverServer(rawUrl) {
    var base = normalizeReceiverBase(rawUrl);
    if (!base) return Promise.resolve(null);
    var url = base + '/api/data' + (localToken() ? ('?k=' + encodeURIComponent(localToken())) : '');
    return fetch(url, { cache: 'no-store', headers: localToken() ? { 'X-Local-Token': localToken() } : {} })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  function sendReceiverCommand(rawUrl, payload) {
    var base = normalizeReceiverBase(rawUrl);
    if (!base) return Promise.resolve({ ok: false, error: 'no_url' });
    var body = Object.assign({}, payload || {});
    if (body.params && typeof body.params === 'object') {
      Object.assign(body, body.params);
      delete body.params;
    }
    var tk = localToken();
    var url = base + '/api/fn/buoy-command' + (tk ? ('?k=' + encodeURIComponent(tk)) : '');
    return fetch(url, {
      method: 'POST', headers: receiverHeaders(), body: JSON.stringify(body)
    }).then(function (r) { return r.json(); }).catch(function (e) { return { ok: false, error: String(e) }; });
  }

  function pollNearEsp(ipBase) {
    var defBase = (typeof location !== 'undefined' && location.protocol === 'https:') ? 'https://192.168.4.1' : 'http://192.168.4.1';
    var base = String(ipBase || defBase).replace(/\/+$/, '');
    return fetch(base + '/api/status', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  function sendNearEspCommand(ipBase, cmdPayload) {
    var defBase = (typeof location !== 'undefined' && location.protocol === 'https:') ? 'https://192.168.4.1' : 'http://192.168.4.1';
    var base = String(ipBase || defBase).replace(/\/+$/, '');
    return fetch(base + '/api/cmd', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cmdPayload || {})
    }).then(function (r) { return r.json(); }).catch(function (e) { return { ok: false, error: String(e) }; });
  }

  /* ---------------- Web Push Helpers ---------------- */
  function b64uToUint8(str) {
    var pad = '='.repeat((4 - (str.length % 4)) % 4);
    var raw = atob((str + pad).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(raw, function (c) { return c.charCodeAt(0); });
  }
  function pushSupported() { return ('serviceWorker' in navigator) && ('PushManager' in window) && ('Notification' in window); }
  function swReady() {
    return Promise.race([
      navigator.serviceWorker.ready,
      new Promise(function (_, rej) { setTimeout(function () { rej(new Error('sw timeout')); }, 8000); })
    ]);
  }
  function ensurePushSubscription(askPermission, role) {
    if (role !== 'host' || !sb || !supabaseReady) return Promise.resolve('error');
    if (!pushSupported()) return Promise.resolve('unsupported');
    return Promise.resolve().then(function () {
      if (Notification.permission === 'default' && askPermission) return Notification.requestPermission();
    }).then(function () {
      if (Notification.permission === 'denied') return 'denied';
      if (Notification.permission !== 'granted') return 'default';
      return swReady().then(function (reg) {
        var key = b64uToUint8(VAPID_PUBLIC_KEY);
        return reg.pushManager.getSubscription().then(function (sub) {
          if (sub) {
            var cur = sub.options && sub.options.applicationServerKey ? new Uint8Array(sub.options.applicationServerKey) : null;
            if (cur && (cur.length !== key.length || cur.some(function (v, i) { return v !== key[i]; }))) {
              return sub.unsubscribe().then(function () { return null; });
            }
          }
          return sub;
        }).then(function (sub) {
          return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
        }).then(function (sub) {
          var j = sub.toJSON();
          if (!j.endpoint || !j.keys) return 'error';
          return sb.rpc('save_push_subscription', {
            p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_ua: (navigator.userAgent || '').slice(0, 200)
          }).then(function (r) { return r.error ? 'error' : 'ok'; });
        });
      });
    }).catch(function () { return 'error'; });
  }
  function removeThisDevicePush() {
    if (!pushSupported() || !sb) return Promise.resolve();
    return swReady().then(function (reg) {
      return reg.pushManager.getSubscription().then(function (sub) {
        if (sub) return sb.rpc('remove_push_subscription', { p_endpoint: sub.endpoint });
      });
    }).catch(function () {});
  }

  /* ---------------- Power Consumption Model (6.0V - 8.0V) ---------------- */
  function pwNum(v, d) { var n = Number(v); return (v === null || v === undefined || v === '' || !isFinite(n) || n < 0) ? d : n; }
  function powerParams(b) {
    return {
      cap: pwNum(b && b.batCap, 5000) || 5000,
      per: pwNum(b && b.powerPerSendMah, 3),
      standby: pwNum(b && b.powerStandbyMa, 0),
      startAt: (b && b.powerStartAt) ? new Date(b.powerStartAt).getTime() : null
    };
  }
  function powerModel(p, intervalSec, startMs, endMs, nowMs) {
    var iv = Math.max(1, intervalSec || 900);
    var cycle = p.per + p.standby * iv / 3600;
    var elapsed = Math.max(0, Math.min(nowMs, endMs) - startMs) / 1000;
    var sends = Math.floor(elapsed / iv);
    var consumedMah = sends * cycle;
    var consumedPct = Math.min(100, consumedMah / p.cap * 100);
    var remainingMah = Math.max(0, p.cap - consumedMah);
    var remainingPct = 100 - consumedPct;
    var estV = BAT_EMPTY_V + (BAT_FULL_V - BAT_EMPTY_V) * remainingPct / 100;
    var totalPlanned = Math.max(0, Math.floor(Math.max(0, endMs - startMs) / 1000 / iv));
    var remSends = Math.max(0, totalPlanned - sends);
    var needed = remSends * cycle;
    var maxMore = cycle > 0 ? Math.floor(remainingMah / cycle) : Infinity;
    return {
      cycle: cycle, sends: sends, consumedMah: consumedMah, consumedPct: consumedPct,
      remainingMah: remainingMah, remainingPct: remainingPct, estV: estV,
      totalPlanned: totalPlanned, remSends: remSends, needed: needed,
      maxMore: maxMore, enough: cycle <= 0 || needed <= remainingMah
    };
  }

  /* ---------------- Realtime & Server Queries ---------------- */
  function subscribeRealtime(uid, handlers) {
    unsubscribeRealtime();
    if (!sb || !supabaseReady) return;
    try {
      realtimeChannel = sb.channel('sayra-tel-' + (uid || 'user'))
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'telemetry' }, function (p) { handlers.onTelemetry && handlers.onTelemetry(p.new); })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'telemetry' }, function (p) { handlers.onTelemetry && handlers.onTelemetry(p.new); })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'buoys' }, function (p) { handlers.onBuoy && handlers.onBuoy(p.new); })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'buoys' }, function (p) { handlers.onBuoy && handlers.onBuoy(p.new); })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'buoys' }, function (p) { handlers.onBuoyDelete && handlers.onBuoyDelete(p.old); })
        .subscribe();
      if (uid && handlers.isHost) {
        alertChannel = sb.channel('sayra-al-' + uid)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'buoy_alerts', filter: 'owner_id=eq.' + uid }, function () { handlers.onAlert && handlers.onAlert(); })
          .subscribe();
        cmdChannel = sb.channel('sayra-cmd-' + uid)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'commands', filter: 'owner_id=eq.' + uid }, function (p) { handlers.onCommand && handlers.onCommand(p.new || p.old); })
          .subscribe();
        hostChannel = sb.channel('sayra-host-' + uid)
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'hosts', filter: 'id=eq.' + uid }, function (p) { handlers.onHost && handlers.onHost(p.new); })
          .subscribe();
      }
    } catch (e) {}
  }

  function unsubscribeRealtime() {
    try { if (realtimeChannel && sb) sb.removeChannel(realtimeChannel); } catch (e) {}
    try { if (alertChannel && sb) sb.removeChannel(alertChannel); } catch (e) {}
    try { if (cmdChannel && sb) sb.removeChannel(cmdChannel); } catch (e) {}
    try { if (hostChannel && sb) sb.removeChannel(hostChannel); } catch (e) {}
    realtimeChannel = null;
    alertChannel = null;
    cmdChannel = null;
    hostChannel = null;
  }

  function buildSmsHref(phone, message) {
    var sep = isIOS() ? '&' : '?';
    return 'sms:' + String(phone == null ? '' : phone).replace(/[^\d+,]/g, '').replace(/^,+|,+$/g, '') + sep + 'body=' + encodeURIComponent(message);
  }

  function openNativeSms(phone, message) {
    if (!phone || !message) return false;
    try {
      var a = document.createElement('a');
      a.href = buildSmsHref(phone, message);
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { try { a.remove(); } catch (e) {} }, 350);
      return true;
    } catch (e) { return false; }
  }

  window.SayraSync = {
    SUPABASE_URL: SUPABASE_URL,
    SUPABASE_ANON_KEY: SUPABASE_ANON_KEY,
    VAPID_PUBLIC_KEY: VAPID_PUBLIC_KEY,
    IOS_SHORTCUT_URL: IOS_SHORTCUT_URL,
    BAT_EMPTY_V: BAT_EMPTY_V,
    BAT_FULL_V: BAT_FULL_V,
    BAT_WARN_V: BAT_WARN_V,
    BAT_CUTOFF_V: BAT_CUTOFF_V,
    KEYS: KEYS,
    get sb() { return sb; },
    get ready() { return supabaseReady; },
    normDigits: normDigits,
    cleanPhone: cleanPhone,
    normPhone10: normPhone10,
    samePhone: samePhone,
    fmtShortUtcTs12: fmtShortUtcTs12,
    buildFleetSyncSms: buildFleetSyncSms,
    newSeq: newSeq,
    isIOS: isIOS,
    sha256Hex: sha256Hex,
    estimateSocFromVoltage: estimateSocFromVoltage,
    batAlertTier: batAlertTier,
    saveOfflineLogin: saveOfflineLogin,
    tryOfflineLogin: tryOfflineLogin,
    getOfflineHost: getOfflineHost,
    listSavedHostAccounts: listSavedHostAccounts,
    unlockSavedHostPassword: unlockSavedHostPassword,
    removeSavedHostAccount: removeSavedHostAccount,
    saveOfflineGuest: saveOfflineGuest,
    tryOfflineGuest: tryOfflineGuest,
    getOfflineGuest: getOfflineGuest,
    getSavedGuestProfile: getSavedGuestProfile,
    hydrateOfflineCachesFromIdb: hydrateOfflineCachesFromIdb,
    checkCloudReachable: checkCloudReachable,
    cacheTelemetryLocally: cacheTelemetryLocally,
    cacheTelemetryBatchLocally: cacheTelemetryBatchLocally,
    getBuoyHistoryFromCache: getBuoyHistoryFromCache,
    getUnsyncedTelemetry: getUnsyncedTelemetry,
    markTelemetrySynced: markTelemetrySynced,
    purgeBuoyIdb: purgeBuoyIdb,
    resolveBuoyId: resolveBuoyId,
    parseRaykaSms: parseRaykaSms,
    parseSetCommandPatch: parseSetCommandPatch,
    getInbox: getInbox,
    saveInbox: saveInbox,
    getOutbox: getOutbox,
    saveOutbox: saveOutbox,
    addOutboxRecord: addOutboxRecord,
    updateOutboxAck: updateOutboxAck,
    getRelayKeyCached: getRelayKeyCached,
    setRelayKeyCached: setRelayKeyCached,
    ensureRelayKey: ensureRelayKey,
    postSmsToIngest: postSmsToIngest,
    saveOfflineSnapshot: saveOfflineSnapshot,
    loadOfflineSnapshot: loadOfflineSnapshot,
    getDirtyMap: getDirtyMap,
    markBuoyDirty: markBuoyDirty,
    getOfflineCmdQueue: getOfflineCmdQueue,
    enqueueOfflineCommand: enqueueOfflineCommand,
    flushOfflineCommands: flushOfflineCommands,
    markOfflineAck: markOfflineAck,
    syncAllToCloud: syncAllToCloud,
    SecurityService: SecurityService,
    pollReceiverServer: pollReceiverServer,
    sendReceiverCommand: sendReceiverCommand,
    pollNearEsp: pollNearEsp,
    sendNearEspCommand: sendNearEspCommand,
    normalizeReceiverBase: normalizeReceiverBase,
    pushSupported: pushSupported,
    ensurePushSubscription: ensurePushSubscription,
    removeThisDevicePush: removeThisDevicePush,
    powerParams: powerParams,
    powerModel: powerModel,
    subscribeRealtime: subscribeRealtime,
    unsubscribeRealtime: unsubscribeRealtime,
    buildSmsHref: buildSmsHref,
    openNativeSms: openNativeSms
  };
})();
