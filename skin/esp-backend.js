/* ============================================================================
 *  local-backend.js  —  «سرور محلی ESP32» به‌جای Supabase
 *
 *  داشبورد سایرا برای حرف زدن با سرور فقط از یک شیء به نام `sb` (کلاینت Supabase) استفاده می‌کند.
 *  این فایل همان شیء را می‌سازد، ولی به‌جای اینترنت با خود ESP32 (همین بویه) حرف می‌زند:
 *      ورود             →  POST /api/login        (نام کاربری و رمز در config.h ی بویه)
 *      داده‌ی لحظه‌ای    →  GET  /api/state
 *      تاریخچه          →  GET  /api/history      (ذخیره‌شده در حافظهٔ فلش ESP32)
 *      فرمان‌ها          →  POST /api/cmd          (روشن/خاموش ربات، RS485، نمایشگر، بازه، ماموریت، شماره‌ها)
 *      هشدارها          →  /api/state  و  POST /api/ack
 *      نام/محل/مشخصات   →  GET/POST /api/store
 *  هیچ خط دیگری از برنامه تغییر نکرده است؛ ظاهر، منو، رنگ و فونت همان است.
 * ========================================================================== */
(function () {
  'use strict';

  var TOK_KEY = 'sayra_local_tok';
  var HOST = { id: 'sayra-local-host', username: 'SAYRA', email: 'SAYRA', mobile: '', referral_code: 'LOCAL', host_code: 'LOCAL' };

  var tok = null;
  try { tok = localStorage.getItem(TOK_KEY) || null; } catch (e) {}

  function setTok(t) {
    tok = t || null;
    try { if (tok) localStorage.setItem(TOK_KEY, tok); else localStorage.removeItem(TOK_KEY); } catch (e) {}
  }

  /* ---------------------------------------------------------------- HTTP */
  var linkOk = null;
  function setLink(ok) {
    if (linkOk === ok) return;
    linkOk = ok;
    window.__espReach = ok;
    try { window.dispatchEvent(new CustomEvent('esp-reach', { detail: { ok: ok } })); } catch (e) {}
  }

  function api(path, opt) {
    opt = opt || {};
    var url = path;
    if (tok && path.indexOf('/api/login') !== 0) url += (path.indexOf('?') < 0 ? '?' : '&') + 'k=' + encodeURIComponent(tok);
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, opt.timeout || 9000) : null;
    var init = { method: opt.method || 'GET', cache: 'no-store' };
    if (ctrl) init.signal = ctrl.signal;
    if (opt.form) {
      init.method = 'POST';
      init.headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
      init.body = Object.keys(opt.form).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(opt.form[k]); }).join('&');
    } else if (opt.text !== undefined) {
      init.method = 'POST';
      init.headers = { 'Content-Type': 'text/plain;charset=UTF-8' };
      init.body = opt.text;
    }
    return (window.__ESP_FETCH || fetch)(url, init).then(function (res) {
      if (timer) clearTimeout(timer);
      setLink(true);
      return res.text().then(function (txt) {
        var j = null;
        try { j = txt ? JSON.parse(txt) : null; } catch (e) { j = null; }
        if (res.status === 401 && path.indexOf('/api/login') !== 0) authLost();
        return { ok: res.ok, status: res.status, json: j, text: txt };
      });
    }).catch(function (err) {
      if (timer) clearTimeout(timer);
      setLink(false);
      return { ok: false, status: 0, json: null, text: '', error: err };
    });
  }

  var authLostFired = false;
  function authLost() {
    if (authLostFired) return;
    authLostFired = true;
    setTok(null);
    setTimeout(function () {
      authLostFired = false;
      try { window.dispatchEvent(new Event('esp-auth-lost')); } catch (e) {}
    }, 50);
  }

  function netErr(r) { return { message: r.status === 401 ? 'unauthorized' : (r.status === 0 ? 'ESP32 unreachable' : 'HTTP ' + r.status), status: r.status }; }

  /* ---------------------------------------------------------------- state (دریافت هر ~1.2 ثانیه حداکثر) */
  var st = null, stAt = 0, stP = null;
  function getState(force) {
    if (!force && st && Date.now() - stAt < 1200) return Promise.resolve(st);
    if (stP) return stP;
    stP = api('/api/state?t=' + Math.floor(Date.now() / 1000)).then(function (r) {
      stP = null;
      if (r.ok && r.json) { st = r.json; stAt = Date.now(); window.__espSats = (st.live && st.live.sats) || null; return st; }
      return null;
    });
    return stP;
  }
  /* برای اجزای اضافه (فن، لینک محلی): خواندن وضعیت و ارسال فرمان مستقیم */
  var espApi = {
    state: function (force) { return getState(force); },
    cmd: function (form) { return api('/api/cmd', { form: form }).then(function (r) { stAt = 0; return r; }); }
  };

  /* ---------------------------------------------------------------- store: نام، محل، meta (به‌صورت متن خام روی ESP32) */
  var store = null;
  function getStore() {
    if (store) return Promise.resolve(store);
    return api('/api/store').then(function (r) {
      store = (r.ok && r.json && typeof r.json === 'object') ? r.json : {};
      if (!store.meta || typeof store.meta !== 'object') store.meta = {};
      return store;
    });
  }
  var saveTimer = null;
  function saveStore() {
    if (!store) return Promise.resolve();
    clearTimeout(saveTimer);
    return new Promise(function (resolve) {
      saveTimer = setTimeout(function () {
        api('/api/store', { text: JSON.stringify(store) }).then(function () { resolve(); });
      }, 250);
    });
  }

  /* ---------------------------------------------------------------- تبدیل داده‌ها به ردیف‌های «جدول» */
  function iso(sec) { return new Date(sec * 1000).toISOString(); }
  function has(v) { return v !== undefined && v !== null; }

  function liveRow(s) {
    var L = s && s.live;
    if (!L) return null;
    var ts = L.ts || s.now;
    return {
      id: 'live', buoy_id: s.id, device_ts: iso(ts), created_at: iso(ts),
      lat: has(L.lat) ? L.lat : null, lon: has(L.lon) ? L.lon : null, alt: has(L.alt) ? L.alt : null,
      battery_voltage: has(L.bat) ? L.bat : null, solar_voltage: has(L.solar) ? L.solar : null,
      current_ma: has(L.curr) ? L.curr : null, temp_ext: has(L.temp) ? L.temp : null, hum_int: has(L.hum) ? L.hum : null,
      leak: has(L.leak) ? !!L.leak : null, skt: has(L.skt) ? L.skt : null, op: has(L.op) ? L.op : null,
      gps_fix: L.fix || null, rssi: has(L.rssi) ? L.rssi : null, raw_sms: null, _live: true
    };
  }

  var FIXES = [null, 'NO', '2D', '3D'];
  function expandHistory(j, buoyId) {
    var out = [];
    if (!j || !j.r) return out;
    for (var i = 0; i < j.r.length; i++) {
      var a = j.r[i], t = a[0];
      out.push({
        id: 'h' + t, buoy_id: buoyId, device_ts: iso(t), created_at: iso(t),
        lat: a[1], lon: a[2], alt: a[3], battery_voltage: a[4], solar_voltage: a[5], current_ma: a[6],
        temp_ext: a[7], hum_int: a[8], leak: a[9] === null ? null : !!a[9], gps_fix: FIXES[a[10]] || null,
        rssi: a[11], skt: a[12], op: a[13], raw_sms: null, alert: a[14] || 0
      });
    }
    return out;
  }

  var histCache = { key: '', at: 0, rows: [] };
  function fetchHistory(fromSec, toSec, buoyId) {
    var key = fromSec + '|' + toSec;
    if (histCache.key === key && Date.now() - histCache.at < 15000) return Promise.resolve(histCache.rows);
    return api('/api/history?from=' + fromSec + '&to=' + toSec, { timeout: 30000 }).then(function (r) {
      if (!r.ok) return null;
      var rows = expandHistory(r.json, buoyId);
      histCache = { key: key, at: Date.now(), rows: rows };
      return rows;
    });
  }

  function buoyRow(s, sto) {
    var set = s.set || {};
    var m = Object.assign({}, sto.meta || {});
    var relays = Array.isArray(set.relays) ? set.relays.slice() : [];
    m.intervalSeconds = set.int || 900;
    m.missionOn = !!set.mon;
    if (set.ms > 0) m.missionStart = iso(set.ms); else delete m.missionStart;
    if (set.me > 0) m.missionEnd = iso(set.me); else delete m.missionEnd;
    m.recipients = relays;
    m.mainIdx = 0;
    if (relays.length) m.relayPhone = relays[0];
    m.display = !!set.disp; m.rs485 = !!set.skt; m.robot = !!set.robot;
    var L = s.live || {};
    return {
      id: s.id, owner_id: HOST.id, name: sto.name || 'بویه سایرا', location_name: sto.location_name || '—',
      lat: has(L.lat) ? L.lat : 0, lon: has(L.lon) ? L.lon : 0, meta: m,
      pair_status: 'connected', pair_error: null, relay_phone: relays[0] || null, sim_number: (sto.meta && sto.meta.buoySim) || ''
    };
  }

  function alertRows(s) {
    return (s.alerts || []).map(function (a) {
      return {
        id: 'a' + a.id, kind: a.kind === 'leak' ? 'leak' : 'battery', buoy_id: s.id,
        lat: has(a.lat) ? a.lat : null, lon: has(a.lon) ? a.lon : null, battery_voltage: has(a.bat) ? a.bat : null,
        temp_ext: has(a.temp) ? a.temp : null, hum_int: has(a.hum) ? a.hum : null, rssi: has(a.rssi) ? a.rssi : null,
        device_ts: iso(a.ts), created_at: iso(a.ts), updated_at: iso(a.ts), acked_at: null, owner_id: HOST.id
      };
    });
  }

  /* ---------------------------------------------------------------- سازندهٔ پرس‌وجو (شبیه Supabase) */
  function val(v) { return (typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v)) ? Date.parse(v) : v; }

  function Query(table) {
    this.t = table; this.op = 'select'; this.f = []; this.ord = []; this.lim = null; this.rng = null; this.payload = null; this.one = null;
  }
  Query.prototype.select = function () { return this; };
  ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'is'].forEach(function (op) {
    Query.prototype[op] = function (c, v) { this.f.push([op, c, v]); return this; };
  });
  Query.prototype.order = function (c, o) { this.ord.push([c, !(o && o.ascending === false)]); return this; };
  Query.prototype.limit = function (n) { this.lim = n; return this; };
  Query.prototype.range = function (a, b) { this.rng = [a, b]; return this; };
  Query.prototype.single = function () { this.one = 'single'; return this; };
  Query.prototype.maybeSingle = function () { this.one = 'maybe'; return this; };
  Query.prototype.update = function (p) { this.op = 'update'; this.payload = p; return this; };
  Query.prototype.insert = function (p) { this.op = 'insert'; this.payload = p; return this; };
  Query.prototype.upsert = function (p) { this.op = 'upsert'; this.payload = p; return this; };
  Query.prototype.delete = function () { this.op = 'delete'; return this; };
  Query.prototype.then = function (a, b) { return this.exec().then(a, b); };
  Query.prototype.catch = function (b) { return this.exec().catch(b); };

  Query.prototype.filterRows = function (rows) {
    var f = this.f;
    return rows.filter(function (r) {
      return f.every(function (x) {
        var op = x[0], c = x[1], v = x[2], rv = r[c];
        if (c === 'owner_id') return true;      // در برنامه، مالک ابری با مالک محلی فرق دارد
        switch (op) {
          case 'eq': return rv === v;
          case 'neq': return rv !== v;
          case 'in': return Array.isArray(v) && v.indexOf(rv) >= 0;
          case 'is': return v === null ? (rv === null || rv === undefined) : rv === v;
          case 'gt': return val(rv) > val(v);
          case 'gte': return val(rv) >= val(v);
          case 'lt': return val(rv) < val(v);
          case 'lte': return val(rv) <= val(v);
        }
        return true;
      });
    });
  };

  Query.prototype.finish = function (rows) {
    var self = this;
    rows = this.filterRows(rows);
    if (this.ord.length) {
      rows = rows.slice().sort(function (a, b) {
        for (var i = 0; i < self.ord.length; i++) {
          var c = self.ord[i][0], asc = self.ord[i][1], x = val(a[c]), y = val(b[c]);
          if (x === y) continue;
          if (x === null || x === undefined) return 1;
          if (y === null || y === undefined) return -1;
          return (x < y ? -1 : 1) * (asc ? 1 : -1);
        }
        return 0;
      });
    }
    if (this.rng) rows = rows.slice(this.rng[0], this.rng[1] + 1);
    if (this.lim !== null) rows = rows.slice(0, this.lim);
    if (this.one === 'single') {
      return rows.length ? { data: rows[0], error: null } : { data: null, error: { message: 'Row not found', code: 'PGRST116' } };
    }
    if (this.one === 'maybe') return { data: rows[0] || null, error: null };
    return { data: rows, error: null };
  };

  function filterVal(q, col, ops) {
    for (var i = 0; i < q.f.length; i++) if (q.f[i][1] === col && ops.indexOf(q.f[i][0]) >= 0) return q.f[i][2];
    return undefined;
  }

  Query.prototype.exec = function () {
    var q = this, t = this.t;

    if (q.op === 'update' || q.op === 'upsert' || q.op === 'insert') {
      if (t === 'buoys' && q.op === 'update') {
        return getStore().then(function (sto) {
          var p = q.payload || {};
          if ('name' in p) sto.name = p.name;
          if ('location_name' in p) sto.location_name = p.location_name;
          if (p.meta && typeof p.meta === 'object') sto.meta = Object.assign({}, sto.meta, p.meta);
          return saveStore().then(function () { return { data: null, error: null }; });
        });
      }
      return Promise.resolve({ data: null, error: null });      // telemetry upsert / hosts … : نیازی نیست
    }
    if (q.op === 'delete') return Promise.resolve({ data: null, error: null });

    if (t === 'hosts') return Promise.resolve(q.finish([HOST]));
    if (t === 'guest_sessions') return Promise.resolve(q.finish([]));

    if (t === 'buoys') {
      return Promise.all([getState(), getStore()]).then(function (a) {
        if (!a[0]) return { data: null, error: { message: 'ESP32 unreachable' } };
        return q.finish([buoyRow(a[0], a[1])]);
      });
    }

    if (t === 'buoy_alerts') {
      return getState().then(function (s) { return s ? q.finish(alertRows(s)) : { data: null, error: { message: 'ESP32 unreachable' } }; });
    }

    if (t === 'commands') {
      var id = filterVal(q, 'id', ['eq']);
      return api('/api/cmd?id=' + encodeURIComponent(id)).then(function (r) {
        if (!r.ok || !r.json) return { data: null, error: netErr(r) };
        var s = r.json.st;
        return q.finish([{ id: id, status: s === 'acked' ? 'acked' : (s === 'rejected' ? 'rejected' : 'sent'), error: null }]);
      });
    }

    if (t === 'telemetry') {
      var gte = filterVal(q, 'device_ts', ['gte', 'gt']), lte = filterVal(q, 'device_ts', ['lte', 'lt']);
      return getState().then(function (s) {
        if (!s) return { data: null, error: { message: 'ESP32 unreachable' } };
        var live = liveRow(s);
        var from = gte ? Math.floor(Date.parse(gte) / 1000) : 0;
        var to = lte ? Math.ceil(Date.parse(lte) / 1000) : 4102444800;
        var isLatestQuery = !gte && !lte;
        if (isLatestQuery) return q.finish(live ? [live] : []);       // «آخرین داده» فقط به ردیف زنده نیاز دارد
        return fetchHistory(from, to, s.id).then(function (rows) {
          if (!rows) return { data: null, error: { message: 'history failed' } };
          var all = rows.slice();
          if (live && val(live.device_ts) >= from * 1000 && val(live.device_ts) <= to * 1000) all.push(live);
          return q.finish(all);
        });
      });
    }
    return Promise.resolve({ data: [], error: null });
  };

  /* ---------------------------------------------------------------- فرمان‌ها (برای ESP32 به‌صورت form می‌روند) */
  function buildCmdForm(b) {
    var k = b.kind;
    if (k === 'switch') {
      var key = ['robot', 'rs485', 'display'].filter(function (x) { return x in b; })[0];
      if (!key) return null;
      return { kind: 'switch', key: key, val: b[key] ? 1 : 0 };
    }
    if (k === 'interval') return { kind: 'interval', sec: Math.round(b.seconds) };
    if (k === 'mission') {
      return { kind: 'mission', on: b.on ? 1 : 0, start: Math.floor(Date.parse(b.start) / 1000) || 0, end: Math.floor(Date.parse(b.end) / 1000) || 0 };
    }
    if (k === 'relays') return { kind: 'relays', list: (b.recipients || []).join(';'), main: b.main_idx || 0 };
    return null;
  }

  function invoke(name, opts) {
    var body = (opts && opts.body) || {};
    if (name === 'buoy-command') {
      var form = buildCmdForm(body);
      if (!form) return Promise.resolve({ data: { ok: false, state: 'error' }, error: null });
      return api('/api/cmd', { form: form }).then(function (r) {
        if (!r.ok || !r.json || !r.json.ok) return { data: { ok: false, state: 'error' }, error: null };
        return { data: { ok: true, state: 'queued', command_id: r.json.id }, error: null };
      });
    }
    if (name === 'buoy-pair') return Promise.resolve({ data: { state: 'connected' }, error: null });
    return Promise.resolve({ data: null, error: { message: 'not available in local mode' } });
  }

  function rpc(name) {
    if (name === 'ack_all_buoy_alerts') {
      return api('/api/ack', { form: { a: 1 } }).then(function (r) {
        stAt = 0;
        return { data: null, error: r.ok ? null : netErr(r) };
      });
    }
    if (name === 'get_my_relay_key') return Promise.resolve({ data: '', error: null });
    if (name === 'create_buoy' || name === 'delete_buoy' || name === 'rotate_relay_key')
      return Promise.resolve({ data: null, error: { message: 'در حالت سرور محلی فقط همین بویه مدیریت می‌شود' } });
    return Promise.resolve({ data: null, error: null });
  }

  /* ---------------------------------------------------------------- ورود / نشست */
  var auth = {
    signInWithPassword: function (c) {
      var u = (c && (c.email || c.username)) || '', p = (c && c.password) || '';
      return api('/api/login', { form: { u: u, p: p } }).then(function (r) {
        if (r.ok && r.json && r.json.ok) {
          setTok(r.json.tok);
          return { data: { user: { id: HOST.id }, session: { access_token: r.json.tok, user: { id: HOST.id } } }, error: null };
        }
        var msg = r.status === 429 ? 'too many attempts' : (r.status === 0 ? 'ESP32 unreachable' : 'Invalid login credentials');
        return { data: { user: null, session: null }, error: { message: msg, status: r.status } };
      });
    },
    getSession: function () {
      if (!tok) return Promise.resolve({ data: { session: null }, error: null });
      return api('/api/session').then(function (r) {
        if (r.ok && r.json && r.json.ok) return { data: { session: { access_token: tok, user: { id: HOST.id } } }, error: null };
        return { data: { session: null }, error: null };
      });
    },
    signOut: function () { setTok(null); store = null; st = null; return Promise.resolve({ error: null }); },
    signInWithOtp: function () { return Promise.resolve({ error: { message: 'disabled' } }); },
    verifyOtp: function () { return Promise.resolve({ data: null, error: { message: 'disabled' } }); },
    updateUser: function () { return Promise.resolve({ error: null }); },
    signInAnonymously: function () { return Promise.resolve({ data: null, error: { message: 'disabled' } }); },
    onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; }
  };

  function channel() {
    var ch = { on: function () { return ch; }, subscribe: function () { return ch; }, unsubscribe: function () {} };
    return ch;
  }

  var client = {
    auth: auth,
    from: function (t) { return new Query(t); },
    rpc: rpc,
    functions: { invoke: invoke },
    channel: channel,
    removeChannel: function () {},
    removeAllChannels: function () {}
  };

  window.SayraEspBackend = { client: client, esp: espApi, api: api, setTok: setTok, hasTok: function () { return !!tok; }, reset: function () { st = null; store = null; stAt = 0; } };
})();
