/* ==== skin/qr.js ==== */
/* qr.js — تولیدکنندهٔ QR کوچک و آفلاین (حالت بایت، سطح تصحیح M، نسخه ۱ تا ۱۰ ≈ تا ۲۱۳ بایت).
 * استفاده:  sayraQR('متن')  →  رشتهٔ <svg>  */
(function () {
  'use strict';
  var ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26], BLK = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
  function raw(v) {
    var r = (16 * v + 128) * v + 64;
    if (v >= 2) { var a = Math.floor(v / 7) + 2; r -= (25 * a - 10) * a - 55; if (v >= 7) r -= 36; }
    return r;
  }
  function mul(x, y) { var z = 0; for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 255; }
  function rs(data, d) {
    var div = [], i, j; for (i = 0; i < d - 1; i++) div.push(0); div.push(1);
    var root = 1;
    for (i = 0; i < d; i++) { for (j = 0; j < d; j++) { div[j] = mul(div[j], root); if (j + 1 < d) div[j] ^= div[j + 1]; } root = mul(root, 2); }
    var res = []; for (i = 0; i < d; i++) res.push(0);
    data.forEach(function (b) { var f = b ^ res.shift(); res.push(0); div.forEach(function (c, k) { res[k] ^= mul(c, f); }); });
    return res;
  }
  function utf8(s) { return Array.prototype.slice.call(new TextEncoder().encode(s)); }
  function make(text) {
    var bytes = utf8(text), ver, cap;
    for (ver = 1; ver <= 10; ver++) { cap = Math.floor(raw(ver) / 8) - ECC[ver] * BLK[ver]; if (bytes.length + 2 + (ver >= 10 ? 1 : 0) <= cap) break; }
    if (ver > 10) throw new Error('QR: متن بلند است');
    var bits = [];
    function put(val, n) { for (var i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
    put(4, 4); put(bytes.length, ver >= 10 ? 16 : 8); bytes.forEach(function (b) { put(b, 8); });
    var capBits = cap * 8;
    put(0, Math.min(4, capBits - bits.length)); while (bits.length % 8) bits.push(0);
    for (var pad = 0xEC; bits.length < capBits; pad ^= 0xEC ^ 0x11) put(pad, 8);
    var data = []; for (var i = 0; i < bits.length; i += 8) { var b = 0; for (var k = 0; k < 8; k++) b = (b << 1) | bits[i + k]; data.push(b); }
    // بلوک‌ها + تصحیح خطا
    var nb = BLK[ver], el = ECC[ver], rc = Math.floor(raw(ver) / 8), ns = nb - rc % nb, sl = Math.floor(rc / nb), blocks = [], p = 0;
    for (i = 0; i < nb; i++) { var dat = data.slice(p, p + sl - el + (i < ns ? 0 : 1)); p += dat.length; var ec = rs(dat, el); if (i < ns) dat.push(0); blocks.push(dat.concat(ec)); }
    var cw = [];
    for (i = 0; i < blocks[0].length; i++) blocks.forEach(function (bl, j) { if (i !== sl - el || j >= ns) cw.push(bl[i]); });
    // ماتریس
    var size = ver * 4 + 17, m = [], f = [];
    for (i = 0; i < size; i++) { m.push(new Array(size).fill(false)); f.push(new Array(size).fill(false)); }
    function sf(x, y, v) { m[y][x] = v; f[y][x] = true; }
    for (i = 0; i < size; i++) { sf(6, i, i % 2 === 0); sf(i, 6, i % 2 === 0); }
    function finder(cx, cy) { for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) { var d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy; if (x >= 0 && x < size && y >= 0 && y < size) sf(x, y, d !== 2 && d !== 4); } }
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    var pos = [];
    if (ver > 1) { var na = Math.floor(ver / 7) + 2, step = Math.ceil((ver * 4 + 4) / (na * 2 - 2)) * 2; pos = [6]; for (var ps = size - 7; pos.length < na; ps -= step) pos.splice(1, 0, ps); }
    pos.forEach(function (ax, a) { pos.forEach(function (ay, b) {
      if ((a === 0 && b === 0) || (a === 0 && b === pos.length - 1) || (a === pos.length - 1 && b === 0)) return;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) sf(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }); });
    function fmt(mask) {
      var d = mask, r = d; for (var q = 0; q < 10; q++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      var bt = ((d << 10) | r) ^ 0x5412, g = function (n) { return ((bt >>> n) & 1) !== 0; }, q2;
      for (q2 = 0; q2 <= 5; q2++) sf(8, q2, g(q2)); sf(8, 7, g(6)); sf(8, 8, g(7)); sf(7, 8, g(8));
      for (q2 = 9; q2 < 15; q2++) sf(14 - q2, 8, g(q2));
      for (q2 = 0; q2 < 8; q2++) sf(size - 1 - q2, 8, g(q2));
      for (q2 = 8; q2 < 15; q2++) sf(8, size - 15 + q2, g(q2));
      sf(8, size - 8, true);
    }
    fmt(0);
    if (ver >= 7) {
      var r = ver; for (i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
      var vb = (ver << 12) | r;
      for (i = 0; i < 18; i++) { var bit = ((vb >>> i) & 1) !== 0, a = size - 11 + i % 3, b2 = Math.floor(i / 3); sf(a, b2, bit); sf(b2, a, bit); }
    }
    var idx = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) for (var j = 0; j < 2; j++) {
        var x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
        if (!f[y][x] && idx < cw.length * 8) { m[y][x] = ((cw[idx >>> 3] >>> (7 - (idx & 7))) & 1) !== 0; idx++; }
      }
    }
    function mask(k) {
      for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) {
        var inv; switch (k) {
          case 0: inv = (x + y) % 2 === 0; break; case 1: inv = y % 2 === 0; break; case 2: inv = x % 3 === 0; break; case 3: inv = (x + y) % 3 === 0; break;
          case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break; case 5: inv = x * y % 2 + x * y % 3 === 0; break;
          case 6: inv = (x * y % 2 + x * y % 3) % 2 === 0; break; default: inv = ((x + y) % 2 + x * y % 3) % 2 === 0;
        }
        if (!f[y][x] && inv) m[y][x] = !m[y][x];
      }
    }
    function penalty() {
      var s = 0, x, y, rows = [], cols = [];
      for (y = 0; y < size; y++) { rows.push(m[y].map(function (v) { return v ? 1 : 0; }).join('')); }
      for (x = 0; x < size; x++) { var c = ''; for (y = 0; y < size; y++) c += m[y][x] ? 1 : 0; cols.push(c); }
      rows.concat(cols).forEach(function (ln) {
        (ln.match(/0{5,}|1{5,}/g) || []).forEach(function (r) { s += 3 + r.length - 5; });
        s += 40 * ((ln.match(/(?=(10111010000|00001011101))/g) || []).length);
      });
      for (y = 0; y < size - 1; y++) for (x = 0; x < size - 1; x++) { var v = m[y][x]; if (v === m[y][x + 1] && v === m[y + 1][x] && v === m[y + 1][x + 1]) s += 3; }
      var dark = 0; m.forEach(function (r) { r.forEach(function (v) { if (v) dark++; }); });
      s += (Math.ceil(Math.abs(dark * 20 - size * size * 10) / (size * size)) - 1) * 10;
      return s;
    }
    var best = 0, bp = 1e9;
    for (var k2 = 0; k2 < 8; k2++) { mask(k2); fmt(k2); var pn = penalty(); if (pn < bp) { bp = pn; best = k2; } mask(k2); }
    mask(best); fmt(best);
    return m;
  }
  window.sayraQR = function (text, px) {
    var m = make(text), n = m.length, q = 4, d = '';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (m[y][x]) d += 'M' + (x + q) + ' ' + (y + q) + 'h1v1h-1z';
    var t = n + 2 * q;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + t + ' ' + t + '" width="' + (px || 160) + '" height="' + (px || 160) + '" shape-rendering="crispEdges"><rect width="' + t + '" height="' + t + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
  };
})();
;
