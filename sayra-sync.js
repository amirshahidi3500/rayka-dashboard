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
    OFF_ACK: 'rayka_offline_ack_at',
    LOGIN_OFF: 'rayka_offline_login_v2',
    RELAY_KEY: 'sayra_relay_key_v1',
    LOCAL_URL: 'rayka_local_server_url',
    SC_NAME: 'sayra_read_shortcut_name',
    SC_URL: 'sayra_shortcut_icloud_url',
    META_PFX: 'rayka_meta_'
  };

  var IDB_NAME = 'rayka-telemetry-cache';
  var IDB_STORE = 'telemetry';

  var sb = null;
  var supabaseReady = false;
  var realtimeChannel = null;
  var alertChannel = null;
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

  /* ---------------- Offline Host Login Cache ---------------- */
  function saveOfflineLogin(user, plainPassword) {
    if (!user || user.role !== 'host' || !user.email || !plainPassword) return;
    var salt = randomHex(16);
    var hash = sha256Hex(salt + '|' + String(plainPassword));
    lsSet(KEYS.LOGIN_OFF, JSON.stringify({
      uid: user.uid,
      username: user.username || '',
      email: String(user.email).trim().toLowerCase(),
      mobile: user.mobile || '',
      referralCode: user.referralCode || '',
      salt: salt,
      hash: hash,
      savedAt: Date.now()
    }));
  }

  function tryOfflineLogin(email, plainPassword) {
    var rec = jsonParse(lsGet(KEYS.LOGIN_OFF), null);
    if (!rec || !rec.hash || !rec.salt) return { ok: false, reason: 'no_cache' };
    var em = String(email || '').trim().toLowerCase();
    if (!em || rec.email !== em) return { ok: false, reason: 'bad_creds' };
    if (sha256Hex(rec.salt + '|' + String(plainPassword || '')) !== rec.hash) return { ok: false, reason: 'bad_creds' };
    return {
      ok: true,
      user: {
        role: 'host',
        uid: rec.uid,
        username: rec.username,
        email: rec.email,
        mobile: rec.mobile,
        referralCode: rec.referralCode,
        offlineRestored: true
      }
    };
  }

  /* ---------------- IndexedDB Telemetry Cache ---------------- */
  function openTelemetryDB() {
    return new Promise(function (resolve, reject) {
      try {
        var req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = function () {
          var db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            var st = db.createObjectStore(IDB_STORE, { keyPath: 'local_id', autoIncrement: true });
            st.createIndex('by_buoy', 'buoy_id');
            st.createIndex('by_synced', 'synced');
          }
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      } catch (e) { reject(e); }
    });
  }

  function cacheTelemetryLocally(record, synced) {
    return openTelemetryDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IDB_STORE, 'readwrite');
        var st = tx.objectStore(IDB_STORE);
        var idx = st.index('by_buoy');
        var req = idx.getAll(record.buoy_id);
        req.onsuccess = function () {
          var existing = (req.result || []).find(function (r) { return r.device_ts === record.device_ts; });
          if (existing) {
            if (synced && !existing.synced) { existing.synced = true; st.put(existing); }
          } else {
            st.add(Object.assign({}, record, { synced: !!synced, cached_at: new Date().toISOString() }));
          }
        };
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function getBuoyHistoryFromCache(buoyId, fromIso, toIso) {
    return openTelemetryDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var req = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).index('by_buoy').getAll(buoyId);
        req.onsuccess = function () {
          var rows = req.result || [];
          rows = rows.filter(function (r) {
            var ts = r.device_ts || r.cached_at;
            if (fromIso && ts < fromIso) return false;
            if (toIso && ts > toIso) return false;
            return true;
          });
          rows.sort(function (a, b) { return String(a.device_ts || a.cached_at).localeCompare(String(b.device_ts || b.cached_at)); });
          resolve(rows);
        };
        req.onerror = function () { reject(req.error); };
      });
    }).catch(function () { return []; });
  }

  function getUnsyncedTelemetry() {
    return openTelemetryDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var req = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).getAll();
        req.onsuccess = function () { resolve((req.result || []).filter(function (r) { return !r.synced; })); };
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
    var clean = String(rawId || '').trim().toUpperCase();
    if (!clean) return fleet && fleet[0] ? fleet[0].id : '';
    var list = Array.isArray(fleet) ? fleet : [];
    var exact = list.find(function (b) { return b.id.toUpperCase() === clean; });
    if (exact) return exact.id;
    var suffix = clean.replace(/^RA[IY]KA-/i, '');
    var bySuffix = list.find(function (b) {
      var up = b.id.toUpperCase();
      return up === 'RAYKA-' + suffix || up.endsWith('-' + suffix) || up.endsWith('-' + suffix.padStart(3, '0')) || (b.part && b.part.toUpperCase() === suffix);
    });
    if (bySuffix) return bySuffix.id;
    return clean.indexOf('RAYKA-') === 0 || clean.indexOf('RAIKA-') === 0 ? clean.replace(/^RAIKA-/i, 'RAYKA-') : 'RAYKA-' + clean.padStart(2, '0');
  }

  function uploadBodyWithFullId(raw, fullId) {
    var s = String(raw || '').trim();
    if (!fullId) return s;
    if (/([,:;\s]ID=)[^,\s]+/i.test(s)) return s.replace(/([,:;\s]ID=)[^,\s]+/i, '$1' + fullId);
    return s;
  }

  function parseRaykaSms(raw, fleet, receivedAtMs) {
    if (!raw || typeof raw !== 'string') return null;
    var trimmed = raw.trim();
    if (!/^RA[IY]KA:/i.test(trimmed)) return null;
    var body = trimmed.replace(/^RA[IY]KA:/i, '');
    var kv = {};
    body.split(',').forEach(function (part) {
      var i = part.indexOf('=');
      if (i === -1) return;
      kv[part.slice(0, i).trim().toUpperCase()] = part.slice(i + 1).trim();
    });

    var num = function (s) {
      if (s === undefined || s === '') return null;
      var v = parseFloat(normDigits(String(s)).replace(/[^\d.\-]/g, ''));
      return isFinite(v) ? v : null;
    };
    var boolFlag = function (s) { return (s === undefined || s === '') ? null : (s === '1' || s === 'true'); };

    var rxMs = receivedAtMs || Date.now();
    var tsMs = rxMs;
    if (kv.TS && /^\d{10}$/.test(normDigits(kv.TS))) {
      var tsd = normDigits(kv.TS);
      var yy = 2000 + parseInt(tsd.slice(0, 2), 10);
      var mo = parseInt(tsd.slice(2, 4), 10) - 1;
      var dd = parseInt(tsd.slice(4, 6), 10);
      var hh = parseInt(tsd.slice(6, 8), 10);
      var mi = parseInt(tsd.slice(8, 10), 10);
      var cand = Date.UTC(yy, mo, dd, hh, mi, 0);
      if (!isNaN(cand) && cand <= rxMs + FUTURE_TOLERANCE_MS) tsMs = cand;
    }

    var resolvedId = resolveBuoyId(kv.ID, fleet);
    var lat = num(kv.LAT), lon = num(kv.LON), bat = num(kv.BAT);
    var hasTelemetry = (lat !== null || bat !== null || num(kv.TEMP_EXT) !== null || num(kv.HUM_INT) !== null || num(kv.RSSI) !== null);
    var ack = (kv.ACK || '').trim().toUpperCase();
    var nack = (kv.NACK || '').trim().toUpperCase();
    var pair = (kv.PAIR || '').trim().toUpperCase();
    var alert = (kv.ALERT || '').trim().toUpperCase();
    var sat = kv.SAT !== undefined ? num(kv.SAT) : null;
    var tempIn = num(kv.TEMP_IN !== undefined ? kv.TEMP_IN : kv.TEMP_INT);

    var telemetry = hasTelemetry ? {
      buoy_id: resolvedId,
      lat: lat,
      lon: lon,
      alt: num(kv.ALT),
      battery_voltage: bat,
      solar_voltage: num(kv.SOLAR),
      current_ma: num(kv.CURR),
      temp_ext: num(kv.TEMP_EXT),
      temp_in: tempIn,
      hum_int: num(kv.HUM_INT),
      leak: boolFlag(kv.LEAK),
      skt: kv.SKT !== undefined ? parseInt(normDigits(kv.SKT), 10) : null,
      op: kv.OP !== undefined ? parseInt(normDigits(kv.OP), 10) : null,
      gps_fix: kv.GPS_FIX || null,
      sat: sat,
      rssi: num(kv.RSSI),
      device_ts: new Date(tsMs).toISOString(),
      raw_sms: uploadBodyWithFullId(trimmed, resolvedId),
      source: 'pwa_sms'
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
      alert: alert,
      alerts: alerts,
      batTier: batAlertTier(bat),
      tsMs: tsMs,
      telemetry: telemetry
    };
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
    if (!seq) return;
    var list = getOutbox(), changed = false;
    list.forEach(function (item) {
      if (item.seq && item.seq === seq && (!buoyId || !item.buoyId || item.buoyId === buoyId)) {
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
    lsSet(KEYS.CACHE, JSON.stringify(Object.assign({}, snapshot, { savedAt: Date.now() })));
  }
  function loadOfflineSnapshot() {
    return jsonParse(lsGet(KEYS.CACHE), { buoys: [], alerts: [], guests: [], savedAt: 0 });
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
        .then(function () { return role === 'host' ? SecurityService.syncFromServer(false) : null; });
    }).then(function () {
      syncBusy = false;
      return { ok: true };
    }).catch(function (e) {
      syncBusy = false;
      return { ok: false, error: String(e && e.message || e) };
    });
  }

  /* ---------------- SecurityService (SHA-256 + Supabase hosts lock + Email OTP recovery) ---------------- */
  function readLocalSec(uid) {
    var rec = null;
    if (uid) rec = jsonParse(lsGet('sx_sec_acct_' + uid), null);
    if (!rec || !rec.hash) {
      var last = jsonParse(lsGet('sx_sec_last'), null);
      if (last && last.hash && (!uid || !last.uid || last.uid === uid || /^local-/.test(uid))) rec = last;
    }
    return rec;
  }

  function writeLocalSec(uid, salt, hash, synced, updatedAt) {
    var rec = { uid: uid || '', salt: salt, hash: hash, synced: !!synced, updatedAt: updatedAt || new Date().toISOString() };
    var raw = JSON.stringify(rec);
    lsSet('sx_sec_last', raw);
    if (uid) lsSet('sx_sec_acct_' + uid, raw);
    return rec;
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
      var salt = randomHex(16);
      var hash = sha256Hex(salt + '|' + String(pw || ''));
      writeLocalSec(uid, salt, hash, false);
      if (!sb || !supabaseReady || navigator.onLine === false) return Promise.resolve({ ok: true, synced: false });
      return Promise.resolve(sb.rpc('set_my_security_lock', { p_salt: salt, p_hash: hash })).then(function (res) {
        if (!res.error) { writeLocalSec(uid, salt, hash, true); return { ok: true, synced: true }; }
        return { ok: true, synced: false, error: res.error };
      }).catch(function () { return { ok: true, synced: false }; });
    },
    verify: function (pw, uid) {
      var loc = readLocalSec(uid);
      if (!loc || !loc.hash) return Promise.resolve({ ok: false, missing: true });
      var h = sha256Hex((loc.salt || '') + '|' + String(pw || ''));
      if (h === loc.hash) return Promise.resolve({ ok: true });
      return Promise.resolve({ ok: false });
    },
    sendEmailOtp: function (email) {
      if (!sb || !supabaseReady || navigator.onLine === false) return Promise.resolve({ ok: false, offline: true });
      return sb.auth.signInWithOtp({ email: String(email || '').trim().toLowerCase(), options: { shouldCreateUser: false } })
        .then(function (r) { return r.error ? { ok: false, error: r.error.message } : { ok: true }; });
    },
    confirmEmailOtpAndSetPin: function (email, token, newPin, uid) {
      if (!sb || !supabaseReady || navigator.onLine === false) return Promise.resolve({ ok: false, offline: true });
      return sb.auth.verifyOtp({ email: String(email || '').trim().toLowerCase(), token: String(token || '').trim(), type: 'email' })
        .then(function (res) {
          if (res.error || !res.data || !res.data.user) return { ok: false, error: res.error ? res.error.message : 'invalid_code' };
          return SecurityService.setPassword(newPin, res.data.user.id || uid);
        });
    }
  };

  /* ---------------- Local Receiver Hotspot & Near ESP32 Transport ---------------- */
  function localToken() {
    try {
      var u = new URLSearchParams(location.search || '');
      return u.get('k') || (window.__RAYKA_LOCAL && window.__RAYKA_LOCAL.token) || '';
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
    return fetch(base + '/api/fn/buoy-command', {
      method: 'POST', headers: receiverHeaders(), body: JSON.stringify(payload || {})
    }).then(function (r) { return r.json(); }).catch(function (e) { return { ok: false, error: String(e) }; });
  }

  function pollNearEsp(ipBase) {
    var base = String(ipBase || 'http://192.168.4.1').replace(/\/+$/, '');
    return fetch(base + '/api/status', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  function sendNearEspCommand(ipBase, cmdPayload) {
    var base = String(ipBase || 'http://192.168.4.1').replace(/\/+$/, '');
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
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'buoys' }, function (p) { handlers.onBuoy && handlers.onBuoy(p.new); })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'buoys' }, function (p) { handlers.onBuoy && handlers.onBuoy(p.new); })
        .subscribe();
      if (uid && handlers.isHost) {
        alertChannel = sb.channel('sayra-al-' + uid)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'buoy_alerts', filter: 'owner_id=eq.' + uid }, function () { handlers.onAlert && handlers.onAlert(); })
          .subscribe();
      }
    } catch (e) {}
  }

  function unsubscribeRealtime() {
    try { if (realtimeChannel && sb) sb.removeChannel(realtimeChannel); } catch (e) {}
    try { if (alertChannel && sb) sb.removeChannel(alertChannel); } catch (e) {}
    realtimeChannel = null;
    alertChannel = null;
  }

  function buildSmsHref(phone, message) {
    var sep = isIOS() ? '&' : '?';
    return 'sms:' + String(phone == null ? '' : phone).replace(/[^\d+]/g, '') + sep + 'body=' + encodeURIComponent(message);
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
    newSeq: newSeq,
    isIOS: isIOS,
    sha256Hex: sha256Hex,
    estimateSocFromVoltage: estimateSocFromVoltage,
    batAlertTier: batAlertTier,
    saveOfflineLogin: saveOfflineLogin,
    tryOfflineLogin: tryOfflineLogin,
    cacheTelemetryLocally: cacheTelemetryLocally,
    getBuoyHistoryFromCache: getBuoyHistoryFromCache,
    getUnsyncedTelemetry: getUnsyncedTelemetry,
    markTelemetrySynced: markTelemetrySynced,
    purgeBuoyIdb: purgeBuoyIdb,
    resolveBuoyId: resolveBuoyId,
    parseRaykaSms: parseRaykaSms,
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
