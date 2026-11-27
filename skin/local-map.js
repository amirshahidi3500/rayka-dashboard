/* local-map.js — نقشهٔ آفلاین باکیفیت (بدون اینترنت و بدون کاشی).
 * داده: Natural Earth (دامنهٔ عمومی) در local-map-data.js — ساحل با جزئیات بالا برای ناحیهٔ خلیج فارس/دریای عمان/ایران،
 * عمق دریا (سایه‌روشن)، دریاچه، رود، مرز، شهرها با نام فارسی، شبکهٔ مختصات، مقیاس و قطب‌نما.
 * روی هر نقشهٔ Leaflet به‌صورت یک بوم (canvas) زیر نشانگرها کشیده می‌شود؛ نشانگر بویه را برنامهٔ اصلی با دادهٔ GPS می‌گذارد. */
(function () {
  'use strict';
  if (!window.L || !window.SAYRA_MAP) return;
  var D = window.SAYRA_MAP, SC = D.S || 1e4, R = D.region;
  var TAU = Math.PI * 2;

  /* ---------- رمزگشایی تنبل ---------- */
  function dec(rings) {
    var out = [];
    for (var i = 0; i < rings.length; i++) {
      var r = rings[i], n = r.length >> 1, a = new Float64Array(n * 2), x = 0, y = 0;
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (var j = 0; j < n; j++) {
        if (j === 0) { x = r[0]; y = r[1]; } else { x += r[j * 2]; y += r[j * 2 + 1]; }
        var lo = x / SC, la = y / SC; a[j * 2] = lo; a[j * 2 + 1] = la;
        if (lo < x0) x0 = lo; if (lo > x1) x1 = lo; if (la < y0) y0 = la; if (la > y1) y1 = la;
      }
      out.push({ p: a, b: [x0, y0, x1, y1] });
    }
    return out;
  }
  var G = null;
  function geo() {
    if (G) return G;
    G = { world: dec(D.world), land: D.land.map(dec), lakes: dec(D.lakes), rivers: dec(D.rivers), borders: dec(D.borders), reefs: dec(D.reefs || []),
      bathy: D.bathy.map(function (b) { return { d: b.d, r: dec(b.r) }; }) };
    return G;
  }

  /* ---------- رنگ‌ها ---------- */
  function pal(light) {
    return light ? {
      sea0: '#cfe5f4', sea1: '#bcd9ee', bathy: ['#d8ecf8', '#c9e2f3', '#b9d6ee', '#aacbe7', '#9bbfdf', '#8db3d6', '#80a6cc'],
      land: '#f3efe6', landEdge: '#9c8f7a', shelf: 'rgba(255,255,255,.55)', lake: '#bcd9ee', river: 'rgba(80,140,190,.7)',
      border: 'rgba(120,100,80,.65)', grat: 'rgba(30,60,100,.16)', gratTxt: 'rgba(30,50,80,.65)', txt: '#1e293b', halo: 'rgba(255,255,255,.9)',
      sea: '#3a6d96', dot: '#0f4c81', reef: 'rgba(60,150,170,.45)'
    } : {
      sea0: '#08182b', sea1: '#050f1c', bathy: ['#123c61', '#10345a', '#0d2c4b', '#0b2540', '#091f35', '#081a2d', '#061625'],
      land: '#2c4764', landEdge: 'rgba(150,208,255,.8)', shelf: 'rgba(70,160,235,.13)', lake: '#0f3150', river: 'rgba(90,170,240,.55)',
      border: 'rgba(160,190,230,.45)', grat: 'rgba(125,190,255,.12)', gratTxt: 'rgba(160,210,255,.6)', txt: '#e2efff', halo: 'rgba(6,16,30,.92)',
      sea: '#6aa6d8', dot: '#7dd3fc', reef: 'rgba(80,200,210,.4)'
    };
  }

  /* ---------- لایهٔ بوم ---------- */
  var Base = L.Layer.extend({
    onAdd: function (map) {
      this._map = map;
      var c = this._cv = document.createElement('canvas');
      c.className = 'sxm-cv'; c.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:0';
      map.getContainer().insertBefore(c, map.getContainer().firstChild);
      this._raf = 0;
      map.on('move zoom resize viewreset moveend zoomend', this._q, this);
      map.on('zoomanim', this._za, this);
      var self = this;
      this._mo = new MutationObserver(function () { self._q(); });
      this._mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-bs-theme'] });
      this._q();
    },
    onRemove: function () {
      this._map.off('move zoom resize viewreset moveend zoomend', this._q, this); this._map.off('zoomanim', this._za, this);
      if (this._mo) this._mo.disconnect(); if (this._cv.parentNode) this._cv.parentNode.removeChild(this._cv);
    },
    _za: function (e) { this._view = { z: e.zoom, c: e.center }; this._q(); },
    _q: function () { var s = this; if (s._raf) return; s._raf = requestAnimationFrame(function () { s._raf = 0; s.draw(); }); },
    draw: function () {
      var map = this._map; if (!map || !map._loaded) return;
      var cv = this._cv, size = map.getSize(), dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      if (!size.x || !size.y) return;
      var W = Math.round(size.x * dpr), H = Math.round(size.y * dpr);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      var ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var v = this._view; this._view = null;
      var z = v ? v.z : map.getZoom(), ctr = v ? v.c : map.getCenter();
      var light = document.documentElement.getAttribute('data-bs-theme') === 'light';
      var P = pal(light), g = geo();
      var sc = 256 * Math.pow(2, z), cx = (ctr.lng + 180) / 360 * sc, sn = Math.sin(ctr.lat * Math.PI / 180);
      var cy = (0.5 - Math.log((1 + sn) / (1 - sn)) / (4 * Math.PI)) * sc;
      var ox = cx - size.x / 2, oy = cy - size.y / 2;
      function X(lo) { return (lo + 180) / 360 * sc - ox; }
      function Y(la) { var s = Math.sin(la * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * sc - oy; }
      var w = size.x, h = size.y, mg = 40;

      /* دریا */
      var gr = ctx.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, P.sea0); gr.addColorStop(1, P.sea1);
      ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);

      var rx0 = X(R[0]), ry0 = Y(R[3]), rx1 = X(R[2]), ry1 = Y(R[1]);
      function ringPath(r, step) {
        var b = r.b, a = r.p;
        var px0 = X(b[0]), px1 = X(b[2]), py0 = Y(b[3]), py1 = Y(b[1]);
        if (px1 < -mg || px0 > w + mg || py1 < -mg || py0 > h + mg) return false;
        var n = a.length >> 1, lx = 0, ly = 0, first = true;
        for (var i = 0; i < n; i++) {
          var x = X(a[i * 2]), y = Y(a[i * 2 + 1]);
          if (first) { ctx.moveTo(x, y); lx = x; ly = y; first = false; continue; }
          if (i < n - 1 && Math.abs(x - lx) + Math.abs(y - ly) < step) continue;
          ctx.lineTo(x, y); lx = x; ly = y;
        }
        ctx.closePath(); return true;
      }
      function polyPass(rings, step) { var any = false; ctx.beginPath(); for (var i = 0; i < rings.length; i++) if (ringPath(rings[i], step)) any = true; return any; }
      function linePass(rings, step) {
        ctx.beginPath();
        for (var i = 0; i < rings.length; i++) {
          var r = rings[i], b = r.b, a = r.p;
          if (X(b[2]) < -mg || X(b[0]) > w + mg || Y(b[1]) < -mg || Y(b[3]) > h + mg) continue;
          var n = a.length >> 1, lx = 0, ly = 0;
          for (var j = 0; j < n; j++) {
            var x = X(a[j * 2]), y = Y(a[j * 2 + 1]);
            if (j === 0) { ctx.moveTo(x, y); lx = x; ly = y; continue; }
            if (j < n - 1 && Math.abs(x - lx) + Math.abs(y - ly) < step) continue;
            ctx.lineTo(x, y); lx = x; ly = y;
          }
        }
      }
      var lod = z <= 6 ? 0 : z <= 8 ? 1 : 2, step = lod === 2 ? 0.45 : 0.8;

      /* --- داخل ناحیه: عمق دریا + ساحل با جزئیات --- */
      ctx.save(); ctx.beginPath(); ctx.rect(rx0, ry0, rx1 - rx0, ry1 - ry0); ctx.clip();
      for (var bi = 0; bi < g.bathy.length; bi++) {
        if (!g.bathy[bi].r.length) continue;
        ctx.fillStyle = P.bathy[Math.min(bi, P.bathy.length - 1)];
        if (polyPass(g.bathy[bi].r, 1.2)) ctx.fill('evenodd');
      }
      var land = g.land[lod];
      // درخشش فلات قاره کنار ساحل
      if (polyPass(land, step)) { ctx.lineJoin = 'round'; ctx.strokeStyle = P.shelf; ctx.lineWidth = Math.min(14, 3 + z * 1.1); ctx.stroke(); }
      ctx.fillStyle = P.land; polyPass(land, step); ctx.fill('evenodd');
      if (g.lakes.length) { ctx.fillStyle = P.lake; if (polyPass(g.lakes, step)) { ctx.fill('evenodd'); ctx.strokeStyle = P.landEdge; ctx.lineWidth = .8; ctx.stroke(); } }
      if (z >= 6 && g.rivers.length) { linePass(g.rivers, 1.2); ctx.strokeStyle = P.river; ctx.lineWidth = z >= 8 ? 1.3 : .8; ctx.lineJoin = 'round'; ctx.stroke(); }
      if (g.borders.length) { linePass(g.borders, 1.2); ctx.strokeStyle = P.border; ctx.lineWidth = 1; ctx.setLineDash([5, 3]); ctx.stroke(); ctx.setLineDash([]); }
      polyPass(land, step); ctx.strokeStyle = P.landEdge; ctx.lineWidth = z >= 8 ? 1.4 : 1; ctx.lineJoin = 'round'; ctx.stroke();
      if (z >= 8 && g.reefs.length) { ctx.fillStyle = P.reef; if (polyPass(g.reefs, step)) ctx.fill('evenodd'); }
      ctx.restore();

      /* --- بیرون ناحیه: خشکی ساده --- */
      ctx.save(); ctx.beginPath(); ctx.rect(-5, -5, w + 10, h + 10); ctx.rect(rx0, ry0, rx1 - rx0, ry1 - ry0); ctx.clip('evenodd');
      ctx.fillStyle = P.land; if (polyPass(g.world, 0.8)) { ctx.fill('evenodd'); ctx.strokeStyle = P.landEdge; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.restore();

      /* --- شبکهٔ مختصات --- */
      var steps = [20, 10, 5, 2, 1, .5, .25, .1, .05, .02, .01], gs = steps[steps.length - 1];
      for (var si = 0; si < steps.length; si++) { if (steps[si] * sc / 360 >= 95) gs = steps[si]; else break; }
      var lo0 = (ox) / sc * 360 - 180, lo1 = (ox + w) / sc * 360 - 180;
      function lat(py) { var n = Math.PI - TAU * (py + oy) / sc; return 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))); }
      var la1 = lat(0), la0 = lat(h);
      ctx.lineWidth = 1; ctx.strokeStyle = P.grat; ctx.beginPath();
      var ln, lt;
      for (ln = Math.ceil(lo0 / gs) * gs; ln <= lo1; ln += gs) { var gx = Math.round(X(ln)) + .5; ctx.moveTo(gx, 0); ctx.lineTo(gx, h); }
      for (lt = Math.ceil(la0 / gs) * gs; lt <= la1; lt += gs) { var gy = Math.round(Y(lt)) + .5; ctx.moveTo(0, gy); ctx.lineTo(w, gy); }
      ctx.stroke();
      ctx.font = '600 10px ui-monospace,Menlo,Consolas,monospace'; ctx.fillStyle = P.gratTxt; ctx.textBaseline = 'top'; ctx.direction = 'ltr';
      var dp = gs >= 1 ? 0 : gs >= .5 ? 1 : 2;
      for (ln = Math.ceil(lo0 / gs) * gs; ln <= lo1; ln += gs) { ctx.textAlign = 'left'; ctx.fillText(Math.abs(ln).toFixed(dp) + '°' + (ln < 0 ? 'W' : 'E'), X(ln) + 3, h - 14); }
      ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      for (lt = Math.ceil(la0 / gs) * gs; lt <= la1; lt += gs) { ctx.fillText(Math.abs(lt).toFixed(dp) + '°' + (lt < 0 ? 'S' : 'N'), 4, Y(lt) - 2); }

      /* --- نام‌ها --- */
      ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      function label(txt, x, y, size, color, weight, italic) {
        if (x < -20 || x > w + 20 || y < -10 || y > h + 10) return;
        ctx.font = (italic ? 'italic ' : '') + (weight || 700) + ' ' + size + 'px Vazirmatn,Tahoma,sans-serif';
        ctx.lineWidth = 3.2; ctx.strokeStyle = P.halo; ctx.strokeText(txt, x, y); ctx.fillStyle = color; ctx.fillText(txt, x, y);
      }
      var i2;
      for (i2 = 0; i2 < D.countries.length; i2++) { var cc = D.countries[i2]; if (z >= cc[3] - 0 && z <= 8) label(cc[2], X(cc[0]), Y(cc[1]), 13 + Math.min(4, z - 5), P.gratTxt, 800); }
      for (i2 = 0; i2 < D.seas.length; i2++) { var se = D.seas[i2]; if (z >= se[3] && z <= se[4]) label(se[2], X(se[0]), Y(se[1]), 12 + Math.min(4, z - 5), P.sea, 600, true); }
      var placed = [];
      for (i2 = 0; i2 < D.cities.length; i2++) {
        var ct = D.cities[i2], big = ct[5] > 1500000;
        if (z < Math.min(ct[4], big ? 5 : 7)) continue;
        if (z < 7 && ct[5] < 400000) continue;
        var px = X(ct[0]), py = Y(ct[1]); if (px < 0 || px > w || py < 0 || py > h) continue;
        var clash = false; for (var k = 0; k < placed.length; k++) if (Math.abs(placed[k][0] - px) < 54 && Math.abs(placed[k][1] - py) < 16) { clash = true; break; }
        if (clash) continue; placed.push([px, py]);
        ctx.beginPath(); ctx.arc(px, py, big ? 3.6 : 2.6, 0, TAU); ctx.fillStyle = P.dot; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = P.halo; ctx.stroke();
        label(ct[2], px, py - 11, big ? 12.5 : 11, P.txt, big ? 800 : 600);
      }
    }
  });

  /* ---------- ابزارهای کنار نقشه ---------- */
  var css = document.createElement('style');
  css.textContent =
    '.leaflet-container{background:#0a1c33!important}html[data-bs-theme=light] .leaflet-container{background:#cfe5f4!important}' +
    '.sxm-tag{position:absolute;z-index:500;left:50%;transform:translateX(-50%);top:10px;padding:4px 10px;border-radius:999px;font-size:.66rem;color:#7dd3fc;letter-spacing:.3px;pointer-events:none;' +
      'background:rgba(8,20,36,.7);border:1px solid rgba(56,189,248,.3);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);direction:ltr}' +
    'html[data-bs-theme=light] .sxm-tag{color:#0f4c81;background:rgba(255,255,255,.8);border-color:rgba(15,76,129,.25)}' +
    '.sxm-compass{position:absolute;z-index:500;right:12px;bottom:34px;width:44px;height:44px;border-radius:50%;pointer-events:none;background:radial-gradient(circle,rgba(15,42,71,.85),rgba(8,20,36,.85));border:1px solid rgba(125,190,255,.4);box-shadow:0 4px 14px rgba(0,0,0,.4)}' +
    'html[data-bs-theme=light] .sxm-compass{background:radial-gradient(circle,#fff,#e8eef6);border-color:rgba(15,76,129,.3);box-shadow:0 4px 14px rgba(15,23,42,.18)}' +
    '.sxm-compass b{position:absolute;left:50%;top:4px;transform:translateX(-50%);font:800 .62rem/1 system-ui;color:#f87171}' +
    '.sxm-compass i{position:absolute;left:50%;top:50%;width:0;height:0;margin:-14px 0 0 -4px;border-left:4px solid transparent;border-right:4px solid transparent;border-bottom:14px solid #f87171;filter:drop-shadow(0 0 4px rgba(248,113,113,.6))}' +
    '.sxm-compass i::after{content:"";position:absolute;left:-4px;top:14px;border-left:4px solid transparent;border-right:4px solid transparent;border-top:14px solid #7dd3fc}' +
    '.leaflet-control-scale-line{background:rgba(8,20,36,.72)!important;color:#cfe8ff!important;border:1px solid rgba(125,190,255,.5)!important;border-top:0!important;font-size:.62rem!important;border-radius:0 0 6px 6px;text-shadow:none!important}' +
    'html[data-bs-theme=light] .leaflet-control-scale-line{background:rgba(255,255,255,.85)!important;color:#1e293b!important;border-color:rgba(15,76,129,.5)!important}' +
    /* نشانگر بویه: حلقهٔ ضربان */
    '.custom-buoy-icon .buoy-marker-circle{position:relative}' +
    '.custom-buoy-icon.active .buoy-marker-circle::after{content:"";position:absolute;inset:-6px;border-radius:50%;border:2px solid currentColor;border-color:rgba(56,189,248,.8);animation:sxmPulse 2s ease-out infinite}' +
    '@keyframes sxmPulse{0%{transform:scale(.7);opacity:.9}100%{transform:scale(1.9);opacity:0}}';
  document.head.appendChild(css);

  function setup(map) {
    try {
      if (map.__sxm) return; map.__sxm = true;
      var base = new Base(); base.addTo(map);
      try { map.setMaxZoom(12); map.setMinZoom(3); } catch (e) {}
      L.control.scale({ metric: true, imperial: false, position: 'bottomleft', maxWidth: 110 }).addTo(map);
      var c = map.getContainer();
      if (!c.querySelector('.sxm-tag')) {
        var t = document.createElement('div'); t.className = 'sxm-tag'; t.innerHTML = '<i class="fa-solid fa-satellite-dish"></i> OFFLINE MAP · GNSS';
        var cp = document.createElement('div'); cp.className = 'sxm-compass'; cp.innerHTML = '<b>N</b><i></i>';
        c.appendChild(t); c.appendChild(cp);
      }
    } catch (e) { try { console.warn('local-map', e); } catch (x) {} }
  }
  L.Map.addInitHook(function () { var m = this; m.whenReady(function () { setTimeout(function () { setup(m); }, 0); }); });
  if (document.fonts && document.fonts.load) { try { document.fonts.load('700 12px Vazirmatn'); } catch (e) {} }
})();
