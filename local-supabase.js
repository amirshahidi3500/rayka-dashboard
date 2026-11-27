// ============================================================================
//  local-supabase.js — «Supabase محلی»
//
//  همان فراخوانی‌هایی را که داشبورد به Supabase می‌زند (sb.from(...).select()..., sb.rpc, sb.functions.invoke، sb.auth)
//  از روی داده‌های «خود گوشی» پاسخ می‌دهد؛ پس بقیهٔ صفحه بدون هیچ تغییری آفلاین هم کار می‌کند.
//   • روی گوشی اصلی (اپ اندروید): داده از طریق پل بومی (RaykaNative.localApi) می‌آید.
//   • روی گوشی‌های دیگر (مرورگر، با لینک میزبان / مهمان): داده با fetch از سرور محلی گوشی اصلی می‌آید.
//  داده‌ها: بویه‌ها، تلمتری (از پیامک‌ها)، هشدارها، وضعیت فرمان‌ها (GET /api/data).
// ============================================================================
(function (g) {
    'use strict';

    function cmpValues(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

    function makeClient(transport, opts) {
        opts = opts || {};
        var T = { buoys: [], telemetry: [], buoy_alerts: [], commands: [], hosts: [], guest_sessions: [] };
        var st = { loadedAt: 0, ownerId: '', timer: null, busy: null };

        function refresh() {
            if (st.busy) return st.busy;
            st.busy = (async function () {
                try {
                    var r = await transport.call('GET', '/api/data');
                    if (r.status !== 200) return false;
                    var d = JSON.parse(r.body);
                    T.buoys = d.buoys || [];
                    T.telemetry = d.telemetry || [];
                    T.buoy_alerts = d.alerts || [];
                    T.commands = d.commands || [];
                    st.ownerId = d.owner_id || st.ownerId;
                    st.loadedAt = Date.now();
                    return true;
                } catch (e) { return false; } finally { st.busy = null; }
            })();
            return st.busy;
        }
        // v2.6: تازه‌کردن سبک فقط وضعیت فرمان‌ها (برای پیگیری سریع ACK)
        async function refreshCommands() {
            try {
                var r = await transport.call('GET', '/api/commands');
                if (r.status !== 200) return false;
                T.commands = JSON.parse(r.body).commands || [];
                return true;
            } catch (e) { return false; }
        }
        async function ensureLoaded() { if (!st.loadedAt) await refresh(); }

        function Query(table) {
            this.table = table; this.op = 'select'; this.filters = []; this.orders = []; this.lim = null; this.rng = null;
            this.mode = 'many'; this.patch = null;
        }
        var P = Query.prototype;
        P.select = function () { return this; };
        P.insert = function () { this.op = 'insert'; return this; };
        P.upsert = function () { this.op = 'upsert'; return this; };
        P.delete = function () { this.op = 'delete'; return this; };
        P.update = function (patch) { this.op = 'update'; this.patch = patch; return this; };
        P.eq = function (c, v) { this.filters.push(function (r) { return r[c] === v; }); this._eq = (this._eq || []).concat([[c, v]]); return this; };
        P.neq = function (c, v) { this.filters.push(function (r) { return r[c] !== v; }); return this; };
        P.in = function (c, a) { this.filters.push(function (r) { return a.indexOf(r[c]) !== -1; }); return this; };
        P.is = function (c, v) { this.filters.push(function (r) { return v === null ? (r[c] === null || r[c] === undefined) : r[c] === v; }); return this; };
        P.not = function (c, o, v) { this.filters.push(function (r) { return !(v === null ? (r[c] === null || r[c] === undefined) : r[c] === v); }); return this; };
        P.lt = function (c, v) { this.filters.push(function (r) { return r[c] < v; }); return this; };
        P.lte = function (c, v) { this.filters.push(function (r) { return r[c] <= v; }); return this; };
        P.gt = function (c, v) { this.filters.push(function (r) { return r[c] > v; }); return this; };
        P.gte = function (c, v) { this.filters.push(function (r) { return r[c] >= v; }); return this; };
        P.order = function (c, o) { this.orders.push({ c: c, asc: !(o && o.ascending === false), nf: o && o.nullsFirst }); return this; };
        P.limit = function (n) { this.lim = n; return this; };
        P.range = function (a, b) { this.rng = [a, b]; return this; };
        P.single = function () { this.mode = 'single'; return this; };
        P.maybeSingle = function () { this.mode = 'maybe'; return this; };
        P.then = function (res, rej) { return this._run().then(res, rej); };

        P._run = async function () {
            var self = this, table = this.table;
            if (!Object.prototype.hasOwnProperty.call(T, table)) return { data: null, error: null };
            await ensureLoaded();
            var rows = T[table];
            var ignoreOwner = (table === 'buoys' || table === 'buoy_alerts' || table === 'commands');   // یک گوشی = یک میزبان؛ owner_id مهم نیست
            var match = function (r) {
                for (var i = 0; i < self.filters.length; i++) { if (!self.filters[i](r)) return false; }
                return true;
            };
            if (ignoreOwner && this._eq) {
                var f = this.filters.slice(); var eqs = this._eq.filter(function (p) { return p[0] === 'owner_id'; });
                if (eqs.length) { this.filters = []; var keep = this._eq.filter(function (p) { return p[0] !== 'owner_id'; }); this._eq = keep; keep.forEach(function (p) { self.filters.push(function (r) { return r[p[0]] === p[1]; }); }); }
                void f;
            }
            if (this.op === 'insert' || this.op === 'upsert' || this.op === 'delete') return { data: null, error: null };   // آفلاین: بی‌اثر
            if (this.op === 'update') {
                if (table !== 'buoys') return { data: null, error: null };
                var hit = rows.filter(match);
                for (var i = 0; i < hit.length; i++) {
                    Object.keys(this.patch || {}).forEach(function (k) { hit[i][k] = self.patch[k]; });
                    try { await transport.call('POST', '/api/buoy-update', JSON.stringify({ id: hit[i].id, patch: this.patch })); } catch (e) { return { data: null, error: { message: String(e) } }; }
                }
                return { data: null, error: null };
            }
            var out = rows.filter(match);
            for (var oi = this.orders.length - 1; oi >= 0; oi--) {          // مرتب‌سازی پایدار: آخرین order اول
                (function (o) {
                    out = out.map(function (r, i) { return [r, i]; }).sort(function (A, B) {
                        var a = A[0][o.c], b = B[0][o.c];
                        var an = (a === null || a === undefined), bn = (b === null || b === undefined);
                        var nullsFirst = (o.nf === undefined || o.nf === null) ? !o.asc : !!o.nf;   // پیش‌فرض Postgres: صعودی nulls آخر، نزولی nulls اول
                        var c;
                        if (an || bn) c = an && bn ? 0 : (an ? (nullsFirst ? -1 : 1) : (nullsFirst ? 1 : -1));
                        else c = cmpValues(a, b) * (o.asc ? 1 : -1);
                        return c || (A[1] - B[1]);
                    }).map(function (p) { return p[0]; });
                })(this.orders[oi]);
            }
            if (this.rng) out = out.slice(this.rng[0], this.rng[1] + 1);
            if (this.lim !== null) out = out.slice(0, this.lim);
            if (this.mode === 'maybe') return { data: out.length ? out[0] : null, error: null };
            if (this.mode === 'single') return out.length ? { data: out[0], error: null } : { data: null, error: { message: 'no rows' } };
            return { data: out, error: null };
        };

        var offlineErr = function () { return { data: null, error: { message: 'offline' } }; };

        var client = {
            from: function (t) { return new Query(t); },
            rpc: async function (name) {
                if (name === 'ack_all_buoy_alerts') {
                    try { await transport.call('POST', '/api/rpc/ack_all_buoy_alerts', '{}'); } catch (e) { return offlineErr(); }
                    T.buoy_alerts = [];
                    return { data: null, error: null };
                }
                return offlineErr();
            },
            functions: {
                invoke: async function (name, o) {
                    if (name !== 'buoy-command') return offlineErr();
                    var r;
                    try { r = await transport.call('POST', '/api/fn/buoy-command', JSON.stringify((o && o.body) || {})); } catch (e) { return offlineErr(); }
                    if (r.status === 200) { refresh(); return { data: JSON.parse(r.body), error: null }; }
                    return { data: null, error: { message: 'HTTP ' + r.status, context: { text: async function () { return r.body; } } } };
                }
            },
            auth: {
                getSession: async function () { return { data: { session: { user: { id: opts.uid || 'local' } } }, error: null }; },
                getUser: async function () { return { data: { user: { id: opts.uid || 'local' } }, error: null }; },
                signOut: async function () { return { error: null }; },
                onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; },
                signInWithPassword: async function () { return { data: {}, error: { message: 'offline' } }; },
                signInAnonymously: async function () { return { data: {}, error: { message: 'offline' } }; },
                signInWithOtp: async function () { return { data: {}, error: { message: 'offline' } }; },
                verifyOtp: async function () { return { data: {}, error: { message: 'offline' } }; },
                signUp: async function () { return { data: {}, error: { message: 'offline' } }; }
            },
            channel: function () { var ch = { on: function () { return ch; }, subscribe: function (cb) { if (cb) { try { cb('SUBSCRIBED'); } catch (e) {} } return ch; }, unsubscribe: function () {} }; return ch; },
            removeChannel: async function () { return 'ok'; },
            refresh: refresh,
            refreshCommands: refreshCommands,
            start: function (ms) { if (st.timer) return; refresh(); st.timer = setInterval(refresh, ms || 3000); },
            stop: function () { if (st.timer) { clearInterval(st.timer); st.timer = null; } },
            ownerId: function () { return st.ownerId; },
            _tables: T
        };
        return client;
    }

    // ---- نقل داده: اپ اندروید (پل بومی)
    function nativeTransport(N) {
        var seq = 0, wait = {};
        g.__raykaLocalResult = function (id, status, body) {
            var w = wait[id]; if (!w) return;
            delete wait[id]; clearTimeout(w.t); w.res({ status: status, body: body });
        };
        return {
            call: function (method, path, body) {
                return new Promise(function (res, rej) {
                    var id = 'r' + (++seq);
                    wait[id] = { res: res, t: setTimeout(function () { delete wait[id]; rej(new Error('timeout')); }, 20000) };
                    try { N.localApi(id, method, path, body || ''); } catch (e) { delete wait[id]; rej(e); }
                });
            }
        };
    }

    // ---- نقل داده: مرورگر گوشی دیگر (سرور محلی گوشی اصلی)
    function fetchTransport(token, base) {
        return {
            call: async function (method, path, body) {
                var url = (base || '') + path + (path.indexOf('?') === -1 ? '?' : '&') + 'k=' + encodeURIComponent(token);
                var r = await fetch(url, { method: method, body: body || undefined, headers: body ? { 'Content-Type': 'application/json' } : undefined, cache: 'no-store' });
                return { status: r.status, body: await r.text() };
            }
        };
    }

    g.RaykaLocalSb = { makeClient: makeClient, nativeTransport: nativeTransport, fetchTransport: fetchTransport };
})(window);
